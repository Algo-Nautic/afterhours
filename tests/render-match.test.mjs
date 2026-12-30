// Soulseek copies are the same recording with different tags: accept those, reject other versions and songs.
import assert from 'node:assert/strict';
import {matchRecording,coreTitle} from '../ops-render/core.mjs';
import {eligibleCandidates,queriesFor} from '../ops-render/pilot.mjs';
const alt={allowAlternateRelease:true};
const req=(title,artist,album,duration)=>({title,artist,versions:[{title,artist,album,duration}]});
const mama=req('Does Ya Mama Know? (Dance Like That)','99 Percent','Rap Throwback',180);
assert.equal(coreTitle('Does Ya Mama Know? (Dance Like That)'),'Does Ya Mama Know?');
assert.equal(coreTitle('Tum Hi Ho - 2013 Remaster'),'Tum Hi Ho');
// Subtitle missing, different album, "99%" credit, MP3 duration 1.6 s off.
assert(matchRecording({title:'Does Ya Mama Know',artist:'99%',album:'Greatest Hits',duration:181.6},mama,alt));
assert(matchRecording({title:'Love Robbery',artist:'Kalin And Myles',album:'Love Robbery - Single',duration:184},req('Love Robbery','Kalin and Myles','Chase Dreams',183),alt));
assert(matchRecording({title:'Brown Rang',artist:'Yo Yo Honey Singh',album:'',duration:179},req('Brown Rang','Honey Singh','International Villager',179),alt));
assert(matchRecording({title:'Dope Shope',artist:'Yo Yo Honey Singh & Deep Money',album:'International Villager',duration:190},req('Dope Shope (feat. Deep Money)','Honey Singh','International Villager',189),alt));
// No tags at all: the path the search matched names the title and artist.
assert(matchRecording({duration:262},req('Tum Hi Ho','Arijit Singh','Aashiqui 2',262),{...alt,pathHint:'Music\\Arijit Singh\\Aashiqui 2\\03 - Tum Hi Ho.mp3'}));
// Different recordings stay rejected.
assert(!matchRecording({title:'Tum Hi Ho (Live)',artist:'Arijit Singh',album:'Unplugged',duration:262},req('Tum Hi Ho','Arijit Singh','Aashiqui 2',262),alt));
assert(!matchRecording({title:'My Name Is',artist:'Eminem',album:'The Slim Shady LP',duration:268},req('My Name Is (instrumental)','Eminem','The Slim Shady LP',269),alt));
assert(!matchRecording({title:'Shirtsleeves',artist:'Ed Sheeran',album:'x',duration:230},req('Shirtsleeves','Ed Sheeran','×',190),alt));
assert(!matchRecording({title:'Love',artist:'Kalin and Myles',album:'',duration:183},req('Love Robbery','Kalin and Myles','Chase Dreams',183),alt));
assert(!matchRecording({title:'Love Robbery',artist:'Someone Else',album:'',duration:183},req('Love Robbery','Kalin and Myles','Chase Dreams',183),alt));
assert(!matchRecording({title:'Does Ya Mama Know',artist:'99%',album:'Rap Throwback',duration:180}, mama), 'strict mode still needs the exact release');
// Search candidates: subtitle-free filenames and peers that report no length are eligible; live/remix copies are not.
const files=[{filename:'@@x\\99 Percent - Does Ya Mama Know.mp3',size:7e6,bitRate:320},{filename:'@@x\\99 Percent - Does Ya Mama Know (Remix).mp3',size:7e6,bitRate:320,length:180},{filename:'@@x\\99 Percent - Does Ya Mama Know.flac',size:3e7,length:240}];
const c=eligibleCandidates(mama,[{username:'p',files,hasFreeUploadSlot:true}],new Set(['any_licensed_peer']));
assert.deepEqual(c.map(x=>x.filename),['@@x\\99 Percent - Does Ya Mama Know.mp3']);
console.log('render-match ok');
// Rejection reasons are counted for the "not found" message.
const stats={};
eligibleCandidates(mama,[{username:'p',files:[{filename:'x\\99 Percent - Does Ya Mama Know.jpg',size:5e6},{filename:'x\\Other - Song.mp3',size:5e6,bitRate:320},{filename:'x\\99 Percent - Does Ya Mama Know (Live).mp3',size:5e6,bitRate:320},{filename:'x\\99 Percent - Does Ya Mama Know.mp3',size:5e6,bitRate:320,length:300}]}],new Set(['any_licensed_peer']),stats);
assert.deepEqual(stats,{peers:1,files:4,format:1,name:1,version:1,duration:1});
console.log('render-match stats ok');
// Any audio format will do when nothing better is there, but it comes last; accents and a second credited artist do not hide a song.
const low=eligibleCandidates(req('Halo','Beyoncé & Someone','X',200),[{username:'p',hasFreeUploadSlot:true,files:[{filename:'m\\Beyonce\\Halo.ogg',size:4e6,length:200},{filename:'m\\Beyonce\\Halo.m4a',size:4e6,length:200,bitRate:256}]},{username:'q',queueLength:9,files:[{filename:'m\\Beyonce\\Halo.flac',size:9e7,length:200}]}],new Set(['any_licensed_peer']));
assert.deepEqual(low.map(x=>[x.username,x.quality]),[['q',2],['p',0],['p',0]]);
assert.deepEqual(queriesFor('Halo (Live)','Beyoncé & Someone'),['Beyoncé Someone Halo','Beyonce Someone Halo','Beyoncé Halo','Someone Halo','Halo']);
console.log('render-match formats ok');
