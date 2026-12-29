// Keep the original entry points and handlers, including tools added after startup.
(() => {
  function mount(){
    const $=id=>document.getElementById(id);
    const brand=document.querySelector('.mobile-brand');
    const host=brand || document.querySelector('#main > header');
    if(!host || $('ahTools'))return;
    const style=document.createElement('style');
    style.textContent=`
      #ahTools,#ahDNA{display:none}
      @media(max-width:720px){
        html.ah-compact .top .ah-chips,html.ah-compact #home .dna-launch,
        html.ah-compact #main>header :is(#enterRoom,#importBtn){display:none!important}
        html.ah-compact .mobile-brand{align-items:center!important;gap:4px}
        html.ah-compact .mobile-brand>div{margin-right:auto;font-size:clamp(18px,5.6vw,24px)}
        html.ah-compact #main>header{gap:6px}
        html.ah-compact #main>header .search input{font-size:16px;min-width:0}
        html.ah-compact :is(#ahTools,#ahDNA,#dnaMobile){
          flex:none;display:inline-flex;align-items:center;justify-content:center;
          width:auto;min-width:44px;min-height:44px;font:700 13px system-ui;
          border-radius:16px;color:#ffad8a;padding:0 6px;background:none;border:0}
        html.ah-compact #ahTools{color:white}
        html.ah-compact #ahTools svg{width:22px;height:22px;stroke:none;fill:currentColor}
        html.ah-compact #ahTools:active{background:#ffffff18}
        html.ah-compact #main>header button{touch-action:manipulation}
        html.ah-compact #main>header{top:env(safe-area-inset-top,0px)}
        html.ah-compact #main>header #menu{width:38px;min-height:44px}
        #plus .plusFoot{gap:6px;padding-top:10px;padding-bottom:calc(10px + env(safe-area-inset-bottom,0px))}
        #plus .plusFoot button{flex:none;min-width:44px;height:44px;padding:0 10px}
        #plus .plusFoot #plusPlay{min-width:68px}
        #plus .plusFoot #plusPrev,#plus .plusFoot #plusNext,#plus .plusTop #plusClose{font-size:21px}
        html.ah-compact .main>.top input.search{font-size:16px!important}
      }
      #ahToolSheet{margin:auto auto 0;padding:12px 18px calc(18px + env(safe-area-inset-bottom,0px));
        box-sizing:border-box;width:min(100%,520px);max-width:100%;max-height:82dvh;overflow-y:auto;
        overscroll-behavior:contain;background:#161618;color:white;border:1px solid #ffffff18;border-radius:24px 24px 0 0}
      #ahToolSheet::backdrop{background:#000a}
      #ahToolSheet .tools-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
      #ahToolSheet h2{font:720 22px/1.2 system-ui;letter-spacing:-.6px;margin:0}
      #ahToolSheet button{font:560 15px/1.25 system-ui;display:flex;justify-content:space-between;align-items:center;
        padding:10px 14px;min-height:48px;border:0;border-bottom:1px solid #ffffff0c;
        text-align:left;white-space:normal;background:#ffffff09;color:inherit;width:100%;border-radius:0}
      #ahToolSheet button:active{background:#ffffff16}
      #ahToolSheet .tools-top button{color:#ffad8a;background:transparent;border:none;width:auto}
      #ahToolSheet .tools-list{border-radius:16px;overflow:hidden;margin:8px 0}
      #ahToolSheet .tools-list:empty{display:none}
      #ahToolSheet .tools-list button::after{content:'›';font-size:20px;color:#ffffff70}
      @media(prefers-reduced-motion:no-preference){#ahToolSheet[open]{animation:toolShow .18s ease-out}
        @keyframes toolShow{from{transform:translateY(26px);opacity:.5}}}
    `;
    document.head.append(style);
    const phone=matchMedia('(max-width:720px)');
    const search=$('search');
    if(search){
      const desktop=search.placeholder;
      const update=()=>{search.placeholder=phone.matches?'Search':desktop};
      phone.addEventListener('change',update);
      update();
    }
    for(const id of ['plusPrev','plusNext'])$(id)?.setAttribute('aria-label',id==='plusPrev'?'Previous track':'Next track');
    const sheet=document.createElement('dialog');
    sheet.id='ahToolSheet';
    sheet.setAttribute('aria-labelledby','ahToolTitle');
    sheet.innerHTML='<div class="tools-top"><h2 id="ahToolTitle">Quick actions</h2><button type="button">Done</button></div><div class="tools-list"></div><div class="tools-list"></div>';
    const [main,extras]=sheet.querySelectorAll('.tools-list');
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.id='ahTools';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-label','Quick actions');
    trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="4" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="20" cy="12" r="2"/></svg>';
    // The redesign (room.css) has no brand row on a phone: both buttons sit in the search bar, before the profile.
    const bar=document.querySelector('.rm .main > .top');
    const put=b=>bar?bar.insertBefore(b,[...bar.children].find(c=>c.id==='profile')||null):host.append(b);
    if(brand||bar){
      const dna=document.createElement('button');
      dna.id='ahDNA';dna.textContent='DNA';dna.setAttribute('aria-label','Music DNA');
      dna.onclick=()=>$('dna')?.click();
      put(dna);
    }
    put(trigger);
    document.body.append(sheet);
    const close=()=>sheet.close();
    sheet.querySelector('button').onclick=close;
    sheet.onclick=e=>{
      if(e.target!==sheet)return;
      const r=sheet.getBoundingClientRect();
      if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)close();
    };
    trigger.onclick=()=>{
      main.replaceChildren();extras.replaceChildren();
      const seen=new Set();
      function add(list,el,label){
        if(!el||seen.has(el)||!label)return;
        seen.add(el);
        const b=document.createElement('button');
        b.type='button';b.textContent=label;b.setAttribute('aria-label',label);b.disabled=el.disabled;
        b.onclick=()=>{close();el.click()};
        list.append(b);
      }
      for(const [id,name] of [['quickLaunch','Quick Play'],['hpOpen','Headphone Deck'],['enterRoom','Listening room'],['labLaunch','Mix lab'],['makeMix','Mix lab'],['goRadio','Daily Radio'],['goWorlds','Visual worlds'],['importBtn','Add music']])
        add(main,$(id),name);
      add(main,document.querySelector('.o-shelf[aria-label="Podcasts"] [data-see]'),'Podcasts');
      for(const b of document.querySelectorAll('.top .ah-chips > button'))
        add(extras,b,b.getAttribute('aria-label')||b.title||b.textContent.trim());
      add(extras,$('showFeatures'),'Features');
      add(extras,$('profile'),'Settings');
      sheet.showModal();
    };
    matchMedia('(max-width:720px)').addEventListener('change',e=>{if(!e.matches)close()});
    document.documentElement.classList.add('ah-compact');
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
