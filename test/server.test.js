'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CURRENT } = require('../migrations');
const { startServer } = require('./helpers');

const put = (base, body, type = 'application/json') =>
  fetch(`${base}/api/state`, { method: 'PUT', headers: { 'Content-Type': type }, body });

test('serves the page with security headers', async (t) => {
  const s = await startServer(); t.after(s.stop);
  const res = await fetch(`${s.base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(await res.text(), /<title>CW trainer<\/title>/);
});

test('healthz reports the schema version', async (t) => {
  const s = await startServer(); t.after(s.stop);
  assert.deepEqual(await (await fetch(`${s.base}/healthz`)).json(), { ok: true, schema: CURRENT });
});

test('empty store answers 204, then saves and returns state', async (t) => {
  const s = await startServer(); t.after(s.stop);
  assert.equal((await fetch(`${s.base}/api/state`)).status, 204);
  assert.equal((await put(s.base, JSON.stringify({ schemaVersion: CURRENT, level: 7 }))).status, 204);
  const got = await (await fetch(`${s.base}/api/state`)).json();
  assert.equal(got.level, 7);
  assert.equal(got.schemaVersion, CURRENT);
});

test('old data written by a client is migrated on save', async (t) => {
  const s = await startServer(); t.after(s.stop);
  await put(s.base, JSON.stringify({ level: 3, settings: { wpm: 18 } }));
  const got = await (await fetch(`${s.base}/api/state`)).json();
  assert.equal(got.schemaVersion, CURRENT);
  assert.equal(got.settings.wpm, 25);
});

test('an old state file is migrated at startup and backed up', async (t) => {
  const s = await startServer({ level: 4, settings: { wpm: 20 } }); t.after(s.stop);
  const files = fs.readdirSync(s.dataDir);
  const backup = files.find((f) => /^state\.v1\.\d+\.bak\.json$/.test(f));
  assert.ok(backup, `no backup in ${files}`);
  assert.equal(JSON.parse(fs.readFileSync(path.join(s.dataDir, backup))).settings.wpm, 20);
  const got = await (await fetch(`${s.base}/api/state`)).json();
  assert.equal(got.settings.wpm, 25);
  assert.equal(got.level, 4);
});

test('rejects bad writes', async (t) => {
  const s = await startServer(); t.after(s.stop);
  assert.equal((await put(s.base, '{}', 'text/plain')).status, 415);
  assert.equal((await put(s.base, '{oops')).status, 400);
  assert.equal((await put(s.base, '[1,2]')).status, 400);
  assert.equal((await put(s.base, JSON.stringify({ schemaVersion: CURRENT + 1 }))).status, 409);
  assert.equal((await put(s.base, JSON.stringify({ pad: 'x'.repeat(300 * 1024) }))).status, 413);
  assert.equal((await fetch(`${s.base}/api/state`)).status, 204, 'nothing should have been stored');
});

test('unknown paths and methods are refused', async (t) => {
  const s = await startServer(); t.after(s.stop);
  assert.equal((await fetch(`${s.base}/server.js`)).status, 404);
  assert.equal((await fetch(`${s.base}/../etc/passwd`)).status, 404);
  assert.equal((await fetch(`${s.base}/api/state`, { method: 'DELETE' })).status, 405);
});
