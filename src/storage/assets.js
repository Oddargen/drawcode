/* Local asset manager backed by IndexedDB. */
import { dbGetMany, dbPut, dbDelete, dbGetAll } from './db.js';
import { blobToDataURL, dataURLToBlob, uid } from '../core/util.js';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp', 'image/gif'];
const AUDIO_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/webm'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg'];

export const ACCEPTED_ASSETS = [...IMAGE_TYPES, ...AUDIO_TYPES, ...VIDEO_TYPES].join(',');

export function assetKind(mime = '', name = '') {
  const lower = String(mime).toLowerCase();
  const ext = String(name).toLowerCase().split('.').pop();
  if (IMAGE_TYPES.includes(lower) || ['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'].includes(ext)) return 'image';
  if (AUDIO_TYPES.includes(lower) || ['mp3', 'wav', 'ogg'].includes(ext)) return 'audio';
  if (VIDEO_TYPES.includes(lower) || ['mp4', 'webm', 'ogg'].includes(ext)) return 'video';
  return 'other';
}

export function isSupportedAsset(file) {
  const kind = assetKind(file.type, file.name);
  return kind !== 'other';
}

/* Adds a File/Blob as an asset. Returns {meta, dataUrl, blob}. */
export async function putAsset(project, file, customName = null) {
  const blob = file instanceof Blob ? file : new Blob([file]);
  const name = customName || file.name || `asset-${Date.now()}`;
  const id = uid('as');
  const record = {
    id,
    name,
    mime: file.type || 'application/octet-stream',
    size: blob.size,
    kind: assetKind(file.type, name),
    blob,
    createdAt: Date.now(),
  };
  await dbPut('assets', record);
  const dataUrl = await blobToDataURL(blob);
  const meta = {
    id,
    name,
    mime: record.mime,
    size: record.size,
    kind: record.kind,
    createdAt: record.createdAt,
  };
  project.assets.push(meta);
  return { meta, dataUrl, blob };
}

export async function loadAssetRecord(id) {
  const [record] = await dbGetMany('assets', [id]);
  return record || null;
}

export async function loadProjectAssets(project, store) {
  const ids = project.assets.map((a) => a.id);
  const records = await dbGetMany('assets', ids);
  const byId = new Map(records.map((r) => [r.id, r]));
  for (const meta of project.assets) {
    const rec = byId.get(meta.id);
    if (!rec?.blob) continue;
    try {
      const url = await blobToDataURL(rec.blob);
      store.assetUrls.set(meta.id, url);
      store.assetBlobs.set(meta.id, rec.blob);
    } catch (err) {
      console.warn('Could not load asset', meta.id, err);
    }
  }
  return store;
}

export async function importAssetFromDataUrl(project, meta, dataUrl) {
  try {
    const blob = dataURLToBlob(dataUrl);
    const record = {
      id: meta.id || uid('as'),
      name: meta.name || 'asset',
      mime: meta.mime || blob.type,
      size: blob.size,
      kind: meta.kind || assetKind(meta.mime, meta.name),
      blob,
      createdAt: meta.createdAt || Date.now(),
    };
    await dbPut('assets', record);
    return record;
  } catch (err) {
    console.warn('Failed to import asset', meta, err);
    return null;
  }
}

export async function deleteAssetRecord(id) {
  await dbDelete('assets', id);
}

export async function renameAssetRecord(id, name) {
  const [record] = await dbGetMany('assets', [id]);
  if (!record) return null;
  record.name = name;
  await dbPut('assets', record);
  return record;
}

export async function getAllAssets() {
  return dbGetAll('assets');
}

export async function getAssetUrl(id) {
  const record = await loadAssetRecord(id);
  if (!record?.blob) return '';
  return blobToDataURL(record.blob);
}

export function assetsOfKind(project, kind) {
  return project.assets.filter((a) => a.kind === kind);
}

export function findUnusedAssets(project) {
  const used = new Set();
  const scanEl = (el) => {
    if (!el?.props) return;
    if (el.props.assetId) used.add(el.props.assetId);
    for (const id of el.props.assetIds || []) used.add(id);
    if (typeof el.props.src === 'string' && el.props.src.startsWith('asset:')) used.add(el.props.src.slice(6));
  };
  for (const page of project.pages) {
    page.elements.forEach(scanEl);
    (page.drawings || []).forEach(scanEl);
  }
  return project.assets.filter((a) => !used.has(a.id));
}
