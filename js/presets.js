// Flavor presets: pure data. Weights are relative frequencies; higher means more common.
//
// Fields:
//   consonants / vowels   { ipa: weight }
//   templates             { syllableShape: weight }; shapes are C*VC* strings
//   clusters              which consonant clusters are permitted (see generator.js for the rules)
//   codaAllowed           consonants that may end a syllable (default: any except glides and h)
//   wordFinal             extra limits on how the last syllable may end
//   noInitial             consonants that may not start a word (default: ŋ ʔ)
//   codaOnly              consonants that may only end a syllable (default: ŋ)
//   noFinal               consonants that may not end a word (default: ʔ)
//   hiatus                whether two vowels may meet across a syllable boundary
//   stress                initial | penultimate | final | random
//   banned                IPA substrings rejected anywhere in a name
//   roman                 spelling overrides on top of phonemes.js defaults
(function (NG) {
  'use strict';

  const presets = [
    {
      id: 'balanced',
      name: 'Balanced',
      description: 'English-like sounds and syllables. A neutral starting point.',
      consonants: {
        p: 3, b: 2, t: 4, d: 3, k: 3, ɡ: 2, m: 3, n: 5, ŋ: 1,
        f: 2, v: 2, θ: 1, s: 4, z: 1, ʃ: 1, h: 2,
        tʃ: 1, dʒ: 1, l: 4, ɹ: 4, j: 1, w: 1,
      },
      vowels: { a: 5, e: 4, i: 4, o: 3, u: 2 },
      templates: { CV: 5, CVC: 4, V: 1, VC: 1, CCV: 1, CCVC: 1, CVCC: 0.5 },
      clusters: { onset: true, coda: true, sClusters: true },
      hiatus: false,
      stress: 'penultimate',
      banned: ['ji', 'wu', 'ŋh', 'sɹ'],
      roman: {},
    },
    {
      id: 'soft',
      name: 'Soft & Flowing',
      description: 'Liquids, nasals and open syllables. Gentle and melodic.',
      consonants: {
        l: 5, ɾ: 4, n: 5, m: 4, s: 3, v: 3, θ: 2, j: 2, d: 2, h: 1, f: 1, w: 1,
      },
      vowels: { a: 5, e: 4, i: 5, o: 3, u: 1 },
      templates: { CV: 6, V: 1.5, CVC: 2, CCV: 0.3 },
      clusters: { onset: true, coda: false, sClusters: false },
      codaAllowed: ['n', 'l', 'ɾ', 's', 'm'],
      wordFinal: { codaAllowed: ['n', 'l', 's', 'ɾ'] },
      hiatus: true,
      stress: 'penultimate',
      banned: ['ji', 'wu', 'ii', 'uu', 'ae', 'ao'],
      roman: {},
    },
    {
      id: 'harsh',
      name: 'Harsh & Guttural',
      description: 'Velar and uvular consonants, back vowels, heavy closed syllables.',
      consonants: {
        k: 5, ɡ: 4, q: 2, t: 3, d: 3, b: 2, x: 3, χ: 2, ʁ: 1, ɣ: 1, ʔ: 1,
        r: 4, l: 1, z: 2, ʃ: 2, m: 2, n: 3,
      },
      vowels: { a: 5, o: 4, u: 4, ɑ: 2, ɔ: 2, ə: 2, e: 1 },
      templates: { CVC: 6, CV: 2, CVCC: 2, CCVC: 2, CCV: 1, VC: 1 },
      clusters: { onset: true, coda: true, sClusters: false },
      hiatus: false,
      stress: 'initial',
      banned: ['qɡ', 'ɡq', 'kq', 'qk', 'xχ', 'χx', 'ɣʁ', 'ʁɣ', 'ʔʔ', 'ʔq', 'qʔ'],
      roman: { r: 'r' },
    },
    {
      id: 'sibilant',
      name: 'Sibilant & Sharp',
      description: 'Hissing sibilants, affricates and front vowels, stressed at the end.',
      consonants: {
        s: 5, z: 3, ʃ: 4, ʒ: 2, ts: 3, tʃ: 2, t: 4, k: 3, p: 1,
        n: 4, m: 2, l: 3, ɾ: 2, θ: 2, f: 1, v: 2, j: 1,
      },
      vowels: { i: 5, e: 4, ɛ: 3, a: 3, y: 1, o: 1 },
      templates: { CV: 4, CVC: 4, CCV: 2, CCVC: 1, VC: 0.5 },
      clusters: { onset: true, coda: false, sClusters: true },
      codaAllowed: ['s', 'z', 'ʃ', 'n', 'l', 'ɾ', 't', 'k', 'ts'],
      hiatus: false,
      stress: 'final',
      banned: ['sʃ', 'ʃs', 'zʒ', 'ʒz', 'sz', 'zs', 'ʃʒ', 'ʒʃ', 'ʃtʃ', 'stʃ', 'sts', 'tʃs', 'tss', 'ji', 'jy', 'yi', 'iy'],
      roman: {},
    },
    {
      id: 'simple',
      name: 'Simple CV',
      description: 'Small inventory, mostly consonant-vowel syllables, like Polynesian or Japanese.',
      consonants: { k: 4, t: 3, n: 4, m: 3, p: 2, h: 3, s: 3, ɾ: 3, w: 1, j: 1 },
      vowels: { a: 5, i: 4, u: 3, e: 3, o: 4 },
      templates: { CV: 8, V: 1, CVC: 0.5 },
      clusters: { onset: false, coda: false, sClusters: false },
      codaAllowed: ['n'],
      hiatus: true,
      stress: 'penultimate',
      banned: ['ji', 'je', 'wu', 'wo', 'aa', 'ii', 'uu', 'ee', 'oo'],
      roman: {},
    },
  ];

  const byId = Object.create(null);
  for (const p of presets) byId[p.id] = p;

  NG.presets = { list: presets, byId, defaultId: 'balanced' };
})(globalThis.NameGen = globalThis.NameGen || {});
