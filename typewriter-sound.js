'use strict';

// Playback of the approved StromSkript samples, at their original pitch and gain.
// This module never edits documents and never queues a missed keystroke.
((root) => {
  const files = [...Array.from({ length: 6 }, (_, i) => `anschlag-a-${i + 1}.wav`), 'ruecklauf-C.wav', 'typew-space.wav', 'typew-shift.wav', 'typew-backspace.wav'];
  const volumeOf = (value) => typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
  const kindOf = (event) => {
    if (event.repeat || event.isComposing || event.key === 'Dead') return null;
    if (['Shift', 'Control', 'Alt'].includes(event.key)) return 'modifier';
    if (event.key === 'Backspace' || event.key === 'Delete') return !event.shiftKey && !event.altKey && !event.metaKey ? 'erase' : null;
    if (event.ctrlKey || event.metaKey || event.altKey) return null;
    if (event.key === 'Enter') return 'return';
    if (event.key === ' ') return 'space';
    return Array.from(event.key || '').length === 1 ? 'key' : null;
  };
  function create({ settings, notify = () => {}, Context = root.AudioContext, fetchFile = root.fetch.bind(root), random = Math.random } = {}) {
    let context, gain, buffers = [], loading, failed = false, last = -1;
    const voices = new Set();
    const active = () => !!settings().enabled;
    const status = () => failed ? 'error' : buffers.length === files.length ? 'ready' : loading ? 'loading' : 'idle';
    const stop = () => {
      if (gain && context) gain.gain.setValueAtTime(0, context.currentTime);
      for (const voice of voices) { try { voice.stop(); } catch { /* already ended */ } }
      voices.clear();
    };
    const configure = () => {
      if (!active()) { stop(); failed = false; if (!buffers.length) loading = null; }
      else if (gain && context) gain.gain.setValueAtTime(volumeOf(settings().volume), context.currentTime);
      notify(status());
    };
    const activate = () => {
      if (!active() || failed || !Context) return;
      try {
        if (!context) { context = new Context(); gain = context.createGain(); gain.connect(context.destination); }
        gain.gain.setValueAtTime(volumeOf(settings().volume), context.currentTime);
        if (context.state === 'suspended') context.resume().catch(() => {});
        if (!loading) {
          loading = Promise.all(files.map(async (name) => {
            const response = await fetchFile('assets/audio/typewriter/' + name);
            if (!response.ok) throw new Error('Audio unavailable');
            return context.decodeAudioData(await response.arrayBuffer());
          })).then((decoded) => { buffers = decoded; }).catch(() => { failed = true; }).finally(() => notify(status()));
          notify('loading');
        }
      } catch { failed = true; notify('error'); }
    };
    const play = (kind) => {
      if (!active() || volumeOf(settings().volume) === 0 || failed || buffers.length !== files.length || context.state !== 'running' || voices.size >= 24) return false;
      const indices = { return: 6, space: 7, modifier: 8, erase: 9 };
      let choice = indices[kind];
      if (kind === 'key') {
        choice = Math.floor(random() * (last < 0 ? 6 : 5));
        if (last >= 0 && choice >= last) choice++;
        last = choice;
      }
      if (!Number.isInteger(choice)) return false;
      try {
        const voice = context.createBufferSource(); voice.buffer = buffers[choice]; voice.connect(gain); voices.add(voice);
        voice.onended = () => { voices.delete(voice); voice.disconnect(); };
        voice.start(); return true;
      } catch { failed = true; stop(); notify('error'); return false; }
    };
    return { activate, configure, play, stop, status, ready: () => loading || Promise.resolve() };
  }
  const api = { files, volumeOf, kindOf, create };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StromNeoTypewriter = api;
})(globalThis);
