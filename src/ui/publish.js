/* Publish dialog: builds the single-file website and sends it to Netlify.

   The request goes from the browser straight to api.netlify.com with the token
   the user pasted. DrawCode has no server, so nothing passes through us. The
   token is kept in localStorage only when the user asks for it. */

import { buildSingleFileHtml } from '../exporter/site-builder.js';
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { openModal, toast } from './dialog.js';

const API = 'https://api.netlify.com/api/v1';
const SAVED_KEY = 'drawcode.publish.netlify';
const TOKEN_URL = 'https://app.netlify.com/user/applications#personal-access-tokens';

function readSaved() {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '{}') || {}; } catch { return {}; }
}

function writeSaved(value) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(value)); } catch { /* private mode */ }
}

function clearSaved() {
  try { localStorage.removeItem(SAVED_KEY); } catch { /* private mode */ }
}

export function slugifyName(value) {
  const slug = String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52);
  return slug || 'drawcode-site';
}

async function request(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    const error = new Error(data?.message || `Netlify answered with ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function friendlyError(err) {
  if (err.status === 401 || err.status === 403) return 'Netlify did not accept the token. Create a new token and paste it again.';
  if (err.status === 429) return 'Netlify is busy with this account. Wait a minute and try again.';
  if (err instanceof TypeError) return 'The browser could not reach Netlify. Check your connection and try again.';
  return err.message || String(err);
}

/* Upload one page and return its public address. */
export async function publishSite({ project, store, token, name, siteId = null, onStep = () => {} }) {
  const accessToken = String(token || '').trim();
  if (!accessToken) throw new Error('Paste a Netlify access token first.');
  const address = slugifyName(name);

  onStep('Checking the token…');
  await request('/user', accessToken);

  let site = null;
  if (siteId) {
    try {
      const found = await request(`/sites/${siteId}`, accessToken);
      if (found && found.name === address) site = found;
    } catch (err) {
      if (err.status !== 404) throw err;
    }
  }
  if (!site) {
    onStep('Creating the site…');
    try {
      site = await request('/sites', accessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: address }),
      });
    } catch (err) {
      if (err.status === 422) throw new Error(`The address “${address}.netlify.app” is already taken. Choose another name.`);
      throw err;
    }
  }

  onStep('Building the page…');
  const html = await buildSingleFileHtml(project, store);
  if (!window.JSZip) throw new Error('The ZIP library did not load. Reload the page and try again.');
  const zip = new window.JSZip();
  zip.file('index.html', html);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

  onStep('Uploading the page…');
  const deploy = await request(`/sites/${site.id}/deploys`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip' },
    body: blob,
  });

  let state = deploy;
  for (let attempt = 0; attempt < 40 && state.state !== 'ready' && state.state !== 'error'; attempt += 1) {
    onStep('Waiting for Netlify to finish…');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    state = await request(`/sites/${site.id}/deploys/${deploy.id}`, accessToken);
  }
  if (state.state !== 'ready') throw new Error('Netlify did not finish the upload in time. Try again in a minute.');

  return {
    url: state.ssl_url || state.deploy_ssl_url || site.ssl_url || site.url,
    siteId: site.id,
    name: site.name || address,
  };
}

export function openPublishDialog(store) {
  const saved = readSaved();
  const projectName = store.project?.settings?.siteTitle || store.project?.name || 'drawcode-site';
  const body = document.createElement('div');
  body.className = 'publish';
  body.innerHTML = `
    <div class="publish-intro">
      <div class="publish-intro-icon">${icon('globe')}</div>
      <div>
        <strong>Netlify</strong>
        <span>A free Netlify account gives this page a public address like <code>your-name.netlify.app</code>. Publishing again updates the same address.</span>
      </div>
    </div>

    <label class="publish-field">
      <span class="publish-label">Access token</span>
      <input class="publish-input" type="password" data-token autocomplete="off" spellcheck="false" placeholder="Paste your Netlify personal access token">
      <span class="publish-help">Make one at <a href="${TOKEN_URL}" target="_blank" rel="noopener">app.netlify.com → Applications → Personal access tokens</a>. It stays in this browser and goes only to Netlify.</span>
    </label>

    <label class="publish-field">
      <span class="publish-label">Public address</span>
      <div class="publish-address">
        <input class="publish-input" data-name spellcheck="false" placeholder="my-drawcode-site">
        <span class="publish-suffix">.netlify.app</span>
      </div>
      <span class="publish-help">Letters, numbers and dashes. The address must be free on Netlify.</span>
    </label>

    <label class="publish-remember">
      <input type="checkbox" data-remember>
      <span>Remember the token and address in this browser</span>
    </label>

    <div class="publish-status" data-status hidden></div>

    <div class="publish-result" data-result hidden>
      <div class="publish-result-head">${icon('check-circle')}<strong>Your page is live</strong></div>
      <a class="publish-link" data-url href="#" target="_blank" rel="noopener"></a>
      <div class="publish-actions">
        <button class="btn" data-copy>${icon('copy')}<span>Copy link</span></button>
        <button class="btn" data-open>${icon('external-link')}<span>Open page</span></button>
      </div>
    </div>`;

  const tokenInput = body.querySelector('[data-token]');
  const nameInput = body.querySelector('[data-name]');
  const remember = body.querySelector('[data-remember]');
  const status = body.querySelector('[data-status]');
  const result = body.querySelector('[data-result]');

  tokenInput.value = saved.token || '';
  nameInput.value = saved.name || slugifyName(projectName);
  remember.checked = saved.remember !== false;

  const setStatus = (text, tone = '') => {
    status.hidden = !text;
    status.dataset.tone = tone;
    status.innerHTML = text ? `${icon(tone === 'error' ? 'alert-circle' : 'refresh')}<span>${escapeHtml(text)}</span>` : '';
  };

  let dialog;
  let busy = false;

  const publish = async () => {
    if (busy) return;
    const token = tokenInput.value.trim();
    const name = nameInput.value.trim();
    if (!token) { setStatus('Paste a Netlify access token first.', 'error'); tokenInput.focus(); return; }
    if (!name) { setStatus('Type a public address, for example my-drawcode-site.', 'error'); nameInput.focus(); return; }
    busy = true;
    result.hidden = true;
    const primary = dialog?.modal.querySelector('.modal-foot .btn.primary');
    if (primary) { primary.disabled = true; primary.innerHTML = `${icon('refresh')}<span>Publishing…</span>`; }
    setStatus('Checking the token…');
    try {
      const siteId = saved.siteId && slugifyName(saved.name) === slugifyName(name) ? saved.siteId : null;
      const published = await publishSite({
        project: store.project,
        store,
        token,
        name,
        siteId,
        onStep: (step) => setStatus(step),
      });
      setStatus('Published. Everyone with the link can open the page.', 'ok');
      result.hidden = false;
      const link = body.querySelector('[data-url]');
      link.href = published.url;
      link.textContent = published.url;
      body.querySelector('[data-open]').addEventListener('click', () => window.open(published.url, '_blank', 'noopener'), { once: true });
      body.querySelector('[data-copy]').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(published.url);
          toast('Public link copied.', { tone: 'success' });
        } catch {
          toast('Could not copy the link. Select it and copy by hand.', { tone: 'warn' });
        }
      }, { once: true });
      if (remember.checked) writeSaved({ token, name: published.name, siteId: published.siteId, remember: true });
      else clearSaved();
      toast(`Published to ${published.url}`, { tone: 'success' });
    } catch (err) {
      setStatus(friendlyError(err), 'error');
    } finally {
      busy = false;
      if (primary) { primary.disabled = false; primary.innerHTML = `${icon('globe')}<span>Publish</span>`; }
    }
  };

  remember.addEventListener('change', () => {
    if (!remember.checked) clearSaved();
  });

  dialog = openModal({
    title: 'Publish website',
    subtitle: 'Send this page to the web and get a public link.',
    icon: 'globe',
    size: 'md',
    body,
    buttons: [
      { label: 'Close', onClick: () => {} },
      { label: 'Publish', variant: 'primary', icon: 'globe', close: false, onClick: publish },
    ],
  });
  return dialog;
}
