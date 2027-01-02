'use strict';
// flow-door.js: the way into Flow, the feed for learning and motivation (docs/FLOW.md). Flow is optional: until it is opened, nothing
// of it is loaded, asked or kept in memory but this file. Its parts are named in index.html as <link rel="flow-part">, which a
// browser does not fetch, so they carry a version like everything else.
// (flow.js is something else: “Flow ∞”, which picks your next song.)
(function (G) {
 if (typeof document === 'undefined') return;
 const D = document, button = D.createElement('button'); button.type = 'button'; button.textContent = 'Flow'; let loading = null;
 const part = l => new Promise((ok, no) => { const css = /\.css(\?|$)/.test(l.getAttribute('href')), e = D.createElement(css ? 'link' : 'script'); e.onload = ok; e.onerror = () => { e.remove(); no(Error('not loaded')); }; if (css) { e.rel = 'stylesheet'; e.href = l.href; } else { e.async = false; e.src = l.href; } D.head.append(e); }); // async = false: they run in the order written
 const load = () => loading ||= Promise.all([...D.querySelectorAll('link[rel="flow-part"]')].map(part)).catch(e => { loading = null; throw e; });
 // Called in a tap. The first time the parts come over the network; the feed itself then starts with a tap or without sound.
 async function open(o = {}) {
  if (G.AfterhoursFlowApp) return G.AfterhoursFlowApp.open(o); button.disabled = true;
  try { await load(); G.AfterhoursFlowApp.open({ ...o, late: true }); } catch (e) { console.warn('flow', e); toast((G.AfterhoursNetwork?.offline() ?? navigator.onLine === false) ? 'You’re offline. Flow needs a connection the first time.' : 'Flow didn’t load. Try again.'); } finally { button.disabled = false; }
 }
 button.onclick = () => void open(); G.AfterhoursFlowDoor = Object.freeze({ open, load, button });
 // …/?flow opens it, …/?flow=<lesson> opens one lesson: a shared link, or a shortcut on the home screen.
 try { const p = new URLSearchParams(location.search), v = p.get('flow'); if (v !== null) { p.delete('flow'); history.replaceState(history.state, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash); setTimeout(() => void open({ id: /^[\w:.-]{1,120}$/.test(v) ? v : '' }), 300); } } catch {}
})(typeof window === 'undefined' ? globalThis : window);
