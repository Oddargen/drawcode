/* Left sidebar: element library, drawing tools, pages, layers, assets and components. */
import { CATEGORIES, CATALOG_BY_TYPE, createElement, createDrawing, elementById } from '../elements/catalog.js';
import { createPage, uniqueSlug, uniqueElementName, nextZ } from '../core/model.js';
import { icon } from './icons.js';
import { escapeHtml, deepClone, uid, formatBytes, truncate, downloadUrl } from '../core/util.js';
import { toast, confirmDialog, promptDialog, openModal } from './dialog.js';
import { uploadFiles, removeAsset, assetPreviewTile } from './asset-picker.js';
import { openTemplatesDialog } from '../templates/templates.js';
import { BLOCK_COLORS } from '../blocks/definitions.js';

const DRAW_TOOLS = [
  { id: 'pencil', label: 'Pencil', icon: 'pencil', hint: 'Draw freehand lines' },
  { id: 'marker', label: 'Marker', icon: 'pen', hint: 'Draw thick lines' },
  { id: 'rect', label: 'Rectangle', icon: 'square', hint: 'Drag a rectangle' },
  { id: 'roundrect', label: 'Rounded', icon: 'square', hint: 'Drag a rounded rectangle' },
  { id: 'ellipse', label: 'Ellipse', icon: 'circle', hint: 'Drag an ellipse' },
  { id: 'circle', label: 'Circle', icon: 'circle', hint: 'Drag a circle' },
  { id: 'line', label: 'Line', icon: 'minus', hint: 'Drag a straight line' },
  { id: 'arrow', label: 'Arrow', icon: 'arrow-up-right', hint: 'Drag an arrow' },
  { id: 'polygon', label: 'Polygon', icon: 'shapes', hint: 'Drag a regular polygon' },
  { id: 'text', label: 'Text', icon: 'type', hint: 'Click to place text' },
];

const PANEL_META = {
  elements: { title: 'Elements', icon: 'plus-square', placeholder: 'Search elements…' },
  draw: { title: 'Drawing', icon: 'pen', placeholder: '' },
  pages: { title: 'Pages', icon: 'pages', placeholder: 'Search pages…' },
  layers: { title: 'Layers', icon: 'layers', placeholder: 'Search layers…' },
  assets: { title: 'Assets', icon: 'image', placeholder: 'Search assets…' },
  components: { title: 'Components', icon: 'component', placeholder: 'Search components…' },
  templates: { title: 'Templates', icon: 'sparkles', placeholder: 'Search templates…' },
};

const COLOR_SWATCHES = ['#6c5cff', '#4f8cff', '#22c1a4', '#f25f8b', '#f7b13d', '#ff8a3d', '#a56bff', '#111827', '#5b6474', '#ffffff'];

export class LeftPanel {
  constructor(store, canvas) {
    this.store = store;
    this.canvas = canvas;
    this.panel = 'elements';
    this.query = '';
    this.body = document.getElementById('leftPanelBody');
    this.title = document.getElementById('leftPanelTitle');
    this.count = document.getElementById('leftPanelCount');
    this.footer = document.getElementById('leftPanelFooter');
    this.searchWrap = document.getElementById('leftSearchWrap');
    this.search = document.getElementById('leftSearch');
  }

  mount() {
    document.querySelectorAll('#rail [data-panel]').forEach((btn) => {
      btn.addEventListener('click', () => this.setPanel(btn.dataset.panel));
    });
    this.search.addEventListener('input', () => {
      this.query = this.search.value.trim().toLowerCase();
      this.renderBody();
    });
    this.store.on('change', () => {
      if (['pages', 'layers', 'assets', 'components'].includes(this.panel) && !this.isEditingField()) this.renderBody();
      if (this.panel === 'elements') this.renderHeader();
    });
    this.store.on('page', () => { if (this.panel !== 'elements') this.renderBody(); });
    this.store.on('selection', () => {
      if (this.panel === 'components') this.renderFooter();
      if (this.panel === 'assets') this.renderBody();
    });
    this.render();
    return this;
  }

  isEditingField() {
    const active = document.activeElement;
    return active && this.body.contains(active) && active.matches('input, textarea, select');
  }

