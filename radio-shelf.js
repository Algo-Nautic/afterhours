// The station list and playback policy belong to Daily Radio. This view owns only the shelf.
window.afterhoursShelf = function ({modes,initial,choose,open,toast}) {
  const home = document.querySelector('#home .hero');
  if (!home) return () => {};
  const $ = id => document.getElementById(id);
  const colors = [
    ['#6d40b7','#fca99f','#201238'],
    ['#17605b','#d3ef9d','#062623'],
    ['#134889','#85f7fc','#051632'],
    ['#a62239','#ffb95e','#350a23'],
    ['#341463','#c5adff','#0c0b2a']
  ];
  const captions=['Your rotation','Quiet chapters','Steady focus','High energy','Wind down'];
  const chevron='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 5 7 7-7 7"/></svg>';
  const play='<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="fill:currentColor;stroke:none"><path d="M6 4Q6 2 8 3L21 11Q23 12 21 13L8 21Q6 22 6 20Z"/></svg>';
  function artwork(i){
    const [sky,light,dark]=colors[i];
    const repeat=(n,fn)=>Array.from({length:n},(_,j)=>fn(j)).join('');
    const sun='<circle cx="124" cy="43" r="28" fill="'+light+'"/>';
    const layers=[
      repeat(22,j=>`<ellipse cx="126" cy="48" rx="${8+j*3}" ry="${19+j*2}" transform="rotate(${j*6} 126 48)" stroke="${light}" opacity=".72" fill="none"/>`),
      sun+repeat(6,j=>`<path d="M0 ${45+j*8} Q70 ${j*19} 132 ${68+j*8} T260 ${42+j*13} V150H0Z" fill="${dark}" opacity=".44"/>`),
      repeat(19,j=>`<path d="M0 ${18+j*6} C110 ${168-j*5} 110 ${-45+j*6} 240 ${16+j*6}" stroke="${light}" stroke-width="1.3" opacity=".78" fill="none"/>`),
      sun+repeat(15,j=>`<path d="M${-10+j*16} 140 l95 -140 h${3+j%5} l-95 140Z" fill="${dark}" opacity=".65"/>`),
      repeat(50,j=>`<circle cx="${(j*71+19)%229}" cy="${(j*j*13+5*j+7)%97}" r="${.4+j%3*.37}" fill="white"/>`)+
        '<path d="M135 12a32 32 0 1 0 16 47a30 30 0 0 1-16-47" fill="#ede2ff"/>'+
        repeat(18,j=>`<path d="M${98+j%4*4} ${82+j*2}h${45-j*2}" stroke="${light}" opacity=".5"/>`)
    ];
    return `<svg class="rs-art" aria-hidden="true" viewBox="0 0 230 130" preserveAspectRatio="xMidYMid slice">${layers[i]}</svg>`;
  }
  const style=document.createElement('style');
  style.textContent=`
  #rs{container-type:inline-size;margin:20px 0;min-width:0;color:#fafafa}
  #rs .rs-head,#rs .rs-pins,#rsEdit .rs-actions{display:flex;align-items:center;gap:6px}
  #rs .rs-head{margin:0 0 10px!important;height:36px;padding:0!important}
  #rs .rs-head h2{font:750 20px/1.2 system-ui;letter-spacing:-.8px;margin:0 auto 0 0!important;padding:0!important}
  #rs button,#rsEdit button{border:0;margin:0;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;font:600 13px system-ui;color:inherit;min-width:0;min-height:0;box-sizing:border-box}
  #rs .rs-head button{width:36px;height:36px;background:#ffffff0e;border-radius:50%}
  #rs .rs-head button:disabled{opacity:.28;cursor:default}
  #rs .rs-head #airHome{background:none;width:auto;color:#ffac8f;padding:0 8px}
  #rs .rs-flow{display:flex;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;gap:10px;scrollbar-width:none}
  #rs .rs-flow::-webkit-scrollbar{display:none}
  #rs .rs-item{position:relative;isolation:isolate;overflow:hidden;flex:0 0 calc((100% - 40px)/5);height:128px;border-radius:18px;background:radial-gradient(ellipse at 73% 12%,var(--sky),var(--dark));scroll-snap-align:start}
  @container(max-width:940px){#rs .rs-item{flex-basis:calc((100% - 20px)/3.22)}}
  @container(max-width:640px){#rs .rs-item{flex-basis:clamp(179px,58%,225px)}}
  #rs .rs-art{position:absolute;inset:0;width:100%;height:100%;z-index:-2;transition:transform .5s}
  #rs .rs-item:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(175deg,#0001 10%,transparent 30%,var(--dark) 95%);box-shadow:inset 0 0 0 1px #ffffff23;border-radius:inherit}
  #rs .rs-item .rs-view{width:100%;height:100%;background:none;align-items:flex-start;justify-content:flex-end;flex-direction:column;padding:14px;text-align:left;white-space:normal;gap:4px}
  #rs .rs-view b{font:740 19px/1.05 system-ui;color:white;letter-spacing:-.75px}
  #rs .rs-view span{font:500 12px/1.3 system-ui;color:#fffD}
  #rs .rs-view small{position:absolute;top:13px;left:14px;font:700 11px monospace;letter-spacing:1.5px;color:white;text-shadow:0 1px 5px #000}
  #rs .rs-item .rs-play{position:absolute;right:10px;top:10px;border-radius:50%;background:white;color:#111;width:44px;height:44px;box-shadow:0 3px 15px #0003}
  #rs button:focus-visible,#rsEdit button:focus-visible{outline:3px solid #ffb799;outline-offset:-3px}
  #rs .rs-pins{margin-top:10px;flex-wrap:wrap}
  #rs .rs-pins button,#rsEdit button{background:#ffffff0d;border-radius:14px;border:1px solid #ffffff18;min-height:42px;padding:0 12px;font-size:12px}
  #rs .rs-pins button{flex:1 1 0;padding:0 4px;white-space:normal;line-height:1.15}
  #rs .rs-pins button[data-pin]{background:linear-gradient(125deg,#ffffff10,#ffffff07)}
  @container(max-width:410px){#rs .rs-pins button{font-size:11px;padding:0 2px}#rs .rs-pins:has(button:nth-child(5)) button[data-pin]{flex:1 0 36%}}
  @container(max-width:330px){#rs .rs-pins button[data-pin]{flex:1 0 36%}}
  #rs .rs-pins #rsEditBtn{margin-left:auto;flex:0 0 42px;padding:0;color:#ffb395}
  #rsEdit{background:#171619;color:#fff;width:min(410px,94vw);max-height:88dvh;padding:22px;border:1px solid #ffffff18;border-radius:24px;box-sizing:border-box;margin:auto;overflow:auto}
  #rsEdit::backdrop{background:#000b}
  #rsEdit h2{margin:0;font:750 24px system-ui;letter-spacing:-.8px}
  #rsEdit p{font:14px/1.45 system-ui;color:#c7c2cc}
  #rsEdit .rs-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:18px 0}
  #rsEdit button[aria-pressed=true],#rsEdit .rs-done{background:#ffc0a3;color:#220d08}
  #rsEdit .rs-done{margin-left:auto}
  @media(hover:hover) and (prefers-reduced-motion:no-preference){#rs .rs-item:hover .rs-art{transform:scale(1.09)}#rs button:hover{filter:brightness(1.2)}}
  `;
  document.head.append(style);
  const root=document.createElement('section');
  root.id='rs';
  root.setAttribute('aria-label','Daily Radio');
  const order=[initial,...modes.map((_,i)=>i).filter(i=>i!==initial)];
  root.innerHTML=`<div class="rs-head"><h2>Daily Radio</h2><button id="airHome">Tune</button>
    <button id="rsBack" aria-label="Previous stations" style="transform:rotate(180deg)">${chevron}</button><button id="rsNext" aria-label="Next stations">${chevron}</button></div>
    <div class="rs-flow">${order.map(i=>`<div class="rs-item" style="--sky:${colors[i][0]};--dark:${colors[i][2]}">
    ${artwork(i)}<button class="rs-view" data-view-station="${i}" aria-label="Preview ${modes[i][0]}"><small>0${i+1}</small><b>${modes[i][0]}</b><span>${captions[i]}</span></button>
    <button class="rs-play" data-play-station="${i}" aria-label="Play ${modes[i][0]}">${play}</button></div>`).join('')}</div>
    <div class="rs-pins"></div>`;
  home.after(root);
  const flow=root.querySelector('.rs-flow');
  const sync=()=>{
    const max=flow.scrollWidth-flow.clientWidth;
    $('rsBack').disabled=flow.scrollLeft<1;
    $('rsNext').disabled=flow.scrollLeft>=max-1;
    for(const id of ['rsBack','rsNext'])$(id).style.display=max<2?'none':'flex';
  };
  const move=dir=>flow.scrollBy({left:dir*(flow.firstElementChild.offsetWidth+10),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  $('rsNext').onclick=()=>move(1);
  $('rsBack').onclick=()=>move(-1);
  flow.addEventListener('scroll',sync,{passive:true});
  if(window.ResizeObserver)new ResizeObserver(sync).observe(flow);
  sync();
  $('airHome').onclick=()=>open('Radio');
  flow.querySelectorAll('[data-view-station]').forEach(b=>b.onclick=()=>choose(+b.dataset.viewStation,false));
  flow.querySelectorAll('[data-play-station]').forEach(b=>b.onclick=()=>{
    if(b.disabled)return;
    b.disabled=true;setTimeout(()=>{b.disabled=false},700);
    choose(+b.dataset.playStation,true);
  });
  const names={Deck:'Headphones',Journal:'Time Machine',Arc:'Energy Arc',DNA:'Music DNA',Pulse:'Pulse',Eras:'Eras',Replay:'Replay',Map:'Music map',DJ:'Infinite DJ',Worlds:'Worlds',Studio:'Studio',Sessions:'Sessions',Connect:'Duet'};
  const defaults=['Deck','Journal','Arc'],key='ah:home-pins:1';
  let pins=defaults.slice();
  try{
    const ids=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(ids))pins=[...new Set(ids.filter(id=>typeof id==='string'&&Object.hasOwn(names,id)))].slice(0,4);
  }catch{}
  const edit=document.createElement('dialog');
  edit.id='rsEdit';
  edit.setAttribute('aria-labelledby','rsHeading');
  edit.innerHTML=`<h2 id="rsHeading">Your shortcuts</h2><p>Pick up to four in the order you want them on Home.</p><div class="rs-options"></div><p role="status"></p><div class="rs-actions"><button id="rsReset">Reset</button><button id="rsCancel">Cancel</button><button class="rs-done">Save</button></div>`;
  document.body.append(edit);
  let draft=[];
  const paint=()=>{
    const row=root.querySelector('.rs-pins');
    row.innerHTML=pins.map(id=>`<button data-pin="${id}">${names[id]}</button>`).join('')+`<button id="rsEditBtn" aria-label="Edit home shortcuts" title="Edit shortcuts"><svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path d="M3 7h6m4 0h8M3 17h9m4 0h5"/><circle cx="11" cy="7" r="2.5"/><circle cx="14" cy="17" r="2.5"/></svg></button>`;
    row.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.pin;
      if(id==='Deck')$('hpOpen')?.click();else open(id);
    });
    $('rsEditBtn').onclick=()=>{draft=pins.slice();options();edit.showModal()};
  };
  const options=()=>{
    for(const b of edit.querySelectorAll('[data-option]')){
      const id=b.dataset.option,index=draft.indexOf(id);
      b.textContent=(index<0?'':(index+1)+' · ')+names[id];
      b.setAttribute('aria-pressed',String(index>=0));
    }
    edit.querySelector('[role=status]').textContent=draft.length+' / 4 pinned';
  };
  for(const id of Object.keys(names)){
    const b=document.createElement('button');
    b.dataset.option=id;
    b.onclick=()=>{
      if(draft.includes(id))draft=draft.filter(x=>x!==id);
      else if(draft.length<4)draft.push(id);
      else {edit.querySelector('[role=status]').textContent='Remove a shortcut to add another.';return}
      options();
    };
    edit.querySelector('.rs-options').append(b);
  }
  $('rsReset').onclick=()=>{draft=defaults.slice();options()};
  $('rsCancel').onclick=()=>edit.close();
  edit.querySelector('.rs-done').onclick=()=>{
    pins=draft.slice();
    try{localStorage.setItem(key,JSON.stringify(pins))}catch{toast('Shortcuts saved for this visit only')};
    edit.close();paint();$('rsEditBtn').focus({preventScroll:true});
  };
  paint();
  return index=>{
    const b=flow.querySelector('[data-view-station="'+index+'"]');
    $('airHome').setAttribute('aria-label','Tune '+modes[index][0]);
    flow.querySelectorAll('.rs-view').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  };
};
