'use strict';
// Instant starts: the moment a finger or pointer lands on a song, its first encrypted segment starts downloading into
// vault.js's on-device cache, ~100-300 ms before the tap completes. Everything else fetched ahead is prefetch.js's job.
(() => {
  const V=()=>window.AfterhoursVault,byId=id=>{try{return typeof trackBy==='function'?trackBy(id):null}catch{return null}};
  function now(t,parts=1){if(!t?.vault?.parts?.length||!V()?.warm)return;if(V().isCached?.(t.vault,0)&&parts<2)return;V().warm(t.vault,parts).catch(()=>{})}
  let down=null;const intent=e=>{const el=e.target.closest?.('[data-id]');if(el)now(byId(el.dataset.id))};
  // Touch: wait a moment, so scrolling through a list does not start a download for every row you touch.
  addEventListener('pointerdown',e=>{clearTimeout(down);if(e.pointerType==='mouse')intent(e);else down=setTimeout(()=>intent(e),60)},{capture:true,passive:true});
  addEventListener('pointercancel',()=>clearTimeout(down),true);addEventListener('scroll',()=>clearTimeout(down),true);
  let hover=0;addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;clearTimeout(hover);hover=setTimeout(()=>intent(e),140)},{capture:true,passive:true});
  window.AfterhoursInstant=Object.freeze({warm:now});
})();