  setPanel(panel) {
    if (!PANEL_META[panel]) return;
    this.panel = panel;
    this.query = '';
    this.search.value = '';
    document.querySelectorAll('#rail [data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === panel));
    this.render();
    if (panel === 'templates') openTemplatesDialog(this.store);
  }

  render() {
    const meta = PANEL_META[this.panel];
    if (this.title) this.title.textContent = meta.title;
    if (this.searchWrap) this.searchWrap.style.display = meta.placeholder ? '' : 'none';
    if (this.search) this.search.placeholder = meta.placeholder || '';
    this.renderHeader();
    this.renderBody();
    this.renderFooter();
  }

  renderHeader() {
    const count = this.count;
    if (!count) return;
    const stats = this.store.project.pages.length;
    if (this.panel === 'elements') count.textContent = `${CATEGORIES.reduce((n, c) => n + c.items.length, 0)} types`;
    else if (this.panel === 'pages') count.textContent = `${stats} page${stats === 1 ? '' : 's'}`;
    else if (this.panel === 'layers') count.textContent = `${this.store.page.elements.length + (this.store.page.drawings?.length || 0)} items`;
    else if (this.panel === 'assets') count.textContent = `${this.store.project.assets.length} files`;
    else if (this.panel === 'components') count.textContent = `${this.store.project.components.length} saved`;
    else count.textContent = '';
  }

  renderBody() {
    const scroll = this.body.scrollTop;
    this.renderHeader();
    switch (this.panel) {
      case 'elements': this.renderElements(); break;
      case 'draw': this.renderDraw(); break;
      case 'pages': this.renderPages(); break;
      case 'layers': this.renderLayers(); break;
      case 'assets': this.renderAssets(); break;
      case 'components': this.renderComponents(); break;
      case 'templates': this.renderTemplates(); break;
      default: this.body.innerHTML = '';
    }
    this.body.scrollTop = scroll;
  }

  renderFooter() {
    const f = this.footer;
    if (!f) return;
    f.innerHTML = '';
    const addBtn = (label, action, iconName, variant = '') => {
      const b = document.createElement('button');
      b.className = `btn small ${variant}`.trim();
      b.innerHTML = `${iconName ? icon(iconName) : ''}<span>${escapeHtml(label)}</span>`;
      b.dataset.action = action;
      f.appendChild(b);
      return b;
    };
    if (this.panel === 'elements') {
      f.innerHTML = `<div class="prop-help" style="padding:4px 2px">Drag onto the canvas, or click to add at the centre.</div>`;
    } else if (this.panel === 'draw') {
      f.innerHTML = `<div class="prop-help" style="padding:4px 2px">Hold <b>Shift</b> for straight/regular shapes. Press <b>V</b> to return to Select.</div>`;
    } else if (this.panel === 'pages') {
      addBtn('New page', 'new-page', 'plus', 'primary').addEventListener('click', () => this.newPage());
    } else if (this.panel === 'layers') {
      addBtn('Group', 'group', 'component').addEventListener('click', () => {
        if (!this.store.groupSelection()) toast('Select two or more layers to group them.', { tone: 'warn' });
        else toast('Grouped selection.', { tone: 'success' });
      });
      addBtn('Ungroup', 'ungroup', 'layers').addEventListener('click', () => {
        if (!this.store.ungroupSelection()) toast('Nothing to ungroup.', { tone: 'warn' });
      });
    } else if (this.panel === 'assets') {
      addBtn('Upload', 'upload-assets', 'upload', 'primary').addEventListener('click', () => this.pickFiles());
    } else if (this.panel === 'components') {
      const b = addBtn('Create from selection', 'make-component', 'plus', 'primary');
      b.disabled = !this.store.selection.length;
      b.addEventListener('click', () => this.createComponent());
      addBtn('Manage', 'manage-components', 'settings').addEventListener('click', () => this.manageComponents());
    } else if (this.panel === 'templates') {
      addBtn('Browse all templates', 'browse-templates', 'sparkles', 'primary').addEventListener('click', () => openTemplatesDialog(this.store));
    }
  }

  /* ---------------- Elements ---------------- */
  renderElements() {
    const q = this.query;
    const groups = CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => !q || item.label.toLowerCase().includes(q) || item.type.includes(q) || cat.label.toLowerCase().includes(q)),
    })).filter((cat) => cat.items.length);
    if (!groups.length) {
      this.body.innerHTML = `<div class="el-search-empty">No elements match “${escapeHtml(this.query)}”.</div>`;
      return;
    }
    this.body.innerHTML = groups.map((cat) => `
      <div class="el-group" data-group="${cat.id}">
        <div class="el-group-head"><h3>${escapeHtml(cat.label)}</h3><span class="count">${cat.items.length}</span></div>
        <div class="el-grid">
          ${cat.items.map((item) => `<button class="el-card" draggable="true" data-add="${item.type}" title="${escapeHtml(item.label)} — click or drag to add">
            <span class="el-thumb">${icon(item.icon)}</span><span>${escapeHtml(item.label)}</span>
          </button>`).join('')}
        </div>
      </div>`).join('') + `
      <div class="el-panel-note">${icon('lightbulb')}<div><b>Tip:</b> drop an element onto the canvas to place it exactly where you want. Everything you add is real HTML.</div></div>`;

    this.body.querySelectorAll('[data-add]').forEach((card) => {
      card.addEventListener('click', () => {
        this.canvas.addElementCenter(card.dataset.add);
      });
      card.addEventListener('dragstart', (e) => {
        const type = card.dataset.add;
        e.dataTransfer.setData('application/x-drawcode-element', `element:${type}`);
        e.dataTransfer.setData('text/plain', `element:${type}`);
        e.dataTransfer.effectAllowed = 'copy';
      });
    });
    this.body.querySelectorAll('.el-group-head').forEach((head) => {
      head.addEventListener('click', () => {
        const grid = head.nextElementSibling;
        if (grid) grid.style.display = grid.style.display === 'none' ? '' : 'none';
      });
    });
  }

  /* ---------------- Draw ---------------- */
  renderDraw() {
    const s = this.store.drawSettings;
    this.body.innerHTML = `
      <div class="section-title" style="padding:0 12px">Tools</div>
      <div class="el-grid" style="grid-template-columns:repeat(3,1fr)">
        ${DRAW_TOOLS.map((t) => `<button class="el-card ${this.store.tool === 'draw' && s.tool === t.id ? 'active' : ''}" data-draw="${t.id}" title="${escapeHtml(t.hint)}">
          <span class="el-thumb">${icon(t.icon)}</span><span>${escapeHtml(t.label)}</span>
        </button>`).join('')}
      </div>
      <div style="padding:0 12px 8px"><button class="btn small block" data-select-tool>${icon('cursor')}<span>Back to Select tool</span></button></div>
      <div class="page-settings" style="border-top:1px solid var(--border-soft);padding:10px 12px">
        <h3>Style</h3>
        <div class="field"><label>Stroke color</label><div class="color-row">
          <input type="color" data-draw-field="stroke" value="${escapeHtml(s.stroke)}">
          <input class="input" data-draw-field="stroke" value="${escapeHtml(s.stroke)}">
        </div></div>
        <div class="swatches">${COLOR_SWATCHES.map((c) => `<button class="swatch" data-stroke="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>
        <div class="field"><label>Fill color</label><div class="color-row">
          <input type="color" data-draw-field="fill" value="${s.fill === 'none' ? '#ffffff' : s.fill}">
          <input class="input" data-draw-field="fill" value="${escapeHtml(s.fill)}">
          <button class="icon-btn small" data-fill-none title="No fill">${icon('x')}</button>
        </div></div>
        <div class="prop-grid">
          <div class="field"><label>Stroke width</label><input class="input" type="number" min="1" max="30" step="1" data-draw-field="strokeWidth" value="${s.strokeWidth}"></div>
          <div class="field"><label>Opacity</label><input class="input" type="number" min="0.1" max="1" step="0.05" data-draw-field="opacity" value="${s.opacity}"></div>
        </div>
        <div class="prop-grid">
          <div class="field"><label>Line style</label><select class="select" data-draw-field="dash">
            <option value="solid" ${s.dash === 'solid' ? 'selected' : ''}>Solid</option>
            <option value="dashed" ${s.dash === 'dashed' ? 'selected' : ''}>Dashed</option>
            <option value="dotted" ${s.dash === 'dotted' ? 'selected' : ''}>Dotted</option>
          </select></div>
          <div class="field"><label>Sides (polygon)</label><input class="input" type="number" min="3" max="12" data-draw-field="polygonSides" value="${s.polygonSides || 5}"></div>
        </div>
        <div class="field"><label>Corner radius (rounded rect)</label><input class="input" type="number" min="0" max="40" data-draw-field="radius" value="${s.radius || 0}"></div>
      </div>
      <div class="el-panel-note">${icon('pen')}<div>Drawings are real SVG objects. They export as sharp vectors at any screen size.</div></div>`;
    this.body.querySelectorAll('[data-draw]').forEach((b) => b.addEventListener('click', () => {
      this.store.drawSettings.tool = b.dataset.draw;
      this.store.setTool('draw');
      this.renderDraw();
      toast(`${DRAW_TOOLS.find((t) => t.id === b.dataset.draw)?.label || 'Draw'} tool selected — drag on the page.`, { duration: 1800 });
    }));
    this.body.querySelector('[data-select-tool]')?.addEventListener('click', () => {
      this.store.setTool('select');
      this.renderDraw();
    });
    this.body.querySelectorAll('[data-stroke]').forEach((b) => b.addEventListener('click', () => {
      this.store.drawSettings.stroke = b.dataset.stroke;
      this.renderDraw();
    }));
    this.body.querySelector('[data-fill-none]')?.addEventListener('click', () => {
      this.store.drawSettings.fill = 'none';
      this.renderDraw();
    });
    this.body.querySelectorAll('[data-draw-field]').forEach((input) => {
      const apply = () => {
        const key = input.dataset.drawField;
        let value = input.value;
        if (['strokeWidth', 'opacity', 'radius', 'polygonSides'].includes(key)) value = Number(value);
        this.store.drawSettings[key] = value;
        const sibling = this.body.querySelectorAll(`[data-draw-field="${key}"]`);
        sibling.forEach((sib) => { if (sib !== input) sib.value = input.value; });
      };
      input.addEventListener('input', apply);
      input.addEventListener('change', apply);
    });
  }

  /* ---------------- Pages ---------------- */
  renderPages() {
    const store = this.store;
    const q = this.query;
    const pages = store.project.pages.filter((p) => !q || p.name.toLowerCase().includes(q) || p.slug.includes(q));
    this.body.innerHTML = `<div class="page-list">${pages.map((p) => `
      <div class="page-row ${p.id === store.currentPageId ? 'active' : ''}" data-page="${p.id}">
        <span class="page-icon">${icon(p.isHome ? 'home' : 'file')}</span>
        <span class="page-name">${escapeHtml(p.name)}</span>
        <span class="page-slug">${p.isHome ? 'index' : escapeHtml(p.slug)}</span>
        <span class="page-actions">
          <button class="icon-btn" data-duplicate="${p.id}" title="Duplicate page">${icon('copy')}</button>
          <button class="icon-btn" data-rename="${p.id}" title="Rename page">${icon('pencil')}</button>
          ${store.project.pages.length > 1 ? `<button class="icon-btn danger" data-delete="${p.id}" title="Delete page">${icon('trash')}</button>` : ''}
        </span>
      </div>`).join('')}</div>
      <div class="page-settings">
        <h3>Page settings</h3>
        ${store.selection.length ? `<div class="prop-help">Select nothing on the canvas to edit page settings in the right panel, or click the page row above.</div>` : `<div class="prop-help">Page settings are shown in the right panel.</div>`}
        <button class="btn small block" data-home-page>${icon('home')}<span>Set current page as Home</span></button>
      </div>`;
    this.body.querySelectorAll('[data-page]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this.store.setCurrentPage(row.dataset.page);
      });
      row.addEventListener('dblclick', () => this.renamePage(row.dataset.page));
    });
    this.body.querySelectorAll('[data-duplicate]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.duplicatePage(b.dataset.duplicate); }));
    this.body.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.renamePage(b.dataset.rename); }));
    this.body.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.deletePage(b.dataset.delete); }));
    this.body.querySelector('[data-home-page]')?.addEventListener('click', () => this.setHomePage(store.currentPageId));
  }

  async newPage() {
    const name = await promptDialog({ title: 'New page', label: 'Page name', value: `Page ${this.store.project.pages.length + 1}`, confirmLabel: 'Create page', icon: 'plus' });
    if (!name) return;
    const page = createPage(name.trim() || 'Page');
    page.slug = uniqueSlug(this.store.project, name);
    this.store.mutate((project, store) => {
      project.pages.push(page);
    }, { label: 'Add page', source: 'pages' });
    this.store.setCurrentPage(page.id);
    toast(`Added page “${page.name}”.`, { tone: 'success' });
  }

  async renamePage(pageId) {
    const page = this.store.project.pages.find((p) => p.id === pageId);
    if (!page) return;
    const name = await promptDialog({ title: 'Rename page', label: 'Page name', value: page.name, icon: 'pencil' });
    if (!name || name.trim() === page.name) return;
    this.store.mutate((project) => {
      const p = project.pages.find((x) => x.id === pageId);
      p.name = name.trim();
      if (!p.title || p.title === page.name) p.title = p.name;
      if (!p.isHome) {
        const slugs = new Set(project.pages.filter((x) => x.id !== p.id).map((x) => x.isHome ? 'index' : x.slug));
        let slug = uniqueSlug(project, p.name, p.id);
        if (slugs.has(slug)) { let i = 2; while (slugs.has(`${slug}-${i}`)) i++; slug = `${slug}-${i}`; }
        p.slug = slug;
      }
    }, { label: 'Rename page', source: 'pages' });
  }

  async duplicatePage(pageId) {
    const page = this.store.project.pages.find((p) => p.id === pageId);
    if (!page) return;
    const clone = deepClone(page);
    clone.id = uid('pg');
    clone.name = `${page.name} copy`;
    clone.title = `${page.title || page.name} copy`;
    clone.isHome = false;
    clone.slug = uniqueSlug(this.store.project, clone.name);
    clone.scripts = { workspace: deepClone(page.scripts?.workspace || null) };
    const idMap = new Map();
    for (const el of clone.elements) { const nid = uid('el'); idMap.set(el.id, nid); el.id = nid; }
    for (const d of clone.drawings || []) { const nid = uid('dr'); idMap.set(d.id, nid); d.id = nid; }
    for (const el of clone.elements) {
      if (el.props?.pageId && idMap.has(el.props.pageId)) el.props.pageId = idMap.get(el.props.pageId);
    }
    this.store.mutate((project) => { project.pages.push(clone); }, { label: 'Duplicate page', source: 'pages' });
    this.store.setCurrentPage(clone.id);
    toast(`Duplicated “${page.name}”.`, { tone: 'success' });
  }

  async deletePage(pageId) {
    const store = this.store;
    if (store.project.pages.length <= 1) { toast('A website needs at least one page.', { tone: 'warn' }); return; }
    const page = store.project.pages.find((p) => p.id === pageId);
    if (!page) return;
    const ok = await confirmDialog({
      title: 'Delete page?',
      message: `Delete “${escapeHtml(page.name)}” and all of its ${page.elements.length} elements? This can be undone with Ctrl+Z.`,
      confirmLabel: 'Delete page', danger: true, icon: 'trash',
    });
    if (!ok) return;
    store.mutate((project, s) => {
      project.pages = project.pages.filter((p) => p.id !== pageId);
      if (!project.pages.some((p) => p.isHome)) {
        project.pages[0].isHome = true;
        project.pages[0].slug = 'index';
      }
      if (s.currentPageId === pageId) s.currentPageId = project.pages[0].id;
    }, { label: 'Delete page', source: 'pages' });
    if (store.currentPageId === pageId) store.setCurrentPage(store.project.pages[0].id);
    toast(`Deleted “${page.name}”.`, { tone: 'info' });
  }

  setHomePage(pageId) {
    this.store.mutate((project) => {
      for (const p of project.pages) {
        if (p.id === pageId) { p.isHome = true; p.slug = 'index'; }
        else if (p.isHome) {
          p.isHome = false;
          const slugs = new Set(project.pages.filter((x) => x.id !== p.id).map((x) => x.isHome ? 'index' : x.slug));
          let slug = uniqueSlug(project, p.name, p.id);
          if (slugs.has(slug)) { let i = 2; while (slugs.has(`${slug}-${i}`)) i++; slug = `${slug}-${i}`; }
          p.slug = slug;
        }
      }
    }, { label: 'Set home page', source: 'pages' });
    toast('Home page updated.', { tone: 'success' });
  }

  /* ---------------- Layers ---------------- */
  renderLayers() {
    const store = this.store;
    const q = this.query;
    const items = [
      ...store.page.elements.map((el) => ({ ...el, kind: 'element' })),
      ...(store.page.drawings || []).map((d) => ({ ...d, kind: 'drawing' })),
    ].sort((a, b) => (b.z || 0) - (a.z || 0));
    const filtered = q ? items.filter((i) => (i.name || i.type).toLowerCase().includes(q)) : items;
    if (!filtered.length) {
      this.body.innerHTML = `<div class="empty-state"><div class="big-icon">${icon('layers')}</div><strong>This page is empty</strong><p>Add elements from the Elements panel to see them here.</p></div>`;
      return;
    }
    this.body.innerHTML = `<div class="layer-list">${filtered.map((item) => {
      const selected = store.isSelected(item.id);
      const iconName = item.kind === 'drawing'
        ? (DRAW_TOOLS.find((t) => (t.id === item.type || (t.id === 'pencil' && item.type === 'path')))?.icon || 'pen')
        : (CATALOG_BY_TYPE[item.type]?.icon || 'square');
      return `<div class="layer-row ${selected ? 'active' : ''} ${item.visible === false ? 'is-hidden' : ''} ${item.locked ? 'is-locked' : ''}" data-layer="${item.id}">
        <span class="layer-icon">${icon(iconName)}</span>
        <span class="layer-name" data-name>${escapeHtml(item.name || item.type)}</span>
        <span class="layer-actions">
          <button data-z="up" title="Bring forward">${icon('chevron-up')}</button>
          <button data-z="down" title="Send backward">${icon('chevron-down')}</button>
          <button data-visible title="${item.visible === false ? 'Show' : 'Hide'}">${icon(item.visible === false ? 'eye-off' : 'eye')}</button>
          <button data-lock title="${item.locked ? 'Unlock' : 'Lock'}">${icon(item.locked ? 'lock' : 'unlock')}</button>
          <button data-remove title="Delete">${icon('trash')}</button>
        </span>
      </div>`;
    }).join('')}</div>`;
    this.body.querySelectorAll('[data-layer]').forEach((row) => {
      const id = row.dataset.layer;
      row.addEventListener('click', (e) => {
        if (e.target.closest('button, input')) return;
        if (e.shiftKey) store.select([id], { toggle: true });
        else store.select(store.getGroupMembers(id));
      });
      row.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        const nameEl = row.querySelector('[data-name]');
        const item = elementById(store.project, id);
        if (!item || !nameEl) return;
        const input = document.createElement('input');
        input.value = item.name || '';
        nameEl.textContent = '';
        nameEl.appendChild(input);
        input.focus(); input.select();
        const commit = () => {
          const value = input.value.trim();
          if (value && value !== item.name) {
            store.mutate((project) => {
              const target = elementById(project, id);
              if (target) target.name = value;
            }, { label: 'Rename layer', ids: [id] });
          } else this.renderLayers();
        };
        input.addEventListener('blur', commit);
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') input.blur();
          if (ev.key === 'Escape') { input.value = item.name || ''; input.blur(); }
        });
      });
      row.querySelector('[data-z="up"]')?.addEventListener('click', () => this.reorder(id, 1));
      row.querySelector('[data-z="down"]')?.addEventListener('click', () => this.reorder(id, -1));
      row.querySelector('[data-visible]')?.addEventListener('click', () => this.toggleVisible(id));
      row.querySelector('[data-lock]')?.addEventListener('click', () => this.toggleLock(id));
      row.querySelector('[data-remove]')?.addEventListener('click', () => {
        store.select([id]);
        store.deleteSelection();
      });
    });
  }

  reorder(id, delta) {
    this.store.mutate((project, store) => {
      const all = [...store.page.elements, ...(store.page.drawings || [])].sort((a, b) => a.z - b.z);
      const index = all.findIndex((i) => i.id === id);
      if (index < 0) return;
      const target = Math.max(0, Math.min(all.length - 1, index + delta));
      const [item] = all.splice(index, 1);
      all.splice(target, 0, item);
      all.forEach((entry, i) => { entry.z = i + 1; });
    }, { label: 'Reorder layer', ids: [id] });
  }

  toggleVisible(id) {
    this.store.mutate((project, store) => {
      const item = [...store.page.elements, ...(store.page.drawings || [])].find((i) => i.id === id);
      if (item) item.visible = item.visible === false;
    }, { label: 'Toggle visibility', ids: [id] });
  }

  toggleLock(id) {
    this.store.mutate((project, store) => {
      const item = [...store.page.elements, ...(store.page.drawings || [])].find((i) => i.id === id);
      if (item) item.locked = !item.locked;
    }, { label: 'Toggle lock', ids: [id] });
  }

  /* ---------------- Assets ---------------- */
  renderAssets() {
    const store = this.store;
    const q = this.query;
    const assets = store.project.assets.filter((a) => !q || a.name.toLowerCase().includes(q) || a.kind.includes(q));
    this.body.innerHTML = `
      <div class="asset-toolbar"><button class="btn small primary" data-asset-upload>${icon('upload')}<span>Upload</span></button>
        <input type="file" hidden multiple accept="image/*,audio/*,video/*" data-asset-file>
      </div>
      <div class="dropzone" data-asset-dropzone>Drop images, audio or video here</div>
      ${assets.length ? `<div class="asset-grid">${assets.map((a) => `
        <div class="asset-card" data-asset="${a.id}" title="${escapeHtml(a.name)}">
          <div class="asset-thumb">${assetPreviewTile(store, a)}</div>
          <div class="asset-meta"><div class="asset-name">${escapeHtml(a.name)}</div><div class="asset-size">${formatBytes(a.size)}</div></div>
          <span class="asset-type-badge">${a.kind}</span>
          <div class="asset-actions">
            <button data-insert title="Use asset">${icon('plus')}</button>
            <button data-rename-asset title="Rename">${icon('pencil')}</button>
            <button data-delete-asset title="Delete">${icon('trash')}</button>
          </div>
        </div>`).join('')}</div>`
      : `<div class="empty-state"><div class="big-icon">${icon('image')}</div><strong>No assets yet</strong><p>Upload images, audio or video. Files stay on your computer.</p></div>`}`;
    const fileInput = this.body.querySelector('[data-asset-file]');
    this.body.querySelector('[data-asset-upload]')?.addEventListener('click', () => fileInput.click());
    fileInput?.addEventListener('change', () => uploadFiles(store, fileInput.files));
    const dropzone = this.body.querySelector('[data-asset-dropzone]');
    dropzone?.addEventListener('click', () => fileInput.click());
    dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('over'); });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('over'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault(); dropzone.classList.remove('over');
      uploadFiles(store, e.dataTransfer.files);
    });
    this.body.querySelectorAll('[data-asset]').forEach((card) => {
      const id = card.dataset.asset;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.asset-actions')) return;
        this.useAsset(id);
      });
      card.querySelector('[data-insert]')?.addEventListener('click', () => this.useAsset(id));
      card.querySelector('[data-rename-asset]')?.addEventListener('click', async () => {
        const meta = store.project.assets.find((a) => a.id === id);
        const name = await promptDialog({ title: 'Rename asset', label: 'File name', value: meta.name, icon: 'pencil' });
        if (name) {
          store.mutate((project) => {
            const target = project.assets.find((a) => a.id === id);
            if (target) target.name = name;
          }, { label: 'Rename asset' });
        }
      });
      card.querySelector('[data-delete-asset]')?.addEventListener('click', async () => {
        const meta = store.project.assets.find((a) => a.id === id);
        const ok = await confirmDialog({
          title: 'Delete asset?',
          message: `Remove “${escapeHtml(meta.name)}” from your project? Elements using it will show a placeholder.`,
          confirmLabel: 'Delete', danger: true, icon: 'trash',
        });
        if (ok) removeAsset(store, id);
      });
    });
  }

  useAsset(id) {
    const store = this.store;
    const meta = store.project.assets.find((a) => a.id === id);
    if (!meta) return;
    const selected = store.selection.length === 1 ? store.selectedAny() : null;
    if (selected && selected.type === 'image' && meta.kind === 'image') {
      store.mutate((project) => {
        const el = elementById(project, selected.id);
        if (el) { el.props.assetId = id; el.props.src = `asset:${id}`; }
      }, { label: 'Set image', ids: [selected.id] });
      toast('Image applied to selection.', { tone: 'success' });
      return;
    }
    if (selected && selected.type === 'video' && meta.kind === 'video') {
      store.mutate((project) => {
        const el = elementById(project, selected.id);
        if (el) { el.props.assetId = id; el.props.src = `asset:${id}`; }
      }, { label: 'Set video', ids: [selected.id] });
      return;
    }
    if (meta.kind === 'image') {
      const el = createElement('image', { props: { assetId: id, src: `asset:${id}`, alt: meta.name } });
      this.insertElement(el);
    } else if (meta.kind === 'video') {
      const el = createElement('video', { props: { assetId: id, src: `asset:${id}` } });
      this.insertElement(el);
    } else {
      toast('Use audio in Logic → Actions → Play sound.', { tone: 'info' });
    }
  }

  insertElement(el) {
    const store = this.store;
    const w = Math.min(el.w, store.deviceWidth - 80);
    el.x = Math.round((store.deviceWidth - w) / 2);
    el.y = Math.round(Math.max(80, this.canvas.pageHeight() / 3));
    el.w = w;
    store.mutate((project, s) => {
      el.name = uniqueElementName(s.page, el.name);
      el.z = nextZ(s.page);
      s.page.elements.push(el);
    }, { label: `Add ${el.type}`, ids: [el.id] });
    store.select([el.id]);
  }

  pickFiles() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'image/*,audio/*,video/*';
    input.addEventListener('change', () => uploadFiles(this.store, input.files));
    input.click();
  }

  /* ---------------- Components ---------------- */
  renderComponents() {
    const store = this.store;
    const components = store.project.components;
    const q = this.query;
    const filtered = components.filter((c) => !q || c.name.toLowerCase().includes(q));
    this.body.innerHTML = filtered.length ? filtered.map((c) => `
      <div class="comp-card" data-component="${c.id}">
        <div class="comp-thumb">${icon('component')}</div>
        <div class="comp-info"><div class="comp-name">${escapeHtml(c.name)}</div><div class="comp-meta">${c.entities.length} item${c.entities.length === 1 ? '' : 's'}</div></div>
        <div class="comp-actions">
          <button class="icon-btn small" data-insert-comp title="Insert">${icon('plus')}</button>
          <button class="icon-btn small" data-rename-comp title="Rename">${icon('pencil')}</button>
          <button class="icon-btn small" data-delete-comp title="Delete">${icon('trash')}</button>
        </div>
      </div>`).join('') : `<div class="empty-state"><div class="big-icon">${icon('component')}</div><strong>No components saved</strong><p>Select elements on the canvas and save them as a reusable component.</p></div>`;
    this.body.querySelectorAll('[data-insert-comp]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.insertComponent(b.closest('[data-component]').dataset.component);
    }));
    this.body.querySelectorAll('[data-component]').forEach((card) => {
      card.addEventListener('dblclick', () => this.insertComponent(card.dataset.component));
    });
    this.body.querySelectorAll('[data-rename-comp]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = b.closest('[data-component]').dataset.component;
      const comp = store.project.components.find((c) => c.id === id);
      const name = await promptDialog({ title: 'Rename component', label: 'Component name', value: comp.name, icon: 'component' });
      if (name) store.mutate((project) => { const c = project.components.find((x) => x.id === id); if (c) c.name = name; }, { label: 'Rename component' });
    }));
    this.body.querySelectorAll('[data-delete-comp]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = b.closest('[data-component]').dataset.component;
      const ok = await confirmDialog({ title: 'Delete component?', message: 'The saved component will be removed. Elements already placed on pages stay.', confirmLabel: 'Delete', danger: true });
      if (ok) store.mutate((project) => { project.components = project.components.filter((c) => c.id !== id); }, { label: 'Delete component' });
    }));
  }

  createComponent() {
    const store = this.store;
    const selected = store.selectedEntities();
    if (!selected.length) { toast('Select something first.', { tone: 'warn' }); return; }
    const minX = Math.min(...selected.map((e) => e.x));
    const minY = Math.min(...selected.map((e) => e.y));
    const maxX = Math.max(...selected.map((e) => e.x + e.w));
    const maxY = Math.max(...selected.map((e) => e.y + e.h));
    promptDialog({ title: 'Save component', label: 'Component name', value: 'My component', icon: 'component', confirmLabel: 'Save component' }).then((name) => {
      if (!name) return;
      const entities = selected.map((entity) => {
        const clone = deepClone(entity);
        clone.x -= minX; clone.y -= minY;
        return clone;
      });
      const component = {
        id: uid('cmp'), name: name.trim() || 'Component',
        width: maxX - minX, height: maxY - minY,
        entities, createdAt: Date.now(),
      };
      store.mutate((project) => project.components.push(component), { label: 'Save component' });
      toast(`Saved “${component.name}”.`, { tone: 'success' });
    });
  }

  insertComponent(id) {
    const store = this.store;
    const comp = store.project.components.find((c) => c.id === id);
    if (!comp) return;
    const baseX = Math.round((store.deviceWidth - comp.width) / 2);
    const baseY = Math.round(Math.max(70, this.canvas.pageHeight() / 3));
    const ids = [];
    store.mutate((project, s) => {
      for (const entity of comp.entities) {
        const clone = deepClone(entity);
        const isDrawing = clone.kind === 'drawing';
        delete clone.kind;
        clone.id = isDrawing ? uid('dr') : uid('el');
        clone.x += baseX; clone.y += baseY;
        clone.name = uniqueElementName(s.page, clone.name || 'Component item');
        clone.z = nextZ(s.page);
        if (isDrawing) s.page.drawings.push(clone);
        else s.page.elements.push(clone);
        ids.push(clone.id);
      }
    }, { label: 'Insert component', source: 'component' });
    store.select(ids);
    toast(`Inserted “${comp.name}”.`, { tone: 'success' });
  }

  async manageComponents() {
    if (!this.store.project.components.length) { toast('No components saved yet.', { tone: 'info' }); return; }
    toast(`${this.store.project.components.length} component${this.store.project.components.length === 1 ? '' : 's'} saved. Double-click one to insert it.`, { tone: 'info' });
  }

  /* ---------------- Templates ---------------- */
  renderTemplates() {
    this.body.innerHTML = `<div class="el-panel-note">${icon('sparkles')}<div>Templates replace your current project with a complete, editable website. Use the button below to browse all 11 designs.</div></div>
      <div style="padding:0 12px"><button class="btn block primary" data-browse-templates>${icon('sparkles')}<span>Browse templates</span></button></div>`;
    this.body.querySelector('[data-browse-templates]')?.addEventListener('click', () => openTemplatesDialog(this.store));
  }
}
