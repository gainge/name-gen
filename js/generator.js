// Name generation from phonotactic rules: syllable templates, sonority-based clusters,
// boundary constraints, then rejection sampling against word-level filters.
(function (NG) {
  'use strict';

  const P = NG.phonemes;
  const { weightedPick, randInt } = NG.rng;

  const COMPLEXITY_TEMPLATES = {
    1: ['V', 'CV'],
    2: ['V', 'CV', 'VC', 'CVC'],
    3: ['V', 'CV', 'VC', 'CVC', 'CCV', 'CCVC', 'CVCC'],
  };
  const DEFAULT_NO_INITIAL = ['ŋ', 'ʔ'];
  // Sounds that only close syllables, as ŋ does in English.
  const DEFAULT_CODA_ONLY = ['ŋ'];
  // A final glottal stop spells as a trailing apostrophe, which reads as a typo.
  const DEFAULT_NO_FINAL = ['ʔ'];
  // Glides and h after a vowel read as part of the vowel, not as a closing consonant.
  const NEVER_CODA = new Set(['j', 'w', 'h']);
  const MAX_SYLLABLE_TRIES = 30;
  const MAX_CONSONANT_RUN = 3;

  // Nasal + stop codas sound natural only when both are made at the same place (mp, nt, ŋk).
  const HOMORGANIC = {
    bilabial: ['bilabial', 'labiodental'],
    alveolar: ['alveolar', 'dental', 'postalveolar'],
    palatal: ['palatal', 'postalveolar'],
    velar: ['velar', 'uvular'],
  };
  const CORONAL = new Set(['dental', 'alveolar', 'postalveolar']);
  const LABIAL = new Set(['bilabial', 'labiodental']);

  function ph(ipa) { return P.byIpa[ipa]; }

  function onsetPairAllowed(a, b) {
    if (a.sonority > P.SONORITY.fricative || b.sonority < P.SONORITY.tap) return false;
    if (a.manner === 'affricate' || a.ipa === 'h' || a.ipa === 'ʔ') return false;
    if (a.manner === 'fricative' && a.voiced && a.ipa !== 'v') return false;
    if (b.ipa === 'l' && CORONAL.has(a.place) && a.ipa !== 's') return false;
    if (b.ipa === 'w' && LABIAL.has(a.place)) return false;
    if (b.ipa === 'j' && a.place === 'postalveolar') return false;
    return true;
  }

  function codaPairAllowed(a, b) {
    const firstOk = a.manner === 'nasal' || a.manner === 'tap' || a.manner === 'trill'
      || a.manner === 'lateral' || a.ipa === 'ɹ';
    if (!firstOk || b.sonority > P.SONORITY.fricative || b.ipa === 'h' || b.ipa === 'ʔ') return false;
    if (a.manner === 'nasal') {
      if (b.manner === 'fricative') return ['s', 'z', 'θ', 'f'].includes(b.ipa);
      const group = HOMORGANIC[a.place];
      return !!group && group.includes(b.place);
    }
    return true;
  }

  function clampInt(v, min, max, fallback) {
    const n = parseInt(v, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeSettings(s) {
    s = s || {};
    let sylMin = clampInt(s.sylMin, 1, 8, 2);
    let sylMax = clampInt(s.sylMax, 1, 8, 3);
    if (sylMin > sylMax) [sylMin, sylMax] = [sylMax, sylMin];
    return {
      sylMin, sylMax,
      complexity: clampInt(s.complexity, 1, 3, 2),
      maxLength: clampInt(s.maxLength, 0, 40, 0),
      startsWith: NG.romanize.normalize(String(s.startsWith || '').trim()),
      diacritics: !!s.diacritics,
    };
  }

  // Precomputes everything a preset + user settings imply, so each attempt is cheap.
  // `enabled` is the list of IPA symbols switched on in the chart (null means the preset's own).
  function buildContext(preset, rawSettings, enabled) {
    const settings = normalizeSettings(rawSettings);
    const list = enabled || Object.keys(preset.consonants).concat(Object.keys(preset.vowels));
    const known = list.filter((ipa) => ph(ipa));

    const consonants = [];
    const vowels = [];
    for (const ipa of known) {
      const p = ph(ipa);
      if (p.type === 'C') consonants.push([ipa, preset.consonants[ipa] || 1]);
      else vowels.push([ipa, preset.vowels[ipa] || 1]);
    }
    if (vowels.length === 0) {
      return { error: 'Enable at least one vowel in the sound chart.' };
    }

    const cSet = new Set(consonants.map(([ipa]) => ipa));
    const codaSet = new Set(preset.codaAllowed
      ? preset.codaAllowed.filter((ipa) => cSet.has(ipa))
      : [...cSet].filter((ipa) => !NEVER_CODA.has(ipa)));
    const wf = preset.wordFinal || {};
    const noFinal = new Set(preset.noFinal || DEFAULT_NO_FINAL);
    const finalCodaSet = new Set((wf.codaAllowed || [...codaSet])
      .filter((ipa) => codaSet.has(ipa) && !noFinal.has(ipa)));
    const finalVowels = wf.vowelAllowed
      ? vowels.filter(([ipa]) => wf.vowelAllowed.includes(ipa))
      : vowels;
    const noInitial = new Set(preset.noInitial || DEFAULT_NO_INITIAL);
    const codaOnly = new Set(preset.codaOnly || DEFAULT_CODA_ONLY);
    const onsetConsonants = consonants.filter(([ipa]) => !codaOnly.has(ipa));

    const clusters = preset.clusters || {};
    const onsetPairs = [];
    const codaPairs = [];
    for (const [a, wa] of consonants) {
      for (const [b, wb] of consonants) {
        if (a === b) continue;
        const pa = ph(a), pb = ph(b);
        const onsetOk = !codaOnly.has(a) && !codaOnly.has(b);
        if (onsetOk && clusters.onset && onsetPairAllowed(pa, pb)) onsetPairs.push([[a, b], wa * wb]);
        else if (onsetOk && clusters.sClusters && a === 's' && ['p', 't', 'k'].includes(b)) onsetPairs.push([[a, b], wa * wb * 0.7]);
        if (clusters.coda && codaSet.has(a) && codaSet.has(b) && codaPairAllowed(pa, pb)) codaPairs.push([[a, b], wa * wb]);
      }
    }

    const allowedShapes = COMPLEXITY_TEMPLATES[settings.complexity];
    let templates = Object.entries(preset.templates).filter(([t]) => {
      if (!allowedShapes.includes(t)) return false;
      const onsetN = t.indexOf('V');
      const codaN = t.length - onsetN - 1;
      if (onsetN >= 1 && onsetConsonants.length === 0) return false;
      if (onsetN >= 2 && onsetPairs.length === 0) return false;
      if (codaN >= 1 && codaSet.size === 0) return false;
      if (codaN >= 2 && codaPairs.length === 0) return false;
      return true;
    });
    if (templates.length === 0) templates = [[onsetConsonants.length ? 'CV' : 'V', 1]];

    const digraphs = NG.romanize.digraphsFor(known, preset, settings.diacritics);

    return {
      preset, settings, consonants, onsetConsonants, vowels, finalVowels, codaSet, finalCodaSet, noInitial,
      onsetPairs, codaPairs, templates, digraphs, banned: preset.banned || [],
    };
  }

  function splitSyllable(syl) {
    const v = syl.findIndex((ipa) => ph(ipa).type === 'V');
    return { onset: syl.slice(0, v), nucleus: syl[v], coda: syl.slice(v + 1) };
  }

  function genSyllable(ctx, rng, template, isFirst, isLast) {
    const onsetN = template.indexOf('V');
    const codaN = template.length - onsetN - 1;
    const syl = [];

    if (onsetN === 1) {
      const pool = isFirst ? ctx.onsetConsonants.filter(([ipa]) => !ctx.noInitial.has(ipa)) : ctx.onsetConsonants;
      const c = weightedPick(rng, pool);
      if (!c) return null;
      syl.push(c);
    } else if (onsetN === 2) {
      const pool = isFirst ? ctx.onsetPairs.filter(([[a]]) => !ctx.noInitial.has(a)) : ctx.onsetPairs;
      const pair = weightedPick(rng, pool);
      if (!pair) return null;
      syl.push(...pair);
    }

    const vowelPool = isLast && codaN === 0 ? ctx.finalVowels : ctx.vowels;
    const v = weightedPick(rng, vowelPool);
    if (!v) return null;
    syl.push(v);

    const codaSet = isLast ? ctx.finalCodaSet : ctx.codaSet;
    if (codaN === 1) {
      const c = weightedPick(rng, ctx.consonants.filter(([ipa]) => codaSet.has(ipa)));
      if (!c) return null;
      syl.push(c);
    } else if (codaN === 2) {
      const pool = isLast ? ctx.codaPairs.filter(([[, b]]) => codaSet.has(b)) : ctx.codaPairs;
      const pair = weightedPick(rng, pool);
      if (!pair) return null;
      syl.push(...pair);
    }
    return syl;
  }

  function boundaryOk(ctx, prev, next) {
    const a = splitSyllable(prev);
    const b = splitSyllable(next);
    if (a.coda.length && b.onset.length) {
      const x = ph(a.coda[a.coda.length - 1]);
      const y = ph(b.onset[0]);
      if (x === y) return false;
      if (a.coda.length + b.onset.length > MAX_CONSONANT_RUN) return false;
      // Obstruent pairs that differ in voicing (fb, zs) or share a place (kx, tθ) are hard to say.
      const obstruent = (p) => p.sonority <= P.SONORITY.fricative;
      const samePlace = x.place === y.place || (LABIAL.has(x.place) && LABIAL.has(y.place));
      if (obstruent(x) && obstruent(y) && (x.voiced !== y.voiced || samePlace)) return false;
    }
    if (!a.coda.length && !b.onset.length) {
      if (!ctx.preset.hiatus || a.nucleus === b.nucleus) return false;
    }
    return true;
  }

  // Whole-word structural check; used directly by variations, which edit existing words.
  function wordOk(ctx, syllables) {
    const first = splitSyllable(syllables[0]);
    if (first.onset.length && ctx.noInitial.has(first.onset[0])) return false;
    const last = splitSyllable(syllables[syllables.length - 1]);
    if (last.coda.length) {
      if (!ctx.finalCodaSet.has(last.coda[last.coda.length - 1])) return false;
    } else if (!ctx.finalVowels.some(([ipa]) => ipa === last.nucleus)) {
      return false;
    }
    for (let i = 1; i < syllables.length; i++) {
      if (!boundaryOk(ctx, syllables[i - 1], syllables[i])) return false;
    }
    const flat = syllables.map((s) => s.join('')).join('');
    return !ctx.banned.some((b) => flat.includes(b));
  }

  // Maximal onset: a consonant between vowels belongs to the following syllable (ka.ta, not kat.a).
  // Runs after the structural checks so it only changes how the IPA is divided and stressed.
  function resyllabify(syllables) {
    for (let i = 1; i < syllables.length; i++) {
      const prev = splitSyllable(syllables[i - 1]);
      const next = splitSyllable(syllables[i]);
      if (prev.coda.length && !next.onset.length) {
        syllables[i].unshift(syllables[i - 1].pop());
      }
    }
    return syllables;
  }

  // True when syllables are usable as a variation base: known sounds, one vowel per syllable.
  // Saved names imported from elsewhere may lack this data.
  function isWellFormed(syllables) {
    return Array.isArray(syllables) && syllables.length > 0 && syllables.every((syl) =>
      Array.isArray(syl)
      && syl.every((ipa) => typeof ipa === 'string' && ph(ipa))
      && syl.filter((ipa) => ph(ipa).type === 'V').length === 1);
  }

  function genWord(ctx, rng, count) {
    const syllables = [];
    for (let i = 0; i < count; i++) {
      let syl = null;
      for (let tries = 0; tries < MAX_SYLLABLE_TRIES && !syl; tries++) {
        const template = weightedPick(rng, ctx.templates);
        const candidate = genSyllable(ctx, rng, template, i === 0, i === count - 1);
        if (candidate && (i === 0 || boundaryOk(ctx, syllables[i - 1], candidate))) syl = candidate;
      }
      if (!syl) return null;
      syllables.push(syl);
    }
    return syllables;
  }

  function stressIndex(ctx, rng, n) {
    if (n <= 1) return 0;
    switch (ctx.preset.stress) {
      case 'initial': return 0;
      case 'final': return n - 1;
      case 'random': return randInt(rng, 0, n - 1);
      default: return n - 2;
    }
  }

  // IPA convention: the stress mark takes the place of the syllable break before the stressed syllable.
  function formatIpa(syllables, stress) {
    let out = '';
    syllables.forEach((syl, i) => {
      if (syllables.length > 1 && i === stress) out += 'ˈ';
      else if (i > 0) out += '.';
      out += syl.join('');
    });
    return `/${out}/`;
  }

  let idCounter = 0;
  function makeId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
    idCounter += 1;
    return `n${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  // Applies the word-level filters and builds the name object, or returns null if rejected.
  function finalize(ctx, rng, syllables, seen) {
    if (!wordOk(ctx, syllables)) return null;
    const { spelling, ambiguous } = NG.romanize.romanize(syllables, ctx.preset, {
      diacritics: ctx.settings.diacritics, digraphs: ctx.digraphs,
    });
    if (ambiguous) return null;
    const key = NG.romanize.normalize(spelling);
    if (key.length < 2) return null;
    if (ctx.settings.maxLength && [...spelling].length > ctx.settings.maxLength) return null;
    if (ctx.settings.startsWith && !key.startsWith(ctx.settings.startsWith)) return null;
    if (seen.has(key)) return null;
    seen.add(key);
    resyllabify(syllables);
    const stress = stressIndex(ctx, rng, syllables.length);
    return {
      id: makeId(),
      presetId: ctx.preset.id,
      syllables,
      stress,
      ipa: formatIpa(syllables, stress),
      spelling,
    };
  }

  function attemptBudget(ctx, count) {
    return count * (ctx.settings.startsWith ? 2000 : 300);
  }

  // opts: { preset, settings, enabled, count, seed, exclude: iterable of spellings to avoid }
  function generateBatch(opts) {
    const ctx = buildContext(opts.preset, opts.settings, opts.enabled);
    if (ctx.error) return { names: [], shortfall: opts.count, error: ctx.error };
    const rng = NG.rng.create(opts.seed);
    const seen = new Set([...(opts.exclude || [])].map(NG.romanize.normalize));
    const names = [];
    const budget = attemptBudget(ctx, opts.count);
    for (let i = 0; i < budget && names.length < opts.count; i++) {
      const n = randInt(rng, ctx.settings.sylMin, ctx.settings.sylMax);
      const syllables = genWord(ctx, rng, n);
      if (!syllables) continue;
      const name = finalize(ctx, rng, syllables, seen);
      if (name) names.push(name);
    }
    return { names, shortfall: opts.count - names.length, error: null };
  }

  // Variations keep most of a name: replace one syllable (usually), or insert/remove one.
  function generateVariations(base, opts) {
    const ctx = buildContext(opts.preset, opts.settings, opts.enabled);
    if (ctx.error) return { names: [], shortfall: opts.count, error: ctx.error };
    const rng = NG.rng.create(opts.seed);
    const seen = new Set([...(opts.exclude || []), base.spelling].map(NG.romanize.normalize));
    const names = [];
    const budget = attemptBudget(ctx, opts.count);
    for (let i = 0; i < budget && names.length < opts.count; i++) {
      const syllables = base.syllables.map((s) => s.slice());
      const n = syllables.length;
      const roll = rng();
      if (roll < 0.125 && n > 1) {
        syllables.splice(randInt(rng, 0, n - 1), 1);
      } else {
        const insert = roll < 0.25 && n < 8;
        const at = insert ? randInt(rng, 0, n) : randInt(rng, 0, n - 1);
        const total = insert ? n + 1 : n;
        const template = weightedPick(rng, ctx.templates);
        const syl = genSyllable(ctx, rng, template, at === 0, at === total - 1);
        if (!syl) continue;
        syllables.splice(at, insert ? 0 : 1, syl);
      }
      const name = finalize(ctx, rng, syllables, seen);
      if (name) names.push(name);
    }
    return { names, shortfall: opts.count - names.length, error: null };
  }

  NG.generator = {
    generateBatch, generateVariations, buildContext, normalizeSettings,
    formatIpa, splitSyllable, wordOk, isWellFormed, COMPLEXITY_TEMPLATES,
  };
})(globalThis.NameGen = globalThis.NameGen || {});
