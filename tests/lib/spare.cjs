'use strict';
// Did this Mac have room to play sound without gaps? A starved simulator repeats and drops sound on any page (AH-B14, bare.ios.mjs),
// so a fault found then says nothing about the app. Samples once a second; take() gives the worst since the last call.
const os = require('node:os');
const LEAST = 15, LAG = 150; // per cent of all cores idle; ms a timer may be late
const busy = w => w.idle < LEAST || w.lag > LAG;
function watch(now = () => performance.now()) {
 const sum = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + c.times.idle, a[1] + t]; }, [0, 0]);
 let was = sum(), at = now(), worst = { idle: 100, lag: 0 };
 const t = setInterval(() => { const s = sum(), n = now(), all = s[1] - was[1]; if (all > 0) worst.idle = Math.min(worst.idle, Math.round((s[0] - was[0]) / all * 100)); worst.lag = Math.max(worst.lag, Math.round(n - at - 1000)); was = s; at = n; }, 1000); t.unref();
 return { take() { const w = worst; worst = { idle: 100, lag: 0 }; return { ...w, busy: busy(w) }; }, stop: () => clearInterval(t) };
}
module.exports = { watch, busy, LEAST, LAG };
