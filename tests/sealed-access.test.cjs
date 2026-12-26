// A passphrase that guards a public file must be long, and sealing must refuse a weak one.
const assert = require('assert'), fs = require('fs'), vm = require('vm'), { webcrypto } = require('crypto');
const file = { v: null }, ctx = { crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob, Uint8Array, JSON, setTimeout, document: { readyState: 'complete', getElementById: () => null }, fetch: async () => ({ ok: !!file.v, json: async () => file.v }) }; ctx.window = ctx;
const load = () => { vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname + '/../sealed-access.js', 'utf8'), ctx); return ctx.AfterhoursSealed; };
(async () => {
  const s = load();
  for (const p of ['', 'music123', 'Password2026!', 'correct horse', 'aaaaaaaaaaaaaaaaaaaa', 'one one one one one one']) assert.strictEqual(s.strong(p), false, p);
  for (const p of ['lamp river quiet bronze ticket', 'fünf-ganz-zufällige-wörter-hier', 'k7#Vq9!mZ2@pLx4$']) assert.strictEqual(s.strong(p), true, p);
  await assert.rejects(s.seal('music123', 'test-token'), /five random words/);
  file.v = JSON.parse(JSON.stringify(await s.seal('lamp river quiet bronze ticket', 'test-token')));
  const t = load(); assert.strictEqual(await t.open('lamp river quiet bronze ticket'), 'test-token'); await assert.rejects(t.open('lamp river quiet bronze tickets'), /Wrong passphrase/);
  console.log('sealed access ok');
})().catch(e => { console.error(e); process.exit(1); });
