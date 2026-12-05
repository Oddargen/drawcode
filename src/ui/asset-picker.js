/* Asset upload, picking and preview helpers. */
import { putAsset, isSupportedAsset, assetKind, ACCEPTED_ASSETS } from '../storage/assets.js';
import { deleteAssetRecord } from '../storage/assets.js';
import { setLastProjectId } from '../storage/project-storage.js';
import { openModal, toast } from './dialog.js';
import { icon } from './icons.js';
import { escapeHtml, formatBytes, readFileAsDataURL } from '../core/util.js';

const MAX_SIZE = 32 * 1024 * 1024;

export async function uploadFiles(store, files, opts = {}) {
  const list = [...files];
  let added = 0;
  for (const file of list) {
    if (!isSupportedAsset(file)) {
      toast(`"${file.name}" is not a supported image, audio or video file.`, { tone: 'warn' });
      continue;
    }
    if (file.size > MAX_SIZE) {
      toast(`"${file.name}" is larger than 32 MB. Compress it and try again.`, { tone: 'warn' });
      continue;
    }
    try {
      const { meta } = await putAsset(store.project, file);
      if (file.type.startsWith('image/') || assetKind(file.type, file.name) === 'image') {
        const url = await readFileAsDataURL(file);
        store.setAssetUrl(meta.id, url);
      }
      store.assetBlobs.set(meta.id, file);
      added++;
    } catch (err) {
      console.error(err);
      toast(`Could not add "${file.name}".`, { tone: 'error' });
    }
  }
  if (added) {
    store.markDirty('Add assets');
    store.emit('change', { source: 'assets', full: true });
    toast(`Added ${added} asset${added === 1 ? '' : 's'}.`, { tone: 'success' });
    opts.onChange?.();
  }
  return added;
}

export function assetUrl(store, id) {
  return store.assetUrl(id);
}

export async function removeAsset(store, assetId) {
  const meta = store.project.assets.find((a) => a.id === assetId);
  if (!meta) return;
  store.project.assets = store.project.assets.filter((a) => a.id !== assetId);
  store.assetUrls.delete(assetId);
  store.assetBlobs.delete(assetId);
  try { await deleteAssetRecord(assetId); } catch { /* ignore */ }
  store.markDirty('Delete asset');
  store.emit('change', { source: 'assets', full: true });
  toast(`Removed "${meta.name}".`, { tone: 'info' });
}

export function pickAsset(store, opts = {}) {
  const kind = opts.kind || 'image';
  return new Promise((resolve) => {
    let resolved = false;
    let selected = opts.value || '';
    const body = document.createElement('div');
    const assets = store.project.assets.filter((a) => !kind || a.kind === kind);
    body.innerHTML = `
      <div class="asset-toolbar" style="padding:0 0 10px">
        <button class="btn small" data-upload>${icon('upload')}<span>Upload files</span></button>
        <input type="file" accept="${ACCEPTED_ASSETS}" multiple hidden data-file-input>
        <span style="margin-left:auto;align-self:center;font-size:10.5px;color:var(--faint)">${assets.length} ${kind} asset${assets.length === 1 ? '' : 's'}</span>
      </div>
      <div class="asset-grid" data-grid style="padding:0"></div>
      <div class="dropzone" data-dropzone style="margin:10px 0 0">Drop files here, or click to browse</div>`;
    const grid = body.querySelector('[data-grid]');
    const input = body.querySelector('[data-file-input]');
    const renderGrid = () => {
      const list = store.project.assets.filter((a) => !kind || a.kind === kind);
      grid.innerHTML = list.length ? list.map((a) => {
        const url = store.assetUrl(a.id);
        const isSel = selected === a.id;
        return `<div class="asset-card${isSel ? ' selected' : ''}" data-select="${a.id}" style="${isSel ? 'border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)' : ''}">
          <div class="asset-thumb">${a.kind === 'image' && url ? `<img src="${escapeHtml(url)}" alt="">` : icon(a.kind === 'audio' ? 'music' : a.kind === 'video' ? 'video' : 'file')}</div>
          <div class="asset-meta"><div class="asset-name" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</div><div class="asset-size">${formatBytes(a.size)}</div></div>
          <span class="asset-type-badge">${a.kind}</span>
        </div>`;
      }).join('') : `<div class="empty-state" style="grid-column:1/-1"><div class="big-icon">${icon('image')}</div><strong>No ${escapeHtml(kind)} files yet</strong><p>Upload a file to use it in your website.</p></div>`;
    };
    renderGrid();
    const finish = (value) => { resolved = true; resolve(value); };
    const upload = async (files) => {
      if (!files?.length) return;
      await uploadFiles(store, files, { onChange: renderGrid });
      renderGrid();
    };
    body.querySelector('[data-upload]').addEventListener('click', () => input.click());
    body.querySelector('[data-dropzone]').addEventListener('click', () => input.click());
    input.addEventListener('change', () => upload(input.files));
    body.addEventListener('dragover', (e) => { e.preventDefault(); body.querySelector('[data-dropzone]').classList.add('over'); });
    body.addEventListener('dragleave', () => body.querySelector('[data-dropzone]').classList.remove('over'));
    body.addEventListener('drop', (e) => {
      e.preventDefault();
      body.querySelector('[data-dropzone]').classList.remove('over');
      upload(e.dataTransfer.files);
    });
    body.addEventListener('click', (e) => {
      const card = e.target.closest('[data-select]');
      if (!card) return;
      selected = card.getAttribute('data-select');
      renderGrid();
      if (!opts.multiple) close(selected);
    });
    const modal = openModal({
      title: opts.title || `Choose ${kind === 'image' ? 'an image' : 'a ' + kind + ' file'}`,
      subtitle: opts.subtitle || 'Files are stored locally in your browser — nothing is uploaded to a server.',
      icon: kind === 'image' ? 'image' : kind === 'audio' ? 'music' : 'folder',
      size: 'md',
      body,
      buttons: [
        ...(opts.allowNone ? [{ label: 'Remove asset', onClick: () => finish('') }] : []),
        { label: 'Cancel', onClick: () => finish(null) },
        ...(!opts.multiple ? [] : [{
          label: 'Use selected', variant: 'primary',
          onClick: () => finish(selected),
        }]),
      ],
      onClose: () => { if (!resolved) resolve(null); },
    });
    function close(value) { resolved = true; modal.close(); resolve(value); }
  });
}

