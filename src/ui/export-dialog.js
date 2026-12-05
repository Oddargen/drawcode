/* Export dialog: validation, single-file HTML, ZIP website and project backup. */
import { prepareExport, exportSingleFile, exportZip, exportProjectFile, getExportStats } from '../exporter/export.js';
import { icon } from './icons.js';
import { escapeHtml, formatBytes } from '../core/util.js';
import { openModal, toast } from './dialog.js';

const LEVEL_ICON = { error: 'alert-circle', warning: 'alert-triangle', info: 'info' };
const LEVEL_LABEL = { error: 'Error', warning: 'Warning', info: 'Note' };

export async function openExportDialog(store) {
  const { issues, summary, compiled, blocked } = prepareExport(store.project);
  const stats = await getExportStats(store.project, store);
  const siteName = store.project.settings?.siteTitle || store.project.name || 'website';
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="export-section-title">Website summary</div>
    <div class="flex" style="align-items:center;gap:12px">
      <div style="width:42px;height:42px;border-radius:10px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)">${icon('globe')}</div>
      <div style="min-width:0">
        <div style="font-size:13px;font-weight:700" data-site-name>${escapeHtml(siteName)}</div>
        <div style="font-size:10.5px;color:var(--faint)">Offline-ready · no server required · ${stats.pages} page${stats.pages === 1 ? '' : 's'}</div>
      </div>
    </div>
    <div class="export-stats">
      <div class="export-stat"><strong>${stats.pages}</strong><span>Pages</span></div>
      <div class="export-stat"><strong>${stats.elements}</strong><span>Objects</span></div>
      <div class="export-stat"><strong>${stats.assets}</strong><span>Assets</span></div>
      <div class="export-stat"><strong>${formatBytes(stats.assetBytes)}</strong><span>Media</span></div>
    </div>

    <div class="export-section-title">Pre-export check ${summary.total ? `<span class="pill" style="margin-left:6px">${summary.total} item${summary.total === 1 ? '' : 's'}</span>` : '<span class="pill accent" style="margin-left:6px">All clear</span>'}</div>
    <div class="export-warning-list" data-issues></div>

    <div class="export-section-title">Choose a format</div>
    <div class="radio-cards" data-formats>
      <label class="radio-card selected">
        <input type="radio" name="export-format" value="single" checked>
        <div class="rc-icon">${icon('file')}</div>
        <div class="rc-body"><strong>Single HTML file <span class="tag">Best for sharing</span></strong><span>One self-contained .html file with every page, style, script and image inside. Open it anywhere, even with no internet.</span></div>
      </label>
      <label class="radio-card">
        <input type="radio" name="export-format" value="zip">
        <div class="rc-icon">${icon('folder')}</div>
        <div class="rc-body"><strong>Website folder (.zip) <span class="tag">Best for hosting</span></strong><span>Separate HTML pages, a shared stylesheet, runtime script and an assets folder. Upload the unzipped folder to any static host.</span></div>
      </label>
      <label class="radio-card">
        <input type="radio" name="export-format" value="project">
        <div class="rc-icon">${icon('save')}</div>
        <div class="rc-body"><strong>Editable project backup (.json)</strong><span>Save your full DrawCode project with all pages, blocks and assets so you can re-import it later.</span></div>
      </label>
    </div>

    <div class="dialog-note" data-export-note>${icon('info')}<div>Exports work completely offline. Logic scripts and interactive elements keep working in the exported site.</div></div>`;

  const issueHost = body.querySelector('[data-issues]');
  if (!issues.length) {
    issueHost.innerHTML = `<div class="export-warning" style="border-color:rgba(47,211,154,.25);background:rgba(47,211,154,.05)">${icon('check-circle')}<div><strong>Looks good.</strong> No problems found. Your website is ready to export.</div></div>`;
  } else {
    issueHost.innerHTML = issues.slice(0, 40).map((issue) => {
      const page = store.project.pages.find((p) => p.id === issue.pageId);
      return `<div class="export-warning ${issue.level === 'warning' ? 'warn' : issue.level === 'error' ? 'error' : ''}">
        ${icon(LEVEL_ICON[issue.level] || 'info')}
        <div><strong>${LEVEL_LABEL[issue.level] || 'Note'}:</strong> ${escapeHtml(issue.message)}${page ? ` <span class="loc">· ${escapeHtml(page.name)}</span>` : ''}</div>
      </div>`;
    }).join('') + (issues.length > 40 ? `<div class="prop-help" style="padding:4px 2px">…and ${issues.length - 40} more.</div>` : '');
  }

  body.querySelectorAll('input[name="export-format"]').forEach((input) => {
    input.addEventListener('change', () => {
      body.querySelectorAll('.radio-card').forEach((c) => c.classList.remove('selected'));
      input.closest('.radio-card').classList.add('selected');
      const note = body.querySelector('[data-export-note]');
      if (input.value === 'zip') note.innerHTML = `${icon('info')}<div>The .zip contains separate HTML pages and an assets folder. Unzip it before opening, then double-click <b>index.html</b>.</div>`;
      else if (input.value === 'project') note.innerHTML = `${icon('shield')}<div>A project backup can be re-imported from the project menu. It includes assets, pages and visual scripts.</div>`;
      else note.innerHTML = `${icon('info')}<div>One file contains everything. It works offline and can be emailed, dropped in a chat, or uploaded anywhere.</div>`;
    });
  });

  let dialog;
  const runExport = async () => {
    const format = body.querySelector('input[name="export-format"]:checked')?.value || 'single';
    if (format !== 'project' && blocked) {
      toast('Fix the errors above before exporting.', { tone: 'error' });
      return;
    }
    const footerButtons = dialog?.modal.querySelectorAll('.modal-foot .btn') || [];
    const primary = [...footerButtons].find((b) => b.classList.contains('primary'));
    const label = primary?.innerHTML;
    if (primary) { primary.disabled = true; primary.innerHTML = `${icon('refresh')}<span>Building…</span>`; }
    try {
      let result;
      if (format === 'single') result = await exportSingleFile(store.project, store, { compiled });
      else if (format === 'zip') result = await exportZip(store.project, store, { compiled });
      else result = await exportProjectFile(store.project, store);
      if (format === 'project') toast('Project backup downloaded.', { tone: 'success' });
      else toast(`Exported ${result.filename || 'website'} (${formatBytes(result.bytes || 0)}).`, { tone: 'success' });
      if (format !== 'project') dialog?.close();
    } catch (err) {
      console.error(err);
      toast('Export failed: ' + (err.message || err), { tone: 'error' });
    } finally {
      if (primary) { primary.disabled = false; primary.innerHTML = label; }
    }
  };

  dialog = openModal({
    title: 'Export website',
    subtitle: 'Download a finished website that works offline.',
    icon: 'download',
    size: 'md',
    body,
    buttons: [
      {
        label: 'Copy HTML',
        icon: 'code',
        close: false,
        onClick: async () => {
          try {
            const { html } = await exportSingleFile(store.project, store, { compiled, download: false });
            await navigator.clipboard.writeText(html);
            toast('Website HTML copied to clipboard.', { tone: 'success' });
          } catch (err) {
            toast('Could not copy: ' + (err.message || err), { tone: 'error' });
          }
        },
      },
      { label: 'Close', onClick: () => {} },
      { label: 'Export website', variant: 'primary', icon: 'download', close: false, onClick: runExport },
    ],
  });
  return dialog;
}
