'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CURRENT, migrate, versionOf } = require('../migrations');

test('data from before schemaVersion is treated as schema 1', () => {
  assert.equal(versionOf({ settings: { wpm: 20 } }), 1);
  assert.equal(versionOf({ settings: { wpm: 25, v: 2 } }), 2);
  assert.equal(versionOf({ schemaVersion: 2 }), 2);
});

test('schema 1 -> current raises speed to 25 WPM and drops the old marker', () => {
  const out = migrate({ level: 5, settings: { wpm: 20, eff: 10 } });
  assert.equal(out.schemaVersion, CURRENT);
  assert.equal(out.settings.wpm, 25);
  assert.equal(out.settings.eff, 10);
  assert.equal(out.level, 5);
  assert.equal('v' in out.settings, false);
});

test('migrating current data changes nothing but is idempotent', () => {
  const s = { schemaVersion: CURRENT, level: 3, settings: { wpm: 30 } };
  assert.deepEqual(migrate(migrate(s)), s);
});

test('data newer than this build is refused, not damaged', () => {
  assert.throws(() => migrate({ schemaVersion: CURRENT + 1 }), RangeError);
});

test('the page and the server agree on the schema version', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const m = html.match(/const SCHEMA=(\d+);/);
  assert.ok(m, 'SCHEMA constant not found in index.html');
  assert.equal(Number(m[1]), CURRENT);
});
