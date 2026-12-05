/* Project persistence (IndexedDB records + portable JSON). */
import { dbPut, dbGet, dbGetAll, dbDelete, dbGetAll as getAll } from './db.js';
import { normalizeProject, PROJECT_VERSION, createProject } from '../core/model.js';
import { deepClone, blobToDataURL, dataURLToBlob, uid } from '../core/util.js';
import { dbPut as putRecord } from './db.js';

const LAST_KEY = 'lastProjectId';

export async function saveProjectRecord(project) {
  const data = deepClone(project);
  // Assets are stored separately; only metadata lives in the project record.
  data.assets = data.assets.map((a) => ({ ...a }));
  data.updatedAt = Date.now();
  const record = {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: data.updatedAt,
    pageCount: project.pages.length,
    data,
  };
  await dbPut('projects', record);
  await setLastProjectId(project.id);
  return record;
}

export async function loadProjectRecord(id) {
  const record = await dbGet('projects', id);
  if (!record) return null;
  return { ...record, project: normalizeProject(record.data) };
}

export async function listProjectRecords() {
  const records = await dbGetAll('projects');
  return records
    .map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      pageCount: r.pageCount ?? r.data?.pages?.length ?? 1,
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function deleteProjectRecord(id) {
  await dbDelete('projects', id);
  const last = await getLastProjectId();
  if (last === id) {
    const remaining = await listProjectRecords();
    if (remaining[0]) await setLastProjectId(remaining[0].id);
    else await setMeta(LAST_KEY, null);
  }
}

export async function duplicateProjectRecord(id) {
  const loaded = await loadProjectRecord(id);
  if (!loaded) return null;
  const project = loaded.project;
  project.id = uid('prj');
  project.name = `${project.name} copy`;
  project.createdAt = Date.now();
  project.updatedAt = Date.now();
  await saveProjectRecord(project);
  return project;
}

export async function renameProjectRecord(id, name) {
  const loaded = await loadProjectRecord(id);
  if (!loaded) return null;
  loaded.project.name = name;
  await saveProjectRecord(loaded.project);
  return loaded.project;
}

export async function getLastProjectId() {
  const record = await dbGet('meta', LAST_KEY);
  return record?.value || null;
}

export async function setLastProjectId(id) {
  await setMeta(LAST_KEY, id);
}

export async function setMeta(key, value) {
  await dbPut('meta', { key, value });
}

export async function getMeta(key, fallback = null) {
  const record = await dbGet('meta', key);
  return record ? record.value : fallback;
}

export async function hasProjects() {
  const all = await getAll('projects');
  return all.length > 0;
}

/* ---------------- Portable JSON ---------------- */
export async function projectToPortableJson(project, store) {
  const assets = [];
  for (const meta of project.assets) {
    let dataUrl = store?.assetUrls?.get(meta.id);
    if (!dataUrl && store?.assetBlobs?.get(meta.id)) {
      dataUrl = await blobToDataURL(store.assetBlobs.get(meta.id));
    }
    if (dataUrl) assets.push({ ...meta, dataUrl });
    else assets.push({ ...meta, missing: true });
  }
  return {
    format: 'drawcode-project',
    formatVersion: 1,
    projectVersion: project.version || PROJECT_VERSION,
    exportedAt: new Date().toISOString(),
    project: deepClone(project),
    assets,
  };
}

export async function projectFromPortableJson(text, store) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  const rawProject = parsed.project || parsed;
  if (!rawProject || !Array.isArray(rawProject.pages)) {
    throw new Error('This file does not contain a DrawCode project.');
  }
  const project = normalizeProject(rawProject);
  // Import assets into IndexedDB and rebuild metadata.
  const assetList = Array.isArray(parsed.assets) ? parsed.assets : [];
  const known = new Map(assetList.map((a) => [a.id, a]));
  const imported = [];
  for (const meta of project.assets) {
    const source = known.get(meta.id);
    if (source?.dataUrl) {
      try {
        const blob = dataURLToBlob(source.dataUrl);
        const record = {
          id: meta.id,
          name: source.name || meta.name,
          mime: source.mime || meta.mime,
          size: blob.size,
          kind: meta.kind,
          blob,
          createdAt: meta.createdAt || Date.now(),
        };
        await putRecord('assets', record);
        const dataUrl = source.dataUrl;
        if (store) {
          store.assetUrls.set(meta.id, dataUrl);
          store.assetBlobs.set(meta.id, blob);
        }
        imported.push({ ...meta, size: blob.size });
      } catch (err) {
        console.warn('Asset import failed', meta.name, err);
        imported.push(meta);
      }
    } else {
      imported.push(meta);
    }
  }
  project.assets = imported;
  return project;
}

export async function estimateStorage() {
  if (!navigator.storage?.estimate) return null;
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota };
  } catch {
    return null;
  }
}

export { createProject };
