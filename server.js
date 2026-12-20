'use strict';
// CW trainer: serves the single-page app and stores one progress file.
// Node standard library only.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { CURRENT, migrate, versionOf } = require('./migrations');

const MAX_BYTES = 256 * 1024;
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store',
};

function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

// Bring an existing state file up to the current schema, keeping a backup of the old one.
function migrateFile(file, log = console) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  const state = JSON.parse(raw);
  const from = versionOf(state);
  if (from === CURRENT) return;
  if (from > CURRENT) { log.error(`state.json is schema ${from}; this build understands ${CURRENT}. Upgrade the image.`); return; }
  const backup = file.replace(/\.json$/, `.v${from}.${Date.now()}.bak.json`);
  fs.copyFileSync(file, backup);
  writeAtomic(file, JSON.stringify(migrate(state)));
  log.log(`Migrated state.json from schema ${from} to ${CURRENT} (backup: ${path.basename(backup)})`);
}

function createServer({ dataDir = '/data', publicDir = path.join(__dirname, 'public'), log = console } = {}) {
  const file = path.join(dataDir, 'state.json');
  const page = fs.readFileSync(path.join(publicDir, 'index.html'));
  migrateFile(file, log);

  const send = (res, code, type, body = '') => {
    if (res.headersSent) return;
    res.writeHead(code, { ...HEADERS, 'Content-Type': type });
    res.end(body);
  };

  const readState = (res) => fs.readFile(file, (err, buf) => {
    if (err && err.code === 'ENOENT') return send(res, 204, 'application/json');
    if (err) return send(res, 500, 'text/plain', 'read failed');
    send(res, 200, 'application/json', buf);
  });

  const writeState = (req, res) => {
    // A JSON content type forces a CORS preflight, which this server never answers,
    // so other websites can't write here from a visitor's browser.
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return send(res, 415, 'text/plain', 'expected application/json');
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BYTES) { send(res, 413, 'text/plain', 'too large'); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (res.headersSent) return;
      let state;
      try { state = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(res, 400, 'text/plain', 'bad json'); }
      if (!state || typeof state !== 'object' || Array.isArray(state)) return send(res, 400, 'text/plain', 'expected an object');
      if (versionOf(state) > CURRENT) return send(res, 409, 'text/plain', `schema ${versionOf(state)} is newer than this server (${CURRENT})`);
      try { writeAtomic(file, JSON.stringify(migrate(state))); } catch { return send(res, 500, 'text/plain', 'write failed'); }
      send(res, 204, 'text/plain');
    });
  };

  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/' && (req.method === 'GET' || req.method === 'HEAD')) return send(res, 200, 'text/html; charset=utf-8', page);
    if (url === '/healthz') return send(res, 200, 'application/json', JSON.stringify({ ok: true, schema: CURRENT }));
    if (url === '/api/state') {
      if (req.method === 'GET') return readState(res);
      if (req.method === 'PUT') return writeState(req, res);
      return send(res, 405, 'text/plain', 'method not allowed');
    }
    send(res, 404, 'text/plain', 'not found');
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 5_000;
  return server;
}

module.exports = { createServer, migrateFile };

if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  const dataDir = process.env.DATA_DIR || '/data';
  const server = createServer({ dataDir });
  server.listen(port, () => console.log(`CW trainer on :${port}, data in ${dataDir}, schema ${CURRENT}`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
}
