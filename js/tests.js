// Dependency-free test suite. Runs in the browser via tests.html, or anywhere the app scripts load.
(function (NG) {
  'use strict';

  const tests = [];
  function test(name, fn) { tests.push({ name, fn }); }
  function assert(cond, msg) { if (!cond) throw new Error(msg); }
  function eq(a, b, msg) {
    const ja = JSON.stringify(a), jb = JSON.stringify(b);
    if (ja !== jb) throw new Error(`${msg}: expected ${jb}, got ${ja}`);
  }

  const P = NG.phonemes;
  const SAMPLES = 400;

  function batch(preset, settings, extra) {
    return NG.generator.generateBatch(Object.assign({ preset, settings, count: SAMPLES, seed: 'test' }, extra));
  }

  function onsetOf(syl) {
    return NG.generator.splitSyllable(syl).onset;
  }

  test('same seed reproduces the same batch', () => {
    const preset = NG.presets.byId.balanced;
    const a = NG.generator.generateBatch({ preset, settings: {}, count: 20, seed: 'abc' });
    const b = NG.generator.generateBatch({ preset, settings: {}, count: 20, seed: 'abc' });
    const c = NG.generator.generateBatch({ preset, settings: {}, count: 20, seed: 'xyz' });
    eq(a.names.map((n) => n.spelling), b.names.map((n) => n.spelling), 'same seed');
    assert(JSON.stringify(a.names.map((n) => n.spelling)) !== JSON.stringify(c.names.map((n) => n.spelling)), 'different seeds should differ');
  });

  for (const preset of NG.presets.list) {
    for (const complexity of [1, 2, 3]) {
      test(`${preset.name}, complexity ${complexity}: names obey the rules`, () => {
        const settings = { sylMin: 1, sylMax: 4, complexity };
        const ctx = NG.generator.buildContext(preset, settings, null);
        const enabled = new Set(Object.keys(preset.consonants).concat(Object.keys(preset.vowels)));
        const { names, shortfall } = batch(preset, settings);
        assert(shortfall === 0, `could only make ${names.length} of ${SAMPLES}`);
        const seen = new Set();
        for (const n of names) {
          const where = `${n.spelling} ${n.ipa}`;
          assert(n.syllables.length >= 1 && n.syllables.length <= 4, `syllable count: ${where}`);
          for (const syl of n.syllables) {
            for (const ipa of syl) assert(enabled.has(ipa), `phoneme ${ipa} not in preset: ${where}`);
            assert(syl.filter((ipa) => P.byIpa[ipa].type === 'V').length === 1, `one vowel per syllable: ${where}`);
            const onset = onsetOf(syl);
            if (onset.length === 2) {
              const [a, b] = onset.map((ipa) => P.byIpa[ipa]);
              assert(b.sonority > a.sonority || a.ipa === 's', `onset sonority must rise: ${where}`);
            }
          }
          const flat = n.syllables.map((s) => s.join('')).join('');
          for (const b of preset.banned) assert(!flat.includes(b), `banned "${b}": ${where}`);
          assert(NG.generator.wordOk(ctx, n.syllables), `structure check: ${where}`);
          assert(!/undefined/.test(n.spelling), `undefined in spelling: ${where}`);
          assert(!/(.)\1\1/u.test(n.spelling), `triple letter: ${where}`);
          assert(/^\p{Lu}/u.test(n.spelling.replace(/^'/, '')), `capitalized: ${where}`);
          const key = NG.romanize.normalize(n.spelling);
          assert(!seen.has(key), `duplicate: ${where}`);
          seen.add(key);
        }
      });
    }
  }

  test('only chart-enabled phonemes appear', () => {
    const preset = NG.presets.byId.balanced;
    const enabled = ['t', 'k', 'n', 'l', 'a', 'i'];
    const { names } = batch(preset, { complexity: 3 }, { enabled, count: 100 });
    assert(names.length > 0, 'should generate something');
    for (const n of names) for (const syl of n.syllables) for (const ipa of syl) {
      assert(enabled.includes(ipa), `${ipa} is disabled: ${n.spelling}`);
    }
  });

  test('phonemes added from outside the preset can appear', () => {
    const preset = NG.presets.byId.simple;
    const enabled = Object.keys(preset.consonants).concat(Object.keys(preset.vowels), ['ʃ']);
    const { names } = batch(preset, {}, { enabled });
    assert(names.some((n) => n.syllables.some((s) => s.includes('ʃ'))), 'ʃ should appear');
  });

  test('no vowels enabled reports an error', () => {
    const r = batch(NG.presets.byId.balanced, {}, { enabled: ['t', 'k'] });
    assert(r.error && r.names.length === 0, 'expected an error');
  });

  test('"starts with" filter is respected', () => {
    const { names } = batch(NG.presets.byId.balanced, { startsWith: 'Ka' }, { count: 20 });
    assert(names.length > 0, 'should find some names');
    for (const n of names) assert(NG.romanize.normalize(n.spelling).startsWith('ka'), n.spelling);
  });

  test('max length is respected', () => {
    const { names } = batch(NG.presets.byId.harsh, { maxLength: 6, sylMin: 1, sylMax: 3, complexity: 3 }, { count: 50 });
    for (const n of names) assert([...n.spelling].length <= 6, n.spelling);
  });

  test('excluded spellings are not generated', () => {
    const first = batch(NG.presets.byId.simple, {}, { count: 30 }).names.map((n) => n.spelling);
    const second = batch(NG.presets.byId.simple, {}, { count: 30, exclude: first }).names;
    for (const n of second) assert(!first.includes(n.spelling), `repeated ${n.spelling}`);
  });

  test('variations differ from the base and stay valid', () => {
    const preset = NG.presets.byId.soft;
    const ctx = NG.generator.buildContext(preset, {}, null);
    const base = batch(preset, { sylMin: 3, sylMax: 3 }, { count: 1 }).names[0];
    const { names } = NG.generator.generateVariations(base, { preset, settings: {}, count: 12, seed: 'v' });
    assert(names.length > 0, 'expected variations');
    for (const n of names) {
      assert(n.spelling !== base.spelling, 'variation equals base');
      assert(NG.generator.wordOk(ctx, n.syllables), `invalid variation ${n.spelling}`);
    }
  });

  test('variation bases must have usable sound data', () => {
    const ok = NG.generator.isWellFormed;
    assert(ok([['k', 'a'], ['l', 'e', 'n']]), 'normal name');
    assert(!ok([]), 'no syllables');
    assert(!ok(undefined), 'missing');
    assert(!ok([['k', 't']]), 'syllable without a vowel');
    assert(!ok([['k', 'a', 'i']]), 'two vowels in a syllable');
    assert(!ok([['k', '@']]), 'unknown symbol');
  });

  test('IPA marks stress in place of the syllable break', () => {
    eq(NG.generator.formatIpa([['k', 'a'], ['t', 'a'], ['n', 'a']], 1), '/kaˈta.na/', 'penultimate');
    eq(NG.generator.formatIpa([['k', 'a'], ['t', 'a']], 0), '/ˈka.ta/', 'initial');
    eq(NG.generator.formatIpa([['k', 'a']], 0), '/ka/', 'monosyllable');
  });

  test('romanization: digraphs, capitals, diacritics, triple letters', () => {
    const preset = NG.presets.byId.balanced;
    const digraphs = NG.romanize.digraphsFor(['ʃ', 's', 'h', 'a'], preset, false);
    eq(NG.romanize.romanize([['ʃ', 'a']], preset, { digraphs }), { spelling: 'Sha', ambiguous: false }, 'sh as one sound');
    eq(NG.romanize.romanize([['a', 's'], ['h', 'a']], preset, { digraphs }).ambiguous, true, 's + h is ambiguous');
    eq(NG.romanize.romanize([['ɛ']], preset, { diacritics: true }).spelling, 'È', 'diacritic');
    eq(NG.romanize.romanize([['k', 'a'], ['r', 'r', 'a']], preset, {}).spelling, 'Karra', 'triple letters collapse');
  });

  function fakeStore() {
    return NG.storage.createStore(NG.storage.memoryBackend());
  }

  test('storage: add, update notes, remove', () => {
    const store = fakeStore();
    const item = store.addSaved({ id: 'a1', spelling: 'Tavi', ipa: '/ˈta.vi/', syllables: [['t', 'a'], ['v', 'i']], presetId: 'soft' });
    eq(store.loadSaved().length, 1, 'one item');
    store.updateSaved(item.id, { notes: 'a sailor' });
    eq(store.loadSaved()[0].notes, 'a sailor', 'notes saved');
    store.removeSaved(item.id);
    eq(store.loadSaved().length, 0, 'removed');
  });

  test('storage: export then import into an empty store round-trips', () => {
    const a = fakeStore();
    a.addSaved({ id: 'x', spelling: 'Orel', ipa: '/ˈo.ɹel/', syllables: [], presetId: 'balanced' });
    a.updateSaved('x', { notes: 'villain' });
    const b = fakeStore();
    const result = b.importJSON(a.exportJSON());
    eq(result, { added: 1, updated: 0, skipped: 0 }, 'import counts');
    eq(b.loadSaved(), a.loadSaved(), 'same items');
  });

  test('storage: import keeps the newer copy of an entry', () => {
    const store = fakeStore();
    store.importJSON(JSON.stringify({ items: [{ id: 'k', spelling: 'Kel', notes: 'new', updatedAt: '2026-06-01T00:00:00Z' }] }));
    const r = store.importJSON(JSON.stringify({ items: [{ id: 'k', spelling: 'Kel', notes: 'old', updatedAt: '2025-01-01T00:00:00Z' }] }));
    eq(r.updated, 0, 'older copy ignored');
    eq(store.loadSaved()[0].notes, 'new', 'notes kept');
  });

  test('storage: corrupt data falls back to empty', () => {
    const backend = NG.storage.memoryBackend();
    backend.setItem(NG.storage.SAVED_KEY, '{not json');
    backend.setItem(NG.storage.SETTINGS_KEY, '[[[');
    const store = NG.storage.createStore(backend);
    eq(store.loadSaved(), [], 'saved');
    eq(store.loadSettings(), {}, 'settings');
  });

  test('storage: rejects files that are not exports', () => {
    const store = fakeStore();
    let threw = false;
    try { store.importJSON('{"hello": 1}'); } catch (e) { threw = true; }
    assert(threw, 'should throw');
  });

  function run() {
    return tests.map(({ name, fn }) => {
      try { fn(); return { name, ok: true }; } catch (e) { return { name, ok: false, error: e.message }; }
    });
  }

  NG.tests = { run };
})(globalThis.NameGen = globalThis.NameGen || {});
