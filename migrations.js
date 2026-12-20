'use strict';
// Stored progress is versioned. To change its shape:
//   1. add a step at the end of `steps` (never edit or reorder old ones),
//   2. bump SCHEMA in public/index.html to match CURRENT (a test checks this),
//   3. teach the page's own `migrate` the same step, for data kept in the browser.
// The server backs up the old file before migrating it.

const steps = [
  // 1 -> 2 (v1.0.0): character speed default raised to 25 WPM, per CWops guidance.
  (s) => {
    const settings = { ...(s.settings || {}) };
    if (!(Number(settings.wpm) >= 25)) settings.wpm = 25;
    delete settings.v; // old ad-hoc marker, replaced by schemaVersion
    return { ...s, settings };
  },
];

const CURRENT = steps.length + 1;

function versionOf(state) {
  if (Number.isInteger(state && state.schemaVersion)) return state.schemaVersion;
  return state && state.settings && state.settings.v ? 2 : 1; // data from before schemaVersion existed
}

function migrate(state) {
  let v = versionOf(state);
  if (v > CURRENT) throw new RangeError(`data is schema ${v}, this version understands up to ${CURRENT}`);
  let out = { ...state };
  while (v < CURRENT) out = steps[v++ - 1](out);
  out.schemaVersion = CURRENT;
  return out;
}

module.exports = { CURRENT, migrate, versionOf };
