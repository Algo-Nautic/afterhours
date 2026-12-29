// network.js — the one place that knows whether there is a connection (Claude-owned).
// Safari can go on saying "offline" long after the connection is back. The app used to believe it and refuse every song that was not
// saved. So "offline" is now tested: a tiny request that is never answered from the device. "Online" is taken as it is; a failed download
// already deals with that. AfterhoursNetwork.offline() is true only when Safari says so AND the request found nothing.
(root => {
  'use strict';
  function network({ says, reach, tell, later, every = 10000 }) {
    let reached = false, asking = null, turn = 0, timer = 0;
    const offline = () => says() && !reached;
    function check() {
      if (!says()) { reached = false; return Promise.resolve(true); }
      const mine = turn;
      return asking ||= reach().then(() => true, () => false).then(ok => {
        asking = null; if (mine !== turn) return check(); // the connection changed while we asked
        if (!says()) { reached = false; return true; }
        if (ok !== reached) { reached = ok; tell(ok ? 'online' : 'offline'); }
        clearTimeout(timer); timer = later(check, every); return ok;
      });
    }
    return { offline, check, changed() { turn++; reached = false; return check(); } };
  }
  if (typeof module !== 'undefined') { module.exports = { network }; return; }
  if (root.AfterhoursNetwork) return;
  const net = network({
    says: () => navigator.onLine === false,
    // './' asked for by a script goes past the service worker, so a saved copy can never look like a connection.
    reach: () => { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 5000); return fetch('./?reach=' + Date.now(), { method: 'HEAD', cache: 'no-store', signal: stop.signal }).finally(() => clearTimeout(t)); },
    tell: type => root.dispatchEvent(new Event(type)), // everything that waits for a connection already listens for these
    later: (f, ms) => setTimeout(() => { if (document.hidden) document.addEventListener('visibilitychange', f, { once: true }); else f(); }, ms)
  });
  for (const e of ['online', 'offline']) root.addEventListener(e, x => { if (x.isTrusted) net.changed(); });
  root.AfterhoursNetwork = Object.freeze({ offline: net.offline, check: net.check });
  if (net.offline()) net.check();
})(typeof window !== 'undefined' ? window : globalThis);
