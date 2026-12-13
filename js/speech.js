// Best-effort pronunciation via the Web Speech API. Browsers can't read IPA, so this speaks the
// spelling with the voice's own language rules; expect it to be approximate.
(function (NG) {
  'use strict';

  const supported = typeof globalThis.speechSynthesis !== 'undefined'
    && typeof globalThis.SpeechSynthesisUtterance !== 'undefined';

  function speak(text) {
    if (!supported) return;
    const synth = globalThis.speechSynthesis;
    synth.cancel();
    const u = new globalThis.SpeechSynthesisUtterance(text.replace(/'/g, ''));
    u.rate = 0.85;
    synth.speak(u);
  }

  NG.speech = { supported, speak };
})(globalThis.NameGen = globalThis.NameGen || {});
