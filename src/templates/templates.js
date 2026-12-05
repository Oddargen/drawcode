/* Template gallery: start from one of eleven complete websites. */
import { TEMPLATES } from './catalog-data.js';
import { buildTemplate } from './builder.js';
import { saveProjectRecord } from '../storage/project-storage.js';
import { openModal, toast } from '../ui/dialog.js';
import { icon } from '../ui/icons.js';
import { escapeHtml } from '../core/util.js';

const CATEGORIES = ['All', ...Array.from(new Set(TEMPLATES.map((t) => t.category)))];

function thumbArt(tpl) {
  const cls = tpl.thumbClass || '';
  if (cls === 'dashboard') {
    return `<div class="ta-card" style="right:12px;top:24px;width:72px;height:52px"></div>
      <div class="ta-chart"><i style="height:38%"></i><i style="height:62%"></i><i style="height:48%"></i><i style="height:86%"></i><i style="height:70%"></i></div>`;
  }
  if (cls === 'portfolio') {
    return `<div class="ta-img"></div><div class="ta-card" style="left:14px;bottom:12px;width:54px;height:22px"></div>`;
  }
  if (cls === 'shop') {
    return `<div class="ta-img"></div><div class="ta-card" style="left:14px;bottom:12px;width:64px;height:20px"></div>`;
  }
  return `<div class="ta-img" style="right:12px;top:26px;width:68px;height:64px"></div>`;
}

export function openTemplatesDialog(store) {
  const body = document.createElement('div');
  let category = 'All';
  let modal = null;
  let busy = false;

  const render = () => {
    const list = category === 'All' ? TEMPLATES : TEMPLATES.filter((t) => t.category === category);
    body.innerHTML = `
      <div class="dialog-note">${icon('sparkles')}<div><b>Start with a complete website.</b> Every template has three linked pages, a desktop layout, tablet and phone versions, and no external dependencies. Change anything you like.</div></div>
      <div class="template-tabs" data-tabs>
        ${CATEGORIES.map((c) => `<button type="button" data-cat="${escapeHtml(c)}" class="${c === category ? 'active' : ''}">${escapeHtml(c)}</button>`).join('')}
      </div>
      <div class="template-grid" data-grid>
        ${list.map((tpl) => `
          <button type="button" class="tpl-card" data-template="${tpl.id}">
            <div class="tpl-art ${tpl.thumbClass || ''}" style="background:${tpl.thumb};color:#fff">
              <div class="ta-nav"></div>
              <div class="ta-h"></div>
              <div class="ta-p"></div>
              <div class="ta-b" style="background:${tpl.palette?.accent || '#7c6cff'}"></div>
              ${thumbArt(tpl)}
            </div>
            <div class="tpl-meta">
              <span class="tpl-tag">Use</span>
              <strong>${escapeHtml(tpl.name)}</strong>
              <span>${escapeHtml(tpl.tag || tpl.category)} · 3 pages · Responsive</span>
            </div>
          </button>`).join('')}
      </div>
      <div class="dialog-note" style="margin-top:12px">${icon('info')}<div>Choosing a template opens a new project and keeps your current website saved in the Projects menu.</div></div>`;
    body.querySelectorAll('[data-cat]').forEach((btn) => btn.addEventListener('click', () => {
      category = btn.dataset.cat;
      render();
    }));
    body.querySelectorAll('[data-template]').forEach((btn) => btn.addEventListener('click', () => {
      const tpl = TEMPLATES.find((t) => t.id === btn.dataset.template);
      if (tpl && !busy) applyTemplate(tpl, btn);
    }));
  };

  const applyTemplate = async (tpl, btn) => {
    busy = true;
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<div class="tpl-art" style="display:grid;place-items:center;background:${tpl.thumb};color:#fff">${icon('refresh')}</div>
      <div class="tpl-meta"><strong>${escapeHtml(tpl.name)}</strong><span>Preparing your website…</span></div>`;
    try {
      if (store.dirty) {
        try { await saveProjectRecord(store.project); } catch (err) { console.warn('[DrawCode] Could not save previous project before template', err); }
      }
      const project = buildTemplate(tpl);
      await saveProjectRecord(project);
      store.assetUrls.clear();
      store.assetBlobs.clear();
      store.setProject(project, { savedAt: Date.now() });
      const nameInput = document.getElementById('projectName');
      if (nameInput) nameInput.value = project.name;
      document.title = `${project.name} — DrawCode`;
      modal?.close();
      toast(`“${tpl.name}” is ready. Every element is editable.`, { tone: 'success' });
      window.dispatchEvent(new CustomEvent('drawcode:project-loaded', { detail: { project } }));
    } catch (err) {
      console.error(err);
      busy = false;
      btn.disabled = false;
      btn.innerHTML = original;
      toast('Could not create the template: ' + (err.message || err), { tone: 'error' });
    }
  };

  render();
  modal = openModal({
    title: 'Templates',
    subtitle: 'Eleven complete websites you can make your own.',
    icon: 'sparkles',
    size: 'lg',
    body,
    buttons: [{ label: 'Close', onClick: () => {} }],
  });
  return modal;
}
