// What people play most on Apple Music in a country. Apple’s public feed turns web pages away, so the importer reads it for the player.
// Only the country is sent. Nothing about you or your library leaves here, and nothing is downloaded.
const API='https://rss.marketingtools.apple.com/api/v2/',HOURS=3,kept=new Map();
const text=v=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,290):'';
export const isCountry=c=>typeof c==='string'&&/^[a-z]{2}$/.test(c);
export function parseChart(d){
 return (Array.isArray(d?.feed?.results)?d.feed.results:[]).slice(0,100).map((x,i)=>({id:/^\d{1,15}$/.test(x?.id)?x.id:'',rank:i+1,title:text(x?.name),artist:text(x?.artistName),date:/^\d{4}-\d\d-\d\d$/.test(x?.releaseDate)?x.releaseDate:'',genre:text((Array.isArray(x?.genres)?x.genres:[]).find(g=>g?.name&&g.name!=='Music')?.name),
  art:/^https:\/\/[\w.-]+\.mzstatic\.com\//.test(x?.artworkUrl100)?x.artworkUrl100.slice(0,500):'',link:/^https:\/\/music\.apple\.com\//.test(x?.url)?x.url.slice(0,500):''})).filter(x=>x.id&&x.title&&x.artist);
}
export async function mostPlayed(country,{fetchFn=fetch,now=Date.now()}={}){
 if(!isCountry(country))throw Error('Unknown country');
 const hit=kept.get(country);if(hit&&now-hit.at<HOURS*36e5)return hit.items;
 try{
  const r=await fetchFn(API+country+'/music/most-played/100/songs.json',{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});if(!r.ok)throw Error('Chart '+r.status);
  const items=parseChart(await r.json());if(!items.length)throw Error('Chart is empty');
  kept.delete(country);kept.set(country,{at:now,items});if(kept.size>20)kept.delete(kept.keys().next().value);return items;
 }catch(e){if(hit&&now-hit.at<2*864e5)return hit.items;throw e;}
}
