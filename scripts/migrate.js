const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ quiet: true });

const prismaCli = path.join(path.dirname(require.resolve('prisma/package.json')), 'build', 'index.js');
const databaseUrl = process.env.DATABASE_URL || 'file:./dev.db';
const file = decodeURIComponent(databaseUrl.slice('file:'.length).split('?')[0]);
try {
  if (databaseUrl.startsWith('file:') && file && file !== ':memory:') {
    const location = path.resolve(__dirname, '../prisma', file);
    fs.closeSync(fs.openSync(location, 'a'));
  }
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl, RUST_LOG: process.env.RUST_LOG || 'info' },
  });
} catch (error) {
  if (!error.status) console.error(error.message);
  process.exitCode = 1;
}
