// Grid of generated-name cards.
(function (NG) {
  'use strict';

  function card(name, index, h) {
    const { el, iconButton } = NG.ui.dom;
    const saved = h.isSaved(name);
    const base = h.isBase(index);
    return el('article', { class: `card${base ? ' base' : ''}` },
      base ? el('span', { class: 'badge' }, 'Original') : null,
      el('div', { class: 'spelling', lang: 'und' }, name.spelling),
      el('div', { class: 'ipa' }, name.ipa),
      el('div', { class: 'card-actions' },
        iconButton(saved ? 'Already saved' : 'Save', saved ? '★' : '☆', () => h.onSave(name), {
          class: `icon-btn save${saved ? ' saved' : ''}`, disabled: saved,
        }),
        NG.speech.supported ? iconButton('Speak (approximate)', '🔊', () => h.onSpeak(name)) : null,
        iconButton('Copy', '⧉', () => h.onCopy(name)),
        iconButton('Variations of this name', '↻', () => h.onVary(name))));
  }

  function render(container, names, handlers) {
    container.replaceChildren(...names.map((n, i) => card(n, i, handlers)));
  }

  NG.ui.results = { render };
})(globalThis.NameGen = globalThis.NameGen || {});
