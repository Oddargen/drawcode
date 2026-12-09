/* Find in project: search text, element names and pages, then jump to a match. */

import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { ELEMENT_LABELS } from '../elements/catalog.js';

const LIMIT = 60;

function highlight(text, query) {
  if (!query) return escapeHtml(text);
  const at = text.toLowerCase().indexOf(query);
  if (at === -1) return escapeHtml(text);
  const start = Math.max(0, at - 28);
  const before = `${start > 0 ? '…' : ''}${text.slice(start, at)}`;
  const after = text.slice(at + query.length, at + query.length + 70);
  return `${escapeHtml(before)}<mark>${escapeHtml(text.slice(at, at + query.length))}</mark>${escapeHtml(after)}`;
}

function indexProject(store) {
  const items = [];
  for (const page of store.project.pages) {
    items.push({
      kind: 'page',
      pageId: page.id,
      pageName: page.name,
      title: page.name,
      label: page.isHome ? 'Home page' : 'Page',
      text: page.isHome ? 'index' : page.slug,
      icon: 'pages',
    });
    for (const el of page.elements) {
      const props = el.props || {};
      const text = [props.text, props.brand, props.placeholder, props.alt, props.href]
        .filter((value) => typeof value === 'string' && value)
        .join(' ');
      items.push({
        kind: 'element',
        id: el.id,
        pageId: page.id,
        pageName: page.name,
        title: el.name || ELEMENT_LABELS[el.type] || el.type,
        label: ELEMENT_LABELS[el.type] || el.type,
        text,
        icon: 'square',
      });
    }
    for (const drawing of page.drawings || []) {
      items.push({
        kind: 'drawing',
        id: drawing.id,
        pageId: page.id,
        pageName: page.name,
        title: drawing.name || 'Drawing',
        label: 'Drawing',
        text: drawing.text && drawing.text !== 'Text' ? drawing.text : '',
        icon: 'pen',
      });
    }
  }
  return items;
}

function scoreItem(item, query) {
  const title = item.title.toLowerCase();
  const text = item.text.toLowerCase();
  const page = item.pageName.toLowerCase();
  if (title.startsWith(query)) return 100;
  if (title.includes(query)) return 80;
  if (text.includes(query)) return 60;
  if (page.includes(query)) return 40;
  return 0;
}

export function openFind(store, opts = {}) {
  const existing = document.querySelector('.find-backdrop');
  if (existing) { existing.remove(); return; }

  const all = indexProject(store);
  const backdrop = document.createElement('div');
  backdrop.className = 'palette-backdrop find-backdrop';
  backdrop.innerHTML = `
    <div class="palette find-panel" role="dialog" aria-modal="true" aria-label="Find in project">
      <div class="palette-input-row">
        ${icon('search')}
        <input class="palette-input find-input" type="text" placeholder="Find text, element names and pages" autocomplete="off" spellcheck="false" aria-label="Find in project">
        <kbd>Esc</kbd>
      </div>
      <div class="palette-list find-list" role="listbox" aria-label="Matches"></div>
      <div class="palette-foot"><span>Enter to jump to a match</span><span>Every page is searched</span></div>
    </div>`;
  document.body.appendChild(backdrop);

  const input = backdrop.querySelector('.find-input');
  const list = backdrop.querySelector('.find-list');
  let shown = [];
  let active = 0;

  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey, true);
  };

  const jump = (item) => {
    if (!item) return;
    close();
    store.setCurrentPage(item.pageId);
    if (item.id) store.select([item.id]);
    opts.onJump?.(item);
  };

  const render = () => {
    const query = input.value.trim().toLowerCase();
    shown = query
      ? all
        .map((item) => ({ item, score: scoreItem(item, query) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, LIMIT)
        .map((entry) => entry.item)
      : all.filter((item) => item.kind === 'page');

    if (!shown.length) {
      list.innerHTML = `<div class="palette-empty">${query
        ? `No text, name or page matches “${escapeHtml(input.value.trim())}”.`
        : 'Type to search every page.'}</div>`;
      return;
    }

    active = Math.max(0, Math.min(active, shown.length - 1));
    list.innerHTML = shown.map((item, index) => `
      <button class="find-item${index === active ? ' active' : ''}" data-index="${index}" role="option" aria-selected="${index === active}">
        <span class="find-icon">${icon(item.icon)}</span>
        <span class="find-main">
          <span class="find-title">${highlight(item.title, query)}</span>
          <span class="find-snippet">${highlight(item.text || item.label, query)}</span>
        </span>
        <span class="find-page">${escapeHtml(item.pageName)}</span>
      </button>`).join('');
    list.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const move = (delta) => {
    if (!shown.length) return;
    active = (active + delta + shown.length) % shown.length;
    render();
  };

  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); move(1); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); move(-1); return; }
    if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); jump(shown[active]); }
  }

  input.addEventListener('input', () => { active = 0; render(); });
  list.addEventListener('click', (event) => {
    const row = event.target.closest('[data-index]');
    if (row) jump(shown[Number(row.dataset.index)]);
  });
  list.addEventListener('mousemove', (event) => {
    const row = event.target.closest('[data-index]');
    if (!row) return;
    const index = Number(row.dataset.index);
    if (index === active) return;
    active = index;
    list.querySelectorAll('[data-index]').forEach((node) => {
      const on = Number(node.dataset.index) === active;
      node.classList.toggle('active', on);
      node.setAttribute('aria-selected', String(on));
    });
  });
  backdrop.addEventListener('pointerdown', (event) => { if (event.target === backdrop) close(); });
  document.addEventListener('keydown', onKey, true);

  render();
  input.focus();
}
