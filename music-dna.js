// Afterhours Music DNA. Standalone client bundle for the streaming player.
// Runs against the current player and journal. No credentials or media are embedded.
(() => {
  const style=document.createElement('style');
  style.textContent="#dnaMobile{font-weight:850;letter-spacing:.04em;font-size:12px;color:#ffad8a}\n#dna{color:#ffad8a}\n#plus{width:min(1180px,100%);height:min(940px,100dvh);max-width:100%;max-height:100dvh;padding:0;background:#101014;color:#faf9fb;border:1px solid #ffffff21;border-radius:22px;overflow:hidden;margin:auto;font:500 15px DM,'DM Sans',system-ui;z-index:900}\n#plus[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}\n#plus::backdrop{background:#08070edb;backdrop-filter:blur(15px)}\n#plus *{box-sizing:border-box;min-width:0}\n#plus :is(.plusTop,.plusFoot,#plusNav,.spread,.choices,.signature,.hit,.artistRank,.drive){display:flex;align-items:center;gap:10px}\n#plus :is(.plusTop,.plusFoot){background:#18181f;padding:14px 24px;border-bottom:1px solid #ffffff13}\n#plus .plusFoot{border-top:1px solid #ffffff15;padding-bottom:calc(14px + env(safe-area-inset-bottom))}\n#plus #songStatus{margin-right:auto;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}\n#plus #plusNav{overflow:auto;scrollbar-width:none;gap:5px}\n#plus #plusClose{margin-left:auto}\n#plus :is(button,select,input,textarea){display:inline-flex;align-items:center;justify-content:center;color:#f1eef7;font:650 14px DM,'DM Sans',system-ui;background:#ffffff0e;border:1px solid #ffffff16;border-radius:24px;padding:0 15px;min-height:40px;width:auto;max-width:100%;margin:0}\n#plus :is(input,textarea){padding:10px}\n#plus textarea{display:block;width:100%;min-height:86px;margin:12px 0;border-radius:12px}\n#plus input[type=checkbox]{min-height:0}\n#plus input[type=number]{width:93px}\n#plus select option{background:#202027}\n#plus button{cursor:pointer;flex-shrink:0}\n#plus button:hover{background:#ffffff20}\n#plus :is(button[aria-pressed=true],#plusPlay,#poster,#apply,#startDJ){background:#ff9975;color:#1b120e}\n#plus #surface{padding:28px clamp(16px,4vw,52px) 52px;overflow:auto;scrollbar-width:thin}\n#plus h2{font-size:clamp(30px,4vw,52px);font-weight:800;letter-spacing:-.05em;margin:0;line-height:1.08}\n#plus h3{display:block;text-transform:none;letter-spacing:-.045em;line-height:1.05;color:white;font-size:clamp(28px,4vw,50px);margin:12px 0;max-width:72%}\n#plus h4{font-size:20px;letter-spacing:-.035em;margin:0 0 18px}\n#plus p,#plus small,#plus summary{color:#b7b4c3;line-height:1.5}\n#plus small{display:block;margin:3px 0 0;font-size:13px}\n#plus .spread{justify-content:space-between;flex-wrap:wrap}\n#plus :is(.choices,.signature){flex-wrap:wrap;margin:14px 0}\n#plus .signature b{font-size:20px}\n#plus .dnaHero{isolation:isolate;position:relative;background:linear-gradient(115deg,#271e30,#49222c 56%,#201c42);padding:clamp(19px,3vw,44px);border-radius:22px;min-height:216px;display:flex;align-items:center;margin:16px 0 24px;overflow:hidden}\n#plus .dnaHero canvas{position:absolute;inset:0;width:100%;height:100%;z-index:-1;mask-image:linear-gradient(90deg,#0001,#0003 35%,black)}\n#plus .dnaHero small{color:#ffb399;font-weight:800;letter-spacing:.15em;font-size:11px}\n#plus .dnaHero p{margin:0;color:#eee2e8;max-width:70%}\n#plus :is(.numbers,.columns,.sliders){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:14px 0}\n#plus .numbers{grid-template-columns:repeat(4,1fr)}\n#plus :is(.numbers>div,article,.sliders label){padding:20px;background:#1b1b22;border:1px solid #ffffff09;border-radius:16px}\n#plus .numbers b{font-size:clamp(22px,3vw,34px);letter-spacing:-.04em}\n#plus .hourBars{height:76px;display:flex;align-items:end;gap:4px}\n#plus .hourBars i{border-radius:4px;flex:1;background:linear-gradient(#ffac83,#ce76b4)}\n#plus :is(.hit,.artistRank){width:100%;border:0;border-bottom:1px solid #ffffff14;border-radius:0;justify-content:space-between;padding:12px 0;text-align:left;background:none}\n#plus .hit span{margin-right:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n#plus .hit strong{flex:none}\n#plus .hit em{font-style:normal;color:#ffac83}\n#plus .space{position:relative;height:55vh;border-radius:20px;overflow:hidden;margin-top:20px}\n#plus .wide{height:76vh}\n#plus #sky{width:100%;height:100%;touch-action:none}\n#plus #caption{position:absolute;inset:auto 8% 10%;text-align:center;font-size:clamp(20px,3vw,38px);font-weight:750;pointer-events:none;text-shadow:0 2px 8px black}\n#plus .sliders input{display:block;width:100%;padding:0}\n#plus .drive button{min-height:120px;font-size:clamp(16px,3vw,30px);flex:1}\n#plus #memoryPic{max-width:100%;max-height:260px}\n#plus #surface [hidden]{display:none!important}\n@media(max-width:740px){\n#plus{border-radius:0;border:0}\n#plus .columns{grid-template-columns:100%}\n#plus .numbers{grid-template-columns:repeat(2,1fr);gap:8px}\n#plus :is(.numbers>div,article,.sliders label){padding:14px}\n#plus :is(.plusTop,.plusFoot){padding-inline:10px}\n#plus .plusTop{padding-top:calc(10px + env(safe-area-inset-top))}\n#plus :is(.choices,.signature){gap:6px}\n#plus :is(button,select){padding-inline:12px;font-size:13px}\n#plus .dnaHero p,#plus h3{max-width:100%}\n#plus .dnaHero canvas{opacity:.45}\n#plus .drive{flex-direction:column}\n#plus .drive button{width:100%}\n}\n\n#vinyl {\n#room {\n  position: fixed;\n  inset: 0 0 84px;\n  overflow: auto;\n  background: #100f15;\n  z-index: 4;\n  isolation: isolate;\n  padding: 0 5vw 24px;\n  scrollbar-width: thin;\n}\n#ambient {\n  position: fixed;\n  inset: 0 0 84px;\n  z-index: -1;\n  overflow: hidden;\n  pointer-events: none;\n}\n#ambient .art {\n  width: 20%;\n  height: 20%;\n  filter: blur(16px) saturate(1.6);\n  transform-origin: top left;\n  transform: scale(5);\n  opacity: 0.48;\n}\n#ambient:after {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  background: linear-gradient(120deg, #100e170d, #0d0b12a3 75%);\n}\n.roomTop,\n.meter,\n.rack,\n.readout,\n#markers,\n#markers span {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n}\n.roomTop {\n  height: 78px;\n  border-bottom: 1px solid #ffffff20;\n}\n#roomFormat {\n  margin-left: auto;\n  color: #ccc;\n  font-size: 11px;\n  letter-spacing: 0.14em;\n}\n#exitRoom {\n  width: 42px;\n  height: 42px;\n  border-radius: 50%;\n  background: #ffffff14;\n}\n.deck {\n  margin: auto;\n  max-width: 1280px;\n  min-height: calc(100dvh - 84px - 110px);\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  align-items: center;\n  gap: 7vw;\n  padding: 24px 0;\n}\n#platter {\n  width: min(100%, 65vh);\n  aspect-ratio: 1;\n  position: relative;\n  justify-self: center;\n  border-radius: 50%;\n  box-shadow: 0 30px 50px #0008;\n  background: #09090c;\n}\n#disc {\n  will-change: transform;\n  position: absolute;\n  inset: 1%;\n  border-radius: 50%;\n  background: repeating-radial-gradient(\n    #050509 0px,\n    #252529 1px,\n    #101012 2.6px\n  );\n  box-shadow: inset 0 0 0 3px #464247;\n  display: grid;\n  place-items: center;\n}\n#platter:after {\n  content: \"\";\n  position: absolute;\n  inset: 1%;\n  border-radius: 50%;\n  background: repeating-conic-gradient(\n    from 15deg,\n    #fff0 0deg,\n    #ffffff19 30deg,\n    #fff0 60deg,\n    #fff0 90deg\n  );\n  mask-image: radial-gradient(transparent 27%, black 28%);\n}\n#discLabel {\n  width: 38%;\n  border-radius: 50%;\n  box-shadow: 0 0 0 4px #121216;\n}\n#discLabel .art {\n  width: 100%;\n  border-radius: 50%;\n}\n#discLabel:after {\n  content: \"\";\n  position: absolute;\n  width: 3%;\n  aspect-ratio: 1;\n  background: #111;\n  inset: 48.5%;\n  border-radius: 50%;\n  box-shadow: 0 0 0 2px #ffffff70;\n}\n#needle {\n  position: absolute;\n  right: 2%;\n  top: 1%;\n  width: 1.8%;\n  height: 48%;\n  background: linear-gradient(90deg, #85838a, white, #706c71);\n  transform-origin: 50% 0;\n  box-shadow: 5px 4px 9px #0008;\n  rotate: 23deg;\n  z-index: 2;\n}\n#needle:before,\n#needle:after {\n  content: \"\";\n  position: absolute;\n  left: 50%;\n  transform: translate(-50%, -50%);\n  width: 410%;\n  aspect-ratio: 1;\n  border-radius: 50%;\n  background: radial-gradient(#ccc, #4b4849 58%, #141414 60%);\n  box-shadow: 0 5px 10px #0005;\n}\n#needle:after {\n  top: 100%;\n  background: linear-gradient(#252129 80%, #ff8969 80%);\n  border-radius: 3px;\n  width: 260%;\n  aspect-ratio: 0.6;\n}\n.liner {\n  min-width: 0;\n}\n#roomTitle {\n  font-size: clamp(36px, 5.5vw, 90px);\n  line-height: 1;\n  letter-spacing: -0.06em;\n  display: -webkit-box;\n  -webkit-line-clamp: 2;\n  -webkit-box-orient: vertical;\n  overflow: hidden;\n}\n#roomArtist {\n  color: #ffffffbc;\n  margin-top: 12px;\n  font-size: 18px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.words {\n  margin: 32px 0;\n  min-height: 70px;\n}\n.words button {\n  font-size: clamp(16px, 1.65vw, 26px);\n  text-align: left;\n  font-weight: 650;\n  overflow-wrap: anywhere;\n  display: -webkit-box;\n  -webkit-line-clamp: 2;\n  -webkit-box-orient: vertical;\n  overflow: hidden;\n}\n#liveNext {\n  font-size: 16px;\n  color: #ffffff89;\n  margin-top: 6px;\n}\n.meter,\n.readout {\n  font: 600 11px DM;\n  letter-spacing: 0.09em;\n  color: #ffbea5;\n  text-transform: uppercase;\n  font-variant-numeric: tabular-nums;\n}\n#stamp,\n#sleepLeft {\n  margin-left: auto;\n}\n.wave {\n  margin: 10px 0 22px;\n  height: 76px;\n  position: relative;\n}\n.wave > * {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  margin: 0;\n}\n#scrub {\n  opacity: 0;\n}\n.wave:focus-within {\n  outline: 1px solid #ffffff50;\n}\n.rack {\n  flex-wrap: wrap;\n  gap: 8px;\n}\n.rack button,\n.rack select,\n#markers span {\n  margin: 0;\n  font-size: 14px;\n  background: #ffffff10;\n  border: 1px solid #ffffff26;\n  border-radius: 24px;\n  min-height: 42px;\n  padding: 0 15px;\n}\n.rack select {\n  padding: 0 8px;\n}\n.rack option {\n  background: #161419;\n}\n.readout {\n  margin: 8px 0;\n  min-height: 16px;\n}\n#markers {\n  flex-wrap: wrap;\n}\n#markers span {\n  min-height: 34px;\n  font-size: 13px;\n  gap: 0;\n  padding: 0 6px 0 14px;\n}\n#markers button {\n  height: 34px;\n}\n#markers button:last-child {\n  width: 30px;\n  color: #ddd;\n}\n@media (max-width: 900px) {\n  #enterRoom span {\n    display: none;\n  }\n  #enterRoom {\n    min-width: 28px;\n    height: 36px;\n  }\n}\n@media (max-width: 740px) {\n  #vinyl #profile {\n    display: none;\n  }\n  #room {\n    padding-inline: 20px;\n  }\n  .roomTop {\n    height: 55px;\n  }\n  .deck {\n    grid-template-columns: 100%;\n    gap: 20px;\n    min-height: 0;\n    padding: 18px 0 0;\n  }\n  #platter {\n    width: min(54vw, 27vh);\n  }\n  #roomTitle {\n    font-size: 34px;\n  }\n  #roomArtist {\n    margin-top: 6px;\n    font-size: 15px;\n  }\n  .words {\n    min-height: 45px;\n    margin: 16px 0;\n  }\n  #liveNext {\n    font-size: 13px;\n  }\n  .wave {\n    height: 48px;\n    margin: 5px 0 14px;\n  }\n  .rack {\n    gap: 5px;\n  }\n  .rack button,\n  .rack select {\n    font-size: 12px;\n    padding: 0 8px;\n    min-height: 39px;\n  }\n}\n\n}\n.dna-launch,.vinyl-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 16px}\n.dna-launch button,.vinyl-controls button,#vinyl button,#vinyl select{background:#ffffff10;color:#f5effa;font-weight:650;border-radius:22px;min-height:40px;padding:0 12px;border:1px solid #ffffff20;cursor:pointer}\n.dna-launch #dna{background:var(--accent,#abfac8);color:#111}\n#vinyl{margin:0;position:fixed;inset:0;max-width:none;max-height:none;width:100%;height:100dvh;background:#121217;color:white;border:0}\n#vinyl [hidden]{display:none!important}\n#vinyl .vinyl-controls{position:absolute;bottom:8px;inset-inline:0;justify-content:center}\n#vinyl #platter,#vinyl #liveLine,#vinyl #liveNext{padding:0;background:none;border:0}\n#vinyl #discLabel .art,#vinyl #ambient .art{display:block;background:var(--art);color:transparent;font-size:0}\n#vinyl #discLabel .art{aspect-ratio:1;height:auto}\n#vinyl #roomTitle{margin:0}\n#vinyl #roomArtist{color:#eee}\n#vinyl .kicker{font-size:12px;text-transform:uppercase;letter-spacing:.14em}\n#vinyl #scrub{padding:0}\n@media(max-width:540px){.dna-launch button{font-size:12px;padding:0 9px}}\n#home .hero[data-spot]{isolation:isolate;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:14px;background:#18131d;color:white}\n#home .hero[data-spot]::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#0d0e19dc,#120e1a20),var(--cover0) 72% 50%/cover;z-index:-1}\n#home .hero[data-spot]:not([data-spot=\"0\"])::before{background:linear-gradient(90deg,#0d0e19ef 8%,transparent),var(--cover1) var(--spot-pos)/202% auto}\n#home .hero[data-spot=\"1\"]{--spot-pos:0% 23%}\n#home .hero[data-spot=\"2\"]{--spot-pos:100% 23%}\n#home .hero[data-spot=\"3\"]{--spot-pos:0% 77%}\n#home .hero[data-spot=\"4\"]{--spot-pos:100% 77%}\n#home .hero[data-spot] .hero-spectrum{display:none}\n#home .hero[data-spot] :is(h1,p,.experience-hero-label){color:white}\n.spotlight-controls{display:flex;align-items:center;gap:5px;max-width:100%;position:relative;z-index:2}\n.spotlight-controls button{color:white;background:#1119;min-height:38px;padding:0 13px;border-radius:25px;border:1px solid #ffffff36}\n.spotlight-controls .spot-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}\n";
  style.textContent += "#home{--cover0:url(data:image/webp;base64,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);--cover1:url(data:image/webp;base64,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)}";
  document.head.appendChild(style);
  document.body.insertAdjacentHTML('beforeend',"<dialog id=\"plus\"><div class=\"plusTop\"><div id=\"plusNav\"></div><button id=\"plusClose\" title=\"Close\" >\u00d7</button></div><div id=\"surface\"></div><div class=\"plusFoot\"><span id=\"songStatus\"></span><button id=\"plusPrev\" title=\"Previous\" >\u2039</button><button id=\"plusPlay\">Play</button><button id=\"plusNext\" title=\"Next\" >\u203a</button></div></dialog>\n<dialog id=\"vinyl\"><section id=\"room\" aria-label=\"Listening room\" hidden>\n      <div id=\"ambient\"></div>\n      <div class=\"roomTop\">\n        <span class=\"kicker\"\n          ><i data-icon=\"audio-lines\"></i> Listening room</span\n        >\n        <span id=\"roomFormat\"></span>\n        <button\n          id=\"exitRoom\"\n          title=\"Close listening room\"\n          >\u00d7</button>\n      </div>\n      <div class=\"deck\">\n        <button id=\"platter\" aria-label=\"Play or pause record\">\n          <span id=\"disc\"><span id=\"discLabel\"></span></span\n          ><span id=\"needle\"></span>\n        </button>\n        <div class=\"liner\">\n          <h2 id=\"roomTitle\"></h2>\n          <div id=\"roomArtist\"></div>\n          <div class=\"words\">\n            <button id=\"liveLine\"></button><button id=\"liveNext\"></button>\n          </div>\n          <div class=\"meter\">\n            <span id=\"scopeLabel\">Timeline</span><span id=\"stamp\"></span>\n          </div>\n          <div class=\"wave\">\n            <canvas id=\"scope\" width=\"960\" height=\"140\"></canvas\n            ><input\n              type=\"range\"\n              min=\"0\"\n              max=\"1000\"\n              id=\"scrub\"\n              aria-label=\"Seek in recording\"\n            />\n          </div>\n          <div class=\"rack\">\n            <button id=\"pin\" title=\"Save this timestamp\">+ Mark</button>\n            <button id=\"loop\" title=\"Loop between two timestamps\">Set A</button>\n            <select id=\"speed\" aria-label=\"Playback speed\">\n              <option value=\".5\">0.5\u00d7</option>\n              <option value=\".75\">0.75\u00d7</option>\n              <option value=\"1\" selected>1\u00d7</option>\n              <option value=\"1.25\">1.25\u00d7</option>\n              <option value=\"1.5\">1.5\u00d7</option>\n              <option value=\"2\">2\u00d7</option>\n            </select>\n            <select id=\"timer\" aria-label=\"Sleep timer\">\n              <option value=\"off\">Sleep off</option>\n              <option value=\"end\">Track end</option>\n              <option value=\"5\">5 min</option>\n              <option value=\"15\">15 min</option>\n              <option value=\"30\">30 min</option>\n              <option value=\"60\">60 min</option>\n            </select>\n          </div>\n          <div class=\"readout\">\n            <span id=\"region\"></span\n            ><button id=\"resetLoop\" hidden>Cancel A</button\n            ><span id=\"sleepLeft\"></span>\n          </div>\n          <div id=\"markers\"></div>\n        </div>\n      </div>\n    </section>\n    <div class=\"vinyl-controls\"><button id=\"vPrev\">Previous</button><button id=\"vPlay\">Play / pause</button><button id=\"vNext\">Next</button></div></dialog>");
  document.getElementById('home').insertAdjacentHTML('afterbegin',"<div class=\"dna-launch\"><button id=\"dna\">Music DNA</button><button id=\"enterRoom\">Listening room</button><button id=\"labLaunch\">Mix lab</button></div>");
})();
(() => {
  // listening/profile.js
  function profile(events, days = 30, now = Date.now()) {
    const cutoff = days ? now - days * 864e5 : 0;
    const rows = events.filter((e) => e.startedAt >= cutoff && e.startedAt <= now && e.listenedSeconds > 0);
    const ranked = /* @__PURE__ */ new Map(), artists = /* @__PURE__ */ new Map(), hours = Array(24).fill(0), dates = /* @__PURE__ */ new Map(), keys = /* @__PURE__ */ new Map();
    let seconds = 0, finished = 0, judged = 0, skipped = 0, measured = 0, bpm = 0, tempoTime = 0, energy = 0, energyTime = 0;
    const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    for (const e of rows) {
      const s = Number(e.listenedSeconds), date = new Date(e.startedAt), h = e.localHour ?? date.getHours();
      const id = e.idTrack || JSON.stringify([e.title, e.artist]);
      const r = ranked.get(id) || { id, title: e.title, artist: e.artist, seconds: 0, plays: 0 };
      r.seconds += s;
      r.plays++;
      ranked.set(id, r);
      seconds += s;
      if (e.artist) add(artists, e.artist, s);
      hours[h] += s;
      const day = e.day || [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
      add(dates, day, s);
      if (e.duration > 0) {
        judged++;
        if (!e.earlySkip && s >= e.duration * 0.8) finished++;
      }
      if (e.earlySkip) skipped++;
      const f = e.sound;
      if (!f || f.estimated) continue;
      if (f.bpm > 0) {
        bpm += f.bpm * s;
        tempoTime += s;
      }
      if (Number.isFinite(f.energy)) {
        energy += f.energy * s;
        energyTime += s;
      }
      if (f.key) add(keys, f.key, s);
      if (f.bpm > 0 || Number.isFinite(f.energy) || f.key) measured += s;
    }
    const rank = (m) => [...m].sort((a, b) => b[1] - a[1]);
    const songs = [...ranked.values()].sort((a, b) => b.seconds - a.seconds);
    const peak = seconds ? hours.indexOf(Math.max(...hours)) : null;
    const night = seconds ? hours.slice(22).concat(hours.slice(0, 5)).reduce((a, b) => a + b, 0) / seconds : null;
    const replay = seconds ? 1 - songs.length / rows.length : null;
    const traits = [];
    if (rows.length >= 5) {
      if (night >= 0.5) traits.push("Night owl");
      if (replay >= 0.4) traits.push("On repeat");
      if (artists.size >= rows.length * 0.6) traits.push("Wide explorer");
      if (judged >= 5 && finished / judged >= 0.8) traits.push("Full-track listener");
    }
    return { plays: rows.length, traits, seconds, songs, artists: rank(artists), hours, peak, dates: rank(dates), night, replay, finished, judged, skipped, measured, bpm: tempoTime ? Math.round(bpm / tempoTime) : null, energy: energyTime ? energy / energyTime : null, key: rank(keys)[0]?.[0] || null };
  }
  function historyOf(events, days, now) {
    const span = days * 864e5;
    return { current: profile(events, days, now), previous: days ? profile(events.filter((e) => e.startedAt < now - span), days, now - span) : null };
  }

  // listening/sound.js
  function analyze(x, rate) {
    const step = Math.round(rate / 100), env = [], onsets = [];
    let square = 0, prev = 0, peak = 0, change = 0;
    for (let i = 0; i + step <= x.length; i += step) {
      let power = 0;
      for (let j = i; j < i + step; j++) {
        power += x[j] * x[j];
        change += Math.abs(x[j] - (x[j - 1] || 0));
      }
      square += power;
      let v = Math.sqrt(power / step);
      peak = Math.max(peak, v);
      env.push(v);
      onsets.push(Math.max(0, v - prev));
      prev = v;
    }
    if (!peak || !env.length) return {};
    let best = 0.16, bpm = null;
    for (let lag = 33; lag <= 100; lag++) {
      let a = 0, b = 0, c = 0;
      for (let j = lag; j < onsets.length; j++) {
        let v = onsets[j], u = onsets[j - lag];
        a += v * u;
        b += u * u;
        c += v * v;
      }
      const score2 = a / (Math.sqrt(b * c) || 1);
      if (score2 > best) {
        best = score2;
        bpm = Math.round(6e3 / lag);
      }
    }
    const chroma = Array(12).fill(0);
    for (let m = 40; m < 84; m++) {
      const k = 2 * Math.cos(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / rate);
      for (let p = 0; p + 2048 < x.length; p += Math.max(2048, Math.floor(x.length / 36))) {
        let a = 0, b = 0;
        for (let j = p; j < p + 2048; j++) {
          let s = x[j] + k * a - b;
          b = a;
          a = s;
        }
        chroma[m % 12] += Math.sqrt(Math.max(0, a * a + b * b - k * a * b));
      }
    }
    let root = null, score = 0;
    for (let n = 0; n < 12; n++) {
      const fit = chroma[n] + 0.7 * chroma[(n + 7) % 12] + 0.6 * Math.max(chroma[(n + 3) % 12], chroma[(n + 4) % 12]);
      if (fit > score) {
        root = n;
        score = fit;
      }
    }
    const key = root == null ? null : "C C\u266F D D\u266F E F F\u266F G G\u266F A B\u266D B".split(" ")[root] + (chroma[(root + 3) % 12] > chroma[(root + 4) % 12] ? "m" : "");
    const trim = env.findIndex((v) => v > peak * 0.04) / 100;
    const tail = (env.length - 1 - env.findLastIndex((v) => v > peak * 0.04)) / 100;
    return {
      bpm,
      key,
      root,
      energy: Math.min(1, Math.sqrt(square / x.length) / 0.28),
      brightness: Math.min(1, change / x.length * 10),
      trim,
      tail,
      pulse: Array.from({ length: Math.min(500, env.length) }, (_, i) => Math.round(100 * env[Math.floor(i * env.length / Math.min(500, env.length))] / peak))
    };
  }
  function distance(a, b) {
    if (!a || !b) return 10;
    const d = Math.abs(a.root - b.root);
    return (a.bpm && b.bpm ? Math.abs(a.bpm - b.bpm) / 40 : 1) + Math.abs(a.energy - b.energy) + (d === 5 || d === 7 ? 0.12 : Math.min(d, 12 - d) / 6);
  }
  function flow(tracks2, feat, goal) {
    const pool = tracks2.filter((t) => feat(t)?.energy != null && (!goal || feat(t).bpm));
    const out = [];
    while (pool.length && out.length < 40) {
      const last = feat(out.at(-1));
      const cost = (t) => (last ? distance(last, feat(t)) : 0) + (goal ? Math.abs(feat(t).bpm - goal) / 12 : 0);
      pool.sort((a, b) => cost(a) - cost(b));
      out.push(pool.shift());
    }
    return out;
  }

  // listening/storage.js
  var get = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem("afterhours:" + k)) ?? d;
    } catch {
      return d;
    }
  };
  var save = (k, v) => localStorage.setItem("afterhours:" + k, JSON.stringify(v));

  // listening/journal.js
  function journal(audio2, toast2) {
    const events = get("plays-v1", []), features = new Map(get("sounds-v1", []));
    let row, t, baseline, last, dirty = false, busy = false;
    const feature2 = (x) => features.get(x?.id);
    function flush() {
      if (!dirty) return;
      try {
        save("plays-v1", events);
        dirty = false;
      } catch {
        toast2("Music DNA storage full. Export history before clearing.");
      }
    }
    function sample() {
      if (baseline == null || !t) return;
      const now = performance.now(), dt = audio2.currentTime - baseline, wall = (now - last) / 1e3;
      baseline = audio2.currentTime;
      last = now;
      if (dt <= 0 || dt > wall * audio2.playbackRate + 0.35 || audio2.muted || !audio2.volume || audio2.seeking) return;
      if (!row) {
        row = { idTrack: t.id, title: t.title, artist: t.artist, startedAt: Date.now(), localHour: (/* @__PURE__ */ new Date()).getHours(), duration: audio2.duration || 0, listenedSeconds: 0 };
        events.push(row);
        if (events.length > 3e3) events.shift();
      }
      row.listenedSeconds += Math.min(wall, dt / audio2.playbackRate);
      dirty = true;
    }
    function begin() {
      baseline = audio2.currentTime;
      last = performance.now();
    }
    function stop() {
      sample();
      baseline = null;
      flush();
    }
    function finish() {
      stop();
      if (row) {
        row.earlySkip = row.listenedSeconds < Math.min(10, row.duration * 0.25) && !audio2.ended;
        dirty = true;
        flush();
      }
      row = null;
    }
    audio2.addEventListener("playing", begin);
    audio2.addEventListener("timeupdate", sample);
    for (const name of ["pause", "waiting", "seeking"]) audio2.addEventListener(name, stop);
    audio2.addEventListener("seeked", () => {
      if (!audio2.paused) begin();
    });
    audio2.addEventListener("ended", finish);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", () => {
      if (!audio2.paused) begin();
    });
    setInterval(flush, 15e3);
    async function scan(items, report = () => {
    }) {
      if (busy) return;
      busy = true;
      try {
        for (const item of items) {
          if (!item || features.has(item.id) || !(item.blob || item.demo) || item.blob?.size > 4e7) continue;
          report("Analyzing " + item.title);
          try {
            const file = item.blob || await (await fetch(item.src)).blob();
            const buffer = await new OfflineAudioContext(1, 1, 12e3).decodeAudioData(await file.arrayBuffer());
            const result = analyze(buffer.getChannelData(0).subarray(0, 12e3 * 120), buffer.sampleRate);
            if (buffer.duration > 120) result.tail = 0;
            features.set(item.id, result);
            try {
              save("sounds-v1", [...features].slice(-650));
            } catch {
              toast2("Sound analysis kept in memory only");
            }
          } catch {
          }
          await new Promise((r) => setTimeout(r, 75));
        }
      } finally {
        busy = false;
        report("");
      }
    }
    return { feature: feature2, scan, change(x) {
      finish();
      t = x;
    }, events() {
      sample();
      return events.map((e) => ({ ...e, sound: features.get(e.idTrack) }));
    }, clear() {
      stop();
      row = null;
      events.length = 0;
      dirty = true;
      flush();
      if (!audio2.paused) begin();
    } };
  }

  // listening/effects.js
  function wav(channels, rate) {
    const n = channels[0].length, size = 4 * n, b = new ArrayBuffer(44 + size), v = new DataView(b);
    const str = (i, s) => [...s].forEach((x, j) => v.setUint8(i + j, x.charCodeAt(0)));
    str(0, "RIFF");
    v.setUint32(4, size + 36, true);
    str(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 4, true);
    v.setUint16(32, 4, true);
    v.setUint16(34, 16, true);
    str(36, "data");
    v.setUint32(40, size, true);
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) v.setInt16(44 + i * 4 + k * 2, Math.min(1, Math.max(-1, channels[k][i])) * 32767, true);
    return new Blob([b], { type: "audio/wav" });
  }
  function pitch(samples, rate) {
    let best = 0.65, hz = 0;
    for (let lag = Math.floor(rate / 900); lag < rate / 75; lag += 1) {
      let a = 0, b = 0, c = 0;
      for (let i = 0; i < samples.length - lag; i += 4) {
        const x = samples[i], y = samples[i + lag];
        a += x * y;
        b += x * x;
        c += y * y;
      }
      const score = a / Math.sqrt(b * c);
      if (score > best && b > 8e-3) {
        hz = rate / lag;
        best = score;
      }
    }
    return hz;
  }
  function effects({ audio: audio2, current: current2, lines }) {
    let original, url, revision = 0;
    function change() {
      revision++;
      if (url) URL.revokeObjectURL(url);
      url = original = null;
    }
    function replace(src) {
      const time = audio2.currentTime, playing = !audio2.paused;
      audio2.src = src;
      audio2.currentTime = time;
      if (playing) audio2.play().catch(() => {
      });
    }
    function panel(root) {
      const $ = (id2) => root.querySelector("#" + id2);
      let stream, ctx, id, closed = false;
      root.innerHTML = '<h2>Sound studio</h2><p>Local stereo mixes up to 6 min and 40 MB. Center reduction affects other centered instruments too. Instrument controls are frequency and stereo approximations.</p><div class="choices"><select id="preset"><option>Custom</option><option>Headphones</option><option>Concert hall</option><option>Karaoke</option><option>Bass boost</option></select><button id="apply">Render mix</button><button id="restore">Original</button></div><p id="result"></p><div class="sliders"></div><article><h4>Vocal practice</h4><h2 id="sing"></h2><p>Use headphones. The meter compares detected microphone pitch with a chosen practice note. No recording is saved.</p><div class="choices"><select id="notePitch">' + ["C", "C\u266F", "D", "D\u266F", "E", "F", "F\u266F", "G", "G\u266F", "A", "B\u266D", "B"].map((s, i) => '<option value="' + i + '">' + s + "</option>").join("") + '</select><button id="mic">Start microphone</button><span id="score"></span></div></article>';
      const knobs = ["Bass", "Mids", "Air", "Width", "Room", "Center cut", "Percussion"];
      root.querySelector(".sliders").innerHTML = knobs.map((name, i) => "<label>" + name + '<input aria-label="' + name + '" type="range" min="' + (i < 3 || i === 3 || i === 6 ? -12 : 0) + '" max="12" value="0"></label>').join("");
      const controls = [...root.querySelectorAll("input")];
      $("preset").onchange = (e) => {
        const preset = [[0, 0, 0, 0, 0, 0, 0], [2, -1, 2, 3, 1, 0, 0], [1, 1, 0, 4, 8, 0, 0], [0, 0, 0, 0, 1, 12, 0], [8, 0, 0, 0, 0, 0, 0]][e.target.selectedIndex];
        controls.forEach((el2, i) => el2.value = preset[i]);
      };
      $("restore").onclick = () => {
        revision++;
        if (original) {
          replace(original);
          change();
        }
        $("result").textContent = "Original audio";
      };
      $("apply").onclick = async () => {
        const t = current2(), token = ++revision;
        if (!(t?.demo || t?.blob) || t.blob?.size > 4e7 || !(audio2.duration <= 360)) {
          $("result").textContent = "Choose a supported local track first.";
          return;
        }
        $("apply").disabled = true;
        $("result").textContent = "Rendering locally\u2026";
        try {
          const [low, mid, high, width, room, cut, drums] = controls.map((x) => +x.value);
          const rate = 32e3, file = t.blob || await (await fetch(t.src)).blob();
          const off = new OfflineAudioContext(2, Math.ceil(audio2.duration * rate), rate);
          const data = await off.decodeAudioData(await file.arrayBuffer());
          if (cut && data.numberOfChannels < 2) throw Error("Center cut requires stereo.");
          const l = data.getChannelData(0), r = data.getChannelData(data.numberOfChannels > 1 ? 1 : 0);
          let prev = 0, bass = 0, sidePower = 0;
          for (let i = 0; i < l.length; i++) {
            const center = (l[i] + r[i]) / 2, side = (l[i] - r[i]) / 2 * (1 + width / 12);
            sidePower += side * side;
            bass += 0.025 * (center - bass);
            const body = center - (center - bass) * cut / 12 + (center - prev) * drums / 6;
            prev = center;
            l[i] = body + side;
            r[i] = body - side;
          }
          if (cut === 12 && sidePower / l.length < 1e-6) throw Error("No stereo separation detected.");
          const source = off.createBufferSource();
          source.buffer = data;
          let last = source;
          for (const [type, freq, gain] of [["lowshelf", 140, low], ["peaking", 1300, mid], ["highshelf", 7e3, high]]) {
            const eq = off.createBiquadFilter();
            eq.type = type;
            eq.frequency.value = freq;
            eq.gain.value = gain;
            last.connect(eq);
            last = eq;
          }
          const limiter = off.createDynamicsCompressor();
          last.connect(limiter);
          limiter.connect(off.destination);
          if (room) {
            const ir = off.createBuffer(2, rate * 1.5, rate), conv = off.createConvolver(), wet = off.createGain();
            for (let j = 0; j < 2; j++) {
              const x = ir.getChannelData(j);
              for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 4;
            }
            conv.buffer = ir;
            wet.gain.value = room / 18;
            last.connect(conv);
            conv.connect(wet);
            wet.connect(limiter);
          }
          source.start();
          const mixed = await off.startRendering();
          if (token !== revision || closed || current2() !== t) return;
          const blob = wav([mixed.getChannelData(0), mixed.getChannelData(1)], rate);
          original ??= audio2.src;
          if (url) URL.revokeObjectURL(url);
          url = URL.createObjectURL(blob);
          replace(url);
          $("result").textContent = "Mix active for this track";
        } catch (e) {
          if (!closed) $("result").textContent = e.message;
        } finally {
          if (!closed) $("apply").disabled = false;
        }
      };
      function stop() {
        stream?.getTracks().forEach((t) => t.stop());
        stream = null;
        ctx?.close();
        ctx = null;
        clearInterval(id);
      }
      const lyric = setInterval(() => {
        const { lines: list, index } = lines();
        const line = list[index];
        if (!line) {
          $("sing").textContent = "";
          return;
        }
        const words = line.text.split(/\s+/), end = list[index + 1]?.time ?? audio2.duration, at = Math.floor(words.length * (audio2.currentTime - line.time) / Math.max(0.1, end - line.time));
        $("sing").replaceChildren(...words.map((word, i) => {
          const el2 = document.createElement("span");
          el2.style.color = i <= at ? "#ff9975" : "#aaa";
          el2.textContent = word + " ";
          return el2;
        }));
      }, 200);
      $("mic").onclick = async () => {
        if (stream) {
          stop();
          $("mic").textContent = "Start microphone";
          return;
        }
        try {
          $("mic").disabled = true;
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (closed) return stop();
          ctx = new AudioContext();
          const node = ctx.createAnalyser();
          ctx.createMediaStreamSource(stream).connect(node);
          const x = new Float32Array(node.fftSize);
          $("mic").textContent = "Stop microphone";
          id = setInterval(() => {
            node.getFloatTimeDomainData(x);
            const hz = pitch(x, ctx.sampleRate);
            let delta = 69 + 12 * Math.log2(hz / 440) - Number($("notePitch").value);
            delta -= 12 * Math.round(delta / 12);
            $("score").textContent = hz ? Math.round(hz) + " Hz \xB7 " + Math.max(0, Math.round(100 - 100 * Math.abs(delta))) + "/100" : "Listening\u2026";
          }, 150);
        } catch {
          stop();
          if (!closed) $("score").textContent = "Microphone unavailable";
        } finally {
          if (!closed) $("mic").disabled = false;
        }
      };
      return () => {
        closed = true;
        clearInterval(lyric);
        stop();
      };
    }
    return { panel, change };
  }

  // listening/stage.js
  var worlds = ["Interstellar", "Tokyo midnight", "Deep ocean", "Event horizon", "Mumbai monsoon", "Northern lights", "Solar flare", "The void", "Infinite tunnel", "Floating Earth"];
  function stage(api2, root, feat, map) {
    const { audio: audio2, current: current2, tracks: tracks2, play: play2, lines } = api2;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let scene = get("scene", 0), raf, last = 0, angle = 0, points = [], drag, freeze = motion.matches;
    root.innerHTML = '<div class="spread"><h2>' + (map ? "Music map" : "Worlds") + '</h2><select id="scene" aria-label="Scene">' + worlds.map((s, i) => '<option value="' + i + '">' + s + "</option>").join("") + '</select><button id="motion">' + (freeze ? "Animate" : "Freeze") + '</button><button id="screen">Expand</button></div><div class="space"><canvas id="sky"></canvas><div id="caption"></div></div><p id="legend"></p>';
    const $ = (id) => root.querySelector("#" + id), canvas = $("sky"), ctx = canvas.getContext("2d"), space = canvas.parentElement;
    $("scene").hidden = map;
    const reduce = () => {
      if (!motion.matches) return;
      freeze = true;
      $("motion").textContent = "Animate";
    };
    if (!map) motion.addEventListener?.("change", reduce);
    const picker = $("scene");
    let manual = scene;
    let follow = !map && get("worlds-follow", get("scene", null) === null);
    if (!map) {
      picker.insertBefore(new Option("Auto · Follow song", "auto"), picker.firstChild);
      picker.setAttribute("aria-label", "Scene · Auto follows the song");
      picker.parentElement.querySelector("h2").style.width = "100%";
    }
    picker.value = follow ? "auto" : manual;
    function select(value) {
      follow = value === "auto";
      if (!follow) manual = scene = Number(value);
      picker.value = follow ? "auto" : manual;
      try {
        save("worlds-follow", follow);
        if (!follow) save("scene", manual);
      } catch { /* Keep the selection for this visit. */ }
    }
    picker.onchange = () => select(picker.value);
    // Energy and brightness describe the whole song. Do not switch on individual drum hits.
    function chooseWorld(level, bright, bpm, minor) {
      if (level < .18) return 7;
      if (level < .36) return bright > .42 ? 5 : 2;
      if (level < .56) return minor ? 4 : bright > .48 ? 9 : 0;
      if (level < .76) return bpm >= 118 ? 1 : 3;
      return bpm >= 136 ? 8 : 6;
    }
    function tune(song) {
      const audio = audio2;
      const sample = feat(song);
      const f = sample && !sample.estimated ? sample : null;
      const measured = Number.isFinite(f?.energy);
      const level = measured ? Math.min(1, Math.max(0, f.energy)) : 0;
      const bpm = Number.isFinite(f?.bpm) && f.bpm > 0 ? f.bpm : 0;
      const bright = Number.isFinite(f?.brightness) ? f.brightness : .4;
      const minor = f?.keyConfident !== false && (f?.mode === "minor" || String(f?.key).endsWith("m"));
      const tuned = follow && measured;
      scene = tuned ? chooseWorld(level, bright, bpm, minor) : manual;
      const keyed = f?.root >= 0 && f.root < 12 && Number.isInteger(f.root) && f.keyConfident !== false;
      const hue = keyed ? f.root * 30 : tuned ? 220 + bright * 120 : 18;
      const speed = tuned ? (.45 + level * .7) * (bpm ? Math.min(1.55, Math.max(.65, bpm / 110)) : 1) : 1;
      const at = audio.currentTime;
      const playing = !!song && !freeze && !audio.paused && !audio.ended;
      // Sonic also synthesizes frames for unmeasured songs. Only use its hardware tap.
      const sonic = window.AfterhoursSonic;
      const live = playing && sonic?.live?.() ? sonic.frame() : null;
      const pulse = f?.pulse;
      const span = Math.min(audio.duration, 120);
      const envelope = playing && pulse?.length && at < span
        ? pulse[Math.floor(at / span * pulse.length)] / 100 : null;
      // A tempo pulse only estimates beat spacing, not the recording's beat phase.
      const beat = tuned && playing && bpm ? Math.pow(.5 + .5 * Math.cos(at * bpm * Math.PI / 30), 4) : 0;
      const base = live?.energy ?? envelope ?? (tuned && playing ? level * .4 : 0);
      const energy = Math.min(1, base + (tuned ? .28 * (live?.beatPulse ?? beat) : 0));
      const detail = [worlds[scene]];
      if (tuned) {
        detail.push(Math.round(level * 100) + "% energy");
        if (bpm) detail.push("≈" + Math.round(bpm) + " BPM");
        if (keyed && f.key) detail.push(f.key);
      } else if (follow) detail.push("No song analysis");
      detail.push(freeze ? "Frozen" : live ? "Live audio" : envelope != null ? "Audio envelope" :
        tuned && playing && bpm ? "Tempo pulse" : "Ambient");
      const text = detail.join(" · ");
      if ($("legend").textContent !== text) $("legend").textContent = text;
      return { speed, hue, energy, tuned };
    }
    $("motion").onclick = () => {
      freeze = !freeze;
      $("motion").textContent = freeze ? "Animate" : "Freeze";
    };
    $("screen").onclick = () => {
      space.classList.toggle("wide");
      $("screen").textContent = space.classList.contains("wide") ? "Collapse" : "Expand";
    };
    const rand = (n) => Math.abs(Math.sin(n * 382.25) * 137.73) % 1;
    function circle(x, y, r, c) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0, r), 0, 7);
      ctx.fill();
    }
    function line(x, y, u, v, c, width = 1) {
      ctx.strokeStyle = c;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.stroke();
    }
    const mapLibrary = map ? tracks2().slice(0, 1200) : [];
    let time = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (now - last < (freeze ? 300 : 33)) return;
      const visual = map ? null : tune(current2());
      if (!freeze) time += (visual?.speed ?? 1) * Math.min(0.08, (now - last) / 1e3);
      last = now;
      const w = canvas.clientWidth, h = canvas.clientHeight, c = w / 2, d = h / 2, m = Math.min(c, d), t = time;
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.fillStyle = "#05050b";
      ctx.fillRect(0, 0, w, h);
      const { index, lines: words } = lines();
      $("caption").textContent = map ? "" : words[index]?.text || current2()?.title || "";
      if (map) {
        const library2 = mapLibrary, rot = angle + t * 0.07;
        points = library2.map((song, i) => {
          const a = feat(song), theta = rot + (a?.bpm ?? 60 + rand(i) * 120) * 0.046, r = m * (a?.energy != null ? 0.22 + 0.55 * a.energy : 0.94), z = Math.sin(theta) * r, k = 1 + z / (m * 4);
          return { x: c + Math.cos(theta) * r * k, y: d + ((a?.root ?? rand(i) * 12) - 6) * m * 0.1 + z * 0.24, z, song, a, k };
        }).sort((u, v) => u.z - v.z);
        for (const { x, y, k, song, a } of points) {
          circle(x, y, k * (song === current2() ? 11 : 6), a ? "hsl(" + a.root * 30 + " 90% 72%)" : "#898997");
          if (song === current2() || points.length < 12) {
            ctx.fillStyle = "#fff";
            ctx.font = "12px DM";
            ctx.fillText(song.title, Math.min(w - 95, x + 10), y, 90);
          }
        }
        $("legend").textContent = "Drag to rotate \xB7 Tap a song to play \xB7 Tempo sets angle, energy sets radius, key sets color. Gray tracks are unmeasured.";
        return;
      }
      const { energy, hue, tuned } = visual;
      const tint = (fallback, offset = 0) => tuned ? "hsl(" + (hue + offset) + " 90% 73%)" : fallback;
      const windows = tint(scene === 1 ? "#fe56d8" : "#ffa55e");
      const dust = tint("white", 28);
      if (scene !== 7) for (let i = 1; i < 240; i++) circle(rand(i) * w, (rand(i + 12) * h + t * 3) % h, rand(i) * 1.3, "#ffffff70");
      if ([0, 3, 6, 9].includes(scene)) {
        const r = m * (0.39 + 0.12 * energy), color = tuned ? hue : scene === 9 ? 205 : scene === 6 ? 26 : hue;
        const g = ctx.createRadialGradient(c, d, 0, c, d, m * 1.3);
        g.addColorStop(0, "hsl(" + color + " 95% 60%)");
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        circle(c, d, r, scene === 9 ? "#21538b" : scene === 6 ? tint("#ffb343", 30) : "#020206");
        for (let i = 0; i < 1100; i++) {
          const a = rand(i) * 6.28 + t * 0.35, b = rand(i + 41), radius = r * (1 + b * (scene === 3 ? 1.8 : 1.1));
          if (scene === 9) {
            const x = Math.sin(a) * Math.cos(b * 3.14 - 1.57), y = Math.sin(b * 3.14 - 1.57);
            if (Math.cos(a) > 0 && Math.sin(12 * x + t) + Math.cos(y * 14) > 0) circle(c + x * r, d + y * r, 2, "#6dd9b4");
          } else if (scene === 6) {
            line(c + Math.cos(a) * r, d + Math.sin(a) * r, c + Math.cos(a) * radius * 0.87, d + Math.sin(a) * radius * 0.87, "#ff953029");
          } else {
            const x = Math.cos(a) * radius, y = Math.sin(a) * radius * (scene === 3 ? 0.65 : 0.18);
            if (y > 0 || x * x + y * y > r * r) circle(c + x, d + y - x * 0.23, 1 + b, "hsla(" + (color + 50 * b) + " 100% 75% / .66)");
          }
        }
      } else if (scene === 1 || scene === 4) {
        for (let i = 0; i < 50; i++) {
          const x = i * w / 48, y = h * (0.22 + 0.55 * rand(i));
          ctx.fillStyle = "#121327";
          ctx.fillRect(x, y, w / 45, h - y);
          for (let j = y + 6; j < h; j += 12) if (rand(i + j) > 0.35) line(x + 3, j, x + w / 65, j, windows, 2);
        }
        for (let i = 0; i < 350; i++) {
          let x = rand(i) * w, y = (rand(100 + i) * h + t * (scene === 1 ? 280 : 85)) % h;
          line(x, y, x - 3, y + 8 + energy * 20, "#96cfff55");
        }
      } else if (scene === 5 || scene === 2) {
        for (let i = 0; i < w; i += 3) {
          const y = d + m * 0.44 * Math.sin(i * 8e-3 + t) + m * 0.18 * Math.cos(i * 0.02 - t);
          line(i, y, i, y + (scene === 2 ? 1 : -1) * m * (0.45 + energy + rand(i) * 0.35), "hsla(" + (tuned ? hue + i / w * 60 : scene === 2 ? 195 : 140 + i / w * 120) + " 90% 65% / .26)", 3);
        }
        if (scene === 2) for (let i = 0; i < 80; i++) circle(rand(i) * w, h - (t * 22 + rand(i + 8) * h) % h, rand(i) * 4, "#7fffee90");
      } else for (let i = 0; i < 400; i++) {
        const a = rand(i) * 6.28 + t * 0.12, r = ((rand(i + 7) + t * 0.16) % 1) ** 2 * Math.max(w, h);
        if (scene === 7) circle(c + Math.cos(a) * r, d + Math.sin(a) * r, rand(i + 6) * 2 + energy, dust);
        else line(c + Math.cos(a) * r, d + Math.sin(a) * r, c + Math.cos(a) * (r * 1.12 + energy * 20), d + Math.sin(a) * (r * 1.12 + energy * 20), "hsl(" + (hue + i % 90) + " 90% 65%)", 2);
      }
    }
    canvas.onpointerdown = (e) => {
      drag = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointerup = (e) => {
      const dx = e.clientX - drag;
      if (Math.abs(dx) > 12) {
        if (map) angle += dx / 90;
        else {
          select((scene + (dx < 0 ? 1 : worlds.length - 1)) % worlds.length);
        }
        return;
      }
      if (map) {
        const hit = points.slice().reverse().find((p) => Math.hypot(p.x - e.offsetX, p.y - e.offsetY) < 19);
        if (hit) play2([hit.song]);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      motion.removeEventListener?.("change", reduce);
      cancelAnimationFrame(raf);
    };
  }

  // listening/link.js
// One explicitly paired peer, no discovery server and no audio transfer.
function linkDevices(api) {
  let pc,
    channel,
    host,
    loop,
    connection = "Disconnected",
    code = "",
    reaction = "",
    sync = false;
  const { audio, tracks, current, toggle, prev, next, play } = api;
  const key = (t) => (t ? JSON.stringify([t.title, t.artist]) : "");
  const lookup = (k) => tracks().find((t) => key(t) === k);
  const $ = (id) => document.getElementById(id);
  function status(s) {
    connection = s;
    if ($("linkState")) $("linkState").textContent = s;
  }
  function send(payload) {
    if (channel?.readyState === "open") channel.send(JSON.stringify(payload));
  }
  function snapshot() {
    send({
      type: "state",
      track: key(current()),
      playing: !audio.paused,
      time: audio.currentTime,
      rate: audio.playbackRate,
    });
  }
  // The host owns the board. Peers can vote only for themselves.
  let board=[], mine=null, theirs=null, allowRemote=false, voting=true;
  function resetRoom(){
    board=[];mine=theirs=null;allowRemote=false;voting=true;
    renderRoom();
  }
  function publish(){
    send({type:"board",board,voting,allowRemote});
    renderRoom();
  }
  function addSong(track,guest){
    if(!host||!voting||typeof track!=="string"||track.length>700||!lookup(track))return;
    const existing=board.find(x=>x.track===track);
    if(existing)existing[guest?"guest":"host"]=true;
    else if(board.length<20)board.push({track,host:!guest,guest});
    publish();
  }
  function roomMessage(p){
    if(p.type==="board"&&!host&&Array.isArray(p.board)){
      board=p.board.slice(0,20).filter(x=>typeof x?.track==="string"&&x.track.length<=700)
        .map(x=>({track:x.track,guest:x.guest===true,host:x.host===true}));
      voting=p.voting===true;allowRemote=p.allowRemote===true;
    }else if(p.type==="suggest"&&host){
      addSong(p.track,true);
      if(!lookup(p.track))send({type:"missing"});
    }else if(p.type==="vote"&&host&&voting){
      const row=board.find(x=>x.track===p.track);
      if(row){row.guest=p.vote===true;publish()}
    }else if(p.type==="missing"&&!host){
      if($("duetFeedback"))$("duetFeedback").textContent="The host does not have this track.";
    }else if(p.type==="compare"&&Array.isArray(p.likes)){
      theirs=new Set(p.likes.slice(0,30).filter(x=>typeof x==="string"&&x.length<=700));
    }else return false;
    renderRoom();
    return true;
  }
  function renderRoom(){
    const container=$("duet");
    if(!container)return;
    const online=channel?.readyState==="open";
    container.hidden=!online;
    $("guestControls").hidden=!online||host;
    $("rPrev").disabled=$("rToggle").disabled=$("rNext").disabled=!allowRemote;
    $("rAdd").disabled=!voting;
    $("blend").disabled=$("reaction").disabled=!online;
    if(!online){$("duetBoard").replaceChildren();$("duetFeedback").textContent="";$("duetHits").textContent="";$("duetSearch").value="";$("duetMatch").textContent="";return}
    $("duetHost").hidden=!host;
    $("duetAllow").checked=allowRemote;$("duetVote").checked=voting;
    $("duetSearch").disabled=!voting;
    $("duetLabel").textContent=voting?"Suggest a song · up to 20 picks":"Voting paused by host";
    const out=$("duetBoard");out.replaceChildren();
    function action(parent,label,fn){
      const b=document.createElement("button");b.textContent=label;b.onclick=fn;parent.append(b);
    }
    const points=x=>Number(x.host)+Number(x.guest);
    for(const item of [...board].sort((a,b)=>points(b)-points(a))){
      const row=document.createElement("div"), name=document.createElement("span");
      row.className="airLine";
      const t=lookup(item.track);
      let title="Unavailable";
      try{const parts=JSON.parse(item.track);if(Array.isArray(parts))title=parts.filter(x=>typeof x==="string").join(" · ")}catch{}
      name.textContent=title+" · "+points(item)+"/2";name.style.overflowWrap="anywhere";row.append(name);
      const side=host?"host":"guest";
      if(voting)action(row,item[side]?"Undo vote":"Vote",()=>{
        if(host){item.host=!item.host;publish()}
        else send({type:"vote",track:item.track,vote:!item.guest});
      });
      if(host){
        const drop=()=>{board=board.filter(x=>x!==item);publish()};
        if(t)action(row,"Add to queue",()=>{api.enqueue(t);drop()});
        action(row,"Dismiss",drop);
      }
      out.append(row);
    }
    function suggest(){
      const query=$("duetSearch").value.trim().toLowerCase(), list=$("duetHits");
      list.replaceChildren();
      if(!voting||!query)return;
      for(const t of tracks().filter(t=>key(t).toLowerCase().includes(query)).slice(0,5)){
        action(list,t.title+" · "+t.artist,()=>{
          if(board.length>=20)return $("duetFeedback").textContent="Board full. Ask the host to clear a pick.";
          if(host)addSong(key(t),false);else send({type:"suggest",track:key(t)});
          $("duetSearch").value="";list.replaceChildren();$("duetFeedback").textContent="Suggestion sent.";
        });
      }
    }
    $("duetSearch").oninput=suggest;suggest();
    $("duetAllow").onchange=e=>{if(host){allowRemote=e.target.checked;publish()}};
    $("duetVote").onchange=e=>{if(host){voting=e.target.checked;publish()}};
    $("duetShare").onclick=()=>{
      mine=new Set(api.likes().map(key).filter(k=>k.length<=700).slice(0,30));
      send({type:"compare",likes:[...mine]});renderRoom();
    };
    const match=$("duetMatch");
    match.textContent=mine?"Waiting for your partner to share.":theirs?"Your partner shared favorites. Share yours to compare.":"";
    if(mine&&theirs){
      const common=[...mine].filter(x=>theirs.has(x)), union=new Set([...mine,...theirs]);
      match.textContent=union.size?common.length+" shared out of "+union.size+" distinct favorites · "+Math.round(common.length*100/union.size)+"% overlap":"Neither device shared any favorites.";
      const songs=common.map(lookup).filter(Boolean);
      if(songs.length){
        const names=document.createElement("p");names.textContent=songs.map(t=>t.title).join(" · ");match.append(names);
        action(match,"Save our matches",()=>api.saveList("Duet · shared favorites",songs));
      }
    }
  }
  function receive({ data }) {
    if (typeof data !== "string" || data.length > 50000) return;
    let p;
    try {
      p = JSON.parse(data);
    } catch {
      return;
    }
    if (!p?.type || roomMessage(p)) return;
    const t = lookup(p.track);
    if (p.type === "heart") {
      reaction = "♥";
      status("Connected · " + reaction);
      return;
    }
    if (p.type === "blend" && Array.isArray(p.likes)) {
      const theirs = p.likes.slice(0, 100).map(lookup).filter(Boolean),
        mine = api.likes();
      const mix = [
        ...new Set(
          Array.from(
            { length: Math.max(mine.length, theirs.length) },
            (_, i) => [mine[i], theirs[i]],
          )
            .flat()
            .filter(Boolean),
        ),
      ];
      if (mix.length) api.saveList("Our blend", mix);
      status("Blend saved · " + mix.length + " matches");
      return;
    }
    if (host) {
      if (p.type === "enqueue" && t) return addSong(p.track,true);
      if (!allowRemote) return;
      if (p.type === "toggle") toggle();
      if (p.type === "prev") prev();
      if (p.type === "next") next();
      return;
    }
    if (p.type !== "state") return;
    status(t ? "Host · " + t.title : "No matching local song");
    if (!sync || !t) return;
    if (current() !== t) play([t]);
    if (
      Number.isFinite(p.time) &&
      p.time >= 0 &&
      Math.abs(audio.currentTime - p.time) > 0.8
    )
      audio.currentTime = p.time;
    if (Number.isFinite(p.rate) && p.rate >= 0.5 && p.rate <= 2)
      audio.playbackRate = p.rate;
    if (!p.playing) audio.pause();
    else if (audio.paused)
      audio.play().catch(() => status("Press Play once to allow sync"));
  }
  function bind(c) {
    channel = c;
    c.onmessage = e => {if(channel===c)receive(e)};
    c.onopen = () => {
      if(channel!==c)return;
      renderRoom();
      status("Connected");
      if (host) {
        publish();snapshot();
        loop = setInterval(snapshot, 1500);
      }
    };
    c.onclose = () => {
      if (channel === c) {
        clearInterval(loop);
        resetRoom();status("Disconnected");
      }
    };
  }
  function stop() {
    clearInterval(loop);
    channel?.close();
    pc?.close();
    channel = pc = null;
    resetRoom();
    code = "";
    sync = false;
    status("Disconnected");
    if ($("outgoing")) $("outgoing").value = "";
  }
  async function gather() {
    const session = pc;
    await session.setLocalDescription();
    if (session.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        session.onicegatheringstatechange = () => {
          if (session.iceGatheringState === "complete") resolve();
        };
        setTimeout(resolve, 4500);
      });
    if (session !== pc) return;
    if (!session.localDescription?.sdp?.includes("a=candidate:")) {
      stop();
      status("No network address available. Check local network permissions and try again on the same Wi-Fi.");
      return;
    }
    code = JSON.stringify(session.localDescription);
    if ($("outgoing")) $("outgoing").value = code;
    status(host ? "Share offer, then paste answer" : "Share answer with host");
  }
  function panel(root) {
    root.innerHTML =
      '<h2>Afterhours Connect</h2><p>Pair two trusted devices on the same network. Host shares playing titles and approves queue picks. Remote playback controls start off. Exchange codes privately. They contain network details. No audio is sent.</p><div class="choices"><button id="host">Create offer</button><button id="accept">Answer offer</button><button id="finish">Apply answer</button><button id="disconnect">Disconnect</button></div><textarea id="incoming" placeholder="Paste the other device’s code"></textarea><textarea readonly id="outgoing" placeholder="Your code"></textarea><button id="copyCode">Copy code</button><p id="linkState"></p><article id="guestControls"><h4>Guest controls</h4><div class="choices"><button id="rPrev">Previous</button><button id="rToggle">Play / pause</button><button id="rNext">Next</button><button id="rAdd">Suggest current song</button></div><label><input id="follow" type="checkbox"> Listen along using matching local tracks</label></article><div class="choices"><button id="reaction">♥ React</button><button id="blend">Share favorites for Blend</button></div><p>Blend sends up to 100 favorite titles and artists to your paired device. It saves matching songs there as a playlist.</p>';
    root.insertAdjacentHTML("beforeend",`<article id="duet" hidden><h3>Duet · shared picks</h3>
      <div id="duetHost"><label><input id="duetVote" type="checkbox"> Allow voting</label>
      <label><input id="duetAllow" type="checkbox"> Allow guest playback controls</label></div>
      <p id="duetLabel"></p><input id="duetSearch" type="search" placeholder="Suggest from my library" aria-label="Suggest from my library">
      <div class="airLine" id="duetHits"></div><p role="status" id="duetFeedback"></p><div id="duetBoard"></div>
      <h3>Taste overlap</h3><p>Compare up to 30 favorite titles and artists from each device. Both must share to see the match rate. Disconnect clears the board and comparison. Saved playlists remain.</p>
      <button id="duetShare">Share up to 30 favorites</button><div id="duetMatch"></div></article>`);
    renderRoom();
    $("outgoing").value = code;
    status(connection);
    $("follow").checked = sync;
    $("follow").onchange = (e) => (sync = e.target.checked);
    const read = (type) => {
      const d = JSON.parse($("incoming").value);
      if (d?.type !== type || typeof d.sdp !== "string") throw Error();
      return d;
    };
    function run(id, fn) {
      $(id).onclick = async () => {
        try {
          await fn();
        } catch {
          status("Pairing failed. Check the code and network.");
        }
      };
    }
    function start(isHost) {
      stop();
      host = isHost;
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.ondatachannel = (e) => bind(e.channel);
      pc.onconnectionstatechange = () => {
        if (pc?.connectionState === "failed") stop();
      };
    }
    run("host", async () => {
      start(true);
      bind(pc.createDataChannel("remote"));
      await gather();
    });
    run("accept", async () => {
      const offer = read("offer");
      start(false);
      await pc.setRemoteDescription(offer);
      await gather();
    });
    run("finish", () => pc.setRemoteDescription(read("answer")));
    $("disconnect").onclick = stop;
    $("copyCode").onclick = () => {
      $("outgoing").select();
      navigator.clipboard?.writeText(code).catch(() => {});
    };
    for (const [id, type] of Object.entries({
      rPrev: "prev",
      rToggle: "toggle",
      rNext: "next",
      rAdd: "suggest",
      reaction: "heart",
    }))
      $(id).onclick = () => send({ type, track: key(current()) });
    $("blend").onclick = () =>
      send({ type: "blend", likes: api.likes().slice(0, 100).map(key) });
  }
  return { panel };
}

  // listening/studio-plus.js
  function studio(api2) {
    const { audio: audio2, tracks: tracks2, current: current2, play: play2, toggle: toggle2, prev, next: next2, toast: toast2, esc: esc2, fmt: fmt2 } = api2;
    const $ = (id) => document.getElementById(id), log2 = api2.log || journal(audio2, toast2), feat = log2.feature;
    const FX = effects(api2), hub = $("plus"), content = $("surface");
    let page = "DNA", days = 30, date = "", timer, focus = 0, cleanup = () => {
    }, scanText = "", period = "all";
    const active = () => {
      const a = tracks2(), real = a.filter((t) => !t.demo);
      return real.length ? real : a;
    };
    const byId = (id) => tracks2().find((t) => t.id === id);
    const link = linkDevices(api2);
    const pct = (n) => n == null ? "\u2014" : Math.round(n * 100) + "%";
    const duration = (n) => n >= 3600 ? (n / 3600).toFixed(1) + " h" : n >= 60 ? Math.round(n / 60) + " min" : Math.floor(n) + " s";
    const btn = (id, name) => '<button id="' + id + '">' + name + "</button>";
      // Daily Radio. Scores are private to this origin. No changes to the play log.
  function dailyRadio(player, history, allow) {
    const modes = [
      ['Your hour',null,'Favorites and songs you return to around this time'],
      ['Sunday reads',.24,'Low energy for a quiet chapter'],
      ['Deep work',.4,'Steady energy for a coding block'],
      ['Training',.86,'Higher energy for a run or a gym session'],
      ['After midnight',.31,'Familiar voices and softer sounds']
    ];
    const today = () => new Date().toDateString();
    const suggest=()=>{const d=new Date(),h=d.getHours();return h<5||h>=22?4:d.getDay()===0&&h<12?1:0};
    let mode=suggest();
    let seed=0, muted=[], depth=35, day=today();
    try {
      const saved=JSON.parse(localStorage.getItem('ah:radio-v1'));
      if(saved?.day===day && Array.isArray(saved.muted)) muted=saved.muted;
      if([0,35,75].includes(saved?.depth)) depth=saved.depth;
    } catch {}
    const write=()=>{try{localStorage.setItem('ah:radio-v1',JSON.stringify({day,muted,depth}))}catch{player.toast('Radio changes apply to this visit only')}};
    const css=document.createElement('style');
    css.textContent=`
    #plus .airCover{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:5px;width:100%;text-align:left;box-sizing:border-box;background:radial-gradient(ellipse at 86% 0,#f3aa7a,transparent 32%),linear-gradient(112deg,#211934 10%,#673d91 70%,#dc687c);color:white;border:1px solid #ffffff28;border-radius:20px;padding:20px;margin:14px 0;white-space:normal}
    #plus .airCover:after{content:"";z-index:-1;position:absolute;width:clamp(138px,28%,290px);aspect-ratio:1;right:-4%;top:50%;transform:translateY(-50%);border-radius:50%;background:radial-gradient(circle,#231936 2%,#ffd4a3 2.5% 18%,#180f27 19% 23%,transparent 24%),conic-gradient(#29132e,#ab799b,#191129,#180f22,#83527b,#201327);box-shadow:0 0 0 6px #ffffff1c,0 0 0 16px #ffffff0f,0 0 0 30px #ffffff0c}
    #plus .airCover small{font:750 10px system-ui;letter-spacing:2px;color:#ffe0bf}
    #plus .airCover b{font:800 clamp(22px,4vw,38px)/1.12 system-ui;letter-spacing:-.045em;max-width:72%}
    #plus .airCover span{max-width:68%;font:500 13px/1.45 system-ui;color:#f4eaff}
    #plus .airLine{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:12px 0}
    #plus .airLine button[aria-pressed=true],#plus button.airPlay{background:#e7d4ff;color:#251738}
    #plus .airRow{display:flex;align-items:center;gap:7px;padding:10px 0;border-bottom:1px solid #ffffff17}
    #plus .airRow button{padding:0 10px;min-width:40px}
    #plus .airRow div{flex:1;min-width:0;overflow-wrap:anywhere}
    #plus .airRow small{display:block;color:#c5bbd2;font-size:12px;line-height:1.5}
    #plus .airRow b{font-size:15px}
    #plus .airRow em{color:#edcfae;font:500 12px system-ui}
    #plus .airNote{font:500 13px/1.55 system-ui;color:#cbc2d7}
    `;
    document.head.append(css);
    const refresh=window.afterhoursShelf({
      modes,initial:mode,open,toast:player.toast,
      choose(index,start){
        dayCheck();
        mode=index;
        headline();
        if(start){
          const items=radio(true);
          if(items.length){
            player.play(items,true);
            player.toast('Playing '+modes[mode][0]);
            return;
          }
        }
        open('Radio');
      }
    });
    const headline=()=>refresh(mode);
    headline();
    function dayCheck(){
      if(today()!==day){day=today();muted=[];seed=0;mode=suggest();headline()}
    }
    function radio(quick=false){
      dayCheck();
      const now=Date.now(), hr=new Date(now).getHours();
      const events=history.events().filter(e=>e.listenedSeconds>0 && e.startedAt<=now && now-e.startedAt<90*86400000);
      const stats=new Map(), likes=new Set(player.likes().map(t=>t.id));
      for(const e of events){
        const a=stats.get(e.idTrack)||{seconds:0,hour:0,last:0,skip:0};
        const diff=Math.abs((e.localHour??new Date(e.startedAt).getHours())-hr);
        a.seconds+=Number(e.listenedSeconds);
        if(Math.min(diff,24-diff)<=1 && !e.earlySkip)a.hour++;
        if(e.earlySkip)a.skip++;
        a.last=Math.max(a.last,e.startedAt);
        stats.set(e.idTrack,a);
      }
      const eligible=allow(), pool=active().filter(eligible);
      const seen=new Set(), escape=s=>player.esc(String(s??''));
      const candidates=pool.filter(t=>!seen.has(t.id)&&seen.add(t.id)).map(t=>({t,a:stats.get(t.id),energy:history.feature(t)?.energy}));
      const rules=new Map(), undo=[];
      const key=m=>'ah:station-v1:'+m;
      function preferences(m){
        if(!rules.has(m)){
          try{rules.set(m,new Map(JSON.parse(localStorage.getItem(key(m))||'[]')))}
          catch{rules.set(m,new Map())}
        }
        return rules.get(m);
      }
      function changeRule(id,value,remember=true){
        const prefs=preferences(mode);
        if(remember)undo.push({mode,id,old:prefs.get(id)});
        if(value)prefs.set(id,value);else prefs.delete(id);
        try{localStorage.setItem(key(mode),JSON.stringify([...prefs]))}
        catch{player.toast('Station edits last for this visit only')}
        draw();
      }
      function results(ids){
        const subset=events.filter(e=>ids.has(e.idTrack));
        const known=subset.filter(e=>e.duration>0);
        return subset.length?subset.length+' starts · '+Math.round(100*subset.filter(e=>e.earlySkip).length/subset.length)+'% skips · '+(known.length?Math.round(100*known.filter(e=>!e.earlySkip&&e.listenedSeconds>=e.duration*.8).length/known.length)+'% finished':'lengths unknown'):'No recorded starts';
      }
      function draw(){
        const prefs=preferences(mode);
        const [name,target,hint]=modes[mode], excluded=new Set(muted);
        const ranked=candidates.filter(x=>!excluded.has(x.t.id)&&prefs.get(x.t.id)!=="Never").map(({t,a,energy})=>{
          const liked=likes.has(t.id), fresh=!a&&!liked;
          const measured=target!==null&&Number.isFinite(energy);
          const close=measured?1-Math.abs(energy-target):0;
          let n=17;
          for(const c of day+':'+seed+':'+mode+':'+t.id)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
          n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;
          n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;
          const vote=prefs.get(t.id);
          const score=(vote==='More'?6:vote==='Less'?-6:0)+(liked?(mode===4?4:2):0)+(a?Math.min(3,Math.log1p(a.seconds/90))+Math.min(3,a.hour)*(mode===0?1.5:.35)-Math.min(5,a.skip*1.5)-(now-a.last<3600000?4:0):0)+(measured?8*(close-.45):0)+n/4294967296*2;
          const reason=[vote?('You chose '+vote):'',measured?Math.round(energy*100)+'% energy':'',liked?'Favorite':'',a?.hour?a.hour+' plays near this hour':a?Math.max(0.1,Math.round(a.seconds/6)/10)+' min in 90 days':fresh?'No plays logged in 90 days':''].filter(Boolean).join(' · ');
          return {t,score,fresh,reason};
        }).sort((a,b)=>b.score-a.score);
        const list=[];
        while(ranked.length&&list.length<15){
          const newSlot=Math.round((list.length+1)*depth/100)>Math.round(list.length*depth/100);
          const spaced=x=>!list.slice(-2).some(y=>y.t.artist===x.t.artist);
          let i=ranked.findIndex(x=>x.fresh===newSlot&&spaced(x));
          if(i<0)i=ranked.findIndex(x=>x.fresh===newSlot);
          if(i<0)i=ranked.findIndex(spaced);
          list.push(ranked.splice(Math.max(0,i),1)[0]);
        }
        const items=list.map(x=>x.t);
        if(quick)return items;
        const controls=(key,labels,selected)=>labels.map(([value,label])=>'<button data-'+key+'="'+value+'" aria-pressed="'+(selected===value)+'">'+label+'</button>').join('');
        content.innerHTML='<div class="airCover"><small>DAILY RADIO / '+items.length+' TRACKS</small><b>'+name+'</b><span>'+hint+'</span></div>'+
        '<div class="airLine">'+controls('station',modes.map(([label],i)=>[i,label]),mode)+'</div>'+
        '<div class="airLine"><span class="airNote">Discovery</span>'+controls('depth',[[0,'Familiar'],[35,'Blend'],[75,'Explore']],depth)+'</div>'+
        '<div class="airLine">'+(items.length?'<button class="airPlay" id="airStart">▶ Play station</button><button id="airSave">Save playlist</button><button id="airMix">Remix</button>':'')+(muted.length?'<button id="airUndo">Undo snooze</button>':'')+'</div>'+
        '<div class="airNote">'+(!items.length?'No picks available. Reset station preferences, undo snoozes or add tracks to this library. ':!events.length?'Starting with your library until you log some plays. ':'')+
        (target!==null&&!candidates.some(x=>Number.isFinite(x.energy))?'Energy unavailable. Using history and favorites. ':'')+
        'Your existing queue takes priority after the first song. Tap − to snooze a pick for today.</div>'+
        '<details class="airNote"><summary>How this station works</summary>Radio looks back 90 days. Favorites, listening time and plays within one hour of now lift songs. Early skips and plays in the last hour lower them. Energy targets use analyzed tracks when possible. Familiar, Blend and Explore aim for 0%, 35% and 75% unheard non-favorites, filling gaps from the rest. Discovery and snoozes stay on this device.</details>'+
        list.map(({t,reason},i)=>'<div class="airRow"><button data-hear="'+i+'" aria-label="Play '+escape(t.title)+'">▶</button><div><b>'+escape(t.title)+'</b><small>'+escape(t.artist)+'</small><em>'+reason+'</em><details class="airNote"><summary>Teach station</summary><div class="airLine">'+['More','Less','Never'].map(v=>'<button data-row="'+i+'" data-teach="'+v+'">'+v+'</button>').join('')+'</div></details></div><button data-mute="'+i+'" aria-label="Snooze '+escape(t.title)+' for today">−</button></div>').join('');
        const preferencesBox=document.createElement('details');
        preferencesBox.className='airNote';
        const edited=[...prefs];
        preferencesBox.innerHTML='<summary>Station preferences ('+edited.length+') · Compare history</summary><p>More and Less adjust the ranking. Never removes a song from this station only. Changes stay in this browser.</p>'+
          edited.map(([id,v],i)=>'<div class="airRow"><div>'+escape(pool.find(t=>t.id===id)?.title||'Unavailable track')+' · '+escape(v)+'</div><button data-forget="'+i+'">Reset</button></div>').join('')+
          '<p>Previous 90 days for the songs in this set<br>'+results(new Set(items.map(t=>t.id)))+'</p><p>All favorite songs<br>'+results(likes)+'</p>These are past plays from all sources. Completion means at least 80% heard without an early skip, among known lengths.';
        content.querySelector('.airNote:not(span)').before(preferencesBox);
        preferencesBox.querySelectorAll('[data-forget]').forEach(b=>b.onclick=()=>changeRule(edited[b.dataset.forget][0],null));
        const recentUndo=undo.findLastIndex(u=>u.mode===mode);
        if(recentUndo>=0){
          const back=document.createElement('button');
          back.textContent='Undo station edit';back.id='undoStation';
          back.onclick=()=>{const [u]=undo.splice(recentUndo,1);changeRule(u.id,u.old,false)};
          preferencesBox.before(back);
        }
        content.querySelectorAll('[data-teach]').forEach(b=>b.onclick=()=>changeRule(items[b.dataset.row].id,b.dataset.teach));
        content.querySelectorAll('[data-station]').forEach(b=>b.onclick=()=>{mode=+b.dataset.station;headline();draw()});
        content.querySelectorAll('[data-depth]').forEach(b=>b.onclick=()=>{depth=+b.dataset.depth;write();draw()});
        content.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>{muted.push(items[b.dataset.mute].id);write();draw()});
        content.querySelectorAll('[data-hear]').forEach(b=>b.onclick=()=>player.play([items[b.dataset.hear]]));
        if($('airUndo'))$('airUndo').onclick=()=>{muted.pop();write();draw()};
        if(!items.length)return;
        $('airMix').onclick=()=>{seed++;draw()};
        $('airStart').onclick=()=>{player.play(items,true);hub.close()};
        $('airSave').onclick=()=>{player.saveList(name+' · '+day,items);$('airSave').textContent='Saved ✓';$('airSave').disabled=true};
      }
      return draw();
    }
    return radio;
  }
  // Calendar boundaries are local midnights, including across daylight-saving changes.
  function pulsePanel(player, history, eligible) {
    const now = Date.now(), midnight = new Date(now);
    midnight.setHours(0,0,0,0);
    const day = offset => new Date(midnight.getFullYear(),midnight.getMonth(),midnight.getDate()+offset);
    const label = d => d.toLocaleDateString('en',{day:'numeric',month:'short',year:'numeric'});
    const events = history.events().filter(e=>e.listenedSeconds>0 && e.startedAt>0 && e.startedAt<=now).sort((a,b)=>a.startedAt-b.startedAt);
    const escape = s => player.esc(String(s??''));
    const library = new Map(player.tracks().filter(eligible).map(t=>[t.id,t]));
    const earliest = events[0]?.startedAt || now;
    let end=0, selection=41, mix=0;
    function paint(){
      const buckets=Array.from({length:42},(_,i)=>({date:day(end-41+i),rows:[],seconds:0}));
      let i=0;
      for(const e of events){
        if(e.startedAt<buckets[0].date)continue;
        while(i<41 && e.startedAt>=buckets[i+1].date)i++;
        if(i===41 && e.startedAt>=+day(end+1))break;
        buckets[i].rows.push(e);
        buckets[i].seconds+=Number(e.listenedSeconds);
      }
      const peak=Math.max(1,...buckets.map(b=>b.seconds));
      const week=(start,stop)=>profile(buckets.slice(start,stop).flatMap(b=>b.rows),0,now);
      const recent=week(35,42), prior=week(28,35);
      const last=new Map(prior.artists);
      const gains=recent.artists.map(([name,s])=>[name,s-(last.get(name)||0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
      const activeIds=new Set(recent.songs.map(x=>x.id));
      const old=week(0,35).songs.filter(x=>!activeIds.has(x.id));
      const selected=buckets[selection];
      const rows=mix===0?selected.rows.map(e=>({id:e.idTrack,title:e.title,artist:e.artist,seconds:e.listenedSeconds})):mix===1?recent.songs:old;
      const playable=rows.map(r=>library.get(r.id)).filter(Boolean).slice(0,50);
      const title=[label(selected.date),'Weekly favorites','Lost rotation'][mix];
      const summary=recent.plays && prior.plays
        ? (gains.length?'Gaining listening time · '+gains.slice(0,3).map(([name,s])=>escape(name)+' +'+duration(s)).join(' · '):'No artist gained time this week.')
        :'Log plays in both weeks to compare artists.';
      content.innerHTML='<div class="airCover"><small>PULSE / SIX WEEKS</small><b>'+duration(recent.seconds)+'</b><span>Final 7 days · '+recent.songs.length+' tracks</span></div>'+
        '<div class="airLine"><button id="pulsePrev" '+(earliest>=+buckets[0].date?'disabled':'')+'>Earlier</button><button id="pulseNext" '+(!end?'disabled':'')+'>Later</button><span class="airNote">'+label(buckets[0].date)+' – '+label(buckets[41].date)+'</span></div>'+
        '<p class="airNote">Brighter days mean more listening. Tap a date to replay it.</p>'+
        '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px">'+buckets.slice(0,7).map(b=>'<small style="text-align:center">'+b.date.toLocaleDateString('en',{weekday:'short'})+'</small>').join('')+
        buckets.map((b,i)=>'<button data-pulse-day="'+i+'" aria-label="'+label(b.date)+', '+duration(b.seconds)+'" aria-pressed="'+(!mix&&selection===i)+'" style="padding:0;width:100%;min-width:0;border-radius:10px;color:white;background:rgba(181,100,80,'+(.09+.76*Math.sqrt(b.seconds/peak))+');border:2px solid '+(!mix&&selection===i?'#ffc299':'transparent')+'">'+b.date.getDate()+'</button>').join('')+'</div>'+
        '<p class="airNote">Final 7 days vs previous 7 · '+duration(recent.seconds)+' vs '+duration(prior.seconds)+'<br>'+summary+'</p>'+
        '<div class="airLine">'+['Day','Top tracks','Lost rotation'].map((s,i)=>'<button data-pulse-mix="'+i+'" aria-pressed="'+(mix===i)+'">'+s+'</button>').join('')+'</div>'+
        '<h3>'+title+'</h3><p class="airNote">'+['Starts in time order, including repeats.','Ranked by time heard in the final seven days.','Played earlier in these six weeks but absent in the final seven days.'][mix]+' Based on available history only.</p>'+
        (playable.length?'<div class="airLine"><button id="pulsePlay" class="airPlay">Play '+playable.length+'</button><button id="pulseSave">Save playlist</button></div>':'')+
        (rows.length?'<p class="airNote">Play and save use up to 50 available tracks.</p><div id="pulseList"></div>':'<p class="airNote" id="pulseList">No plays here yet. Try a brighter day or another mix.</p>');
      const list=$('pulseList');
      let start=0;
      function more(){
        const chunk=rows.slice(start,start+50);
        list.insertAdjacentHTML('beforeend',chunk.map((r,i)=>'<div class="airRow"><div><b>'+escape(r.title)+'</b><small>'+escape(r.artist)+' · '+duration(r.seconds)+'</small></div>'+(library.has(r.id)?'<button data-pulse-song="'+(start+i)+'" aria-label="Play '+escape(r.title)+'">▶</button>':'<small>Unavailable</small>')+'</div>').join(''));
        start+=chunk.length;
        if(start<rows.length)list.insertAdjacentHTML('beforeend','<button id="pulseMore">More tracks</button>');
      }
      more();
      list.onclick=e=>{
        if(e.target.id==='pulseMore'){e.target.remove();more();return}
        const row=rows[e.target.dataset.pulseSong], song=row&&library.get(row.id);
        if(song)player.play([song]);
      };
      $('pulsePrev').onclick=()=>{end-=42;selection=41;paint()};
      $('pulseNext').onclick=()=>{end=Math.min(0,end+42);selection=41;paint()};
      content.querySelectorAll('[data-pulse-day]').forEach(b=>b.onclick=()=>{selection=+b.dataset.pulseDay;mix=0;paint()});
      content.querySelectorAll('[data-pulse-mix]').forEach(b=>b.onclick=()=>{mix=+b.dataset.pulseMix;paint()});
      if(playable.length){
        $('pulsePlay').onclick=()=>{player.play(playable);hub.close()};
        $('pulseSave').onclick=()=>{player.saveList('Pulse · '+title+(mix?' · '+label(buckets[41].date):''),playable);$('pulseSave').textContent='Saved ✓';$('pulseSave').disabled=true};
      }
    }
    paint();
  }
  function eras(player, journal) {
    const now=Date.now(), esc=s=>player.esc(String(s??''));
    const events=journal.events().filter(e=>e.startedAt>0 && e.startedAt<=now && e.listenedSeconds>0).sort((a,b)=>a.startedAt-b.startedAt);
    const available=player.tracks().filter(radioEligible());
    const library=new Map(available.map(t=>[t.id,t]));
    const month=t=>{const d=new Date(t);return d.getFullYear()*12+d.getMonth()};
    const label=m=>new Date(Math.floor(m/12),m%12,1).toLocaleDateString('en',{month:'long',year:'numeric'});
    const groups=new Map();
    for(const e of events){
      const m=month(e.startedAt);
      if(!groups.has(m))groups.set(m,[]);
      groups.get(m).push(e);
    }
    const months=[...groups.keys()].reverse();
    let selected=months[0]??month(now);
    const noteKey='afterhours:era-notes-v1';
    function render(){
      const rows=groups.get(selected)||[], previous=groups.get(selected-1)||[];
      const p=profile(rows,0,now), q=profile(previous,0,now);
      const prior=new Map(q.artists);
      const gains=p.artists.map(([name,s])=>[name,s-(prior.get(name)||0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
      const sessions=[];
      let end=0;
      for(const e of rows){
        if(!sessions.length||e.startedAt-end>1800000)sessions.push([]);
        sessions.at(-1).push(e);
        end=Math.max(end,e.startedAt+Number(e.listenedSeconds)*1000);
      }
      const albumKey=t=>JSON.stringify([t.albumArtist||t.artist,t.album]);
      const albums=new Map(), heard=new Set(events.map(e=>e.idTrack));
      for(const t of available){
        if(!t.album||t.demo)continue;
        const k=albumKey(t);
        if(!albums.has(k))albums.set(k,[]);
        albums.get(k).push(t);
      }
      const crates=[...new Set(rows.map(e=>library.get(e.idTrack)).filter(Boolean).map(albumKey))]
        .map(k=>albums.get(k)?.filter(t=>!heard.has(t.id))).filter(a=>a?.length);
      let note='';
      try {note=JSON.parse(localStorage.getItem(noteKey)||'{}')[selected]||''}catch{}
      const title=p.artists.length?p.artists[0][0]+' era':'Your listening eras';
      const sets=[];
      function set(name,items,detail){
        const tracks=items.map(r=>library.get(r.idTrack)).filter(Boolean);
        const i=sets.push({name,items,tracks})-1;
        return '<section style="margin:12px 0;padding:16px;background:#ffffff08;border:1px solid #ffffff14;border-radius:18px;overflow-wrap:anywhere"><b>'+esc(name)+'</b><p class="airNote">'+esc(detail)+'</p><div class="airLine">'+(tracks.length?'<button data-era-play="'+i+'">▶ Play '+tracks.length+'</button><button data-era-save="'+i+'">Save playlist</button>':'')+'</div><details data-era-list="'+i+'"><summary>'+items.length+' tracks or starts</summary></details></section>';
      }
      const stamp=e=>new Date(e.startedAt).toLocaleString('en',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
      const rises=previous.length?gains.slice(0,3).map(([artist,s])=>set(artist,rows.filter(e=>e.artist===artist),'Up '+duration(s)+' from '+label(selected-1))).join(''):'';
      const picks=crates.slice(0,5).map(a=>set(a[0].album,a.map(t=>({idTrack:t.id,title:t.title,artist:t.artist})),(a[0].albumArtist||a[0].artist)+' · no starts for these tracks in available history')).join('');
      content.innerHTML='<div class="airCover"><small>MUSIC DNA / '+label(selected).toUpperCase()+'</small><b style="overflow-wrap:anywhere">'+esc(title)+'</b><span>'+duration(p.seconds)+' · '+p.plays+' starts · '+p.artists.length+' artists</span></div>'+
        '<div class="airLine"><label>Month <select aria-label="Listening month" id="eraMonth">'+(months.length?months:[selected]).map(m=>'<option value="'+m+'" '+(m===selected?'selected':'')+'>'+label(m)+'</option>').join('')+'</select></label></div>'+
        '<div class="airNote">Named for the artist you heard longest. Only months with recorded plays are listed. Current and partial months can understate listening.</div>'+
        (rows.length?'<p>Night listening '+pct(p.night)+' · Repeat starts '+pct(p.replay)+' · '+(p.bpm?p.bpm+' BPM':'Tempo unknown')+'</p>'+
        '<div class="airLine"><input maxlength="220" id="eraNote" aria-label="Memory for this month" placeholder="A memory from this month" style="min-width:0;padding:12px;flex:1"><button id="eraKeep">Save note</button></div><small class="airNote">Notes stay unencrypted in this browser. Save an empty note to delete it.</small>'+
        set('Monthly replay',p.songs.slice(0,25).map(t=>({idTrack:t.id,title:t.title,artist:t.artist,listenedSeconds:t.seconds})),'Top 25 by time heard. Playback skips unavailable tracks and respects your queue.')+
        '<h3>Artist breakthroughs</h3>'+(rises||'<p class="airNote">'+(previous.length?'No artist gained listening time.':'No recorded plays in the preceding month.')+'</p>')+
        '<h3>Unheard album tracks</h3>'+(picks||'<p class="airNote">No unheard tracks found on matching library albums.</p>')+
        '<h3>Replay a session</h3><p class="airNote">A gap of over 30 minutes after estimated listening ends starts a new session. Sessions split at month boundaries.</p><div id="eraSessions"></div>':'<p>Play a track to begin your first era.</p>');
      $('eraMonth').onchange=e=>{selected=+e.target.value;render()};
      if(!rows.length)return;
      $('eraNote').value=note;
      $('eraNote').oninput=()=>$('eraKeep').textContent='Save note';
      $('eraKeep').onclick=()=>{
        try{
          const notes=JSON.parse(localStorage.getItem(noteKey)||'{}'), value=$('eraNote').value.trim();
          if(value)notes[selected]=value;else delete notes[selected];
          localStorage.setItem(noteKey,JSON.stringify(notes));
          $('eraKeep').textContent=value?'Saved ✓':'Removed';
        }catch{player.toast('Could not save this note')}
      };
      let count=sessions.length;
      function more(){
        const host=$('eraSessions');
        for(let stop=Math.max(0,count-10);count>stop;){
          const run=sessions[--count];
          host.insertAdjacentHTML('beforeend',set(stamp(run[0]),run,duration(run.reduce((s,e)=>s+Number(e.listenedSeconds),0))+' · '+run[0].title));
        }
        if(count)host.insertAdjacentHTML('beforeend','<button id="eraMore">Earlier sessions</button>');
        host.querySelector('#eraMore')?.addEventListener('click',e=>{e.target.remove();more()});
        content.querySelectorAll('details[data-era-list]:not([data-ready])').forEach(el=>{
          el.dataset.ready='1';
          el.ontoggle=()=>{
            if(!el.open||el.childElementCount>1)return;
            el.insertAdjacentHTML('beforeend',sets[el.dataset.eraList].items.map(e=>'<div class="airRow"><div><b>'+esc(e.title)+'</b><small>'+esc(e.artist)+(e.startedAt?' · '+stamp(e):'')+(e.listenedSeconds?' · '+duration(e.listenedSeconds):'')+(!library.has(e.idTrack)?' · unavailable':'')+'</small></div></div>').join(''));
          };
        });
        content.querySelectorAll('[data-era-play]').forEach(b=>b.onclick=()=>{player.play(sets[b.dataset.eraPlay].tracks,true);hub.close()});
        content.querySelectorAll('[data-era-save]').forEach(b=>b.onclick=()=>{const a=sets[b.dataset.eraSave];player.saveList(label(selected)+' · '+a.name,a.tracks);b.disabled=true;b.textContent='Saved ✓'});
      }
      more();
    }
    render();
  }
  let curve=[30,82,45], tempo='', pins=new Map(), arcLength=8;
  function arc(player){
    const esc=s=>player.esc(String(s??''));
    const pool=active().filter(radioEligible()).map(t=>({t,f:feat(t)})).filter(x=>x.f&&!x.f.estimated&&Number.isFinite(x.f.energy));
    const lookup=new Map(pool.map(x=>[x.t.id,x]));
    const plan=[];
    let roll=0;
    const energy=x=>Math.round(100*x.f.energy);
    const bpm=x=>x.f.bpm>0?Math.round(x.f.bpm):null;
    const target=i=>{
      const t=i/Math.max(1,Math.min(arcLength,pool.length)-1)*2;
      return Math.round(t<=1?curve[0]+(curve[1]-curve[0])*t:curve[1]+(curve[2]-curve[1])*(t-1));
    };
    function rebuild(){
      plan.length=0;
      const used=new Set();
      for(const [i,id] of pins){
        if(!lookup.has(id)||i>=Math.min(arcLength,pool.length)||used.has(id))pins.delete(i);
        else used.add(id);
      }
      for(let i=0;i<Math.min(pool.length,arcLength);i++){
        const prev=plan.at(-1);
        let winner=lookup.get(pins.get(i)), low=Infinity;
        if(!winner)for(const x of pool){
          if(used.has(x.t.id))continue;
          const beat=Number(tempo)|| (prev&&bpm(prev));
          const cost=Math.abs(target(i)-energy(x))+(beat?(bpm(x)?Math.abs(beat-bpm(x))*.4:12):0)+(prev?.t.artist===x.t.artist?9:0)+(roll?Math.random()*10:0);
          if(cost<low){low=cost;winner=x}
        }
        if(!winner)break;
        plan.push(winner);used.add(winner.t.id);
      }
      paint();
    }
    function paint(){
      const chart=plan.map((x,i)=>'<i style="flex:1;height:'+Math.max(2,energy(x))+'%;background:'+(pins.has(i)?'#ffcf88':'#b198fc')+';border-radius:6px 6px 0 0"></i>').join('');
      content.innerHTML='<div class="airCover"><small>SET DESIGN / '+pool.length+' ANALYZED</small><b>Energy arc</b><span>Shape a set from measured tracks.</span></div>'+
        '<div class="airLine">'+['Start','Peak / dip','End'].map((label,i)=>'<label style="flex:1;min-width:78px">'+label+' <output>'+curve[i]+'</output><input data-arc="'+i+'" style="width:100%" type="range" min="0" max="100" value="'+curve[i]+'"></label>').join('')+'</div>'+
        '<div class="airLine"><label>Target BPM <input id="arcTempo" type="number" min="50" max="220" placeholder="Auto" value="'+tempo+'" style="width:90px;padding:8px"></label><button id="arcRebuild">Rebuild</button><button id="arcClear">Unpin all</button></div>'+
        '<div class="airNote">Up to eight tracks. Closer energy and tempo rank higher. Pins hold their positions when you rebuild. BPM is a preference and never changes playback speed.</div>'+
        (plan.length?'<div aria-hidden="true" style="height:84px;display:flex;gap:5px;align-items:end;margin:16px 0">'+chart+'</div><div class="airLine"><button id="arcPlay" class="airPlay">Play set</button><button id="arcSave">Save playlist</button></div>':'<p>Analyze tracks in Music DNA to start building a set.</p><button id="arcDNA">Open Music DNA</button>')+
        plan.map((x,i)=>{
          const last=plan[i-1], change=last&&bpm(last)&&bpm(x)?bpm(x)-bpm(last):null;
          return '<div class="airRow"><button data-audition="'+i+'" aria-label="Play '+esc(x.t.title)+'">▶</button><div><b>'+esc(x.t.title)+'</b><small>'+esc(x.t.artist)+' · '+(bpm(x)||'—')+' BPM · '+esc(x.f.key||'Key unknown')+'</small><em>Energy '+energy(x)+' / target '+target(i)+(change==null?'':' · '+(change>=0?'+':'')+change+' BPM')+'</em></div><button data-pin="'+i+'" aria-pressed="'+pins.has(i)+'">'+(pins.has(i)?'Unpin':'Pin')+'</button></div>';
        }).join('');
      content.querySelectorAll('[data-arc]').forEach(b=>b.oninput=()=>{curve[b.dataset.arc]=Number(b.value);b.previousElementSibling.textContent=b.value});
      $('arcTempo').oninput=e=>{tempo=e.target.value?Math.min(220,Math.max(50,Number(e.target.value))):''};
      $('arcRebuild').onclick=()=>{roll++;rebuild()};
      $('arcClear').onclick=()=>{pins.clear();rebuild()};
      if(!plan.length){$('arcDNA').onclick=()=>open('DNA');return}
      content.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.pin);if(pins.has(i))pins.delete(i);else pins.set(i,plan[i].t.id);paint()});
      content.querySelectorAll('[data-audition]').forEach(b=>b.onclick=()=>player.play([plan[b.dataset.audition].t]));
      $('arcPlay').onclick=()=>{player.play(plan.map(x=>x.t),true);hub.close()};
      $('arcSave').onclick=()=>{player.saveList('Energy arc · '+curve.join(' / '),plan.map(x=>x.t));$('arcSave').textContent='Saved ✓';$('arcSave').disabled=true};
    }
    rebuild();
  }
  async function tasteJournal(){
    content.textContent='Opening your taste journal…';
    try{
      const {journalView}=await import('./taste-journal.mjs?v=time-machine-1');
      if(page==='Journal' && hub.open)journalView({root:content,player:api2,log:log2,eligible:radioEligible(),site:'streaming'});
    }catch{
      if(page==='Journal')content.textContent='Could not open the journal. Check your connection and reopen this tab.';
    }
  }
  const radioEligible=() => { const ta=window.AfterhoursTasteAdapter, rules=ta?.journal()?.tasteFeedback; return t=>can(t) && rules?.[ta?.key(t)]?.value !== 'hide' };
  const pulse=()=>pulsePanel(api2,log2,radioEligible());
  const radio=dailyRadio(api2,log2,radioEligible);
  const tabs = ["DNA", "Journal", "Radio", "Pulse", "Eras", "Arc", "Replay", "Map", "DJ", "Worlds", "Studio", "Sessions", "Connect"];
    $("plusNav").innerHTML = tabs.map((n) => btn("go" + n, n)).join("");
    tabs.forEach((n) => $("go" + n).onclick = () => open(n));
    function open(n) {
      cleanup();
      cleanup = () => {
      };
      page = n;
      $("sidebar")?.classList.remove("open");
      if (!hub.open) hub.showModal();
      tabs.forEach((x) => $("go" + x).setAttribute("aria-pressed", String(n === x)));
      $("go" + n).scrollIntoView({ block: "nearest", inline: "nearest" });
      content.scrollTop = 0;
      content.replaceChildren();
      const actions = { DNA: dna, Journal: tasteJournal, Radio: radio, Pulse: pulse, Arc: () => arc(api2), Eras: () => eras(api2,log2), Replay: replay, Map: () => {
        cleanup = stage(api2, content, feat, true);
      }, DJ: dj, Worlds: () => {
        cleanup = stage(api2, content, feat, false);
      }, Studio: () => {
        cleanup = FX.panel(content);
      }, Sessions: sessions, Connect: () => link.panel(content) };
      actions[n]();
    }
    $("dna").onclick = () => open("DNA");
    if ($("dnaMobile")) $("dnaMobile").onclick = $("dna").onclick;
    $("plusClose").onclick = () => hub.close();
    hub.onclose = () => {
      cleanup();
      cleanup = () => {
      };
    };
    $("plusPlay").onclick = toggle2;
    $("plusNext").onclick = next2;
    $("plusPrev").onclick = prev;
    function status() {
      $("songStatus").textContent = current2()?.title || "Select a track";
      $("plusPlay").textContent = audio2.paused ? "Play" : "Pause";
    }
    audio2.addEventListener("play", status);
    audio2.addEventListener("pause", status);
    const ranges = () => '<div class="choices">' + [7, 30, 90, 365, 0].map((d) => '<button data-days="' + d + '" aria-pressed="' + (d === days) + '">' + (d ? d + "d" : "All") + "</button>").join("") + "</div>";
    function rows(items) {
      return items.slice(0, 40).map((e, i) => '<button class="hit" data-song="' + esc2(e.id) + '"><em>' + String(i + 1).padStart(2, "0") + "</em><span>" + esc2(e.title) + "<small>" + esc2(e.artist) + "</small></span><strong>" + esc2(e.info ?? duration(e.seconds)) + "</strong></button>").join("");
    }
    content.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.days != null) {
        days = +b.dataset.days;
        open(page);
      }
      if (b.dataset.song) {
        const x = byId(b.dataset.song);
        if (x) play2([x]);
        else toast2("Track no longer in library");
      }
    };
    function metrics(p) {
      const stats = [[duration(p.seconds), "Listening"], [p.plays, "Starts"], [p.songs.length, "Tracks"], [p.artists.length, "Artists"], [pct(p.replay), "Repeat starts"], [p.judged ? pct(p.finished / p.judged) : "\u2014", "80% heard"], [pct(p.night), "Night share"], [p.dates.length, "Active days"]];
      return '<div class="numbers">' + stats.map(([v, k]) => "<div><b>" + v + "</b><small>" + k + "</small></div>").join("") + "</div>";
    }
    function dna() {
      cleanup();
      const { current: p, previous: q } = historyOf(log2.events(), days, Date.now());
      const heading = p.traits.join(" \xB7 ") || (p.plays < 5 ? "Learning your sound" : "Mixed listening");
      const diff = q?.seconds ? Math.round((p.seconds / q.seconds - 1) * 100) : null;
      const peak = p.peak == null ? "" : String(p.peak).padStart(2, "0") + ":00";
      const max = Math.max(1, ...p.hours);
      const selected = tracks2().filter((t) => feat(t)?.energy != null);
      content.innerHTML = '<div class="spread"><h2>Music DNA</h2>' + ranges() + '</div><div class="dnaHero"><canvas id="helix" width="1200" height="360"></canvas><div><small>LISTENING PROFILE</small><h3>' + heading + "</h3><p>" + (p.plays ? diff != null ? (diff > 0 ? "+" : "") + diff + "% listening time vs previous " + days + " days" : p.plays + " recorded starts" : api2.log ? "Play a song to start. This profile uses your listening journal." : "Play a song to start. Your history stays in this browser.") + "</p></div></div>" + metrics(p) + '<div class="columns"><article><h4>When you listen</h4><div class="hourBars">' + p.hours.map((s, h) => '<i title="' + h + ":00 \xB7 " + duration(s) + '" style="height:' + Math.max(3, 100 * s / max) + '%"></i>').join("") + '</div><div class="spread"><small>00</small><small>06</small><small>12</small><small>18</small><small>23</small></div><p>' + (peak ? "Peak start hour \xB7 " + peak : "Play time by local start hour") + '</p></article><article><h4>Sound signature</h4><div class="signature"><b>' + (p.bpm || "\u2014") + " BPM</b><b>" + pct(p.energy) + " energy</b><b>" + (p.key || "\u2014") + " key</b></div><p>" + pct(p.seconds ? p.measured / p.seconds : null) + " of listening time analyzed \xB7 " + selected.length + " tracks scanned</p>" + btn("scan", "Analyze local library") + '<small id="scanText">' + esc2(scanText) + '</small></article></div><div class="columns"><article><h4>Most heard</h4>' + rows(p.songs.slice(0, 5)) + "</article><article><h4>Top artists</h4>" + p.artists.slice(0, 5).map(([a, v]) => '<div class="artistRank"><span>' + esc2(a) + "</span>" + duration(v) + "</div>").join("") + '</article></div><div class="choices">' + btn("poster", "Save Wrapped poster") + btn("refreshDNA", "Refresh") + btn("wipe", "Clear history") + "</div><details><summary>How this works</summary><p>" + (api2.log ? "Available journal events with positive listening time. Older events may be outside the history window." : "Up to 3,000 starts with positive playback time.") + " Repeats are starts beyond each track\u2019s first in this window. Night is 10 pm to 5 am. Tags start at 5 plays. Night owl means \u226550% night listening, On repeat \u226540% repeats, Wide explorer \u226560% distinct artists per start, Full-track listener \u226580% finishes. Tempo, key and loudness-based energy are estimates from up to two minutes of local audio. No mood or personality diagnosis.</p></details>";
      const journalButton=document.createElement('button');
    journalButton.textContent='Open Taste Journal ↗';
    journalButton.id='openJournal';
    journalButton.className='airPlay';
    journalButton.onclick=()=>open('Journal');
    content.querySelector('.dnaHero').after(journalButton);
    const refreshed = setInterval(() => {
        if (!hub.open || page !== "DNA" || !$("helix")) return clearInterval(refreshed);
        if (!audio2.paused) {
          const live = profile(log2.events(), days);
          content.querySelector(".numbers").outerHTML = metrics(live);
        }
      }, 5e3);
      cleanup = () => clearInterval(refreshed);
      const canvas = $("helix"), ctx = canvas.getContext("2d");
      for (let i = 0; i < 90; i++) {
        const a = i * 0.13 + (p.peak || 0) / 12, x = 9 + i * 13.4, y = 180 + Math.sin(a) * 115, r = 4 + Math.cos(a) * 2;
        ctx.strokeStyle = "rgba(255,200,185," + (0.12 + 0.5 * (p.hours[i % 24] / max)) + ")";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, 360 - y);
        ctx.stroke();
        for (const [y0, c] of [[y, "#ffa279"], [360 - y, "#bcaaff"]]) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(x, y0, r, 0, 7);
          ctx.fill();
        }
      }
      $("scan").onclick = async () => {
        await log2.scan(tracks2(), (s) => {
          scanText = s;
          if ($("scanText")) $("scanText").textContent = s;
        });
        if (hub.open && page === "DNA") dna();
      };
      $("refreshDNA").onclick = dna;
      if (!log2.clear) $("wipe").hidden = true;
      $("wipe").onclick = () => {
        if (confirm("Delete listening measurements from this browser? Your tracks and playlists will stay.")) {
          log2.clear();
          dna();
        }
      };
      $("poster").onclick = () => {
        const c = document.createElement("canvas");
        c.width = 1080;
        c.height = 1600;
        const g = c.getContext("2d");
        g.fillStyle = "#151219";
        g.fillRect(0, 0, 1080, 1600);
        g.drawImage(canvas, 0, 280, 1080, 360);
        function line(txt, y, size, color = "#fff") {
          g.font = "bold " + size + "px DM,sans-serif";
          g.fillStyle = color;
          g.fillText(txt, 70, y, 935);
        }
        line("afterhours.  /  " + (days ? days + " days" : "All history"), 105, 36, "#ffa279");
        line(heading, 230, 80);
        line(duration(p.seconds) + "  \xB7  " + p.songs.length + " tracks", 770, 70);
        line("MOST HEARD", 920, 32, "#ffa279");
        p.songs.slice(0, 5).forEach((t, i) => line(i + 1 + "   " + t.title + "  /  " + t.artist, 1020 + i * 100, 48));
        const a = document.createElement("a");
        a.href = c.toDataURL();
        a.download = "afterhours-dna.png";
        a.click();
      };
    }
    function replay() {
      const events = log2.events();
      const dates = profile(events, 0).dates.map((x) => x[0]).sort().reverse();
      if (!dates.includes(date)) date = dates[0] || "";
      const which = (e) => {
        const d = new Date(e.startedAt);
        return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
      };
      const items = events.filter((e) => which(e) === date).sort((a, b) => a.startedAt - b.startedAt);
      const replayList = items.map((e) => byId(e.idTrack)).filter(Boolean);
      content.innerHTML = '<h2>Time machine</h2><div class="choices"><select aria-label="Listening day" id="day">' + dates.map((d) => "<option " + (date === d ? "selected" : "") + ">" + d + "</option>").join("") + "</select>" + btn("rewind", "Replay day") + "</div>" + metrics(profile(items, 0)) + "<article>" + (items.length ? rows(items.map((e) => ({ ...e, id: e.idTrack, info: new Date(e.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }))) : "Play a track to start your timeline.") + '</article><h4>Memory capsules</h4><div id="notes"></div>';
      $("day").onchange = (e) => {
        date = e.target.value;
        replay();
      };
      $("rewind").onclick = () => play2(replayList);
      const t = current2();
      if (!t) return;
      const k = "memory:" + t.id, note = get(k, {});
      $("notes").innerHTML = "<p>" + esc2(t.title) + '</p><textarea id="note" maxlength="1000" placeholder="Place, people, a moment\u2026"></textarea><input type="file" accept="image/*" id="photo"><img hidden id="memoryPic" alt="Saved memory">' + btn("saveNote", "Save on device") + btn("removeNote", "Remove memory");
      $("note").value = note.text || "";
      if (note.photo) {
        $("memoryPic").src = note.photo;
        $("memoryPic").hidden = false;
      }
      $("photo").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const img = await createImageBitmap(f), c = document.createElement("canvas");
        c.width = 420;
        c.height = Math.min(700, 420 * img.height / img.width);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        img.close();
        note.photo = c.toDataURL("image/jpeg", 0.78);
        $("memoryPic").src = note.photo;
        $("memoryPic").hidden = false;
      };
      $("saveNote").onclick = () => {
        try {
          save(k, { ...note, text: $("note").value });
          $("saveNote").textContent = "Saved";
        } catch {
          alert("Storage full");
        }
      };
      $("removeNote").onclick = () => {
        save(k, {});
        replay();
      };
    }
    let djList = [], djOn = false, target = 0, xf = 0;
    function dj() {
      content.innerHTML = '<h2>Infinite DJ</h2><p>Build a set from local tracks by estimated tempo, energy and key. Mixes keep your manual queue first.</p><div class="choices"><label>Workout BPM <input type="number" id="goal" min="60" max="200" placeholder="Auto" value="' + (target || "") + '"></label>' + btn("tap", "Tap cadence") + btn("build", "Scan & build") + btn("startDJ", "Play set") + '</div><label>Transition <select id="fade"><option value="0">Normal</option><option value="3">3s crossfade</option><option value="6">6s crossfade</option></select></label><p id="djInfo"></p><div id="djSet"></div>';
      $("fade").value = xf;
      $("fade").onchange = (e) => {
        xf = +e.target.value;
        api2.setFade?.(xf);
        show();
      };
      function show() {
        djList = flow(active(), feat, target);
        $("djSet").innerHTML = rows(djList.map((t) => ({ ...t, info: (feat(t).bpm || "\u2014") + " BPM \xB7 " + (feat(t).key || "\u2014") })));
        $("djInfo").textContent = djList.length + " analyzed tracks \xB7 " + (xf ? "Fades on supported local tracks" : "Auto order");
      }
      show();
      let taps = [];
      $("tap").onclick = () => {
        const now = Date.now();
        if (now - taps.at(-1) > 1800) taps = [];
        taps.push(now);
        taps = taps.slice(-8);
        if (taps.length > 1) {
          target = Math.min(200, Math.max(60, Math.round(6e4 * (taps.length - 1) / (now - taps[0]))));
          $("goal").value = target;
          show();
        }
      };
      $("goal").onchange = (e) => {
        target = +e.target.value;
        show();
      };
      $("build").onclick = async () => {
        await log2.scan(active(), (s) => {
          if ($("djInfo")) $("djInfo").textContent = s;
        });
        if ($("djSet")) show();
      };
      $("startDJ").onclick = () => {
        if (!djList.length) {
          $("djInfo").textContent = "Scan local songs first, or clear the BPM target.";
          return;
        }
        play2(djList, true);
        djOn = true;
      };
    }
    function sessions() {
      content.innerHTML = '<h2>Sessions</h2><div class="choices">' + btn("work", "Deep work \xB7 25 min") + btn("read", "Sunday ritual \xB7 45 min") + btn("cancelFocus", "End timer") + '</div><h3 id="clock"></h3><p>Low-energy tracks first. Playback pauses when the timer ends.</p><div class="drive">' + btn("backBig", "Previous") + btn("big", "Play / pause") + btn("forwardBig", "Next") + "</div><h4>Voice controls</h4><p>Use while stationary. Browser speech recognition may send voice to your provider.</p>" + btn("speak", "Listen once") + '<p id="speech"></p>';
      function clock() {
        if ($("clock")) $("clock").textContent = focus ? fmt2(Math.max(0, Math.ceil((focus - Date.now()) / 1e3))) : "Drive mode";
      }
      function start(min) {
        focus = Date.now() + min * 6e4;
        clearTimeout(timer);
        timer = setTimeout(() => {
          audio2.pause();
          focus = 0;
          clock();
        }, min * 6e4);
        play2([...active()].sort((a, b) => (feat(a)?.energy ?? 1) - (feat(b)?.energy ?? 1)));
        clock();
      }
      $("work").onclick = () => start(25);
      $("read").onclick = () => start(45);
      $("cancelFocus").onclick = () => {
        focus = 0;
        clearTimeout(timer);
        clock();
      };
      $("backBig").onclick = prev;
      $("big").onclick = toggle2;
      $("forwardBig").onclick = next2;
      let voice;
      $("speak").onclick = () => {
        const Voice = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Voice) {
          $("speech").textContent = "Speech recognition unavailable";
          return;
        }
        voice = new Voice();
        voice.onresult = (e) => {
          const s = e.results[0][0].transcript.toLowerCase();
          $("speech").textContent = s;
          if (/next/.test(s)) next2();
          else if (/previous/.test(s)) prev();
          else if (/pause|stop/.test(s)) audio2.pause();
          else if (/play/.test(s) && audio2.paused) toggle2();
        };
        voice.onerror = (e) => {
          $("speech").textContent = e.error;
        };
        voice.start();
      };
      clock();
      const id = setInterval(clock, 1e3);
      cleanup = () => {
        clearInterval(id);
        voice?.abort();
      };
    }
    let tail = null, fadeFrame;
    function cancel() {
      if (!tail) return;
      cancelAnimationFrame(fadeFrame);
      tail.pause();
      tail.removeAttribute("src");
      tail = null;
      audio2.volume = api2.volume();
    }
    audio2.addEventListener("pause", cancel);
    audio2.addEventListener("timeupdate", () => {
      const t = current2(), left = audio2.duration - audio2.currentTime;
      if (api2.setFade || !xf || tail || !djOn || !api2.canFade() || audio2.paused || audio2.seeking || !Number.isFinite(left) || left > xf + Math.min(2, feat(t)?.tail || 0) || left < 0.2 || audio2.duration < xf * 2 || !(t?.demo || t?.blob) || !api2.peek()?.demo && !api2.peek()?.blob) return;
      const deck = new Audio(audio2.src);
      deck.currentTime = audio2.currentTime;
      deck.playbackRate = audio2.playbackRate;
      deck.volume = 0;
      deck.muted = audio2.muted;
      tail = deck;
      deck.play().then(() => {
        if (deck !== tail) return;
        if (audio2.paused || current2() !== t) return cancel();
        next2();
        const begin = performance.now(), incoming = current2();
        function ramp() {
          if (!tail) return;
          if (current2() !== incoming) return cancel();
          const f = Math.min(1, (performance.now() - begin) / (1e3 * left));
          deck.volume = (1 - f) * api2.volume();
          deck.muted = audio2.muted;
          audio2.volume = f * api2.volume();
          if (f === 1) return cancel();
          fadeFrame = requestAnimationFrame(ramp);
        }
        ramp();
      }).catch(cancel);
    });
    return { open, change(t) {
      log2.change(t);
      FX.change(t);
      status();
      if (t) log2.scan([t]);
      if (!djList.includes(t)) djOn = false;
    }, status, log: log2 };
  }

  // listening/waveform.js
  function envelope(samples, count = 1200) {
    const peaks = new Float32Array(count);
    const stride = samples.length / count;
    let max = 0;
    for (let i = 0; i < count; i++) {
      let value = 0;
      const end = Math.floor((i + 1) * stride);
      for (let n = Math.floor(i * stride); n < end; n++)
        value = Math.max(value, Math.abs(samples[n]));
      peaks[i] = value;
      max = Math.max(max, value);
    }
    if (max) for (let i = 0; i < count; i++) peaks[i] /= max;
    return peaks;
  }
  function setLoop(previous2, time) {
    if (previous2.length !== 1) return previous2.length ? [] : [time];
    const [a] = previous2;
    if (Math.abs(a - time) < 0.5) return previous2;
    return [Math.min(a, time), Math.max(a, time)];
  }
  function addMark(list, time) {
    if (list.some((x) => Math.abs(x - time) < 0.5)) return list;
    return [...list, time].sort((a, b) => a - b);
  }

  // listening/room.js
  function createRoom({ audio: audio2, art, fmt: fmt2, toast: toast2, toggle: toggle2, lyrics: lyrics2 }) {
    const $ = (id) => document.getElementById(id);
    const room = $("room"), canvas = $("scope"), ctx = canvas.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let track = null, loop = [], marks = [], deadline = 0, timeout, frame, peaks, loading = false, attempted = false, version = 0;
    const position = () => audio2.currentTime;
    const valid = () => Number.isFinite(audio2.duration) && audio2.duration > 0;
    function showTime() {
      const fraction = valid() ? position() / audio2.duration : 0;
      $("scrub").value = fraction * 1e3;
      $("scrub").setAttribute("aria-valuetext", fmt2(position()));
      $("stamp").textContent = fmt2(position()) + " / " + fmt2(audio2.duration);
      const { lines, index } = lyrics2();
      $("liveLine").textContent = lines[index]?.text || "";
      $("liveNext").textContent = lines[index + 1]?.text || "";
      $("liveNext").disabled = !lines[index + 1];
      $("liveLine").disabled = !lines[index];
      if (reduce.matches) $("disc").style.transform = "none";
      $("needle").style.transform = "rotate(" + (fraction * 17 - 11) + "deg)";
      draw(fraction);
    }
    function draw(fraction) {
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const len = Math.max(1, Math.floor(w / 9));
      for (let i = 0; i < len; i++) {
        const progress = i / len;
        const value = peaks ? peaks[Math.floor(progress * peaks.length)] : 0;
        const size = peaks ? Math.max(6, h * value * 0.86) : 6;
        ctx.fillStyle = progress <= fraction ? "#ffa07c" : "#ffffff55";
        ctx.fillRect(i * w / len, (h - size) / 2, peaks ? 5 : 10, size);
      }
      if (valid()) {
        if (loop.length === 2) {
          ctx.fillStyle = "#ff875533";
          ctx.fillRect(
            loop[0] / audio2.duration * w,
            0,
            (loop[1] - loop[0]) / audio2.duration * w,
            h
          );
        }
        for (const p of [...marks, ...loop]) {
          ctx.fillStyle = loop.includes(p) ? "#9eeede" : "#fff";
          ctx.fillRect(p / audio2.duration * w, 0, 3, loop.includes(p) ? h : 14);
        }
      }
      ctx.fillStyle = "white";
      ctx.fillRect(fraction * (w - 3), 0, 3, h);
    }
    async function analyze2() {
      if (!track || attempted || room.hidden || !valid()) return;
      attempted = true;
      if (!(track.blob || track.demo) || audio2.duration > 900 || track.blob?.size > 4e7 || !window.OfflineAudioContext)
        return;
      const token = version;
      loading = true;
      try {
        const file = track.blob || await (await fetch(track.src)).blob();
        if (token !== version) return;
        const buffer = await new OfflineAudioContext(1, 1, 12e3).decodeAudioData(
          await file.arrayBuffer()
        );
        if (token === version) peaks = envelope(buffer.getChannelData(0));
      } catch {
      } finally {
        if (token === version) {
          loading = false;
          refresh();
        }
      }
    }
    function refresh() {
      if (room.hidden) return;
      $("scopeLabel").textContent = peaks ? "Waveform" : loading ? "Reading audio\u2026" : "Timeline";
      showTime();
    }
    function spin() {
      if (room.hidden || audio2.paused || reduce.matches) return;
      $("disc").style.transform = "rotate(" + position() * 24 + "deg)";
      frame = requestAnimationFrame(spin);
    }
    function tick() {
      cancelAnimationFrame(frame);
      refresh();
      spin();
    }
    function setTrack(t) {
      if (t === track) return;
      version++;
      track = t;
      loop = [];
      peaks = null;
      loading = attempted = false;
      marks = t ? get("marks:" + t.id, []) : [];
      $("roomTitle").textContent = t?.title || "";
      $("roomArtist").textContent = t?.artist || "";
      $("roomFormat").textContent = t?.quality || "";
      $("discLabel").innerHTML = $("ambient").innerHTML = t ? art(t) : "";
      if (!t) close();
      renderTools();
      refresh();
    }
    function open() {
      if (!track) return toast2("Add a track to open the listening room");
      $("vinyl").showModal();
      room.hidden = false;
      $("exitRoom").focus();
      analyze2();
      tick();
    }
    function close() {
      if (room.hidden) return;
      room.hidden = true;
      $("vinyl").close();
      cancelAnimationFrame(frame);
      $("enterRoom").focus({ preventScroll: true });
    }
    function renderTools() {
      watchLoop();
      $("loop").textContent = loop.length === 2 ? "Clear loop" : loop.length ? "Set B" : "Set A";
      $("loop").setAttribute("aria-pressed", String(loop.length > 0));
      $("region").textContent = loop.map(fmt2).join(" \u2192 ");
      $("resetLoop").hidden = loop.length !== 1;
      $("markers").replaceChildren();
      marks.forEach((time, i) => {
        const group = document.createElement("span");
        const jump = document.createElement("button"), del = document.createElement("button");
        jump.textContent = fmt2(time);
        jump.title = "Jump to " + fmt2(time);
        jump.onclick = () => {
          audio2.currentTime = time;
        };
        del.textContent = "\xD7";
        del.title = "Remove " + fmt2(time);
        del.onclick = () => {
          marks.splice(i, 1);
          storeMarks();
        };
        group.append(jump, del);
        $("markers").append(group);
      });
      refresh();
    }
    function storeMarks() {
      save("marks:" + track.id, marks);
      renderTools();
    }
    function sleep() {
      clearTimeout(timeout);
      deadline = 0;
      $("sleepLeft").textContent = "";
      if ($("timer").value === "end") {
        loop = [];
        renderTools();
      }
      const minutes = Number($("timer").value);
      if (minutes > 0) {
        deadline = Date.now() + minutes * 6e4;
        countdown();
      }
    }
    function countdown() {
      if (!deadline) return;
      const left = deadline - Date.now();
      if (left <= 0) {
        stop();
        return;
      }
      $("sleepLeft").textContent = fmt2(Math.ceil(left / 1e3));
      timeout = setTimeout(countdown, Math.min(1e3, left));
    }
    function stop() {
      audio2.pause();
      $("timer").value = "off";
      sleep();
      toast2("Sleep timer finished");
    }
    function ended() {
      if ($("timer").value === "end" || deadline && Date.now() >= deadline) {
        stop();
        return true;
      }
      if (loop.length === 2) {
        audio2.currentTime = loop[0];
        audio2.play().catch(() => toast2("Press play to resume"));
        return true;
      }
      return false;
    }
    $("timer").onchange = sleep;
    $("loop").onclick = () => {
      if (!valid()) return;
      const changed = setLoop(loop, position());
      if (changed === loop)
        return toast2("Leave at least half a second between A and B");
      loop = changed;
      if (loop.length === 2) {
        if ($("timer").value === "end") {
          $("timer").value = "off";
          sleep();
        }
        audio2.currentTime = loop[0];
      }
      renderTools();
    };
    $("resetLoop").onclick = () => {
      loop = [];
      renderTools();
    };
    $("pin").onclick = () => {
      if (valid()) {
        marks = addMark(marks, position());
        storeMarks();
      }
    };
    $("speed").onchange = () => {
      audio2.defaultPlaybackRate = audio2.playbackRate = Number($("speed").value);
    };
    $("scrub").oninput = () => {
      if (valid()) audio2.currentTime = audio2.duration * $("scrub").value / 1e3;
    };
    $("liveLine").onclick = () => {
      const { lines, index } = lyrics2();
      if (lines[index]) audio2.currentTime = lines[index].time;
    };
    $("liveNext").onclick = () => {
      const { lines, index } = lyrics2();
      if (lines[index + 1]) audio2.currentTime = lines[index + 1].time;
    };
    $("enterRoom").onclick = open;
    $("exitRoom").onclick = close;
    $("platter").onclick = toggle2;
    audio2.addEventListener("loadedmetadata", () => {
      analyze2();
      refresh();
    });
    audio2.addEventListener("play", tick);
    audio2.addEventListener("pause", tick);
    function wrap() {
      if (loop.length === 2 && !audio2.paused && !audio2.seeking && position() >= loop[1])
        audio2.currentTime = loop[0];
    }
    let loopCheck;
    function watchLoop() {
      clearInterval(loopCheck);
      if (!audio2.paused && loop.length === 2) loopCheck = setInterval(wrap, 50);
    }
    audio2.addEventListener("play", watchLoop);
    audio2.addEventListener("pause", watchLoop);
    audio2.addEventListener("timeupdate", () => {
      if (deadline && Date.now() >= deadline) return stop();
      wrap();
      refresh();
    });
    audio2.addEventListener("seeking", () => {
      if (loop.length === 2 && (position() < loop[0] - 0.05 || position() > loop[1] + 0.05)) {
        loop = [];
        renderTools();
      }
    });
    return { open, close, setTrack, ended, refresh };
  }

  // listening/order.js
  function makeMix(tracks2, favorites2, recent2, limit = 20, random = Math.random) {
    const history = new Set(recent2);
    const library2 = tracks2.some((t) => !t.demo) ? tracks2.filter((t) => !t.demo) : tracks2;
    const pools = [[], [], []];
    for (const t of library2)
      pools[favorites2.has(t.id) ? 0 : history.has(t.id) ? 2 : 1].push(t);
    const mix = [];
    while (mix.length < limit) {
      const priority = mix.length % 2 ? [1, 0, 2] : [0, 1, 2];
      const pool = pools[priority.find((k) => pools[k].length)];
      if (!pool) break;
      let index = Math.floor(random() * pool.length);
      for (let n = 0; n < pool.length && pool[index].artist === mix.at(-1)?.artist; n++)
        index = (index + 1) % pool.length;
      mix.push(pool.splice(index, 1)[0]);
    }
    return mix;
  }

  // listening/bridge.js
  var el = (id) => document.getElementById(id);
  var adapter = () => window.AfterhoursTasteAdapter;
  var library = () => adapter()?.library?.() || tracks.filter(playable);
  var feature = (t) => {
    const s = window.AfterhoursSonic;
    if (!t || !s?.isReal(t)) return;
    const f = s.features(t);
    return { ...f, root: "C C# D D# E F F# G G# A A# B".split(" ").indexOf(f.key), key: f.keyConfident ? f.key + (f.mode === "minor" ? "m" : "") : null };
  };
  var log = {
    feature,
    change() {
    },
    async scan(items, progress = () => {
    }) {
      for (const t of items) if ((t.demo || t.blob) && !feature(t)) {
        progress("Analyzing " + t.title);
        await window.AfterhoursSonic?.analyze(t);
      }
      progress("");
    },
    events() {
      const ta = adapter(), byKey = new Map(library().map((t) => [ta?.key(t) || t.id, t]));
      const events = /* @__PURE__ */ new Map();
      for (const e of [...ta?.journal()?.events || [], ...window.AfterhoursDiscoveryAdapter?.journal()?.events || []]) {
        const id = e.id || JSON.stringify([e.trackKey, e.startedAt]);
        if (!events.has(id) || events.get(id).listenedSeconds <= e.listenedSeconds) events.set(id, e);
      }
      return [...events.values()].map((e) => {
        const t = byKey.get(e.trackKey);
        return { ...e, idTrack: t?.id || e.trackKey, sound: feature(t) };
      });
    }
  };
  var lyrics = () => ({ lines: lyricLines, index: activeLine });
  function play(items, dj = false, {priority = false} = {}) {
    const available = items.filter(can);
    if (!available.length) return toast("No playable tracks available");
    const rest = available.slice(1).map((t) => t.id);
    if (priority) queue.unshift(...rest);
    else queue.push(...rest);
    persist();
    renderQueue();
    if (current === available[0]) {
      if (audio.paused) toggle();
    } else playTrack(available[0]);
  }
  function saveList(name, items) {
    playlists.push({ id: crypto.randomUUID(), name, ids: items.map((t) => t.id) });
    persist();
    render();
    toast("Saved " + name);
  }
  var api = { audio, signal: () => window.AfterhoursSonic?.frame()?.energy, log, tracks: library, current: () => current, play, toggle, prev: previous, next, toast, esc, fmt, lines: lyrics, volume: () => settings.volume, setFade: (s) => window.AfterhoursPlayback?.setCrossfade(s), likes: () => library().filter((t) => favorites.has(t.id)), enqueue(t) {
    if (can(t)) {
      queue.push(t.id);
      persist();
      renderQueue();
    }
  }, saveList };
  var plus = studio(api);
  function sleeve(t) {
    const f = feature(t), hue = f ? f.root * 30 : ((t.title?.length || 0) * 37 + 15) % 360;
    return '<span class="art" style="--art:radial-gradient(circle at 32% 35%,#ffe9bc, hsl(' + hue + " 75% 54%) 28%,hsl(" + (hue + 70) % 360 + ' 60% 22%) 68%,#171021)"></span>';
  }
  var vinyl = createRoom({ audio, art: sleeve, fmt, toast, toggle, lyrics });
  var lastTrack;
  function update() {
    if (current !== lastTrack) {
      lastTrack = current;
      plus.change(current);
    }
    vinyl.setTrack(current);
    plus.status();
  }
  audio.addEventListener("playing", update);
  audio.addEventListener("loadedmetadata", update);
  audio.addEventListener("ended", (e) => {
    if (vinyl.ended()) e.stopImmediatePropagation();
  }, true);
  el("vinyl").oncancel = () => vinyl.close();
  el("vPrev").onclick = previous;
  el("vPlay").onclick = toggle;
  el("vNext").onclick = next;
  function openVinyl() {
    update();
    vinyl.open();
  }
  el("enterRoom").onclick = openVinyl;
  function mixLab() {
    const panel = el("surface");
    plus.open("DNA");
    function paint() {
      const mix = makeMix(library(), favorites, recent);
      panel.innerHTML = '<h2>Mix lab</h2><p>Favorites and discoveries from this library</p><div class="choices"><button id="labPlay">Play mix</button><button id="labRoll">Remix</button><button id="labSave">Save playlist</button></div>' + mix.map((t) => "<p>" + esc(t.title) + " \xB7 " + esc(t.artist) + "</p>").join("");
      el("labPlay").onclick = () => {
        play(mix);
        el("plus").close();
      };
      el("labSave").onclick = () => {
        saveList("Night mix " + (/* @__PURE__ */ new Date()).toLocaleDateString(), mix);
        el("plus").close();
      };
      el("labRoll").onclick = paint;
    }
    paint();
  }
  el("labLaunch").onclick = mixLab;
  for (const [id, label, open] of [["music-profile", "Music DNA", () => plus.open("DNA")], ["listening-room", "Listening room", openVinyl], ["mix-lab", "Mix lab", mixLab]]) {
    window.AfterhoursHub?.register({ id, label, icon: "\u25C9", hint: "Personal listening tools", order: 5, open });
  }
  update();
  const homeHero = document.querySelector("#home .hero");
  if (homeHero) {
    const cards = el("cards");
    const quickHead = cards.previousElementSibling;
    const previousMix = homeHero.querySelector(".hero-content");
    const greeting = el("experienceGreeting").parentElement;
    const deck = document.createElement("section");
    deck.className = "mix-deck";
    deck.append(greeting, previousMix);
    const headline = deck.querySelector("#experienceHeadline");
    const subheading = document.createElement("h2");
    subheading.id = headline.id;
    subheading.textContent = headline.textContent;
    headline.replaceWith(subheading);
    quickHead.classList.add("quick-head");
    quickHead.querySelector("h2").textContent = "Quick picks";
    el("experienceHome").before(quickHead, cards, deck);

    const slot = document.createElement("div");
    slot.className = "spotlight-controls";
    slot.innerHTML = '<small>IN THE SPOTLIGHT</small><h1></h1><p></p><div class="spot-actions"><button class="spot-title">Play now</button><button class="spot-heart" aria-label="Favorite spotlight song">♡</button><button class="spot-prev" aria-label="Previous spotlight">‹</button><span class="spot-count"></span><button class="spot-next" aria-label="Next spotlight">›</button></div>';
    homeHero.append(slot);
    const heart = slot.querySelector(".spot-heart");
    let index = 0, chosen;
    function show(step = 0) {
      const items = library().filter(can);
      const count = Math.min(items.length, 5);
      homeHero.hidden = !count;
      if (!count) { chosen = null; return; }
      index = (index + step + count) % count;
      chosen = items[(index + (items.length > 5 ? Math.floor(Date.now() / 864e5) : 0)) % items.length];
      slot.querySelector("h1").textContent = chosen.title;
      slot.querySelector("p").textContent = [chosen.artist,chosen.album].filter(Boolean).join(" · ");
      slot.querySelector(".spot-count").textContent = (index+1)+" / "+count;
      const liked = favorites.has(chosen.id);
      heart.setAttribute("aria-pressed",String(liked));
      heart.textContent = liked ? "♥︎" : "♡";
      homeHero.dataset.spot = index;
    }
    slot.querySelector(".spot-prev").onclick = () => show(-1);
    slot.querySelector(".spot-next").onclick = () => show(1);
    slot.querySelector(".spot-title").onclick = () => {
      if (chosen === current && audio.paused) toggle();
      else if (chosen && chosen !== current) play([chosen]);
    };
    heart.onclick = () => { if(chosen) { fav(chosen); show(); } };
    show();
    new MutationObserver(() => show()).observe(cards, {childList:true});
  }
  window.mountQuickPlay?.({
    audio, toast, current:()=>current, lookup:trackBy,
    recent:()=>recent.map(trackBy).filter(Boolean),
    likes:()=>library().filter(can).filter(t=>favorites.has(t.id)),
    tracks:()=>library().filter(can), valid:t=>!!t && can(t),
    start(t){ playTrack(t);  },
    ids:()=>queue,
    commit(ids){
      for(const id of ids)queueAtPrev.delete(id);
      queue.splice(0,queue.length,...ids);
      persist();
      renderQueue();
    },
    save(name,items){
      playlists.push({id:crypto.randomUUID(), name, ids:items.map(t=>t.id)});
      persist();
      render();
    }
  });
})();
