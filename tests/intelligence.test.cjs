const {model,recommend}=require('../intelligence.js'),assert=require('node:assert/strict');
const key=t=>t.id,now=new Date(2026,11,15,9),make=(id,artist,tags=[],writers=[])=>({id,artist,title:id,vault:{features:{tags,writers:writers.map(name=>({name}))}}});
const library=[make('one','A',['pop'],['Writer']),make('two','A',['pop'],['Writer']),make('three','A'),make('four','B',['pop'],['Writer']),make('five','C'),make('six','D'),make('seven','E')];
const j={tracks:{one:{artist:'A',count:9,listenedSeconds:1200,completions:8,skips:0,last:now.getTime()-20*86400000},five:{artist:'C',count:4,skips:4,last:now.getTime()-2*86400000}},days:{'2026-12-15':{seconds:100},'2026-12-14':{seconds:120}},events:[{id:'evt',trackKey:'one',artist:'A',localHour:9,startedAt:now.getTime()-86400000,listenedSeconds:180}]};
const m=model(library,j,key,now);assert.equal(m.streak,2);assert.equal(m.heardArtists,2);assert.equal(m.genreTop[0].name,'pop');assert.equal(m.writerTop[0].name,'Writer');assert.equal(m.timeLabel,'Morning');
const r=recommend(library,m,key,{current:library[0],limit:5});assert.equal(r.length,5);assert(!r.some(x=>x.id==='one'));assert.equal(new Set(r.map(x=>x.id)).size,5);assert(r.findIndex(x=>x.id==='two')<r.findIndex(x=>x.id==='five')||!r.find(x=>x.id==='five'));assert(r.filter(x=>x.a==='a').length<=2);
const explore=recommend(library,m,key,{mode:'explore',limit:6});assert(explore.findIndex(x=>x.id==='two')<explore.findIndex(x=>x.id==='one')||!explore.find(x=>x.id==='one'));
assert.equal(model(library,{},key,now).streak,0);assert.equal(recommend([],m,key).length,0);assert.equal(recommend([library[0],library[0]],m,key).length,1);
console.log('Intelligence tests passed');
