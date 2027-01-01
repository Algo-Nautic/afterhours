'use strict';
// Afterhours Hub: shared launcher for intelligence + immersive modules.
// Modules call AfterhoursHub.register({id,label,icon,hint,open,order}) and get
// a sidebar entry (desktop) plus a slot in the floating ✦ orb menu (mobile + desktop).
(() => {
 const items=[];let built=false,menuOpen=false;
 const el=(tag,cls,html)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(html!=null)n.innerHTML=html;return n};
 const css=`
 .hub-label{color:var(--muted);font-size:11px;letter-spacing:1.8px;text-transform:uppercase;font-weight:700;margin:26px 0 10px 9px;display:flex;align-items:center;gap:8px}
 .hub-label b{font:700 9px 'Space Grotesk',sans-serif;letter-spacing:1px;padding:2px 6px;border-radius:99px;background:linear-gradient(90deg,var(--accent),#7af0ff,#d68cff);color:#111}
 .hub-nav i{background:linear-gradient(135deg,var(--accent),#7af0ff 60%,#d68cff);-webkit-background-clip:text;background-clip:text;color:transparent;font-style:normal}
 .hub-orb{position:fixed;right:22px;bottom:128px;z-index:60;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;font-size:24px;color:#0d0d10;
  background:conic-gradient(from var(--hub-a,0deg),var(--accent),#7af0ff,#d68cff,#ffb36b,var(--accent));box-shadow:0 0 0 1px #fff2,0 10px 40px -6px color-mix(in srgb,var(--accent) 70%,transparent);
  animation:hubSpin 9s linear infinite;transition:transform .35s cubic-bezier(.2,1.4,.4,1)}
 .hub-orb:hover{color:#0d0d10;transform:scale(1.08)}
 .hub-orb.open{transform:rotate(45deg) scale(1.05)}
 @property --hub-a{syntax:'<angle>';inherits:false;initial-value:0deg}
 @keyframes hubSpin{to{--hub-a:360deg}}
 .hub-menu{position:fixed;right:22px;bottom:198px;z-index:60;display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:none}
 .hub-menu button{pointer-events:none;opacity:0;transform:translateY(16px) scale(.9);transition:opacity .25s,transform .35s cubic-bezier(.2,1.4,.4,1);
  display:flex;align-items:center;gap:10px;padding:10px 16px 10px 12px;border-radius:99px;background:#17171ccc;backdrop-filter:blur(18px) saturate(1.6);-webkit-backdrop-filter:blur(18px) saturate(1.6);border:1px solid #ffffff1c;font-weight:600;white-space:nowrap}
 .hub-menu button i{font-style:normal;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#ffffff12}
 .hub-menu button small{color:var(--muted);font-weight:500;margin-left:4px}
 .hub-menu.open button{pointer-events:auto;opacity:1;transform:none}
 ${[0,1,2,3,4,5,6,7].map(i=>`.hub-menu.open button:nth-last-child(${i+1}){transition-delay:${i*40}ms}`).join('')}
 @media (max-width:820px){.hub-orb{bottom:calc(150px + env(safe-area-inset-bottom));right:16px;width:52px;height:52px}.hub-menu{right:16px;bottom:calc(212px + env(safe-area-inset-bottom))}}
 `;
 function build(){
  if(built)return;built=true;
  document.head.appendChild(el('style',null,css));
  const studioBtn=document.querySelector('.sidebar [data-view="studio"]');
  const label=el('div','hub-label','Intelligence <b>NEW</b>');
  const box=el('div','hub-sidebar');
  if(studioBtn){studioBtn.after(label);label.after(box)}
  const orb=el('button','hub-orb','✦');orb.type='button';orb.setAttribute('aria-label','Open Afterhours intelligence menu');orb.setAttribute('aria-expanded','false');
  const menu=el('div','hub-menu');menu.setAttribute('role','menu');
  document.body.append(menu,orb);
  orb.onclick=()=>toggle();
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuOpen)toggle(false)});
  document.addEventListener('click',e=>{if(menuOpen&&!e.target.closest('.hub-menu,.hub-orb'))toggle(false)});
  paint();
 }
 function toggle(v=!menuOpen){menuOpen=v;document.querySelector('.hub-menu')?.classList.toggle('open',v);const o=document.querySelector('.hub-orb');o?.classList.toggle('open',v);o?.setAttribute('aria-expanded',String(v))}
 function paint(){
  if(!built)return;items.sort((a,b)=>(a.order??50)-(b.order??50));
  const box=document.querySelector('.hub-sidebar'),menu=document.querySelector('.hub-menu');
  if(box)box.replaceChildren(...shown().map(it=>{const b=el('button','nav hub-nav',`<i>${it.icon}</i><span></span>`);b.querySelector('span').textContent=it.label;b.title=it.hint||it.label;b.onclick=()=>it.open();return b}));
  if(menu)menu.replaceChildren(...shown().map(it=>{const b=el('button',null,`<i>${it.icon}</i><span></span><small></small>`);b.type='button';b.setAttribute('role','menuitem');b.querySelector('span').textContent=it.label;b.querySelector('small').textContent=it.hint||'';b.onclick=()=>{toggle(false);it.open()};return b}));
 }
 // An item may say when it is there: {on:()=>boolean}. After a change, refresh().
 const shown=()=>items.filter(it=>!it.on||it.on());
 function register(it){if(!it?.id||items.some(x=>x.id===it.id))return;items.push(it);paint()}
 // Shared overlay helpers so every immersive surface behaves the same.
 const overlays=[];
 function pushOverlay(node,onClose){overlays.push({node,onClose});document.documentElement.classList.add('hub-overlay-open')}
 function popOverlay(node){const i=overlays.findIndex(o=>o.node===node);if(i>=0){const [o]=overlays.splice(i,1);o.onClose?.()}if(!overlays.length)document.documentElement.classList.remove('hub-overlay-open')}
 window.AfterhoursHub={register,toggle,pushOverlay,popOverlay,refresh:paint,items:()=>shown().map(({id,label,icon,hint,open})=>({id,label,icon,hint,open}))};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
