'use strict';
// flac-index.js — exact seeking for FLAC on Apple's player (Claude-owned).
// AVFoundation finds a position in a .flac by guessing from the file size, even when the file has a seek table: measured
// on iOS 27.2, asking for 0:40 played 1:10 while the clock said 0:40. Whenever the app moved a song from the stream to
// memory (going to the background, a seek, a reload) the sound could therefore jump back and repeat, unseen by the clock.
// Here the same FLAC frames are described by an MP4 header that lists the size and length of every frame. Nothing is
// decoded, re-encoded or copied: the result is a Blob of [small header, the original frames].
(root => {
  const CRC8 = new Uint8Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let b = 0; b < 8; b++) c = c & 128 ? (c << 1 ^ 7) & 255 : c << 1; CRC8[i] = c; }
  const BLOCK = [0, 192, 576, 1152, 2304, 4608, -1, -2, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768];

  // A frame header at b[i]: { at, n: number of samples, no: frame or sample number, variable } or null.
  function header(b, i) {
    if (b[i] !== 0xff || (b[i + 1] & 0xfe) !== 0xf8) return null;
    const bs = b[i + 2] >> 4, sr = b[i + 2] & 15, ch = b[i + 3] >> 4, bits = b[i + 3] >> 1 & 7;
    if (!bs || sr === 15 || ch > 10 || bits === 3 || b[i + 3] & 1) return null;
    let o = i + 4, no = b[o++], more = 0;
    if (no & 128) { more = Math.clz32(~(no << 24)); if (more < 2 || more > 7) return null; no &= 127 >> more; for (let k = 1; k < more; k++) { if ((b[o] & 0xc0) !== 0x80) return null; no = no * 64 + (b[o++] & 63); } }
    let n = BLOCK[bs]; if (n === -1) n = b[o++] + 1; else if (n === -2) { n = (b[o] << 8 | b[o + 1]) + 1; o += 2; }
    if (sr === 12) o++; else if (sr === 13 || sr === 14) o += 2;
    let c = 0; for (let k = i; k < o; k++) c = CRC8[c ^ b[k]];
    return c === b[o] ? { n, no, variable: b[i + 1] & 1 } : null;
  }

  // Feed the file in order, in pieces of any size; done() returns the frame table, or null if anything does not add up.
  function scanner() {
    const LONGEST = 17; // bytes a frame header can take, checksum included
    // `carry` holds the unread end of the last piece; it starts at file offset `base`. `pos` is where to look next.
    let base = 0, pos = 0, carry = new Uint8Array(0), info = null, first = -1, bad = false, seen = 0, count = 0, sizes = [], runs = [], lastAt = -1;
    const fail = () => { bad = true; };
    function start(b) { // everything before the first frame: optional ID3v2 tag, "fLaC", metadata blocks
      let o = 0; if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) { if (b.length < 10) return 0; o = 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9]); }
      if (b.length < o + 4) return 0; if (b[o] !== 0x66 || b[o + 1] !== 0x4c || b[o + 2] !== 0x61 || b[o + 3] !== 0x43) return fail();
      for (o += 4; ;) {
        if (b.length < o + 4) return 0; const type = b[o] & 127, last = b[o] >> 7, len = b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3];
        if (type === 0) { if (b.length < o + 4 + len) return 0; if (len !== 34) return fail(); info = b.slice(o + 4, o + 38); }
        o += 4 + len; if (last) { if (!info) return fail(); return o; } if (b.length < o) return 0;
      }
    }
    function push(piece) {
      if (bad) return; let b = piece;
      if (carry.length) { b = new Uint8Array(carry.length + piece.length); b.set(carry); b.set(piece, carry.length); }
      if (first < 0) { const o = start(b); if (bad) return; if (!o) { carry = b; if (b.length > 64 * 1048576) fail(); return; } first = pos = base + o; }
      search(b, b.length - LONGEST);
    }
    function search(b, end) {
      let i = Math.max(0, pos - base);
      for (; i <= end; i++) {
        const f = b.indexOf(0xff, i); if (f < 0) { i = b.length; break; } i = f; if (i > end) break;
        const h = header(b, i);
        // The number must be the one expected next, so sound data that happens to look like a header is not mistaken for one.
        if (!h || h.no !== (h.variable ? seen : count)) continue;
        const at = base + i; if (lastAt < 0 && at !== first) return fail();
        if (lastAt >= 0) sizes.push(at - lastAt); lastAt = at; count++; seen += h.n;
        const r = runs[runs.length - 1]; if (r && r[1] === h.n) r[0]++; else runs.push([1, h.n]);
      }
      const cut = Math.min(i, b.length); pos = base + i; carry = b.slice(cut); base += cut;
    }
    function done() {
      if (bad || first < 0) return null;
      const end = base + carry.length, rest = new Uint8Array(carry.length + LONGEST); rest.set(carry); search(rest, carry.length - 1); // a last, very short frame
      if (bad || lastAt < 0) return null; sizes.push(end - lastAt);
      const v = new DataView(info.buffer), rate = v.getUint32(10) >>> 12, channels = (info[12] >> 1 & 7) + 1, bits = ((info[12] & 1) << 4 | info[13] >> 4) + 1, samples = (info[13] & 15) * 2 ** 32 + v.getUint32(14);
      if (!rate || samples && samples !== seen) return null; // truncated, damaged or something unexpected: use the file as it is
      return { info, rate, channels, bits, samples: seen, first, end, sizes, runs };
    }
    return { push, done };
  }

  // ---------- MP4 header ----------
  function mp4(t) {
    const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], u16 = n => [n >>> 8 & 255, n & 255], str = s => [...s].map(c => c.charCodeAt(0)), z = n => new Array(n).fill(0);
    const size = p => p.reduce((n, x) => n + x.length, 0), box = (name, ...p) => { const out = new Uint8Array(8 + size(p)); out.set(u32(out.length)); out.set(str(name), 4); let o = 8; for (const x of p) { out.set(x, o); o += x.length; } return out; };
    const full = (name, flags, ...p) => box(name, u32(flags), ...p), matrix = [...u32(65536), ...z(12), ...u32(65536), ...z(12), ...u32(1 << 30)];
    const sizes = new Uint8Array(t.sizes.length * 4), sv = new DataView(sizes.buffer); t.sizes.forEach((n, i) => sv.setUint32(i * 4, n));
    const head = box('ftyp', str('isom'), u32(512), str('isomiso2mp41')), data = t.end - t.first;
    const entry = box('fLaC', z(6), u16(1), z(8), u16(t.channels), u16(t.bits), z(4), u32(t.rate < 65536 ? t.rate * 65536 : 0), full('dfLa', 0, [128, 0, 0, 34], t.info));
    const build = offset => box('moov', full('mvhd', 0, z(8), u32(t.rate), u32(t.samples), u32(65536), u16(256), z(10), matrix, z(24), u32(2)),
      box('trak', full('tkhd', 3, z(8), u32(1), z(4), u32(t.samples), z(8), u16(0), u16(0), u16(256), z(2), matrix, z(8)),
        box('mdia', full('mdhd', 0, z(8), u32(t.rate), u32(t.samples), u16(0x55c4), z(2)), full('hdlr', 0, z(4), str('soun'), z(12), [0]),
          box('minf', full('smhd', 0, z(4)), box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box('stbl', full('stsd', 0, u32(1), entry), full('stts', 0, u32(t.runs.length), t.runs.flatMap(r => [...u32(r[0]), ...u32(r[1])])), full('stsc', 0, u32(1), u32(1), u32(t.sizes.length), u32(1)), full('stsz', 0, u32(0), u32(t.sizes.length), sizes), full('stco', 0, u32(1), u32(offset)))))));
    if (t.samples > 0xffffffff || data > 0xfffffff0) return null;
    const n = head.length + build(0).length + 8, out = new Uint8Array(n); out.set(head); out.set(build(n), head.length); out.set(u32(data + 8), n - 8); out.set(str('mdat'), n - 4); return out;
  }
  const isFlac = mime => /flac/i.test(mime || '');
  // The finished pieces of a FLAC file → a Blob with exact positions, or null (then use the plain file).
  function wrap(pieces, table) { const h = table && mp4(table); return h && new Blob([h, new Blob(pieces).slice(table.first, table.end)], { type: 'audio/mp4' }); }
  root.AfterhoursFlac = Object.freeze({ scanner, mp4, wrap, isFlac });
  if (typeof module !== 'undefined') module.exports = root.AfterhoursFlac;
})(typeof window === 'undefined' ? globalThis : window);
