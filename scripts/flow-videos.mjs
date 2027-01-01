#!/usr/bin/env node
// Checks every video in flow/videos.js against YouTube's public oEmbed lookup.
// Prints what is gone, not embeddable, renamed or unreachable; exits 1 if anything is.
import { createRequire } from 'node:module';

const { VIDEOS } = createRequire(import.meta.url)('../flow/videos.js');
const stop = AbortSignal.timeout(55000); // the whole run stays under a minute

async function check({ yt, title, by }) {
  const url = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + yt);
  let why;
  for (let attempt = 0; attempt < 3 && !stop.aborted; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.any([stop, AbortSignal.timeout(15000)]) });
      if (res.status === 401 || res.status === 403) return `not embeddable (${res.status})`;
      if (res.status === 400 || res.status === 404) return `gone (${res.status})`;
      if (!res.ok) { why = `HTTP ${res.status}`; continue; }
      const now = await res.json();
      if (now.title !== title) return `title changed to "${now.title}"`;
      if (now.author_name !== by) return `author changed to "${now.author_name}"`;
      return null;
    } catch (err) {
      why = err.message;
    }
  }
  return `not checked (${why || 'out of time'})`;
}

let next = 0, bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < VIDEOS.length) {
    const video = VIDEOS[next++];
    const problem = await check(video);
    if (problem) { bad++; console.log(`${video.yt} [${video.channel}/${video.topic}] ${problem}`); }
  }
}));
console.log(bad ? `${bad} of ${VIDEOS.length} entries need attention` : `all ${VIDEOS.length} entries fine`);
process.exit(bad ? 1 : 0);
