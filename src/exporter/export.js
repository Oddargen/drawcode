/* Download/export orchestration. */
import { buildMultiPageFiles, buildSingleFileHtml, collectAssetDataUrls } from './site-builder.js';
import { compileProjectScripts } from '../blocks/compile.js';
import { validateProject, issueSummary } from './validate.js';
import { projectToPortableJson } from '../storage/project-storage.js';
import { downloadBlob, downloadText, slugify } from '../core/util.js';

export function prepareExport(project) {
  const issues = validateProject(project);
  const summary = issueSummary(issues);
  const compiled = compileProjectScripts(project);
  return { issues, summary, compiled, blocked: summary.errors > 0 };
}

function baseName(project) {
  return slugify(project.settings?.siteTitle || project.name || 'website', 'website');
}

export async function exportSingleFile(project, store, opts = {}) {
  const compiled = opts.compiled || compileProjectScripts(project);
  const html = await buildSingleFileHtml(project, store, { compiled });
  if (opts.download !== false) {
    downloadText(html, `${baseName(project)}.html`, 'text/html;charset=utf-8');
  }
  return { html, filename: `${baseName(project)}.html`, bytes: new Blob([html]).size };
}

export async function exportSinglePreviewUrl(project, store, opts = {}) {
  const compiled = opts.compiled || compileProjectScripts(project);
  const html = await buildSingleFileHtml(project, store, { compiled });
  return URL.createObjectURL(new Blob([html], { type: 'text/html' }));
}

export async function exportZip(project, store, opts = {}) {
  if (!window.JSZip) throw new Error('The ZIP library did not load. Reload the page and try again.');
  const compiled = opts.compiled || compileProjectScripts(project);
  const files = buildMultiPageFiles(project, store, { compiled });
  const zip = new window.JSZip();
  for (const file of files) {
    if (file.blob) zip.file(file.path, file.blob);
    else zip.file(file.path, String(file.content ?? ''));
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const filename = `${baseName(project)}-site.zip`;
  if (opts.download !== false) downloadBlob(blob, filename);
  return { blob, filename, bytes: blob.size, fileCount: files.length };
}

export async function exportProjectFile(project, store) {
  const payload = await projectToPortableJson(project, store);
  const filename = `${baseName(project)}.drawcode.json`;
  downloadText(JSON.stringify(payload, null, 2), filename, 'application/json');
  return { filename, bytes: new Blob([JSON.stringify(payload)]).size };
}

export async function getExportStats(project, store) {
  const assets = await collectAssetDataUrls(project, store);
  let assetBytes = 0;
  for (const meta of project.assets) assetBytes += meta.size || 0;
  return {
    pages: project.pages.length,
    elements: project.pages.reduce((n, p) => n + p.elements.length, 0),
    assets: project.assets.length,
    assetBytes,
    loadedAssets: Object.keys(assets).length,
  };
}

export { validateProject, issueSummary };
