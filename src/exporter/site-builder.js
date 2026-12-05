/* Builds the standalone website used by preview, single-file export and ZIP export. */
import { renderPageContent, renderPageSettings } from '../elements/renderer.js';
import { ELEMENT_LABELS, styleToCss } from '../elements/catalog.js';
import { resolveVisual, resolveDrawing, homePage } from '../core/model.js';
import { escapeHtml, escapeAttr, blobToDataURL } from '../core/util.js';
import { SITE_CSS } from './styles.js';
import { RUNTIME_SOURCE } from '../runtime/runtime-source.js';
import { compileProjectScripts } from '../blocks/compile.js';

const EXT_BY_MIME = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/svg+xml': 'svg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
  'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'weba', 'video/mp4': 'mp4',
  'video/webm': 'webm', 'video/ogg': 'ogv',
};

export function assetFileName(meta) {
  const ext = EXT_BY_MIME[String(meta.mime || '').toLowerCase()]
    || String(meta.name || '').split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
    || 'bin';
  return `${String(meta.id).replace(/[^a-z0-9_-]/gi, '_')}.${ext}`;
}

function safeInline(code) {
  return String(code || '').replace(/<\/script/gi, '<\\/script');
}

function jsonForScript(value) {
  return jsonSafe(JSON.stringify(value));
}

