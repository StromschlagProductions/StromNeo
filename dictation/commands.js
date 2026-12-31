'use strict';

function dictationText(raw, commands = true) {
  const signs = { punkt: '.', komma: ',', fragezeichen: '?', ausrufezeichen: '!', doppelpunkt: ':', semikolon: ';' };
  const clean = raw.trim();
  if (!commands) return clean;
  return clean.replace(/(?<![\p{L}\d-])(?:punkt|komma|fragezeichen|ausrufezeichen|doppelpunkt|semikolon|(?:neue|nächste) zeile|neuer absatz)(?![\p{L}\d-])[.,!?;:]?/giu,
    (match, offset) => {
      const phrase = match.toLowerCase().replace(/[.,!?;:]$/, '');
      const before = clean.slice(0, offset);
      if (/\b(?:der|die|das|dem|den|dieser|diesen|ein|eine|einen|einem|am|zum|im|ohne|mit|kein|mein|dein|sein|ihr|roter|letzten|ersten)\s+$/i.test(before)) return match;
      return signs[phrase] || '\n';
    })
    .replace(/[ \t]+([.,?!:;])/g, '$1')
    .replace(/[.,?!:;]+([.,?!:;])/g, (all, last) => all === '...' || all === '?!' ? all : last)
    .replace(/[ \t]*\n[ \t]*/g, '\n');
}

// Short lead-in catches quiet consonants. Bound every request below
// Whisper's 30-second window, preferring a natural pause after 16 seconds.
function speechFrames(send, preview) {
  let frames = [], voiced = 0, quiet = 0;
  function join(take) {
    const audio = new Float32Array(take.length * 512);
    take.forEach((frame, i) => audio.set(frame, i * 512));
    return audio;
  }
  function flush() {
    const take = frames;
    const valid = voiced >= 3;
    frames = [];
    voiced = quiet = 0;
    if (!valid) return;
    send(join(take));
  }
  function push(frame) {
    let energy = 0;
    for (const x of frame) energy += x * x;
    frames.push(frame);
    if (energy > frame.length * 0.008 ** 2) {
      voiced++;
      quiet = 0;
    } else if (!voiced) {
      if (frames.length > 9) frames.shift();
    } else if (++quiet >= (frames.length > 500 ? 6 : 22)) flush();
    if (frames.length >= 800) flush();
    // 32 ms frames. Only copy a snapshot when the recognizer is idle.
    else if (voiced >= 5 && !quiet && frames.length >= 16 && (frames.length - 16) % 12 === 0) {
      preview?.(() => join(frames));
    }
  }
  return { push, flush };
}

if (typeof module !== 'undefined') module.exports = { dictationText, speechFrames };