export function pickAssets(store, opts = {}) {
  return new Promise((resolve) => {
    let selected = new Set(opts.values || []);
    const body = document.createElement('div');
    body.innerHTML = `<div class="asset-toolbar" style="padding:0 0 10px">
      <button class="btn small" data-upload>${icon('upload')}<span>Upload files</span></button>
      <input type="file" accept="${ACCEPTED_ASSETS}" multiple hidden data-file-input>
      <span style="margin-left:auto;align-self:center;font-size:10.5px;color:var(--faint)" data-count></span>
    </div><div class="asset-grid" data-grid style="padding:0"></div>`;
    const grid = body.querySelector('[data-grid]');
    const input = body.querySelector('[data-file-input]');
    let resolved = false;
    const render = () => {
      const assets = store.project.assets.filter((a) => a.kind === 'image');
      body.querySelector('[data-count]').textContent = `${selected.size} selected`;
      grid.innerHTML = assets.map((a) => {
        const url = store.assetUrl(a.id);
        const on = selected.has(a.id);
        return `<div class="asset-card" data-select="${a.id}" style="${on ? 'border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)' : ''}">
          <div class="asset-thumb">${url ? `<img src="${escapeHtml(url)}" alt="">` : icon('image')}</div>
          <div class="asset-meta"><div class="asset-name">${escapeHtml(a.name)}</div><div class="asset-size">${formatBytes(a.size)}</div></div>
          <span class="asset-type-badge">${on ? '✓ selected' : 'image'}</span>
        </div>`;
      }).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="big-icon">${icon('image')}</div><strong>No images yet</strong><p>Upload images to build your gallery.</p></div>`;
    };
    render();
    const upload = async (files) => {
      await uploadFiles(store, files, { onChange: render });
      render();
    };
    body.querySelector('[data-upload]').addEventListener('click', () => input.click());
    input.addEventListener('change', () => upload(input.files));
    body.addEventListener('click', (e) => {
      const card = e.target.closest('[data-select]');
      if (!card) return;
      const id = card.getAttribute('data-select');
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      render();
    });
    const modal = openModal({
      title: opts.title || 'Choose images',
      subtitle: 'Select any number of images. Click a selected image to remove it.',
      icon: 'images',
      size: 'md',
      body,
      buttons: [
        { label: 'Clear', onClick: () => { selected.clear(); render(); }, close: false },
        { label: 'Cancel', onClick: () => finish(null) },
        { label: 'Use selected', variant: 'primary', onClick: () => finish([...selected]) },
      ],
      onClose: () => { if (!resolved) resolve(null); },
    });
    function finish(value) { resolved = true; modal.close(); resolve(value); }
  });
}

export function assetPreviewTile(store, meta) {
  const url = store.assetUrl(meta.id);
  if (meta.kind === 'image' && url) return `<img src="${escapeHtml(url)}" alt="">`;
  return icon(meta.kind === 'audio' ? 'music' : meta.kind === 'video' ? 'video' : 'file');
}

export { setLastProjectId };
