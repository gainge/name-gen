// Persistence for saved names and settings. The backend is injectable so tests can use a fake.
(function (NG) {
  'use strict';

  const SAVED_KEY = 'namegen.v1.saved';
  const SETTINGS_KEY = 'namegen.v1.settings';
  const VERSION = 1;

  function memoryBackend() {
    const data = new Map();
    return {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => { data.set(k, String(v)); },
      removeItem: (k) => { data.delete(k); },
    };
  }

  // Some browsers throw on localStorage access for file:// pages or in private modes;
  // falling back to memory keeps the app usable, just without persistence.
  function defaultBackend() {
    try {
      const ls = globalThis.localStorage;
      const probe = '__namegen_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return { backend: ls, persistent: true };
    } catch (e) {
      return { backend: memoryBackend(), persistent: false };
    }
  }

  function readJSON(backend, key) {
    try {
      const raw = backend.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function sanitizeItem(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.spelling !== 'string' || !raw.spelling) return null;
    const now = new Date().toISOString();
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : `imp-${Math.random().toString(36).slice(2, 10)}`,
      spelling: raw.spelling,
      ipa: typeof raw.ipa === 'string' ? raw.ipa : '',
      syllables: Array.isArray(raw.syllables) ? raw.syllables : [],
      presetId: typeof raw.presetId === 'string' ? raw.presetId : '',
      notes: typeof raw.notes === 'string' ? raw.notes : '',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : (raw.createdAt || now),
    };
  }

  function createStore(backendArg) {
    const resolved = backendArg ? { backend: backendArg, persistent: true } : defaultBackend();
    const backend = resolved.backend;

    function loadSaved() {
      const doc = readJSON(backend, SAVED_KEY);
      if (!doc || !Array.isArray(doc.items)) return [];
      return doc.items.map(sanitizeItem).filter(Boolean);
    }

    function writeSaved(items) {
      backend.setItem(SAVED_KEY, JSON.stringify({ version: VERSION, items }));
    }

    function addSaved(name) {
      const items = loadSaved();
      const now = new Date().toISOString();
      const item = sanitizeItem({ ...name, notes: '', createdAt: now, updatedAt: now });
      items.unshift(item);
      writeSaved(items);
      return item;
    }

    function updateSaved(id, patch) {
      const items = loadSaved();
      const item = items.find((i) => i.id === id);
      if (!item) return null;
      Object.assign(item, patch, { updatedAt: new Date().toISOString() });
      writeSaved(items);
      return item;
    }

    function removeSaved(id) {
      writeSaved(loadSaved().filter((i) => i.id !== id));
    }

    function loadSettings() {
      return readJSON(backend, SETTINGS_KEY) || {};
    }

    function saveSettings(settings) {
      backend.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }

    function exportJSON() {
      return JSON.stringify({
        app: 'name-gen', version: VERSION, exportedAt: new Date().toISOString(), items: loadSaved(),
      }, null, 2);
    }

    // Merges by id. When both sides have an entry, the more recently updated one wins,
    // so importing an older backup never overwrites newer notes.
    function importJSON(text) {
      let doc;
      try { doc = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON.'); }
      const incoming = Array.isArray(doc) ? doc : doc && doc.items;
      if (!Array.isArray(incoming)) throw new Error('No saved names found in that file.');

      const items = loadSaved();
      const byId = new Map(items.map((i) => [i.id, i]));
      let added = 0, updated = 0, skipped = 0;
      for (const raw of incoming) {
        const item = sanitizeItem(raw);
        if (!item) { skipped++; continue; }
        const existing = byId.get(item.id);
        if (!existing) {
          items.push(item);
          byId.set(item.id, item);
          added++;
        } else if (item.updatedAt > existing.updatedAt) {
          Object.assign(existing, item);
          updated++;
        }
      }
      writeSaved(items);
      return { added, updated, skipped };
    }

    return {
      persistent: resolved.persistent,
      loadSaved, addSaved, updateSaved, removeSaved, loadSettings, saveSettings, exportJSON, importJSON,
    };
  }

  NG.storage = { createStore, memoryBackend, SAVED_KEY, SETTINGS_KEY };
})(globalThis.NameGen = globalThis.NameGen || {});
