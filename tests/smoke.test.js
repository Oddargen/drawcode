#!/usr/bin/env node
/* DrawCode smoke test: boots the real app, builds a template, exercises editing,
   compiles a block script, then verifies both offline export formats.

   Run with: npm install && npm test
   Chrome/Edge is detected automatically; set CHROME_PATH to override. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(__dirname, 'tmp');
const PORT = Number(process.env.TEST_PORT || 5199);
const BASE = `http://127.0.0.1:${PORT}/`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function requirePlaywright() {
  try {
    return require('playwright-core');
  } catch {
    console.error('\nplaywright-core is not installed. Run: npm install\n');
    process.exit(1);
  }
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  const found = candidates.find((file) => fs.existsSync(file));
  if (!found) throw new Error('Could not find Chrome or Edge. Set CHROME_PATH to your browser executable.');
  return found;
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tick = () => {
      attempts += 1;
      const req = http.get(BASE, (res) => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry();
      });
      req.on('error', retry);
      req.setTimeout(800, () => req.destroy());
    };
    const retry = () => {
      if (attempts > 60) reject(new Error('Timed out waiting for the local server.'));
      else setTimeout(tick, 150);
    };
    tick();
  });
}

function startServer() {
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  return child;
}

async function main() {
  for (const file of [
    'index.html', 'src/main.js', 'src/runtime/runtime-source.js',
    'vendor/blockly/blockly_compressed.js', 'vendor/blockly/javascript_compressed.js',
    'vendor/jszip/jszip.min.js', 'tools/serve.js',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `missing ${file}`);
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });

  const { chromium } = requirePlaywright();
  const server = startServer();
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({
      executablePath: findBrowser(),
      headless: true,
      args: ['--no-sandbox', '--allow-file-access-from-files'],
    });
    const context = await browser.newContext({ viewport: { width: 1500, height: 980 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    console.log('• booting app and loading a template');
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    if (await page.locator('.tour-card').count()) await page.locator('.tour-card [data-skip]').click();
    await page.locator('#rail [data-panel="templates"]').click();
    await page.waitForTimeout(500);
    await page.locator('[data-template="aurora"]').click();
    await page.waitForTimeout(1600);

    const info = await page.evaluate(() => {
      const store = window.drawcode.store;
      const home = store.page;
      const heading = home.elements.find((el) => el.type === 'heading' && el.props.level === 'h1');
      const button = home.elements.find((el) => el.type === 'button');
      const about = store.project.pages.find((p) => p.slug === 'about');
      return { elements: home.elements.length, pages: store.project.pages.length, headingId: heading?.id, buttonId: button?.id, aboutId: about?.id, title: store.project.name };
    });
    assert.equal(info.pages, 3, 'template should have three pages');
    assert.ok(info.elements > 50, 'template home page should have content');
    assert.ok(info.headingId, 'template should contain an H1');
    assert.ok(info.aboutId, 'template should contain an About page');

    console.log('• adding and undoing an element');
    await page.locator('#rail [data-panel="elements"]').click();
    await page.waitForTimeout(300);
    const beforeAdd = await page.evaluate(() => window.drawcode.store.page.elements.length);
    await page.locator('[data-add="button"]').first().click();
    await page.waitForTimeout(500);
    const afterAdd = await page.evaluate(() => window.drawcode.store.page.elements.length);
    assert.equal(afterAdd, beforeAdd + 1, 'clicking an element card should add it');
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.drawcode.store.page.elements.length), beforeAdd, 'undo should remove the new element');

    console.log('• compiling a Logic block script');
    await page.evaluate(({ headingId, buttonId }) => {
      const store = window.drawcode.store;
      store.page.scripts = store.page.scripts || {};
      store.page.scripts.workspace = {
        blocks: {
          languageVersion: 0,
          blocks: [{
            type: 'rc_when_page_ready', x: 30, y: 30, fields: { PAGE: 'this' },
            next: {
              block: {
                type: 'rc_set_text', fields: { TARGET: headingId },
                inputs: { VALUE: { shadow: { type: 'rc_text_value', fields: { TEXT: 'DrawCode smoke test' } } } },
              },
            },
          }],
        },
      };
      const button = store.page.elements.find((el) => el.id === buttonId);
      if (button) {
        button.scripts = button.scripts || {};
        button.scripts.workspace = {
          blocks: {
            languageVersion: 0,
            blocks: [{
              type: 'rc_when_clicked', x: 30, y: 30, fields: { TARGET: 'this' },
              next: {
                block: {
                  type: 'rc_notify', fields: { TONE: 'success' },
                  inputs: { MESSAGE: { shadow: { type: 'rc_text_value', fields: { TEXT: 'Smoke click' } } } },
                },
              },
            }],
          },
        };
      }
      store.mutate(() => {}, { label: 'Smoke test script', history: false, emit: true });
    }, info);
    await page.evaluate(() => window.drawcode.saveNow(true));
    await page.waitForTimeout(500);

    console.log('• checking live preview');
    await page.locator('#btnRun').click();
    await page.waitForTimeout(2400);
    const preview = page.frameLocator('[data-preview-frame]');
    const previewHeading = await preview.locator('.rc-site-page.rc-active h1').first().textContent();
    assert.equal(previewHeading.trim(), 'DrawCode smoke test', 'block script should run in preview');
    assert.equal(await preview.locator('.rc-site-page.rc-active button button').count(), 0, 'buttons must not be nested inside buttons');
    if (info.buttonId) {
      await preview.locator('.rc-site-page.rc-active button').first().click({ force: true });
      await page.waitForTimeout(600);
      assert.ok((await preview.locator('#rc-toast-host').innerText()).includes('Smoke click'), 'button click logic should run in preview');
    }
    await page.locator('.preview-overlay [data-close]').click();
    await page.waitForTimeout(400);

    console.log('• exporting a single offline HTML file');
    await page.locator('#btnExport').click();
    await page.waitForTimeout(1000);
    const singleDownload = page.waitForEvent('download', { timeout: 30000 });
    await page.getByRole('button', { name: 'Export website' }).click();
    const single = await singleDownload;
    const singlePath = path.join(TMP, 'smoke-single.html');
    await single.saveAs(singlePath);
    const html = fs.readFileSync(singlePath, 'utf8');
    assert.ok(html.length > 50000, 'single export should be a complete document');
    assert.ok(html.includes('<style>') && html.includes('DrawCode smoke test'), 'single export should inline styles and scripts');
    const offline = await context.newPage();
    const offlineErrors = [];
    offline.on('pageerror', (err) => offlineErrors.push(err.message));
    await offline.goto('file:///' + singlePath.replace(/\\/g, '/'), { waitUntil: 'load' });
    await offline.waitForTimeout(900);
    assert.equal(await offline.locator('.rc-site-page.rc-active h1').first().textContent(), 'DrawCode smoke test');
    await offline.locator('.rc-site-page.rc-active a', { hasText: 'About' }).first().click({ force: true });
    await offline.waitForFunction((id) => document.querySelector('.rc-site-page.rc-active')?.dataset.rcPage === id, info.aboutId, { timeout: 5000 });
    assert.ok(await offline.evaluate(() => location.hash.includes('about')), 'in-page navigation should update the hash route');
    assert.deepEqual(offlineErrors, [], 'exported site should run without page errors');
    await offline.close();

    console.log('• exporting a ZIP website folder');
    await page.locator('#btnExport').click();
    await page.waitForTimeout(1000);
    await page.locator('input[name="export-format"][value="zip"]').check();
    const zipDownload = page.waitForEvent('download', { timeout: 30000 });
    await page.getByRole('button', { name: 'Export website' }).click();
    const zip = await zipDownload;
    const zipPath = path.join(TMP, 'smoke-site.zip');
    await zip.saveAs(zipPath);
    const zipBase64 = fs.readFileSync(zipPath).toString('base64');
    const zipInfo = await page.evaluate(async (base64) => {
      const archive = await window.JSZip.loadAsync(base64, { base64: true });
      const names = Object.keys(archive.files).filter((name) => !archive.files[name].dir);
      const index = await archive.file('index.html').async('text');
      return {
        names,
        hasAbout: !!archive.file('about.html'),
        hasCss: !!archive.file('styles/site.css'),
        hasRuntime: !!archive.file('scripts/runtime.js'),
        linksAbout: index.includes('about.html'),
        title: (index.match(/<title>([^<]*)<\/title>/) || [])[1] || '',
      };
    }, zipBase64);
    for (const name of ['index.html', 'about.html', 'contact.html', 'styles/site.css', 'scripts/runtime.js', 'README.txt']) {
      assert.ok(zipInfo.names.includes(name), `ZIP should contain ${name}`);
    }
    assert.ok(zipInfo.linksAbout, 'ZIP navigation should use real page files');
    assert.ok(zipInfo.title.length > 0, 'ZIP page should have a title');

    assert.deepEqual(errors, [], 'app should run without page errors');
    console.log(`\nAll smoke tests passed. Single file: ${(html.length / 1024).toFixed(0)} KB, ZIP: ${zipInfo.names.length} files.`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill();
    await sleep(250);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('\nSmoke test failed:', err);
  process.exit(1);
});
