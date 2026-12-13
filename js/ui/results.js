// Grid of generated-name cards.
(function (NG) {
  'use strict';

  function card(name, h) {
    const { el, iconButton } = NG.ui.dom;
    const saved = h.isSaved(name);
    return el('article', { class: 'card' },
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
    container.replaceChildren(...names.map((n) => card(n, handlers)));
  }

  NG.ui.results = { render };
})(globalThis.NameGen = globalThis.NameGen || {});
