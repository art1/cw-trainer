'use strict';
// Browser test: needs Playwright's Chromium (`npx playwright install chromium`).
// Set CHROMIUM_PATH to use a Chrome that's already installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers');

let chromium;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }

test('a copy session is saved on the server and survives a fresh browser', { skip: !chromium && 'playwright not installed' }, async (t) => {
  const s = await startServer(); t.after(s.stop);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  t.after(() => browser.close());

  const errors = [];
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(s.base);

  // Pure logic exposed by the page.
  const logic = await page.evaluate(() => {
    const m = window.__morse;
    return { koch: m.KOCH.length, align: m.align('KMKMM', 'KKMM').join(','), schema: m.SCHEMA };
  });
  assert.equal(logic.koch, 41);
  assert.equal(logic.align, 'true,false,true,true,true');

  await page.fill('#wpmL', '30');
  await page.press('#wpmL', 'Enter');
  await page.click('#cStart');
  await page.waitForTimeout(2500);
  await page.fill('#cIn', 'KMKMK');
  await page.press('#cIn', 'Enter');
  await page.waitForTimeout(1500); // save is debounced

  const saved = await (await fetch(`${s.base}/api/state`)).json();
  assert.equal(saved.settings.wpm, 30);
  assert.equal(saved.schemaVersion, logic.schema);
  assert.ok(Object.values(saved.stats).reduce((n, x) => n + x.n, 0) >= 5, 'five characters scored');

  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(s.base);
  await fresh.waitForFunction(() => document.getElementById('wpmL').value === '30', null, { timeout: 5000 });
  assert.match(await fresh.textContent('#saveNote'), /saved on this server/);
  assert.deepEqual(errors, []);
});
