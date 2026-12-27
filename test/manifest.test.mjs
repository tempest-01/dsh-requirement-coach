import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const indexSource = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');

test('manifest allows verified DSH 0.3 and 0.4.0-rc.1 ranges and host version matches package version', () => {
  assert.equal(pkg.engines?.dsh, '^0.3.0-rc.2 || ^0.4.0-rc.1');
  assert.ok(indexSource.includes(`const VERSION = '${pkg.version}';`), 'host VERSION must match package.json version');
});
