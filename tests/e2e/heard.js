// Runs in the page. Reads the pitch of a "Coded" test song (see rig.mjs) to learn which second is really being heard,
// so a check can catch repeated audio even when the player's own clock looks right.
window.Heard=(()=>{
 let C,n,d,bw,timer,rows=[];
 const say=m=>fetch('/__log',{method:'POST',body:m}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms=20000)=>{const t=performance.now();while(!f()){if(performance.now()-t>ms)throw Error('timed out '+f);await sleep(10)}return performance.now()-t};
 function attach(a){if(C)return;C=new AudioContext();C.resume();const s=C.createMediaElementSource(a);n=C.createAnalyser();n.fftSize=8192;n.smoothingTimeConstant=0;s.connect(n);const quiet=C.createGain();quiet.gain.value=0;n.connect(quiet);quiet.connect(C.destination); // measured, never heard: tests must not play through the owner's speakers
  d=new Float32Array(n.frequencyBinCount);bw=C.sampleRate/n.fftSize}
 // Seconds into the song, or null when there is no clear tone (silence, or a window that spans a cut).
 function read(){n.getFloatFrequencyData(d);let m=0,sum=0,k=0;for(let i=Math.ceil(950/bw);i<4200/bw;i++){if(!m||d[i]>d[m])m=i;sum+=d[i];k++}if(!(d[m]>-60)||d[m]-sum/k<15)return null;const y=(d[m-1]-d[m+1])/(2*(d[m-1]-2*d[m]+d[m+1]));return ((m+y)*bw-1000)/20}
 function start(a){rows=[];clearInterval(timer);timer=setInterval(()=>{const h=read();rows.push([performance.now(),h,a.currentTime,a.paused])},40)}
 const med=v=>v.sort((x,y)=>x-y)[v.length>>1];
 function stop(){clearInterval(timer);return rows}
 // How far the sound is behind (-) or ahead (+) of the clock, once both are running.
 async function error(a){const t=a.currentTime;await until(()=>!a.paused&&!a.muted&&a.currentTime>t+.35&&read()!==null,25000);await sleep(250);const e=[];for(let i=0;i<9;i++){const h=read();if(h!==null)e.push(h-a.currentTime);await sleep(40)}return e.length?med(e):NaN}
 // Largest step back in what was heard, and the longest silence. The click of a player starting can be misread once or twice,
 // each time as a different place. Real sound, repeated or not, moves on at the speed of time, so a reading counts only when
 // one of its near neighbours agrees with it. A real repeat of a quarter second is six agreeing readings or more.
 // Then each reading is the middle of three. `raw` shows the worst spot.
 function continuity(r){const agree=(x,y)=>!!y&&y[1]!==null&&Math.abs((y[1]-x[1])-(y[0]-x[0])/1000)<.12;
  const v=r.filter((x,i)=>x[1]!==null&&[-2,-1,1,2].some(k=>agree(x,r[i+k]))),m=v.map((x,i)=>i&&i<v.length-1?med([v[i-1][1],x[1],v[i+1][1]]):null);let best=null,back=0,at=null,k=0,gap=0;
  v.forEach((x,i)=>{if(i)gap=Math.max(gap,x[0]-v[i-1][0]);if(m[i]===null)return;if(best!==null&&best-m[i]>back){back=best-m[i];at=m[i];k=r.indexOf(x)}if(best===null||m[i]>best)best=m[i]});
  const c={repeated:+back.toFixed(2),at:at&&+at.toFixed(1),gapMs:Math.round(gap)};Object.defineProperty(c,'raw',{value:r.slice(Math.max(0,k-12),k+12).map(x=>Math.round(x[0]-r[0][0])+':'+(x[1]===null?'-':x[1].toFixed(2))+'/'+x[2].toFixed(2)).join(' ')});return c}
 const context=()=>({state:C.state,time:+C.currentTime.toFixed(2),rate:C.sampleRate,base:C.baseLatency,out:C.outputLatency});
 return {context,attach,read,start,stop,error,continuity,say,sleep,until};
})();
