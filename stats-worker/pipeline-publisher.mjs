#!/usr/bin/env node
// Afterhours pipeline status publisher (read-only).
//
// Reads the private pipeline's progress files, builds a COUNTS-ONLY snapshot (no titles,
// artists, paths, peers or credentials), encrypts it with the same key the app uses for
// synced stats, and PUTs it to the stats Worker's /v1/pipeline route. The app decrypts it
// locally to show "Library pipeline: online · 2 in progress · last vault update 5 min ago".
//
// It never writes pipeline state, never talks to slskd, and never starts or stops workers,
// so it is safe to run alongside the single active pipeline writer.
//
// Usage:
//   node pipeline-publisher.mjs --workspace <pipeline workspace root> [--every 60]
// Secrets are read from local files inside the workspace (mode 600), never env dumps:
//   work/afterhours-vault-tool/stats-sync-config.json   {secret, endpoint}  (existing)
//   work/afterhours-vault-tool/pipeline-bearer          PIPELINE_BEARER    (write-only status key)
import {readFileSync, statfsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {webcrypto as crypto} from 'node:crypto';

const args = process.argv.slice(2), opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const root = opt('workspace'), every = Number(opt('every') || 0);
if (!root) { console.error('usage: node pipeline-publisher.mjs --workspace <dir> [--every seconds]'); process.exit(2); }
const out = f => path.join(root, 'outputs', f), tool = f => path.join(root, 'work/afterhours-vault-tool', f);
const load = f => { try { return JSON.parse(readFileSync(out(f), 'utf8')); } catch { return {}; } };
const ms = iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : null; };

function running(pattern) {
  try { return execFileSync('pgrep', ['-f', pattern], {encoding: 'utf8'}).trim().length > 0; } catch { return false; }
}

function snapshot() {
  const main = load('slskd-progress.json'), up = load('afterhours-lossless-upgrades.json');
  const sync = load('afterhours-stream-sync-status.json'), disc = load('afterhours-discovery-imports.json');
  const tracks = Object.values(main.tracks || {}), status = n => main.tracks?.[String(n)]?.status;
  const count = s => tracks.filter(t => t.status === s).length;
  const done = new Set(['verified_local', 'already_integrated']);
  // Approved discovery requests the worker has queued but not yet verified.
  const pendingDiscovery = Object.values(disc.requests || {}).filter(r => r.status === 'authorized_import_queued' && !done.has(status(r.number))).length;
  const transferring = tracks.filter(t => t.status === 'queued' && /progress|initializ|request/i.test(String(t.transfer?.state || ''))).length;
  let diskFreeGB = null;
  try { const s = statfsSync(root); diskFreeGB = Math.round(s.bavail * s.bsize / 1e9); } catch {}
  return {
    v: 1, host: 'mac', at: Date.now(),
    online: running('slskd/bin/slskd') && running('library_worker.py|discovery-import-watch'),
    slskdConnected: running('slskd/bin/slskd'),
    requested: tracks.length,
    verifiedCloud: Number.isSafeInteger(sync.uploaded_tracks) ? sync.uploaded_tracks : null,
    flac: Number.isSafeInteger(sync.high_resolution) ? sync.high_resolution : null,
    pending: pendingDiscovery + count('queued') + count('searching'),
    transferring,
    exhausted: count('no_exact_candidate') + count('no_alternate_candidate'),
    upgradesQueued: up.counts?.queued ?? null,
    lastArrivalAt: ms(sync.updated_at),          // last successful vault publish
    lastPublishedCommit: typeof sync.remote_commit === 'string' ? sync.remote_commit.slice(0, 7) : null,
    diskFreeGB,
    vaultBytes: {stream: Number(sync.encrypted_bytes) || null, media: null}
  };
}

async function publish() {
  const cfg = JSON.parse(readFileSync(tool('stats-sync-config.json'), 'utf8'));
  const bearer = readFileSync(tool('pipeline-bearer'), 'utf8').trim();
  if (!/^[a-f0-9]{64}$/i.test(cfg.secret || '') || !bearer) throw Error('missing stats secret or pipeline bearer');
  const enc = new TextEncoder();
  // Same derivation as stats.js: AES-GCM key = SHA-256('enc:' + secret).
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('enc:' + cfg.secret)), {name: 'AES-GCM'}, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12)), snap = snapshot();
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: enc.encode('afterhours-pipeline-v1')}, key, enc.encode(JSON.stringify(snap)));
  const b64 = b => Buffer.from(b).toString('base64');
  const r = await fetch(new URL('/v1/pipeline', cfg.endpoint), {method: 'PUT', headers: {Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json'}, body: JSON.stringify({v: 1, iv: b64(iv), ciphertext: b64(ct)})});
  if (!r.ok) throw Error('publish failed: HTTP ' + r.status);
  console.log(new Date().toISOString(), 'published', JSON.stringify({online: snap.online, pending: snap.pending, verifiedCloud: snap.verifiedCloud}));
}

do {
  try { await publish(); } catch (e) { console.warn(new Date().toISOString(), e.message); }
  if (every > 0) await new Promise(r => setTimeout(r, Math.max(30, every) * 1000));
} while (every > 0);
