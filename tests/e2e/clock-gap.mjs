// Measure missing playback time, not the time between JavaScript callbacks.
// Every sample includes the actual media clocks and native audible state. A busy
// UI thread can miss a timer for 200 ms while a media clock still advances 200 ms.
// A silent/stalled player, in contrast, cannot account for that elapsed time.
export function longestClockGap(samples) {
 let idle=0,worst={ms:0,track:null},previous=null;
 for(const sample of samples){
  if(previous){
   const elapsed=Math.max(0,sample.at-previous.at);idle+=elapsed;
   const progress=Math.max(0,...sample.players.map((p,i)=>{
    const old=previous.players[i];
    if(!p.src||!(p.audible||old?.audible))return 0;
    // A new source starts at zero; never treat a reset as backwards progress.
    return Math.max(0,(p.src===old?.src?p.time-old.time:p.time)*1000);
   }));
   if(progress>0){
    const missing=Math.max(0,idle-progress);
    if(missing>worst.ms)worst={ms:missing,track:sample.track};
    idle=0;
   }
  }
  previous=sample;
 }
 if(idle>worst.ms)worst={ms:idle,track:previous?.track??null};
 return worst;
}
