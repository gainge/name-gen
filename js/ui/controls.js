// Settings panel: binds the static form in index.html to app settings.
(function (NG) {
  'use strict';

  const COMPLEXITY_LABELS = {
    1: 'Simple: open syllables (ka, i)',
    2: 'Moderate: adds closing consonants (kan)',
    3: 'Complex: adds clusters (kra, kant)',
  };

  const $ = (id) => document.getElementById(id);

  function init({ settings, onChange, onGenerate }) {
    const preset = $('preset');
    for (const p of NG.presets.list) preset.append(NG.ui.dom.el('option', { value: p.id }, p.name));

    const numeric = [
      ['syl-min', 'sylMin'], ['syl-max', 'sylMax'], ['complexity', 'complexity'],
      ['batch-size', 'batchSize'], ['max-length', 'maxLength'],
    ];
    for (const [id, key] of numeric) {
      $(id).addEventListener('input', (e) => {
        const value = parseInt(e.target.value, 10);
        if (!Number.isNaN(value)) onChange({ [key]: value });
        if (key === 'complexity') updateComplexityLabel(value);
      });
    }
    // Keep min <= max visibly, rather than silently swapping them during generation.
    $('syl-min').addEventListener('change', () => {
      if (+$('syl-min').value > +$('syl-max').value) { $('syl-max').value = $('syl-min').value; onChange({ sylMax: +$('syl-min').value }); }
    });
    $('syl-max').addEventListener('change', () => {
      if (+$('syl-max').value < +$('syl-min').value) { $('syl-min').value = $('syl-max').value; onChange({ sylMin: +$('syl-max').value }); }
    });

    $('starts-with').addEventListener('input', (e) => onChange({ startsWith: e.target.value }));
    $('seed').addEventListener('input', (e) => onChange({ seed: e.target.value }));
    $('diacritics').addEventListener('change', (e) => onChange({ diacritics: e.target.checked }));
    preset.addEventListener('change', (e) => {
      onChange({ presetId: e.target.value });
      updatePresetDescription(e.target.value);
      onGenerate();
    });

    $('controls-form').addEventListener('submit', (e) => { e.preventDefault(); onGenerate(); });

    setValues(settings);
  }

  function updateComplexityLabel(value) {
    $('complexity-label').textContent = COMPLEXITY_LABELS[value] || '';
  }

  function updatePresetDescription(id) {
    const p = NG.presets.byId[id];
    $('preset-desc').textContent = p ? p.description : '';
  }

  function setValues(s) {
    $('preset').value = s.presetId;
    $('syl-min').value = s.sylMin;
    $('syl-max').value = s.sylMax;
    $('complexity').value = s.complexity;
    $('batch-size').value = s.batchSize;
    $('max-length').value = s.maxLength;
    $('starts-with').value = s.startsWith;
    $('seed').value = s.seed;
    $('diacritics').checked = !!s.diacritics;
    updateComplexityLabel(s.complexity);
    updatePresetDescription(s.presetId);
  }

  NG.ui.controls = { init, setValues };
})(globalThis.NameGen = globalThis.NameGen || {});
