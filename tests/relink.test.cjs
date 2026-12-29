const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const find = new Function('playable',source.slice(source.indexOf('function linkedRecording'),source.indexOf('const localFacts'))+'return linkedRecording;')(t=>!!t.src&&!t.missing);
const r = {title:'मेरी',artist:'Artist',versions:[{album:'One',duration:120},{title:'Live',album:'Two',duration:145}]};
const t = {src:'local',title:'मेरी',artist:'ARTIST',album:'One',duration:122};
assert.equal(find(r,[t]),t);
assert.equal(find(r,[t,{...t}]),null);
for (const change of [{title:'मेरा'},{title:'Live'},{album:'Two'},{duration:123},{duration:0},{missing:true},{demo:true},{artist:''}]) assert.equal(find(r,[{...t,...change}]),null);
console.log('Recording matches passed');
