# Name Generator

A static web page for brainstorming character names. Names are built from phonemes (IPA sounds) using syllable rules, so they come out pronounceable rather than as random letter soup. Each name is shown as a readable spelling with its IPA pronunciation underneath. Save the ones you like and attach free-form notes.

## Using it

- **Locally:** open `index.html` in a browser. No server or install needed.
- **Hosted:** works as-is on GitHub Pages or any static host. For Pages: repo Settings → Pages → Deploy from branch → `main`, folder `/ (root)`.

Saved names live in the browser's localStorage, which is separate for each site. Names saved from the local file and names saved on the hosted page don't see each other, and clearing browser data deletes them. Use **Export** to keep a backup or move names between browsers, and **Import** to merge a backup back in. When both copies of a name exist, the more recently edited one wins.

The 🔊 button uses the browser's speech engine. It can't read IPA, so it reads the spelling as if it were (usually) English. Treat it as a rough guide; the IPA is the real pronunciation.

## How names are built

1. **Preset**: a flavor (Balanced, Soft & Flowing, Harsh & Guttural, Sibilant & Sharp, Simple CV) defines which sounds are available, how common each one is, which syllable shapes are allowed, where stress falls and how each sound is spelled.
2. **Syllables**: each syllable is picked from shapes like `CV`, `CVC`, `CCVC`. The complexity slider limits which shapes are allowed. Consonant clusters follow the sonority principle: they rise in loudness toward the vowel (`kr`, `pl`) and fall away from it (`nt`, `lk`).
3. **Boundaries**: rules where syllables meet avoid hard-to-say sequences, such as repeated consonants or clashing obstruents (`fb`, `kx`).
4. **Filters**: each candidate is checked against banned sequences, max length, the "starts with" prefix, and names already shown or saved. Rejected candidates are simply retried.
5. **Spelling**: sounds are turned into letters (`ʃ` → `sh`, `θ` → `th`). Names whose letters would mislead a reader are dropped, for example `s` + `h` reading as "sh".

The **Sound inventory** chart turns individual sounds on or off for the current preset. Sounds outside the preset can be added too. Changes are remembered per preset.

A **seed** makes generation repeatable: the same seed and settings always give the same names.

**Variations** (↻, on any result or saved name) keep most of a name and change one syllable, or add or drop one. They always use the name's own preset, so a saved Soft name keeps sounding soft even when another preset is selected.

**← / →** next to the results heading step back and forward through earlier batches and variation lists, like a browser. Starting a new batch from an earlier step discards the steps after it. History lasts for the current visit only.

## Code layout

Plain JavaScript, no build step. Files are classic scripts rather than ES modules because Chrome refuses to load modules from `file://`, and opening the file directly is a goal. Each file adds one namespace to `window.NameGen`, so the `<script>` order in `index.html` is the dependency order.

| File | Role |
| --- | --- |
| `js/phonemes.js` | Every sound the app knows: articulation, sonority, default spelling |
| `js/presets.js` | Flavor presets. Pure data, with the field reference at the top |
| `js/generator.js` | Syllable and word construction, phonotactic rules, variations |
| `js/romanize.js` | Sounds to spelling |
| `js/storage.js` | localStorage persistence, export/import |
| `js/ui/*`, `js/app.js` | Interface |

**Adding or tuning a preset** only takes editing `js/presets.js`. Most tuning is adjusting weights and `banned` sequences, then reading a few dozen generated names.

## Tests

Open `tests.html` in a browser. It generates thousands of names per preset and checks them against the rules (allowed sounds, cluster ordering, banned sequences, filters), and it also checks storage and import/export.
