// App state and wiring between the engine, storage and UI modules.
(function (NG) {
  'use strict';

  const DEFAULTS = {
    presetId: NG.presets.defaultId,
    sylMin: 2,
    sylMax: 3,
    complexity: 2,
    batchSize: 12,
    maxLength: 0,
    startsWith: '',
    seed: '',
    diacritics: false,
    // Chart customizations, per preset: { presetId: [ipa, ...] }. Absent means the preset's own sounds.
    enabledByPreset: {},
  };
  const MAX_BATCH = 60;
  const MAX_HISTORY = 50;

  const $ = (id) => document.getElementById(id);
  const store = NG.storage.createStore();
  const state = {
    settings: loadSettings(),
    // Each Generate or Variations click adds a view; Back/Forward move through them like a browser.
    history: [],
    historyIndex: -1,
    savedItems: store.loadSaved(),
    savedQuery: '',
    savedSort: 'newest',
  };

  function loadSettings() {
    const s = Object.assign({}, DEFAULTS, store.loadSettings());
    if (!NG.presets.byId[s.presetId]) s.presetId = DEFAULTS.presetId;
    if (!s.enabledByPreset || typeof s.enabledByPreset !== 'object') s.enabledByPreset = {};
    return s;
  }

  function currentPreset() {
    return NG.presets.byId[state.settings.presetId];
  }

  function presetSounds(preset) {
    return Object.keys(preset.consonants).concat(Object.keys(preset.vowels));
  }

  function enabledSounds(preset = currentPreset()) {
    return state.settings.enabledByPreset[preset.id] || presetSounds(preset);
  }

  function updateSettings(patch) {
    Object.assign(state.settings, patch);
    store.saveSettings(state.settings);
    if ('presetId' in patch) renderInventory();
  }

  function engineOptions(preset = currentPreset()) {
    const s = state.settings;
    return {
      preset,
      settings: s,
      enabled: enabledSounds(preset),
      count: Math.min(MAX_BATCH, Math.max(1, s.batchSize || DEFAULTS.batchSize)),
      exclude: state.savedItems.map((i) => i.spelling),
    };
  }

  function statusText(result, kind, settings) {
    if (result.error) return result.error;
    if (result.shortfall <= 0) return '';
    const hint = settings.startsWith ? 'Try a shorter "starts with" or enable more sounds.' : 'Try loosening the settings or enabling more sounds.';
    return `Only found ${result.names.length} ${kind} that fit the current settings. ${hint}`;
  }

  function setStatus(text) {
    $('status').textContent = text;
    $('status').hidden = !text;
  }

  function currentView() {
    return state.history[state.historyIndex] || { title: 'Names', names: [], status: '' };
  }

  function pushView(view) {
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(view);
    if (state.history.length > MAX_HISTORY) state.history.shift();
    state.historyIndex = state.history.length - 1;
    renderView();
  }

  function goHistory(delta) {
    const next = state.historyIndex + delta;
    if (next < 0 || next >= state.history.length) return;
    state.historyIndex = next;
    renderView();
  }

  function renderView() {
    const view = currentView();
    $('results-title').textContent = view.title;
    setStatus(view.status);
    $('back-btn').disabled = state.historyIndex <= 0;
    $('forward-btn').disabled = state.historyIndex >= state.history.length - 1;
    $('history-pos').textContent = state.history.length > 1 ? `${state.historyIndex + 1} of ${state.history.length}` : '';
    renderResults();
  }

  // A run that found nothing doesn't become a history step, so it can't push good results out of reach;
  // its message is shown over the results already on screen.
  function showResult(result, kind, settings, title, leading) {
    const status = statusText(result, kind, settings);
    if (result.names.length === 0) {
      setStatus(status);
      return false;
    }
    pushView({ title, names: leading.concat(result.names), status, hasBase: leading.length > 0 });
    return true;
  }

  function generate() {
    const opts = engineOptions();
    opts.seed = state.settings.seed || undefined;
    showResult(NG.generator.generateBatch(opts), 'names', opts.settings, 'Names', []);
  }

  // Variations use the base name's own preset so they keep its sound, whatever is selected now.
  function vary(base) {
    const preset = NG.presets.byId[base.presetId] || currentPreset();
    const opts = engineOptions(preset);
    const prefix = NG.romanize.normalize(opts.settings.startsWith || '');
    // A prefix the base doesn't share would reject every variation, so it only applies when the base matches.
    if (prefix && !NG.romanize.normalize(base.spelling).startsWith(prefix)) {
      opts.settings = Object.assign({}, opts.settings, { startsWith: '' });
    }
    opts.seed = state.settings.seed ? `${state.settings.seed}:${base.spelling}` : undefined;
    const result = NG.generator.generateVariations(base, opts);
    const suffix = preset.id === state.settings.presetId ? '' : ` (${preset.name})`;
    if (showResult(result, 'variations', opts.settings, `Variations of ${base.spelling}${suffix}`, [base])) {
      $('results-title').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function savedToName(item) {
    return {
      id: item.id,
      presetId: item.presetId,
      syllables: item.syllables.map((syl) => syl.slice()),
      ipa: item.ipa,
      spelling: item.spelling,
    };
  }

  function savedKeys() {
    return new Set(state.savedItems.map((i) => NG.romanize.normalize(i.spelling)));
  }

  async function copy(text) {
    NG.ui.dom.toast((await NG.ui.dom.copyText(text)) ? `Copied "${text}"` : 'Copy failed');
  }

  function renderResults() {
    const keys = savedKeys();
    const view = currentView();
    NG.ui.results.render($('results'), view.names, {
      isBase: (i) => !!view.hasBase && i === 0,
      isSaved: (n) => keys.has(NG.romanize.normalize(n.spelling)),
      onSave: (n) => {
        state.savedItems = [store.addSaved(n)].concat(state.savedItems);
        renderResults();
        renderSaved();
        NG.ui.dom.toast(`Saved "${n.spelling}"`);
      },
      onSpeak: (n) => NG.speech.speak(n.spelling),
      onCopy: (n) => copy(n.spelling),
      onVary: vary,
    });
  }

  function renderSaved() {
    $('saved-count').textContent = state.savedItems.length ? `(${state.savedItems.length})` : '';
    NG.ui.saved.render($('saved-list'), state.savedItems, {
      query: state.savedQuery,
      sort: state.savedSort,
      onNotes: (id, notes) => {
        const item = state.savedItems.find((i) => i.id === id);
        if (!item || item.notes === notes) return;
        item.notes = notes;
        store.updateSaved(id, { notes });
      },
      onDelete: (item) => {
        if (item.notes.trim() && !window.confirm(`Delete "${item.spelling}" and its notes?`)) return;
        store.removeSaved(item.id);
        state.savedItems = state.savedItems.filter((i) => i.id !== item.id);
        renderSaved();
        renderResults();
      },
      onSpeak: (item) => NG.speech.speak(item.spelling),
      onCopy: (item) => copy(item.spelling),
      canVary: (item) => NG.generator.isWellFormed(item.syllables),
      onVary: (item) => vary(savedToName(item)),
    });
  }

  function renderInventory() {
    const preset = currentPreset();
    const enabled = new Set(enabledSounds());
    const customized = !!state.settings.enabledByPreset[preset.id];
    const vowels = [...enabled].filter((ipa) => NG.phonemes.byIpa[ipa] && NG.phonemes.byIpa[ipa].type === 'V').length;
    $('inventory-summary').textContent =
      `${enabled.size - vowels} consonants · ${vowels} vowels${customized ? ' (customized)' : ''}`;
    NG.ui.chart.render($('chart'), {
      preset, enabled, customized,
      onToggle: (ipa) => {
        const next = new Set(enabledSounds());
        if (next.has(ipa)) next.delete(ipa); else next.add(ipa);
        const defaults = presetSounds(preset);
        const same = next.size === defaults.length && defaults.every((x) => next.has(x));
        const map = Object.assign({}, state.settings.enabledByPreset);
        if (same) delete map[preset.id]; else map[preset.id] = [...next];
        updateSettings({ enabledByPreset: map });
        renderInventory();
      },
      onReset: () => {
        const map = Object.assign({}, state.settings.enabledByPreset);
        delete map[preset.id];
        updateSettings({ enabledByPreset: map });
        renderInventory();
      },
    });
  }

  function bindSavedPanel() {
    $('saved-search').addEventListener('input', (e) => { state.savedQuery = e.target.value; renderSaved(); });
    $('saved-sort').addEventListener('change', (e) => { state.savedSort = e.target.value; renderSaved(); });
    $('export-btn').addEventListener('click', () => {
      NG.ui.saved.flushPending();
      const date = new Date().toISOString().slice(0, 10);
      NG.ui.dom.download(`name-gen-saved-${date}.json`, store.exportJSON());
    });
    $('import-btn').addEventListener('click', () => $('import-file').click());
    $('import-file').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        NG.ui.saved.flushPending();
        const r = store.importJSON(await file.text());
        state.savedItems = store.loadSaved();
        renderSaved();
        renderResults();
        NG.ui.dom.toast(`Imported: ${r.added} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ''}`);
      } catch (err) {
        NG.ui.dom.toast(err.message);
      }
    });
  }

  function isTypingTarget(t) {
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY|A)$/.test(t.tagName));
  }

  function init() {
    NG.ui.controls.init({ settings: state.settings, onChange: updateSettings, onGenerate: generate });
    bindSavedPanel();
    $('back-btn').addEventListener('click', () => goHistory(-1));
    $('forward-btn').addEventListener('click', () => goHistory(1));
    $('storage-warning').hidden = store.persistent;
    document.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        generate();
      }
    });
    window.addEventListener('pagehide', NG.ui.saved.flushPending);
    renderInventory();
    renderSaved();
    generate();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(globalThis.NameGen = globalThis.NameGen || {});
