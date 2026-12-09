/* Project data model, factories, normalization and migrations. */
import { uid, deepClone, slugify } from '../core/util.js';
import { createElement, defaultStyle } from '../elements/catalog.js';

export const PROJECT_VERSION = 1;

export const DEFAULT_BREAKPOINTS = { tablet: 1024, mobile: 640 };
export const DEVICE_WIDTHS = { desktop: 1200, tablet: 850, mobile: 390 };

export function normalizeScriptBucket(bucket) {
  const out = bucket && typeof bucket === 'object' ? bucket : { workspace: null };
  out.workspace = out.workspace || null;
  out.code = { drawzee: '', python: '', ...(out.code || {}) };
  out.language = out.language === 'python' ? 'python' : 'drawzee';
  return out;
}

export function createProject(name = 'Untitled Website') {
  const project = {
    version: PROJECT_VERSION,
    id: uid('prj'),
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    settings: {
      theme: 'dark',
      grid: true,
      gridSize: 20,
      snap: true,
      autosave: true,
      learningMode: false,
      breakpoints: { ...DEFAULT_BREAKPOINTS },
      siteTitle: name,
      favicon: '',
      globalCss: '',
      showOnboarding: true,
    },
    pages: [],
    variables: [],
    assets: [],
    components: [],
    globalScripts: normalizeScriptBucket(null),
    modules: [],
  };
  const page = createPage('Home', { isHome: true, slug: 'index' });
  project.pages.push(page);
  return project;
}

export function createPage(name = 'Page', opts = {}) {
  return {
    id: opts.id || uid('pg'),
    name,
    title: opts.title || name,
    slug: opts.slug || slugify(name),
    isHome: !!opts.isHome,
    width: opts.width || 1200,
    height: opts.height || 900,
    background: opts.background || '#ffffff',
    metaDescription: opts.metaDescription || '',
    elements: opts.elements || [],
    drawings: opts.drawings || [],
    scripts: normalizeScriptBucket(opts.scripts),
  };
}

export function uniqueSlug(project, base, ignorePageId = null) {
  const clean = slugify(base, 'page');
  const existing = new Set(
    project.pages.filter((p) => p.id !== ignorePageId).map((p) => (p.isHome ? 'index' : p.slug))
  );
  let slug = clean === 'index' ? 'page' : clean;
  if (!existing.has(slug)) return slug;
  let i = 2;
  while (existing.has(`${slug}-${i}`)) i++;
  return `${slug}-${i}`;
}

