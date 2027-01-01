'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { gunzipSync } = require('node:zlib');
const path = require('node:path');
const { createHash } = require('node:crypto');

test('offline German thesaurus preserves the Stromscript data, usage notes and base forms', async () => {
  const { Thesaurus } = await import('../thesaurus/lookup.mjs');
  const dir = path.join(__dirname, '../thesaurus');
  const bytes = gunzipSync(fs.readFileSync(path.join(dir, 'openthesaurus-de.txt.gz')));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '5ee521a82ca727461e7e2c115859ccf7d0403168d84c0e927d73d3a60f5bea97');
  const index = new Thesaurus(bytes.toString());
  assert.equal(index.size, 35949);
  const words = input => index.find(input).meanings.flatMap(group => group.words);
  assert.ok(words('Pudding').some(entry => entry.word === 'Creme'));
  assert.ok(words('flüsterte').some(entry => entry.word === 'raunen'));
  assert.equal(index.find('ging').base, 'gehen');
  assert.equal(words('Angst').find(entry => entry.word === 'Bammel').note, 'ugs.');
  assert.deepEqual(words('Quasifantasiewortxyz'), []);
});
