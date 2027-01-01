// Songs by a line of their words. NetEase's public search reads whole lyrics, in Latin letters and in Indian scripts;
// LRCLIB only searches titles. Only the typed words are sent, from here, and nothing about you or your library.
const API='https://music.163.com/api/cloudsearch/pc',JUNK=/\b(karaoke|tribute|originally performed|made popular by|in the style of|8[\s-]?bit|nightcore|sped[\s-]?up|slowed|backing track|instrumental)\b/i;
const words=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
const flat=s=>words(s).join(' '),base=s=>flat(String(s).replace(/\s*[([][^)\]]*[)\]]/g,'').replace(/\s[-–]\s.*$/,''))||flat(s);
const plain=s=>String(s??'').replace(/<\/?b>/g,'').replace(/\s+/g,' ').trim();
// How many of the typed words the lyrics hold, and the line that holds most of them, with the next one when it adds more.
export function bestLine(text,lines){
 const want=new Set(words(text)),L=(Array.isArray(lines)?lines:[]).filter(x=>typeof x==='string').slice(0,400).map(plain).filter(Boolean),has=s=>words(s).filter((w,i,a)=>want.has(w)&&a.indexOf(w)===i).length;
 let line='',n=0;L.forEach((l,i)=>{const one=has(l),two=L[i+1]?has(l+' '+L[i+1]):0;if(one>n){n=one;line=l;}if(one&&two>n&&two>has(L[i+1])){n=two;line=l+' / '+L[i+1];}});
 return {line:line.slice(0,160),found:want.size?n/want.size:0};
}
export function parseLyricHits(text,data,limit=8){
 const rows=[],wantJunk=JUNK.test(text);
 for(const x of Array.isArray(data?.result?.songs)?data.result.songs:[]){
  const artist=(Array.isArray(x?.ar)?x.ar:[]).map(a=>a?.name).filter(Boolean).slice(0,4).join(', '),title=plain(x?.name);if(!title||!artist||!wantJunk&&JUNK.test(title))continue;
  const {line,found}=bestLine(text,x.lyrics);if(found<.6)continue;
  const art=/^https?:\/\/p\d+\.music\.126\.net\//.test(x.al?.picUrl||'')?x.al.picUrl.replace(/^http:/,'https:')+'?param=200y200':'';
  const s={title:title.slice(0,290),artist:artist.slice(0,290),album:plain(x.al?.name).slice(0,290),duration:Number(x.dt)>0?Math.round(x.dt/1000):null,art,line},who=(x.ar||[]).map(a=>flat(a?.name)),key=base(title);
  // One row for a song: its plain title wins over a remix or a live cut.
  const same=rows.find(r=>r.key===key&&r.who.some(a=>who.includes(a)));if(!same)rows.push({key,who,s});else if(flat(same.s.title)!==key&&flat(title)===key)same.s=s;
 }
 return rows.slice(0,limit).map(r=>r.s);
}
const kept=new Map();
export async function searchLyrics(text,{fetchFn=fetch}={}){
 const key=text.toLowerCase(),hit=kept.get(key);if(hit&&Date.now()-hit.at<864e5)return hit.items;
 const u=new URL(API);for(const [k,v] of Object.entries({type:'1006',limit:'30',s:text}))u.searchParams.set(k,v);
 const r=await fetchFn(u,{signal:AbortSignal.timeout(9000),headers:{Accept:'application/json'}});if(!r.ok)throw Error('Lyrics search '+r.status);
 const d=await r.json();if(d?.code!==200)throw Error('Lyrics search refused');
 const items=parseLyricHits(text,d);kept.delete(key);kept.set(key,{at:Date.now(),items});if(kept.size>200)kept.delete(kept.keys().next().value);
 return items;
}
