// A short path from the library to the existing player. No separate playback state.
window.mountQuickPlay = function(player) {
  const {audio}=player;
  const changed=()=>window.dispatchEvent(new Event('quickqueuechange'));
  let snapshot=[];
  function checkQueue(){
    const ids=player.ids();
    if(ids.length===snapshot.length&&ids.every((id,i)=>id===snapshot[i]))return;
    snapshot=ids.slice();
    changed();
  }
  const observer=new MutationObserver(checkQueue);
  const queuePanel=document.getElementById('queuePanel');
  if(queuePanel)observer.observe(queuePanel,{childList:true});
  checkQueue();
  const dialog=document.createElement('dialog');
  dialog.id='quickPlay';
  dialog.setAttribute('aria-labelledby','qpTitle');
  dialog.innerHTML=`<style>
  #rs .rs-head #quickLaunch{width:auto;padding:0 12px;color:#ffb292;border-radius:18px}
  @container(max-width:365px){#rs .rs-head #quickLaunch{padding:0 6px;font-size:12px}#rs .rs-head #airHome{padding:0 3px;font-size:12px}#rs .rs-head h2{font-size:17px}}
  @container(max-width:310px){#rs .rs-head{gap:2px}#rs .rs-head h2{font-size:16px}}
  #quickPlay{width:min(550px,100%);height:min(700px,85dvh);max-width:100%;max-height:100dvh;
    box-sizing:border-box;border:1px solid #ffffff1c;border-radius:25px;padding:0;overflow:hidden;
    margin:auto;background:linear-gradient(155deg,#292024,#131316 29%);color:#fafafa;
    font:500 15px/1.4 system-ui;box-shadow:0 24px 80px #0006}
  #quickPlay[open]{display:flex;flex-direction:column}
  #quickPlay::backdrop{background:#000a;backdrop-filter:blur(8px)}
  #quickPlay *{box-sizing:border-box}
  #quickPlay [hidden]{display:none!important}
  #quickPlay button{font:620 13px system-ui;color:#fafafa;min-height:44px;min-width:44px;
    border:0;border-radius:14px;background:#ffffff0e;padding:8px 12px;touch-action:manipulation;
    cursor:pointer;transition:background .14s}
  #quickPlay button:disabled{opacity:.42;cursor:default}
  #quickPlay button:not(:disabled):active{background:#ffffff29}
  #quickPlay :focus-visible{outline:2px solid #ffa787;outline-offset:-2px}
  #quickPlay .qp-top{display:flex;align-items:center;justify-content:space-between;padding:12px 16px 8px}
  #quickPlay #qpTitle{font:750 24px/1.1 system-ui;letter-spacing:-.9px;margin:0}
  #quickPlay #qpDone{color:#ffb397;background:none;padding-inline:8px;font-size:15px}
  #quickPlay .qp-tabs{display:grid;grid-template-columns:1fr 1.25fr 1.15fr;border-radius:16px;padding:3px;
    gap:3px;margin:0 14px;background:#070709;flex:none}
  #quickPlay .qp-tabs button{padding:4px;background:none;font-size:14px}
  #quickPlay button[aria-pressed=true],#quickPlay .qp-primary{color:#28150f;background:#ffab87}
  #quickPlay .qp-body{flex:1;min-height:0;overflow:auto;padding:14px 16px calc(22px + env(safe-area-inset-bottom));
    overscroll-behavior-y:contain;scrollbar-width:thin}
  #quickPlay input{margin:0;width:100%;min-width:0;height:48px;font:16px system-ui;background:#ffffff0d;
    color:white;outline-offset:-2px;border-radius:15px;padding:0 14px;border:1px solid #ffffff18}
  #quickPlay .qp-row{display:flex;gap:6px;align-items:center;border-top:1px solid #ffffff10;padding:7px 0}
  #quickPlay .qp-info{flex:1;min-width:0;text-align:left}
  #quickPlay .qp-info :is(b,small){display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
  #quickPlay .qp-info b{font-size:15px}
  #quickPlay .qp-info small{font:450 13px system-ui;color:#bab7c0;margin-top:3px}
  #quickPlay .qp-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;align-items:center}
  #quickPlay .qp-note{color:#bdbac2;font:450 13px/1.5 system-ui;margin:12px 0}
  #quickPlay .qp-feedback:not(:empty){white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none;padding:10px 18px;background:#352722;color:#ffc5ad;overflow-wrap:anywhere}
  @media(max-width:720px){
    #quickPlay{height:90dvh;margin:auto auto 0;border-radius:24px 24px 0 0}
    #quickPlay .qp-body{padding-inline:12px}
    #quickPlay .qp-chips button{padding-inline:10px}
  }
  #quickPlay[open]{position:fixed;top:var(--qp-top,0px);bottom:var(--qp-bottom,0px);
    max-height:var(--qp-height,100dvh);padding-inline:env(safe-area-inset-left) env(safe-area-inset-right)}
  #quickPlay .qp-body{overflow-wrap:anywhere}
  #quickPlay .qp-body>input[type=search]{position:sticky;top:0;z-index:1;background:#292629;box-shadow:0 -12px 0 #211c20}
  #quickPlay .qp-row{scroll-margin-top:54px}
  #quickPlay .qp-row:has(:focus-visible){background:#ffffff09}
  #quickPlay .qp-note{overflow-wrap:anywhere}
  @media(max-width:365px){
    #quickPlay .qp-tabs{margin:0 8px}
    #quickPlay .qp-tabs button{font-size:13px;padding-inline:1px}
    #quickPlay .qp-chips button{padding-inline:7px}
  }
  @media(min-width:800px) and (hover:hover){
    #quickPlay{width:min(660px,90vw);height:min(810px,85dvh)}
    #quickPlay .qp-row:hover{background:#ffffff09}
    #quickPlay button:enabled:not([aria-pressed=true]):hover{background:#ffffff1f}
  }
  #quickPlay[data-short]{height:100dvh;border-radius:14px;padding-top:env(safe-area-inset-top)}
  #quickPlay[data-short][open]{display:grid;grid-template-columns:minmax(0,1fr) auto;
    grid-template-rows:auto auto minmax(0,1fr)}
  #quickPlay[data-short] .qp-top{grid-area:1/2;padding:0}
  #quickPlay[data-short] #qpTitle{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
  #quickPlay[data-short] .qp-tabs{grid-area:1/1;padding:0;margin:0 0 0 4px;gap:1px}
  #quickPlay[data-short] .qp-tabs button{font-size:12px;padding:0}
  #quickPlay[data-short] .qp-feedback{grid-area:2/1/3/-1;font-size:13px;padding-block:2px}
  #quickPlay[data-short] .qp-body{grid-area:3/1/4/-1;padding:6px 10px calc(10px + env(safe-area-inset-bottom))}
  #quickPlay[data-short] .qp-body>input[type=search]{height:44px}
  #quickPlay[data-short] :is(.qp-note,.qp-chips){margin-block:4px}
  @media(prefers-reduced-motion:no-preference){
    #quickPlay[open]{animation:qpIn .2s ease-out}
    @keyframes qpIn{from{opacity:.2;transform:translateY(24px)}}
  }
  </style><div class="qp-top"><h2 id="qpTitle">Quick Play</h2><button id="qpDone">Done</button></div>
  <div class="qp-tabs" role="group" aria-label="Quick Play sections">
  <button data-qp="find">Find</button><button data-qp="queue">Up next</button><button data-qp="moments">Moments</button></div>
  <div class="qp-feedback" role="status"></div><div class="qp-body"></div>`;
  document.body.append(dialog);
  const body=dialog.querySelector('.qp-body'),note=dialog.querySelector('.qp-feedback');
  const buttons=[...dialog.querySelectorAll('[data-qp]')];
  let dispose,timeout,cancelSeek;
  function feedback(message){
    if(!dialog.open)return player.toast(message);
    clearTimeout(timeout);
    note.textContent=message;
    timeout=setTimeout(()=>note.textContent='',2500);
  }
  function play(t,offset){
    if(!player.valid(t))return feedback('This song is unavailable.');
    cancelSeek?.();
    const same=player.current()?.id===t.id;
    const seek=Number.isFinite(offset)&&offset>=0;
    if(seek){
      const clear=()=>{
        audio.removeEventListener('loadedmetadata',place);
        window.removeEventListener('afterhours:loadfail',clear);
        clearTimeout(expiry);
        cancelSeek=null;
      };
      const place=()=>{
        if(!player.current()||window.AfterhoursBackground?.state?.().silent)return;
        clear();
        if(player.current().id!==t.id)return;
        const end=Number.isFinite(audio.duration)?Math.max(0,audio.duration-.1):offset;
        try{if(!window.AfterhoursPlayer.seek(Math.min(offset,end),{only:t.id})) player.toast('Could not seek in this recording.')}catch{player.toast('Could not seek in this recording.')}
      };
      const expiry=setTimeout(clear,30000);
      cancelSeek=clear;
      if(same&&audio.readyState>=1)place();
      else {
        audio.addEventListener('loadedmetadata',place);
        window.addEventListener('afterhours:loadfail',clear);
      }
    }
    dialog.close();
    if(same){if(audio.paused)window.AfterhoursPlayer.resume()}
    else player.start(t);
  }
  const api={...player,play,tab,toast:feedback,
    queue:()=>player.ids().map(id=>{
      const t=player.lookup(id);
      return player.valid(t)?t:{id,title:t?.title||'Unavailable',artist:t?.artist,unavailable:true};
    }),
    replace(expected,next){
      const live=player.ids();
      if(expected.length!==live.length||!expected.every((id,i)=>live[i]===id))return false;
      player.commit(next);
      checkQueue();
      return true;
    },
    add(t,first){
    if(!player.valid(t))return feedback('This song is unavailable.');
    const ids=player.ids().slice();
    if(first)ids.unshift(t.id);else ids.push(t.id);
    player.commit(ids);
    checkQueue();
    feedback((first?'Playing next · ':'Queued · ')+t.title);
  }};
  function count(){
    const n=player.ids().length;
    buttons[1].textContent=n?'Up next · '+(n>99?'99+':n):'Up next';
  }
  function tab(id){
    dispose?.();
    body.replaceChildren();body.scrollTop=0;note.textContent='';
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.qp===id)));
    count();
    dispose=({find:window.quickFind,queue:window.quickQueue,moments:window.quickMoments})[id](body,api);
  }
  // iOS resizes the visual viewport independently when the keyboard slides in.
  const viewport=window.visualViewport;
  let fitFrame;
  function fit(){
    fitFrame=0;
    const scaled=viewport && viewport.scale!==1;
    const height=viewport&&!scaled?viewport.height:innerHeight;
    const top=viewport&&!scaled?viewport.offsetTop:0;
    dialog.style.setProperty('--qp-height',height+'px');
    dialog.style.setProperty('--qp-top',top+'px');
    dialog.style.setProperty('--qp-bottom',Math.max(0,innerHeight-height-top)+'px');
    dialog.toggleAttribute('data-short',height<500);
    const input=document.activeElement;
    if(body.contains(input)&&input.matches('input')){
      const field=input.getBoundingClientRect(),box=body.getBoundingClientRect();
      if(field.bottom>box.bottom)body.scrollTop+=field.bottom-box.bottom;
      if(field.top<box.top)body.scrollTop-=box.top-field.top;
    }
  }
  function scheduleFit(){if(!fitFrame)fitFrame=requestAnimationFrame(fit)}
  function show(id='find'){
    if(!dialog.open){
      fit();
      dialog.showModal();
      window.addEventListener('resize',scheduleFit);
      viewport?.addEventListener('resize',scheduleFit);
      viewport?.addEventListener('scroll',scheduleFit);
    }
    tab(id);
  }
  buttons.forEach(b=>b.onclick=()=>tab(b.dataset.qp));
  dialog.querySelector('#qpDone').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    window.removeEventListener('resize',scheduleFit);
    viewport?.removeEventListener('resize',scheduleFit);
    viewport?.removeEventListener('scroll',scheduleFit);
    cancelAnimationFrame(fitFrame);fitFrame=0;
    dispose?.();dispose=null;body.replaceChildren();clearTimeout(timeout);
  });
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)dialog.close();
  };
  window.addEventListener('quickqueuechange',()=>{if(dialog.open)count()});
  window.addEventListener('keydown',e=>{
    if(e.altKey&&e.code==='KeyP'&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.repeat&&!document.querySelector('dialog[open]')){
      e.preventDefault();show();
    }
  });
  window.openQuickPlay=show;
  const entry=document.createElement('button');
  entry.type='button';
  entry.id='quickLaunch';
  entry.textContent='Quick Play';
  entry.title='Find, queue and save moments (Alt + P)';
  entry.onclick=()=>show();
  document.querySelector('#rs .rs-head')?.insertBefore(entry,document.getElementById('airHome'));
};
