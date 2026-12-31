'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dictationText, speechFrames } = require('../dictation/commands');

test('German commands replace redundant Whisper punctuation and support paragraphs', () => {
  assert.equal(dictationText('Hallo, Komma, Anna Punkt. Nächste Zeile, Wer ist da Fragezeichen?'), 'Hallo, Anna.\nWer ist da?');
  assert.equal(dictationText('Neue Zeile.'), '\n');
  assert.equal(dictationText('Was ist das?'), 'Was ist das?');
  assert.equal(dictationText('Sie ruft Doppelpunkt Los Ausrufezeichen'), 'Sie ruft: Los!');
});
test('preserve literal words and allow disabling commands', () => {
  assert.equal(dictationText('Das ist der Punkt. Ein Fragezeichen bleibt.'), 'Das ist der Punkt. Ein Fragezeichen bleibt.');
  assert.equal(dictationText('Zeitpunkt, Punktlandung.'), 'Zeitpunkt, Punktlandung.');
  assert.equal(dictationText('Komma Punkt', false), 'Komma Punkt');
});
test('silence stays local, speech is flushed once at pause, long input stays bounded', () => {
  const takes = [];
  const frames = speechFrames(audio => takes.push(audio.length));
  const feed = (count, level) => { for (let i = 0; i < count; i++) frames.push(new Float32Array(512).fill(level)); };
  feed(900, 0);
  assert.equal(takes.length, 0);
  feed(20, .04);
  feed(22, 0);
  assert.deepEqual(takes, [51 * 512]);
  feed(840, .03);
  frames.flush();
  frames.flush();
  assert.deepEqual(takes.slice(1), [800 * 512, 40 * 512]);
});
