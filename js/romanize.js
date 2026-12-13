// Turns phoneme syllables into a readable Latin-script spelling.
(function (NG) {
  'use strict';

  function spellPhoneme(ipa, preset, diacritics) {
    const p = NG.phonemes.byIpa[ipa];
    if (p && p.type === 'V' && diacritics) return p.romanDia;
    if (preset && preset.roman && preset.roman[ipa] !== undefined) return preset.roman[ipa];
    return p ? p.roman : ipa;
  }

  // Consonant + h always looks like a digraph to an English reader, whether or not the inventory uses it.
  const H_DIGRAPHS = ['sh', 'th', 'ch', 'kh', 'gh', 'zh', 'dh', 'ph', 'rh', 'qh', 'bh', 'jh'];

  // Two-letter spellings in use (sh, th, ng, ...). When two separate phonemes meet and their letters
  // happen to form one of these, the spelling misleads the reader (s+h reads as "sh"), so the
  // generator rejects such names instead of printing them.
  function digraphsFor(ipaList, preset, diacritics) {
    const set = new Set(H_DIGRAPHS);
    for (const ipa of ipaList) {
      const r = spellPhoneme(ipa, preset, diacritics).toLowerCase();
      if (r.length >= 2) set.add(r.slice(0, 2));
    }
    return set;
  }

  function capitalize(s) {
    const i = s.search(/\p{L}/u);
    if (i < 0) return s;
    return s.slice(0, i) + s[i].toLocaleUpperCase() + s.slice(i + 1);
  }

  function romanize(syllables, preset, opts) {
    const diacritics = !!(opts && opts.diacritics);
    const digraphs = (opts && opts.digraphs) || new Set();
    const pieces = [];
    for (const syl of syllables) for (const ipa of syl) pieces.push(spellPhoneme(ipa, preset, diacritics));

    let ambiguous = false;
    for (let i = 1; i < pieces.length; i++) {
      const pair = (pieces[i - 1].slice(-1) + pieces[i].charAt(0)).toLowerCase();
      if (digraphs.has(pair)) { ambiguous = true; break; }
    }

    let spelling = pieces.join('').replace(/(.)\1\1+/gu, '$1$1');
    spelling = capitalize(spelling);
    return { spelling, ambiguous };
  }

  // Comparison key for "starts with" and duplicate checks: no case, accents or apostrophes.
  function normalize(s) {
    return s.normalize('NFD').replace(/[̀-ͯ']/g, '').toLowerCase();
  }

  NG.romanize = { romanize, spellPhoneme, digraphsFor, normalize };
})(globalThis.NameGen = globalThis.NameGen || {});