function jsonSafe(text) {
  return String(text)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function pageHrefFor(mode) {
  return (pageId, project) => {
    const page = project.pages.find((p) => p.id === pageId);
    if (!page) return '#';
    return mode === 'multi' ? `${page.slug}.html` : `#/${page.slug}`;
  };
}

function stylePatchToCss(patch) {
  if (!patch) return '';
  const css = [];
  if (patch.background !== undefined) css.push(`background-color:${patch.background}`);
  if (patch.backgroundImage !== undefined) css.push(`background-image:${patch.backgroundImage || 'none'}`);
  if (patch.color !== undefined) css.push(`color:${patch.color}`);
  if (patch.fontFamily !== undefined) css.push(`font-family:${patch.fontFamily}`);
  if (patch.fontSize !== undefined) css.push(`font-size:${patch.fontSize}px`);
  if (patch.fontWeight !== undefined) css.push(`font-weight:${patch.fontWeight}`);
  if (patch.fontStyle !== undefined) css.push(`font-style:${patch.fontStyle}`);
  if (patch.textAlign !== undefined) css.push(`text-align:${patch.textAlign}`);
  if (patch.lineHeight !== undefined) css.push(`line-height:${patch.lineHeight}`);
  if (patch.letterSpacing !== undefined) css.push(`letter-spacing:${patch.letterSpacing}px`);
  if (patch.textDecoration !== undefined) css.push(`text-decoration:${patch.textDecoration}`);
  if (patch.textTransform !== undefined) css.push(`text-transform:${patch.textTransform}`);
  if (patch.borderWidth !== undefined || patch.borderColor !== undefined || patch.borderStyle !== undefined) {
    css.push(`border:${patch.borderWidth ?? 0}px ${patch.borderStyle || 'solid'} ${patch.borderColor || 'transparent'}`);
  }
  if (patch.borderRadius !== undefined) css.push(`border-radius:${typeof patch.borderRadius === 'number' ? patch.borderRadius + 'px' : patch.borderRadius}`);
  if (patch.padding !== undefined) css.push(`padding:${patch.padding}px`);
  if (patch.margin !== undefined) css.push(`margin:${patch.margin}px`);
  if (patch.boxShadow !== undefined) css.push(`box-shadow:${patch.boxShadow}`);
  if (patch.backdropFilter !== undefined) css.push(`backdrop-filter:${patch.backdropFilter || 'none'}`);
  if (patch.cursor !== undefined) css.push(`cursor:${patch.cursor}`);
  if (patch.overflow !== undefined) css.push(`overflow:${patch.overflow}`);
  if (patch.opacity !== undefined) css.push(`opacity:${patch.opacity}`);
  if (patch.transform !== undefined) css.push(`transform:${patch.transform || 'none'}`);
  return css.join(';');
}

function visualRule(entity, device, isDrawing) {
  const visual = isDrawing ? resolveDrawing(entity, device) : resolveVisual(entity, device);
  const overrides = entity.responsive?.[device] || {};
  const parts = [];
  if (overrides.x !== undefined) parts.push(`left:${Math.round(visual.x * 100) / 100}px`);
  if (overrides.y !== undefined) parts.push(`top:${Math.round(visual.y * 100) / 100}px`);
  if (overrides.w !== undefined) parts.push(`width:${Math.round(visual.w * 100) / 100}px`);
  if (overrides.h !== undefined) parts.push(`height:${Math.round(visual.h * 100) / 100}px`);
  if (overrides.rotation !== undefined) parts.push(`transform:rotate(${visual.rotation}deg)`);
  if (overrides.hidden) parts.push('display:none');
  if (!isDrawing && overrides.style) {
    const extra = stylePatchToCss(overrides.style);
    if (extra) parts.push(extra);
  }
  return parts.join(';');
}

function pageHeightFor(page, device) {
  let max = 0;
  for (const el of page.elements) {
    const v = resolveVisual(el, device);
    if (!v.visible) continue;
    max = Math.max(max, v.y + v.h);
  }
  for (const d of page.drawings || []) {
    const v = resolveDrawing(d, device);
    if (!v.visible) continue;
    max = Math.max(max, v.y + v.h);
  }
  return Math.max(device === 'desktop' ? page.height : 320, Math.ceil(max + 60));
}

export function buildResponsiveCss(project) {
  const tablet = Number(project.settings?.breakpoints?.tablet) || 1024;
  const mobile = Number(project.settings?.breakpoints?.mobile) || 640;
  const desktopRules = [];
  const tabletRules = [];
  const mobileRules = [];
  for (const page of project.pages) {
    desktopRules.push(`.rcx-page-${page.id}{min-height:${pageHeightFor(page, 'desktop')}px}`);
    tabletRules.push(`.rcx-page-${page.id}{min-height:${pageHeightFor(page, 'tablet')}px}`);
    mobileRules.push(`.rcx-page-${page.id}{min-height:${pageHeightFor(page, 'mobile')}px}`);
    for (const el of page.elements) {
      const t = visualRule(el, 'tablet', false);
      const m = visualRule(el, 'mobile', false);
      if (t) tabletRules.push(`.rcx-${el.id}{${t}}`);
      if (m) mobileRules.push(`.rcx-${el.id}{${m}}`);
    }
    for (const d of page.drawings || []) {
      const t = visualRule(d, 'tablet', true);
      const m = visualRule(d, 'mobile', true);
      if (t) tabletRules.push(`.rcx-${d.id}{${t}}`);
      if (m) mobileRules.push(`.rcx-${d.id}{${m}}`);
    }
  }
  return [
    desktopRules.join('\n'),
    `@media (max-width:${tablet}px){${tabletRules.join('\n')}}`,
    `@media (max-width:${mobile}px){${mobileRules.join('\n')}}`,
  ].filter(Boolean).join('\n');
}

export function buildFullCss(project) {
  return `${SITE_CSS}\n${buildResponsiveCss(project)}\n${project.settings?.globalCss || ''}`;
}

export function buildPageMarkup(project, page, opts = {}) {
  const mode = opts.mode || 'single';
  const hrefFor = pageHrefFor(mode);
  const optsRenderer = {
    mode: 'export',
    device: 'desktop',
    resolveAsset: opts.resolveAsset,
    resolvePageHref: (id) => hrefFor(id, project),
    homePageId: homePage(project)?.id,
  };
  const content = renderPageContent(page, optsRenderer);
  const active = opts.active ? ' rc-active' : '';
  return `<div class="rc-site-page rcx-page-${page.id}${active}" data-rc-page="${page.id}" style="${escapeAttr(renderPageSettings(page, { exportMode: true }))}">${content}</div>`;
}

export function elementNameMap(project) {
  const map = {};
  for (const page of project.pages) {
    for (const el of page.elements) map[el.id] = el.name || ELEMENT_LABELS[el.type] || el.type;
    for (const d of page.drawings || []) map[d.id] = d.name || 'Drawing';
  }
  return map;
}

export function buildSiteData(project, opts = {}) {
  const mode = opts.mode || 'single';
  const id = opts.currentPageId || homePage(project)?.id;
  const assets = {};
  for (const meta of project.assets) {
    if (mode === 'multi') assets[meta.id] = `assets/${assetFileName(meta)}`;
    else if (opts.assetUrls?.[meta.id]) assets[meta.id] = opts.assetUrls[meta.id];
  }
  return {
    mode,
    projectId: project.id,
    siteTitle: project.settings?.siteTitle || project.name,
    homeSlug: 'index',
    currentPageId: id,
    pages: project.pages.map((p) => ({ id: p.id, name: p.name, slug: p.slug, title: p.title })),
    elements: elementNameMap(project),
    variables: project.variables,
    assets,
  };
}

function pageScriptsFor(project, page, compiled) {
  const parts = [];
  if (compiled.global) parts.push(`/* Global scripts */\n${compiled.global}`);
  if (compiled.pages[page.id]) parts.push(`/* Page scripts: ${page.name} */\n${compiled.pages[page.id]}`);
  for (const el of page.elements) {
    if (compiled.elements[el.id]) parts.push(`/* Script for ${el.name || el.id} */\n${compiled.elements[el.id]}`);
  }
  return parts.join('\n');
}

function allScripts(project, compiled) {
  const parts = [];
  if (compiled.global) parts.push(`/* Global scripts */\n${compiled.global}`);
  for (const page of project.pages) {
    if (compiled.pages[page.id]) parts.push(`/* Page scripts: ${page.name} */\n${compiled.pages[page.id]}`);
    for (const el of page.elements) {
      if (compiled.elements[el.id]) parts.push(`/* Script for ${el.name || el.id} */\n${compiled.elements[el.id]}`);
    }
  }
  return parts.join('\n');
}

function wrapScripts(code) {
  if (!String(code || '').trim()) return '';
  return `try {\n${code}\n} catch (error) { RC.reportError(error); }\n`;
}

function faviconTag(project, opts = {}) {
  if (!project.settings?.favicon) return '';
  const value = String(project.settings.favicon);
  if (value.startsWith('data:')) return `<link rel="icon" href="${escapeAttr(value)}">`;
  if (opts.mode === 'multi') {
    const meta = project.assets.find((a) => a.id === value);
    if (meta) return `<link rel="icon" href="assets/${escapeAttr(assetFileName(meta))}">`;
  } else if (opts.assetUrls?.[value]) {
    return `<link rel="icon" href="${escapeAttr(opts.assetUrls[value])}">`;
  }
  return '';
}

function headFor(project, page, opts = {}) {
  const pageTitle = page.title || page.name || project.name;
  const title = opts.siteTitle && opts.siteTitle !== pageTitle
    ? `${pageTitle} · ${opts.siteTitle}`
    : pageTitle;
  const desc = page.metaDescription || project.settings?.siteDescription || '';
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="generator" content="DrawCode">
<title>${escapeHtml(title)}</title>${desc ? `\n<meta name="description" content="${escapeAttr(desc)}">` : ''}
${faviconTag(project, opts)}`;
}

export async function collectAssetDataUrls(project, store) {
  const urls = {};
  for (const meta of project.assets) {
    let url = store?.assetUrls?.get(meta.id);
    if (!url) {
      const blob = store?.assetBlobs?.get(meta.id);
      if (blob) {
        try { url = await blobToDataURL(blob); store?.assetUrls?.set(meta.id, url); } catch { /* ignore */ }
      }
    }
    if (url) urls[meta.id] = url;
  }
  return urls;
}

/* Preview and single-file export. */
export async function buildSingleFileHtml(project, store, opts = {}) {
  const assetUrls = await collectAssetDataUrls(project, store);
  const compiled = opts.compiled || compileProjectScripts(project);
  const siteData = buildSiteData(project, { mode: 'single', assetUrls, currentPageId: opts.currentPageId });
  const home = homePage(project);
  const bodyPages = project.pages
    .map((page) => buildPageMarkup(project, page, {
      mode: 'single',
      resolveAsset: (id) => assetUrls[id] || '',
      active: page.id === (opts.currentPageId || home?.id),
    }))
    .join('\n');
  const script = wrapScripts(allScripts(project, compiled));
  const css = buildFullCss(project);
  return `<!DOCTYPE html>
<html lang="en">
<head>
${headFor(project, opts.page || home, { assetUrls, siteTitle: project.settings?.siteTitle })}
<style>
${css}
</style>
</head>
<body class="rc-site-body"${opts.preview ? ' data-rc-preview="1"' : ''} data-page="${escapeAttr((opts.page || home)?.slug || 'index')}">
<div class="rc-site">
${bodyPages}
</div>
<script>window.__RC_SITE__=${jsonForScript(siteData)};</script>
<script>
${RUNTIME_SOURCE}
</script>
<script>
${safeInline(script)}
</script>
</body>
</html>`;
}

/* Multi-page website as files. Returns [ {path, content, binary?} ]. */
export function buildMultiPageFiles(project, store, opts = {}) {
  const compiled = opts.compiled || compileProjectScripts(project);
  const home = homePage(project);
  const siteData = buildSiteData(project, { mode: 'multi', currentPageId: home?.id });
  const files = [];
  files.push({ path: 'styles/site.css', content: buildFullCss(project) });
  files.push({ path: 'scripts/runtime.js', content: RUNTIME_SOURCE });
  for (const page of project.pages) {
    const body = buildPageMarkup(project, page, {
      mode: 'multi',
      resolveAsset: (id) => {
        const meta = project.assets.find((a) => a.id === id);
        return meta ? `assets/${assetFileName(meta)}` : '';
      },
      active: true,
    });
    const data = { ...siteData, currentPageId: page.id };
    const script = wrapScripts(pageScriptsFor(project, page, compiled));
    files.push({
      path: `${page.slug}.html`,
      content: `<!DOCTYPE html>
<html lang="en">
<head>
${headFor(project, page, { mode: 'multi', siteTitle: project.settings?.siteTitle })}
<link rel="stylesheet" href="styles/site.css">
</head>
<body class="rc-site-body rc-ready" data-page="${escapeAttr(page.slug)}">
<div class="rc-site">
${body}
</div>
<script>window.__RC_SITE__=${jsonForScript(data)};</script>
<script src="scripts/runtime.js"></script>
<script>
${safeInline(script)}
</script>
</body>
</html>`,
    });
  }
  for (const meta of project.assets) {
    const blob = store?.assetBlobs?.get(meta.id);
    if (blob) {
      files.push({ path: `assets/${assetFileName(meta)}`, blob });
    }
  }
  files.push({
    path: 'README.txt',
    content: `${project.settings?.siteTitle || project.name}\nExported from DrawCode on ${new Date().toLocaleString()}.\n\nOpen index.html in any browser — no server or internet connection required.\nPages:\n${project.pages.map((p) => `  ${p.slug}.html — ${p.name}`).join('\n')}\n`,
  });
  return files;
}

export async function buildPreviewHtml(project, store, opts = {}) {
  return buildSingleFileHtml(project, store, { ...opts, preview: true });
}
