'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

const quiet = { log() {}, error() {} };

async function startServer(seed) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-'));
  if (seed !== undefined) fs.writeFileSync(path.join(dataDir, 'state.json'), JSON.stringify(seed));
  const server = createServer({ dataDir, log: quiet });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const stop = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });
  return { base, dataDir, stop };
}

module.exports = { startServer };
