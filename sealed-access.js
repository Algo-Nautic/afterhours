'use strict';
// Sealed access (Claude-owned): the private GitHub read-only token ships with the app inside
// access-seal.json, encrypted with a key derived from the vault passphrase (PBKDF2-SHA256, 600k
// iterations, AES-GCM). A new device then only asks for the passphrase. The plaintext token is never
// in the repository; anyone without the passphrase sees only ciphertext.
(() => {
const FILE = 'access-seal.json', AAD = 'afterhours-sealed-token-v1', ITER = 600000;
const enc = new TextEncoder(), dec = new TextDecoder();
const to64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const seal$ = fetch(FILE, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v =>
  v && v.version === 1 && v.iterations === ITER && v.salt && v.iv && v.ciphertext ? v : null).catch(() => null);

// The sealed token is public, so anyone can try passphrases against it on their own computer. 600,000 rounds make each try
// slow, but only a long passphrase makes it hopeless: five random words, or sixteen mixed characters.
function strong(p) {
  const s = String(p || ''), words = new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3));
  return words.size >= 5 || (s.length >= 16 && new Set(s).size >= 10 && [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter(r => r.test(s)).length >= 3);
}
let weak = false; // about the passphrase used in this visit; kept in memory only
function advise() {
  const s = document.getElementById('settings'); if (!s || !weak || document.getElementById('passAdvice')) return;
  const p = document.createElement('p'); p.id = 'passAdvice'; p.className = 'sub';
  p.textContent = 'Your passphrase is short for something that protects your whole library. Five random words are much safer. Changing it means sealing the library again on your computer.'; s.querySelector('h2')?.after(p);
}

async function open(password) {
  const v = await seal$;
  if (!v) throw Error('No sealed access in this app.');
  const key = await derive(password, from64(v.salt));
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(v.iv), additionalData: enc.encode(AAD) }, key, from64(v.ciphertext)); }
  catch { throw Error('Wrong passphrase.'); }
  const { token } = JSON.parse(dec.decode(plain));
  if (typeof token !== 'string' || !token) throw Error('Invalid sealed access.');
  weak = !strong(password); advise();
  return token;
}
// Produces the JSON for access-seal.json. Used once, on a device that already holds the token.
async function seal(password, token) {
  if (!password || !token) throw Error('Passphrase and token required.');
  if (!strong(password)) throw Error('Use at least five random words: the sealed token is public.');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(AAD) }, await derive(password, salt), enc.encode(JSON.stringify({ token })));
  return { version: 1, kdf: 'PBKDF2-SHA256', iterations: ITER, salt: to64(salt), iv: to64(iv), ciphertext: to64(ct) };
}

// Login dialog: hide the token field while sealed access exists; keep a way to enter another token.
function setupDialog() {
  const input = document.getElementById('vaultGitHubToken'), form = document.getElementById('vaultForm');
  if (!input || !form) return;
  const label = form.querySelector('label[for="vaultGitHubToken"]'), actions = form.querySelector('.vault-token-actions');
  const note = [...form.querySelectorAll('p')].find(p => /Leave the token blank/.test(p.textContent));
  const parts = [label, input, actions, note].filter(Boolean);
  seal$.then(v => {
    if (!v) return;
    parts.forEach(el => { el.style.display = "none"; });
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'vaultOtherToken'; btn.className = 'vault-other-token';
    btn.textContent = 'Use a different token';
    btn.onclick = () => { parts.forEach(el => { el.style.display = ""; }); btn.remove(); input.focus(); };
    (note || actions || input).after(btn);
    const reconnect = document.getElementById('reconnectVault');
    reconnect?.addEventListener('click', () => setTimeout(() => {
      const s = document.getElementById('vaultStatus');
      if (s && !input.value && parts[0]?.style.display === "none") s.textContent = 'Enter the passphrase to update your library access.';
    }));
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupDialog); else setupDialog();

window.AfterhoursSealed = Object.freeze({ available: () => seal$.then(Boolean), open, seal, strong });
})();
