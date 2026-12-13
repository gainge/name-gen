// Master phoneme inventory. Presets select and weight a subset of these.
(function (NG) {
  'use strict';

  // Sonority scale drives cluster legality: onsets rise toward the vowel, codas fall away from it.
  const SONORITY = {
    stop: 1, affricate: 2, fricative: 3, nasal: 4,
    tap: 5, trill: 5, lateral: 5, approximant: 6,
    vowel: 7,
  };

  const PLACES = ['bilabial', 'labiodental', 'dental', 'alveolar', 'postalveolar', 'palatal', 'velar', 'uvular', 'glottal'];
  const MANNERS = ['stop', 'nasal', 'affricate', 'fricative', 'tap', 'trill', 'approximant', 'lateral'];
  const HEIGHTS = ['close', 'near-close', 'close-mid', 'mid', 'open-mid', 'near-open', 'open'];
  const BACKNESS = ['front', 'central', 'back'];

  function c(ipa, place, manner, voiced, roman, note) {
    return { ipa, type: 'C', place, manner, voiced, roman, sonority: SONORITY[manner], note };
  }
  // romanDia is used when the diacritics option is on, to tell apart vowels that share a plain spelling.
  function v(ipa, height, backness, rounded, roman, romanDia) {
    return { ipa, type: 'V', height, backness, rounded, roman, romanDia: romanDia || roman, sonority: SONORITY.vowel };
  }

  const consonants = [
    c('p', 'bilabial', 'stop', false, 'p'),
    c('b', 'bilabial', 'stop', true, 'b'),
    c('t', 'alveolar', 'stop', false, 't'),
    c('d', 'alveolar', 'stop', true, 'd'),
    c('k', 'velar', 'stop', false, 'k'),
    c('ɡ', 'velar', 'stop', true, 'g'),
    c('q', 'uvular', 'stop', false, 'q'),
    c('ʔ', 'glottal', 'stop', false, "'"),

    c('m', 'bilabial', 'nasal', true, 'm'),
    c('n', 'alveolar', 'nasal', true, 'n'),
    c('ɲ', 'palatal', 'nasal', true, 'ny'),
    c('ŋ', 'velar', 'nasal', true, 'ng'),

    c('ts', 'alveolar', 'affricate', false, 'ts'),
    c('dz', 'alveolar', 'affricate', true, 'dz'),
    c('tʃ', 'postalveolar', 'affricate', false, 'ch'),
    c('dʒ', 'postalveolar', 'affricate', true, 'j'),

    c('f', 'labiodental', 'fricative', false, 'f'),
    c('v', 'labiodental', 'fricative', true, 'v'),
    c('θ', 'dental', 'fricative', false, 'th'),
    c('ð', 'dental', 'fricative', true, 'dh'),
    c('s', 'alveolar', 'fricative', false, 's'),
    c('z', 'alveolar', 'fricative', true, 'z'),
    c('ʃ', 'postalveolar', 'fricative', false, 'sh'),
    c('ʒ', 'postalveolar', 'fricative', true, 'zh'),
    c('x', 'velar', 'fricative', false, 'kh'),
    c('ɣ', 'velar', 'fricative', true, 'gh'),
    c('χ', 'uvular', 'fricative', false, 'kh'),
    c('ʁ', 'uvular', 'fricative', true, 'rh'),
    c('h', 'glottal', 'fricative', false, 'h'),

    c('ɾ', 'alveolar', 'tap', true, 'r'),
    c('r', 'alveolar', 'trill', true, 'rr'),
    c('ɹ', 'alveolar', 'approximant', true, 'r'),
    c('j', 'palatal', 'approximant', true, 'y'),
    // w is labial-velar; it sits in the bilabial column to keep the chart compact.
    c('w', 'bilabial', 'approximant', true, 'w', 'labial-velar'),
    c('l', 'alveolar', 'lateral', true, 'l'),
  ];

  const vowels = [
    v('i', 'close', 'front', false, 'i'),
    v('y', 'close', 'front', true, 'y', 'ü'),
    v('u', 'close', 'back', true, 'u'),
    v('ɪ', 'near-close', 'front', false, 'i', 'ì'),
    v('ʊ', 'near-close', 'back', true, 'u', 'ù'),
    v('e', 'close-mid', 'front', false, 'e', 'é'),
    v('ø', 'close-mid', 'front', true, 'oe', 'ö'),
    v('o', 'close-mid', 'back', true, 'o', 'ó'),
    v('ə', 'mid', 'central', false, 'e', 'ë'),
    v('ɛ', 'open-mid', 'front', false, 'e', 'è'),
    v('ɔ', 'open-mid', 'back', true, 'o', 'ò'),
    v('æ', 'near-open', 'front', false, 'ae', 'æ'),
    v('a', 'open', 'front', false, 'a'),
    v('ɑ', 'open', 'back', false, 'a', 'â'),
  ];

  const all = consonants.concat(vowels);
  const byIpa = Object.create(null);
  for (const p of all) byIpa[p.ipa] = p;

  function describe(p) {
    if (p.type === 'V') {
      return `${p.height} ${p.backness} ${p.rounded ? 'rounded' : 'unrounded'} vowel`;
    }
    const place = p.note || p.place;
    return `${p.voiced ? 'voiced' : 'voiceless'} ${place} ${p.manner}`;
  }

  NG.phonemes = { consonants, vowels, all, byIpa, describe, SONORITY, PLACES, MANNERS, HEIGHTS, BACKNESS };
})(globalThis.NameGen = globalThis.NameGen || {});
