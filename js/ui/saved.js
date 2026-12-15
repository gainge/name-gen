// Saved-names list with notes, search and sort.
(function (NG) {
  'use strict';

  const NOTE_SAVE_DELAY_MS = 400;
  // Debounced note saves that haven't fired yet; flushed before a re-render discards their textareas.
  const pending = new Map();

  function matches(item, query) {
    if (!query) return true;
    const q = NG.romanize.normalize(query);
    return NG.romanize.normalize(item.spelling).includes(q) || item.notes.toLowerCase().includes(query.toLowerCase());
  }

  function sorted(items, sort) {
    const copy = items.slice();
    if (sort === 'name') copy.sort((a, b) => a.spelling.localeCompare(b.spelling));
    else if (sort === 'oldest') copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return copy;
  }

  function formatDate(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function itemNode(item, h) {
    const { el, iconButton } = NG.ui.dom;
    const preset = NG.presets.byId[item.presetId];
    let timer = null;
    const flush = (value) => { clearTimeout(timer); pending.delete(item.id); h.onNotes(item.id, value); };
    const notes = el('textarea', {
      class: 'notes',
      rows: 2,
      placeholder: 'Notes: who is this? where does the name come from?',
      'aria-label': `Notes for ${item.spelling}`,
      oninput: (e) => {
        clearTimeout(timer);
        const v = e.target.value;
        pending.set(item.id, () => flush(v));
        timer = setTimeout(() => flush(v), NOTE_SAVE_DELAY_MS);
      },
      onblur: (e) => { if (pending.has(item.id)) flush(e.target.value); },
    }, item.notes);

    return el('li', { class: 'saved-item' },
      el('div', { class: 'saved-head' },
        el('div', { class: 'saved-names' },
          el('span', { class: 'spelling' }, item.spelling),
          item.ipa ? el('span', { class: 'ipa' }, item.ipa) : null),
        el('div', { class: 'saved-actions' },
          NG.speech.supported ? iconButton('Speak (approximate)', '🔊', () => h.onSpeak(item)) : null,
          iconButton('Copy', '⧉', () => h.onCopy(item)),
          h.canVary(item)
            ? iconButton('Variations of this name', '↻', () => h.onVary(item))
            : iconButton('No sound data for this name, so it has no variations', '↻', null, { disabled: true }),
          iconButton('Delete', '✕', () => h.onDelete(item), { class: 'icon-btn danger' }))),
      el('div', { class: 'meta' }, [preset ? preset.name : null, formatDate(item.createdAt)].filter(Boolean).join(' · ')),
      notes);
  }

  function flushPending() {
    for (const fn of [...pending.values()]) fn();
  }

  function render(container, items, opts) {
    const { el } = NG.ui.dom;
    flushPending();
    const visible = sorted(items.filter((i) => matches(i, opts.query)), opts.sort);
    if (items.length === 0) {
      container.replaceChildren(el('li', { class: 'empty' }, 'No saved names yet. Press ☆ on a name to keep it here.'));
    } else if (visible.length === 0) {
      container.replaceChildren(el('li', { class: 'empty' }, 'No saved names match your search.'));
    } else {
      container.replaceChildren(...visible.map((i) => itemNode(i, opts)));
    }
  }

  NG.ui.saved = { render, flushPending };
})(globalThis.NameGen = globalThis.NameGen || {});
