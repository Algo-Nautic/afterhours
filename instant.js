'use strict';
// Instant starts: warm the encrypted first segment of the songs you are about to play into vault.js's
// on-device cipher cache, so pressing play decrypts from local disk (milliseconds) instead of fetching 4 MB from GitHub.
// Warms: the song under your finger (touch/press starts the fetch before the tap completes), the next song as soon
// as one starts, and the first 512 KB of likely picks (last played, recent, favourites, top of the open list) when idle;
// vault.js then plays a song from that cached head while the rest streams in and decrypts progressively.
(() => {
  const V=()=>window.AfterhoursVault;
  const IDLE_BUDGET=40;let idleUsed=0,loading=false,queueRunning=false;const pending=[];const seen=new Set();
  function allowed(){const c=navigator.connection;return !(c&&(c.saveData||/^(slow-2g|2g)$/.test(c.effectiveType||'')))}
  function byId(id){try{return typeof trackBy==='function'?trackBy(id):null}catch{return null}}
  function vt(t){return t&&t.vault&&Array.isArray(t.vault.parts)&&t.vault.parts.length?t:null}
  // Direct warm (user intent): start now, ignore idle budget.
  function now(t,parts=1){t=vt(t);if(!t||!V()?.warm)return;if(V().isCached?.(t.vault,0)&&parts<2)return;V().warm(t.vault,parts).catch(()=>{})}
  // Background warm: one at a time, paused while a song is loading so it never competes with playback.
  function later(t){t=vt(t);if(!t||seen.has(t.id)||idleUsed>=IDLE_BUDGET||!allowed())return;seen.add(t.id);if(V()?.hasHead?V().hasHead(t.vault,0):V()?.isCached?.(t.vault,0))return;pending.push(t);run()}
  async function run(){if(queueRunning)return;queueRunning=true;try{while(pending.length){if(loading){await new Promise(r=>setTimeout(r,600));continue}
    const t=pending.shift();idleUsed++;await (V().warmHead?V().warmHead(t.vault,0):V().warm(t.vault,1)).catch(()=>{});await new Promise(r=>setTimeout(r,150))}}finally{queueRunning=false}}

  // 1) Finger down on any song row/card → fetch begins ~100–300 ms before the click lands.
  const intent=e=>{const el=e.target.closest?.('[data-id]');if(!el)return;const t=byId(el.dataset.id);if(t)now(t,1)};
  addEventListener('pointerdown',intent,{capture:true,passive:true});
  let hoverTimer=0;addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>intent(e),140)},{capture:true,passive:true});

  // 2) Next song: warm its first two segments right after the current one starts.
  function nextTrack(){try{
    if(Array.isArray(queue)&&queue.length)return byId(queue[0]);
    if(settings?.shuffle&&typeof shufflePeek==='function'){const t=shufflePeek();return t&&t.id!==current?.id?t:null}
    const l=(typeof playSource==='function'?playSource():list()).filter(playable),i=l.findIndex(t=>t.id===current?.id);
    return i>=0?l[(i+1)%l.length]:null}catch{return null}}
  addEventListener('afterhours:loadstart',()=>{loading=true});
  addEventListener('afterhours:loadfail',()=>{loading=false});
  addEventListener('afterhours:loaded',()=>{loading=false;setTimeout(()=>{if(!allowed())return;const n=nextTrack();if(n&&n.id!==current?.id)now(n,2);idle()},2500)});

  // 3) Likely picks when idle.
  function idle(){const go=()=>{try{
    const ids=[];const last=(()=>{try{return JSON.parse(localStorage.getItem('afterhours:last')||'null')}catch{return null}})();if(last)ids.push(last);
    if(Array.isArray(recent))ids.push(...recent.slice(0,6));
    if(typeof favorites!=='undefined')ids.push(...[...favorites].slice(0,3));
    document.querySelectorAll('#rows [data-id]').forEach((el,i)=>{if(i<12)ids.push(el.dataset.id)});
    for(const id of ids)later(byId(id));
  }catch{}};(window.requestIdleCallback||setTimeout)(go,{timeout:3000})}
  // A new view brings new likely picks: warm the heads of its top rows (cheap: 512 KB each, still encrypted).
  let viewTimer=0;const rows=document.getElementById('rows');if(rows)new MutationObserver(()=>{clearTimeout(viewTimer);viewTimer=setTimeout(()=>{if(!loading)idle()},1200)}).observe(rows,{childList:true});
  // Start once the private library is unlocked and rendered.
  let tries=0;const boot=setInterval(()=>{tries++;let ready=false;try{ready=Array.isArray(tracks)&&tracks.some(t=>t.vault)}catch{}
    if(ready){clearInterval(boot);navigator.storage?.persist?.().catch(()=>{});setTimeout(idle,1500)}else if(tries>150)clearInterval(boot)},1000);
  window.AfterhoursInstant=Object.freeze({warm:now,stats:()=>({idleUsed,pending:pending.length})});
})();
