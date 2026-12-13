// Clickable IPA chart for switching individual sounds on and off.
(function (NG) {
  'use strict';

  const P = NG.phonemes;
  const PLACE_LABELS = {
    bilabial: 'Bilabial', labiodental: 'Labio­dental', dental: 'Dental', alveolar: 'Alveolar',
    postalveolar: 'Post­alveolar', palatal: 'Palatal', velar: 'Velar', uvular: 'Uvular', glottal: 'Glottal',
  };

  function phonemeButton(p, { preset, enabled, onToggle }) {
    const { el } = NG.ui.dom;
    const on = enabled.has(p.ipa);
    const inPreset = p.ipa in preset.consonants || p.ipa in preset.vowels;
    const spelled = NG.romanize.spellPhoneme(p.ipa, preset, false);
    const label = `/${p.ipa}/: ${P.describe(p)}, spelled "${spelled}"${inPreset ? '' : ' (not in this preset)'}`;
    return el('button', {
      type: 'button',
      class: `ph${on ? ' on' : ''}${inPreset ? ' in-preset' : ''}`,
      title: label,
      'aria-label': label,
      'aria-pressed': on ? 'true' : 'false',
      onclick: () => onToggle(p.ipa),
    }, p.ipa);
  }

  function grid(rows, cols, rowLabel, colLabel, find, opts, caption) {
    const { el } = NG.ui.dom;
    const usedRows = rows.filter((r) => cols.some((c) => find(r, c).length));
    const usedCols = cols.filter((c) => rows.some((r) => find(r, c).length));
    return el('table', { class: 'ipa-chart' },
      el('caption', {}, caption),
      el('thead', {}, el('tr', {}, el('th', {}), usedCols.map((c) => el('th', { scope: 'col' }, colLabel(c))))),
      el('tbody', {}, usedRows.map((r) => el('tr', {},
        el('th', { scope: 'row' }, rowLabel(r)),
        usedCols.map((c) => el('td', {}, find(r, c).map((p) => phonemeButton(p, opts))))))));
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function render(container, opts) {
    const { el } = NG.ui.dom;
    // Voiceless before voiced and unrounded before rounded, as on the standard IPA chart.
    const consonantsAt = (manner, place) => P.consonants
      .filter((p) => p.manner === manner && p.place === place)
      .sort((a, b) => a.voiced - b.voiced);
    const vowelsAt = (height, backness) => P.vowels
      .filter((p) => p.height === height && p.backness === backness)
      .sort((a, b) => a.rounded - b.rounded);

    container.replaceChildren(
      el('div', { class: 'chart-help' },
        el('p', {}, 'Click a sound to turn it on or off. Underlined sounds belong to the current preset. Hover a sound for its description and spelling.'),
        el('button', { type: 'button', class: 'btn small', onclick: opts.onReset, disabled: !opts.customized }, 'Reset to preset')),
      el('div', { class: 'chart-scroll' },
        grid(P.MANNERS, P.PLACES, cap, (c) => PLACE_LABELS[c], consonantsAt, opts, 'Consonants')),
      el('div', { class: 'chart-scroll' },
        grid(P.HEIGHTS, P.BACKNESS, cap, cap, vowelsAt, opts, 'Vowels')),
    );
  }

  NG.ui.chart = { render };
})(globalThis.NameGen = globalThis.NameGen || {});
