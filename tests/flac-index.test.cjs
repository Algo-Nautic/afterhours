// The FLAC indexer must describe exactly the frames ffmpeg finds, whatever size the pieces are, and refuse damaged files.
const {test}=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync:run}=require('node:child_process');
const F=require('../flac-index.js'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'ah-flac-')),ff=(...a)=>run('ffmpeg',['-v','error','-y',...a]);
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
const make=(name,rate,fmt,ch,extra=[])=>{const f=path.join(dir,name+'.flac');ff('-f','lavfi','-i',`anoisesrc=d=7.3:c=pink:a=0.4:r=${rate}`,'-f','lavfi','-i',`sine=f=700:d=7.3:r=${rate}`,'-filter_complex',`[0][1]amix=2,aformat=channel_layouts=${ch}`,'-sample_fmt',fmt,...extra,f);return f};
const scan=(b,step)=>{const s=F.scanner();for(let o=0;o<b.length;o+=step)s.push(new Uint8Array(b.subarray(o,o+step)));return s.done()};
const packets=f=>run('ffprobe',['-v','error','-show_entries','packet=size,duration','-of','csv=p=0',f],{maxBuffer:1e8}).toString().trim().split('\n').map(l=>l.split(',').map(Number));
const md5=f=>run('ffmpeg',['-v','error','-i',f,'-map','0:a','-f','md5','-']).toString();
for(const [name,rate,fmt,ch,extra] of [['cd',44100,'s16','stereo'],['mono',48000,'s16','mono'],['hires',96000,'s32','stereo',['-bits_per_raw_sample','24']],['small-frames',44100,'s16','stereo',['-frame_size','576']]])
 test(name+': same frames as ffmpeg, bit-identical sound',async()=>{
  const f=make(name,rate,fmt,ch,extra),b=fs.readFileSync(f),want=packets(f),t=scan(b,4096);assert(t);
  assert.deepEqual(t.sizes,want.map(p=>p[1]));assert.equal(t.rate,rate);assert.equal(t.samples,Math.round(7.3*rate));
  for(const step of [997,65536,b.length])assert.deepEqual(scan(b,step),t,'pieces of '+step);
  const blob=F.wrap([b],t);assert.equal(blob.type,'audio/mp4');const out=path.join(dir,name+'.mp4');fs.writeFileSync(out,Buffer.from(await blob.arrayBuffer()));
  assert.equal(md5(out),md5(f));assert(blob.size-b.length<t.sizes.length*4+1500,'only a small header is added');
  // Seeking by the index lands on the exact sample.
  const at=x=>run('ffmpeg',['-v','error','-ss','3.7',...['-i',x],'-t','0.5','-f','s32le','-'],{maxBuffer:1e8});assert(at(out).equals(at(f)));});
test('ID3 tag in front is skipped',()=>{const b=fs.readFileSync(make('id3',44100,'s16','stereo')),tag=Buffer.alloc(10+300);tag.write('ID3');tag[8]=2;tag[9]=44;const t=scan(Buffer.concat([tag,b]),5000),p=scan(b,5000);assert.deepEqual(t.sizes,p.sizes);assert.equal(t.first,p.first+310)});
test('truncated, damaged and foreign files are refused',()=>{const b=fs.readFileSync(make('bad',44100,'s16','stereo'));assert.equal(scan(b.subarray(0,b.length>>1),9999),null);const d=Buffer.from(b);d.fill(0,b.length>>1,(b.length>>1)+20000);assert.equal(scan(d,9999),null);assert.equal(scan(Buffer.from('RIFF....WAVEfmt '.repeat(200)),500),null);assert.equal(F.scanner().done(),null)});
test('a 60 MB song is indexed quickly',()=>{const b=fs.readFileSync(make('speed',44100,'s16','stereo')),noise=new Uint8Array(60e6);for(let i=0;i<noise.length;i++)noise[i]=Math.random()*256;const s=F.scanner();s.push(new Uint8Array(b));const t=performance.now();for(let o=0;o<noise.length;o+=4194304)s.push(noise.subarray(o,o+4194304));const ms=performance.now()-t;assert(ms<1500,ms+' ms')});
