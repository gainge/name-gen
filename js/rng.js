// Seeded randomness so a given seed reproduces the same batch of names.
(function (NG) {
  'use strict';

  // FNV-1a: turns an arbitrary seed string into a 32-bit integer.
  function hashString(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(seed) {
    const s = seed === undefined || seed === null || seed === ''
      ? Math.floor(Math.random() * 4294967296)
      : hashString(String(seed));
    return mulberry32(s);
  }

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  // entries: [[item, weight], ...]. Returns null when nothing has positive weight.
  function weightedPick(rng, entries) {
    let total = 0;
    for (const [, w] of entries) if (w > 0) total += w;
    if (total <= 0) return null;
    let r = rng() * total;
    for (const [item, w] of entries) {
      if (w <= 0) continue;
      r -= w;
      if (r < 0) return item;
    }
    return entries[entries.length - 1][0];
  }

  NG.rng = { create, hashString, randInt, weightedPick };
})(globalThis.NameGen = globalThis.NameGen || {});
