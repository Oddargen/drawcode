#!/usr/bin/env node
/* Set the desktop app version from a release tag, for example v1.2.0.

   The release workflow calls this before it builds, so the installers carry
   the same version as the tag instead of the version in the repository. */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const tag = process.argv[2] || '';
const version = String(tag).trim().replace(/^v/i, '');

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`desktop-version: "${tag}" is not a version like v1.2.0.`);
  process.exit(1);
}

const confPath = path.join(ROOT, 'src-tauri', 'tauri.conf.json');
const conf = JSON.parse(fs.readFileSync(confPath, 'utf8'));
conf.version = version;
fs.writeFileSync(confPath, `${JSON.stringify(conf, null, 2)}\n`);

const cargoPath = path.join(ROOT, 'src-tauri', 'Cargo.toml');
const cargo = fs.readFileSync(cargoPath, 'utf8');
if (!/^version = "[^"]*"$/m.test(cargo)) {
  console.error('desktop-version: no package version line in src-tauri/Cargo.toml.');
  process.exit(1);
}
fs.writeFileSync(cargoPath, cargo.replace(/^version = "[^"]*"$/m, `version = "${version}"`));

console.log(`desktop-version: desktop app set to ${version}`);