export function uniqueElementName(page, base) {
  const names = new Set(page.elements.map((e) => e.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export function nextZ(page) {
  const all = [...page.elements, ...(page.drawings || [])];
  return all.reduce((max, el) => Math.max(max, el.z || 0), 0) + 1;
}

export function addElement(project, page, element, opts = {}) {
  element.z = opts.z ?? nextZ(page);
  element.name = uniqueElementName(page, element.name);
  page.elements.push(element);
  return element;
}

export function findPage(project, id) {
  return project.pages.find((p) => p.id === id) || null;
}

export function pageBySlug(project, slug) {
  return project.pages.find((p) => p.slug === slug || (p.isHome && slug === 'index')) || null;
}

export function findPageRef(project, ref) {
  if (!ref) return null;
  return project.pages.find((p) => p.id === ref || p.slug === ref || p.name === ref || (p.isHome && (ref === 'index' || ref === 'home'))) || null;
}

export function homePage(project) {
  return project.pages.find((p) => p.isHome) || project.pages[0];
}

export function createVariable(project, name, scope = 'global', value = '') {
  let base = String(name || 'variable').trim() || 'variable';
  const existing = new Set(project.variables.filter((v) => v.scope === scope).map((v) => v.name));
  let finalName = base;
  let i = 2;
  while (existing.has(finalName)) finalName = `${base} ${i++}`;
  const variable = { id: uid('var'), name: finalName, value, scope };
  project.variables.push(variable);
  return variable;
}

export function variablesFor(project, elementId) {
  return project.variables.filter((v) => v.scope === 'global' || (elementId && v.scope === elementId));
}

export function renameVariable(project, variableId, newName) {
  const name = String(newName || '').trim();
  if (!name) return false;
  const target = project.variables.find((v) => v.id === variableId);
  if (!target) return false;
  const duplicate = project.variables.some((v) => v.id !== variableId && v.scope === target.scope && v.name === name);
  if (duplicate) return false;
  target.name = name;
  return true;
}

/* Merge element style for the active device. Returns a new plain object. */
export function resolveVisual(el, device = 'desktop') {
  const overrides = device !== 'desktop' ? (el.responsive?.[device] || {}) : {};
  const style = { ...(el.style || {}), ...(overrides.style || {}) };
  const resolved = {
    x: overrides.x !== undefined ? overrides.x : el.x,
    y: overrides.y !== undefined ? overrides.y : el.y,
    w: overrides.w !== undefined ? overrides.w : el.w,
    h: overrides.h !== undefined ? overrides.h : el.h,
    rotation: overrides.rotation !== undefined ? overrides.rotation : (el.rotation || 0),
    visible: el.visible !== false && !overrides.hidden,
    style,
  };
  return resolved;
}

export function resolveDrawing(drawing, device = 'desktop') {
  const overrides = device !== 'desktop' ? (drawing.responsive?.[device] || {}) : {};
  return {
    x: overrides.x !== undefined ? overrides.x : drawing.x,
    y: overrides.y !== undefined ? overrides.y : drawing.y,
    w: overrides.w !== undefined ? overrides.w : drawing.w,
    h: overrides.h !== undefined ? overrides.h : drawing.h,
    rotation: overrides.rotation !== undefined ? overrides.rotation : (drawing.rotation || 0),
    visible: drawing.visible !== false && !overrides.hidden,
  };
}

/* Write a responsive override for a property. */
export function setResponsive(el, device, key, value) {
  if (device === 'desktop') {
    if (key === 'hidden') el.visible = value !== true;
    else if (key === 'style') el.style = { ...el.style, ...value };
    else el[key] = value;
    return;
  }
  if (!el.responsive) el.responsive = { tablet: {}, mobile: {} };
  if (!el.responsive[device]) el.responsive[device] = {};
  const bucket = el.responsive[device];
  if (key === 'style') {
    bucket.style = { ...(bucket.style || {}), ...value };
  } else {
    bucket[key] = value;
  }
}

export function clearResponsive(el, device) {
  if (device === 'desktop') return;
  if (el.responsive) el.responsive[device] = {};
}

export function normalizeProject(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid project file.');
  let project = deepClone(raw);
  project.version = Number(project.version) || 1;
  project = migrateProject(project);
  project.id = project.id || uid('prj');
  project.name = String(project.name || 'Untitled Website');
  project.createdAt = project.createdAt || Date.now();
  project.updatedAt = project.updatedAt || Date.now();
  project.settings = {
    theme: 'dark', grid: true, gridSize: 20, snap: true, autosave: true, learningMode: false,
    breakpoints: { ...DEFAULT_BREAKPOINTS }, siteTitle: project.name, favicon: '', globalCss: '',
    showOnboarding: false, ...(project.settings || {}),
  };
  project.settings.breakpoints = { ...DEFAULT_BREAKPOINTS, ...(project.settings.breakpoints || {}) };
  project.pages = Array.isArray(project.pages) ? project.pages : [];
  project.variables = Array.isArray(project.variables) ? project.variables : [];
  project.assets = Array.isArray(project.assets) ? project.assets : [];
  project.components = Array.isArray(project.components) ? project.components : [];
  project.globalScripts = normalizeScriptBucket(project.globalScripts);
  project.modules = Array.isArray(project.modules) ? project.modules : [];
  if (!project.pages.length) project.pages.push(createPage('Home', { isHome: true, slug: 'index' }));
  if (!project.pages.some((p) => p.isHome)) project.pages[0].isHome = true;

  const ids = new Set();
  for (const page of project.pages) {
    page.id = page.id || uid('pg');
    page.name = String(page.name || 'Page');
    page.title = String(page.title || page.name);
    page.slug = page.slug || slugify(page.name);
    page.width = Number(page.width) || 1200;
    page.height = Number(page.height) || 900;
    page.background = page.background || '#ffffff';
    page.elements = Array.isArray(page.elements) ? page.elements : [];
    page.drawings = Array.isArray(page.drawings) ? page.drawings : [];
    page.scripts = normalizeScriptBucket(page.scripts);
    for (const el of page.elements) {
      if (!el.id || ids.has(el.id)) el.id = uid('el');
      ids.add(el.id);
      el.name = el.name || el.type || 'Element';
      el.props = el.props || {};
      el.style = { ...defaultStyle(), ...(el.style || {}) };
      el.responsive = el.responsive || { tablet: {}, mobile: {} };
      el.x = Number(el.x) || 0; el.y = Number(el.y) || 0;
      el.w = Math.max(1, Number(el.w) || 100); el.h = Math.max(1, Number(el.h) || 40);
      el.z = Number(el.z) || 1;
      el.rotation = Number(el.rotation) || 0;
      el.scripts = normalizeScriptBucket(el.scripts);
    }
    for (const d of page.drawings) {
      if (!d.id || ids.has(d.id)) d.id = uid('dr');
      ids.add(d.id);
      d.kind = 'drawing';
      d.responsive = d.responsive || { tablet: {}, mobile: {} };
      d.z = Number(d.z) || 1;
    }
  }
  // Ensure home page uses index.html
  const home = project.pages.find((p) => p.isHome);
  if (home) {
    home.slug = 'index';
  } else {
    project.pages[0].isHome = true;
    project.pages[0].slug = 'index';
  }
  // De-duplicate slugs
  const slugs = new Set(['index']);
  for (const page of project.pages) {
    if (page.isHome) continue;
    let slug = page.slug;
    let i = 2;
    while (slugs.has(slug)) slug = `${page.slug}-${i++}`;
    page.slug = slug;
    slugs.add(slug);
  }
  return project;
}

export function migrateProject(project) {
  // Version 1 is the initial schema. Future migrations go here.
  if (!project.version || project.version < 1) project.version = 1;
  return project;
}

export function serializeProject(project) {
  return {
    ...deepClone(project),
    updatedAt: Date.now(),
  };
}

export function projectStats(project) {
  const pages = project.pages.length;
  let elements = 0;
  let drawings = 0;
  let scripts = 0;
  for (const page of project.pages) {
    elements += page.elements.length;
    drawings += (page.drawings || []).length;
    for (const el of page.elements) if (el.scripts?.workspace) scripts++;
    if (page.scripts?.workspace) scripts++;
  }
  if (project.globalScripts?.workspace) scripts++;
  return { pages, elements, drawings, scripts, assets: project.assets.length };
}

export { createElement };
