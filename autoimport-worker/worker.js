// Afterhours auto-import: a Cloudflare cron that drives the Render on-demand importer
// (ops-render/, owned by the pipeline lane) so approved songs download without a tap.
//
// Safety: it only ever asks Render for requests already in the approved exact-request
// catalogue (each one was individually authorized in the app when requested). Render
// itself re-checks the catalogue, exact metadata, audio integrity, the single-writer
// publish switch and the monthly bandwidth budget. One song per run, never overlapping
// a manual import (Render answers 409 while busy). No secrets in this file.
//
// Secret: INGEST_BEARER (the Render importer access key), set with `wrangler secret put`.
// Optional var: PAUSED="true" stops all runs.

const BASE = 'https://afterhours-https-import.onrender.com';
const SLOT_MS = 20 * 60 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function call(env, route, body, timeoutMs = 60000) {
  const res = await fetch(BASE + route, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.INGEST_BEARER, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

async function wake() {
  // Free Render instances sleep when idle; the first request can take about a minute.
  for (let i = 0; i < 8; i++) {
    try {
      const r = await fetch(BASE + '/healthz', { signal: AbortSignal.timeout(30000) });
      if (r.ok) return (await r.json()).mode;
    } catch {}
    await sleep(10000);
  }
  return null;
}

export function pick(missing, now) {
  const eligible = missing.filter(m => m.eligible !== false).sort((a, b) => b.number - a.number);
  if (!eligible.length) return null;
  // Stateless rotation: newest requests first, one per 20-minute slot, wrapping around,
  // so a song with no match yet is retried later instead of blocking the queue.
  return eligible[Math.floor(now / SLOT_MS) % eligible.length];
}

export async function run(env, now = Date.now()) {
  if (env.PAUSED === 'true') return { skipped: 'paused' };
  if (!env.INGEST_BEARER) return { skipped: 'INGEST_BEARER secret not set' };
  const mode = await wake();
  if (!mode) return { skipped: 'Render did not wake' };
  if (mode !== 'publish-enabled') return { skipped: 'Render publishing is disabled (' + mode + ')' };
  const st = await call(env, '/v1/status');
  if (st.status === 401) return { skipped: 'importer key rejected' };
  if (st.data?.busy) return { skipped: 'an import is already running' };
  const cat = await call(env, '/v1/catalogue', {}, 120000);
  if (cat.status !== 200) return { skipped: 'catalogue unavailable (' + cat.status + ')' };
  const next = pick(cat.data?.missing || [], now);
  if (!next) return { done: 'every approved request is already in the library' };
  const r = await call(env, '/v1/soulseek-pilot', {
    requestNumber: next.number,
    licenseConfirmed: true,
    licenseBasis: 'authorized_soulseek_download_and_private_storage',
    publish: true,
  }, 13 * 60 * 1000);
  return { requestNumber: next.number, missing: cat.data.missing.length, status: r.status, result: r.data?.status || r.data?.error || null };
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env, event.scheduledTime).then(
      out => console.log(JSON.stringify(out)),
      err => console.log(JSON.stringify({ error: String(err?.message || err) })),
    ));
  },
  async fetch() {
    return new Response('Afterhours auto-import runs on a schedule; it has no public actions.\n', { headers: { 'content-type': 'text/plain' } });
  },
};
