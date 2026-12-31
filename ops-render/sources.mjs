// Every source besides Soulseek, in the order they are tried. One that is down never hides the others.
import {archive} from './archive.mjs';
import {jamendo} from './jamendo.mjs';
import {audius} from './audius.mjs';
export const SOURCES=[archive,jamendo,audius],ORIGINS=SOURCES.map(s=>s.name);
const ready=list=>list.filter(s=>s.enabled());
// onGroups gets the songs so far as each source answers; what was there keeps its place.
export async function searchOpen({text,onGroups=()=>{},sources=SOURCES}){
 const all=[];await Promise.allSettled(ready(sources).map(async s=>{const g=await s.search({text});if(g.length){all.push(...g);onGroups([...all]);}}));
 return all;
}
async function firstOf(sources,run){
 let last=Error('No open source has this song');for(const s of ready(sources))try{return await run(s);}catch(e){last=e;}
 throw last;
}
export const openRequest=({sources=SOURCES,...o})=>firstOf(sources,s=>s.song(o));
// The source a song was listed by goes first, with the copies that search found.
export const openGrab=({item,sources:found,from=SOURCES,...o})=>firstOf([...from].sort((a,b)=>Number(b.name===item.origin)-Number(a.name===item.origin)),s=>s.grab({...o,item,sources:s.name===item.origin?found:null}));
