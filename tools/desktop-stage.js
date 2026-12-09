#!/usr/bin/env node
/* Copy the web app into desktop-dist for the Tauri build.

   The editor lives in exactly one place — the repository root. This script
   copies the runtime files into a clean folder each time, so the desktop app
   always ships the current web app and nothing can drift. */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'desktop-dist');
const ENTRIES = ['index.html', 'src', 'vendor'];

function countFiles(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = countFiles(full);
      files += nested.files;
      bytes += nested.bytes;
    } else {
      files += 1;
      bytes += fs.statSync(full).size;
    }
  }
  return { files, bytes };
}

for (const entry of ENTRIES) {
  if (!fs.existsSync(path.join(ROOT, entry))) {
    console.error(`desktop-stage: ${entry} is missing, so the desktop app would be empty.`);
    process.exit(1);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const entry of ENTRIES) {
  fs.cpSync(path.join(ROOT, entry), path.join(OUT, entry), { recursive: true });
}

const { files, bytes } = countFiles(OUT);
console.log(`desktop-stage: staged ${files} files (${Math.round(bytes / 1024)} KB) into desktop-dist/`);
