'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { files, volumeOf, kindOf, create } = require('../typewriter-sound');
function fixture() {
  const settings = { enabled: false, volume: 0.5 };
  const played = [], stopped = [], gains = [], requests = [];
  class Context {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createGain() { return { gain: { setValueAtTime: (v) => gains.push(v) }, connect() {} }; }
    async decodeAudioData(bytes) { return { id: new Uint8Array(bytes)[0] }; }
    createBufferSource() { const source = { connect() {}, disconnect() {}, start() { played.push(this.buffer.id); }, stop() { stopped.push(this.buffer.id); } }; return source; }
  }
  const engine = create({ settings: () => settings, Context, random: () => 0, fetchFile: async (url) => { requests.push(url); return { ok: true, arrayBuffer: async () => Uint8Array.of(files.indexOf(url.split('/').pop())).buffer }; } });
  return { settings, engine, played, stopped, gains, requests };
}
test('audio is off by default and never fetches or queues missed keystrokes', async () => {
  const f = fixture(); f.engine.activate(); assert.equal(f.engine.play('key'), false); assert.deepEqual(f.requests, []);
  f.settings.enabled = true; f.engine.activate(); assert.equal(f.engine.play('key'), false);
  await f.engine.ready(); assert.deepEqual(f.played, []);
});
test('space, Enter, erase and modifier use their dedicated samples at unchanged playback rate', async () => {
  const f = fixture(); f.settings.enabled = true; f.engine.activate(); await f.engine.ready();
  for (const kind of ['space', 'return', 'erase', 'modifier']) assert.equal(f.engine.play(kind), true);
  assert.deepEqual(f.played, [7, 6, 9, 8]); assert.equal(f.requests.length, 10);
});
test('normal keys vary without consecutive repetition', async () => {
  const f = fixture(); f.settings.enabled = true; f.engine.activate(); await f.engine.ready();
  for (let i = 0; i < 5; i++) f.engine.play('key');
  assert.deepEqual(f.played, [0, 1, 0, 1, 0]);
});
test('turning sound off stops current samples, and zero volume creates no voices', async () => {
  const f = fixture(); f.settings.enabled = true; f.engine.activate(); await f.engine.ready(); f.engine.play('return');
  f.settings.enabled = false; f.engine.configure(); assert.deepEqual(f.stopped, [6]); assert.equal(f.engine.play('key'), false);
  f.settings.enabled = true; f.settings.volume = 0; f.engine.configure(); assert.equal(f.engine.play('space'), false); assert.equal(f.gains.at(-1), 0);
});
test('volume changes apply immediately and are clamped', async () => {
  const f = fixture(); f.settings.enabled = true; f.engine.activate(); await f.engine.ready(); f.settings.volume = 0.2; f.engine.configure(); assert.equal(f.gains.at(-1), 0.2);
  assert.equal(volumeOf(2), 1); assert.equal(volumeOf(-1), 0); assert.equal(volumeOf(NaN), 0.5);
});
test('a loading failure stays silent and can be retried after switching off and on', async () => {
  let attempts = 0; const settings = { enabled: true };
  const f = fixture();
  class Context { constructor() { this.state = 'running'; } createGain() { return { gain: { setValueAtTime() {} }, connect() {} }; } }
  const engine = create({ settings: () => settings, Context, fetchFile: async () => { attempts++; throw new Error('missing'); } });
  engine.activate(); await engine.ready(); assert.equal(engine.status(), 'error'); assert.equal(engine.play('key'), false);
  settings.enabled = false; engine.configure(); settings.enabled = true; engine.activate(); await engine.ready(); assert.equal(attempts, 20);
  assert.equal(f.engine.play('key'), false);
});
test('repeat, navigation and command shortcuts do not create normal keystrokes', () => {
  for (const event of [{ key: 'a', repeat: true }, { key: 'ArrowLeft' }, { key: 'z', ctrlKey: true }, { key: 'v', metaKey: true }, { key: 'a', isComposing: true }]) assert.equal(kindOf(event), null);
  assert.equal(kindOf({ key: ' ' }), 'space'); assert.equal(kindOf({ key: 'Enter' }), 'return');
  assert.equal(kindOf({ key: 'Backspace' }), 'erase'); assert.equal(kindOf({ key: 'Delete' }), 'erase');
});
test('all approved samples are copied byte for byte with their provenance', () => {
  const folder = path.join(__dirname, '..', 'assets/audio/typewriter');
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
  assert.equal(manifest.files.length, files.length);
  for (const item of manifest.files) {
    const bytes = fs.readFileSync(path.join(folder, item.name));
    assert.equal(bytes.length, item.bytes); assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  }
  assert.match(fs.readFileSync(path.join(folder, 'SOURCE.txt'), 'utf8'), /c2e6718c46d79fddd83a5369939a582361b81d67/);
});
