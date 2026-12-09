/* Visual programming editor built on Blockly. */
import { BLOCK_CATEGORIES, BLOCK_COLORS, ALL_BLOCK_DEFS, BLOCK_META, defineBlocks, setFieldContext } from '../blocks/definitions.js';
import { installGenerators, describeBlock } from '../blocks/generator.js';
import { createVariable } from '../core/model.js';
import { elementById } from '../elements/catalog.js';
import { icon } from './icons.js';
import { escapeHtml, deepClone } from '../core/util.js';
import { toast, confirmDialog, promptDialog, openModal } from './dialog.js';
import { ScriptEditor } from './script-editor.js';

let blocklyReady = false;

function ensureBlockly() {
  if (blocklyReady) return;
  if (!window.Blockly) throw new Error('Blockly is not available. Reload the page.');
  defineBlocks();
  installGenerators();
  blocklyReady = true;
}

function buildToolbox() {
  return {
    kind: 'categoryToolbox',
    contents: BLOCK_CATEGORIES.map((cat) => ({
      kind: 'category',
      name: cat.label,
      colour: cat.colour,
      contents: cat.blocks.map((block) => ({ kind: 'block', type: block.type })),
    })),
  };
}

function ownerStorePath(store, ownerType, ownerId) {
  if (ownerType === 'global') return store.project.globalScripts;
  if (ownerType === 'page') return store.project.pages.find((p) => p.id === ownerId)?.scripts || null;
  const el = elementById(store.project, ownerId);
  return el?.scripts || null;
}

function ownerLabel(store, ownerType, ownerId) {
  if (ownerType === 'global') return { title: 'Global Logic', subtitle: 'Runs on every page of your website', badge: 'Global' };
  if (ownerType === 'page') {
    const page = store.project.pages.find((p) => p.id === ownerId);
    return { title: page ? page.name : 'Page', subtitle: 'Runs when this page loads', badge: 'Page' };
  }
  const el = elementById(store.project, ownerId);
  return { title: el ? (el.name || el.type) : 'Element', subtitle: 'Runs when visitors interact with this element', badge: 'Element' };
}

export class LogicEditor {
  constructor(store) {
    this.store = store;
    this.root = document.getElementById('logicRoot');
    this.overlay = null;
    this.workspace = null;
    this.ownerType = 'global';
    this.ownerId = null;
    this.loading = false;
    this.saveTimer = null;
    this.sideTab = 'help';
    this.selectedBlockType = null;
    this.language = 'blocks';
    this.scriptEditor = null;
    this._onResize = null;
  }

  mount() {
    window.addEventListener('drawcode:open-logic', (e) => {
      const detail = e.detail || {};
      this.open(detail.ownerType || 'global', detail.ownerId || null);
    });
    return this;
  }

  open(ownerType = 'global', ownerId = null) {
    ensureBlockly();
    if (ownerType === 'element' && !ownerId) {
      ownerType = 'page';
      ownerId = this.store.currentPageId;
    }
    if (ownerType === 'page' && !ownerId) ownerId = this.store.currentPageId;
    this.ownerType = ownerType;
    this.ownerId = ownerId;
    this.root.innerHTML = '';
    this.overlay = document.createElement('div');
    this.overlay.className = 'logic-overlay';
    this.overlay.innerHTML = `
      <div class="logic-topbar">
        <button class="logic-back" data-close>${icon('arrow-left')}<span>Back to canvas</span></button>
        <span class="vdivider"></span>
        <div class="logic-title">
          <strong><span data-owner-title>Global Logic</span><span class="target-badge" data-owner-badge>Global</span></strong>
          <span data-owner-subtitle>Runs on every page</span>
        </div>
        <select class="select" data-target-select style="width:250px;height:30px;font-size:11.5px"></select>
        <div class="logic-langs" data-langs role="tablist" aria-label="Logic language">
          <button class="active" data-logic-lang="blocks" role="tab">Blocks</button>
          <button data-logic-lang="drawzee" role="tab">Drawzee</button>
          <button data-logic-lang="python" role="tab">Python</button>
        </div>
        <div class="logic-search-wrap logic-blocks-only">
          <label class="search-field">${icon('search')}<input type="search" data-block-search placeholder="Find a block…" autocomplete="off"></label>
          <div class="logic-search-results" data-search-results hidden></div>
        </div>
        <div class="logic-toolbar-right">
          <button class="icon-btn logic-blocks-only" data-fit title="Fit blocks to view">${icon('maximize')}</button>
          <button class="btn logic-blocks-only" data-vars>${icon('variable')}<span>Variables</span></button>
          <button class="btn logic-blocks-only" data-clear>${icon('trash')}<span>Clear</span></button>
          <span class="vdivider"></span>
          <button class="btn primary" data-close>${icon('check')}<span>Save &amp; close</span></button>
        </div>
      </div>
      <div class="logic-main">
        <div class="logic-workspace">
          <div id="blocklyDiv"></div>
          <div class="logic-empty-hint" data-empty-hint hidden>
            ${icon('blocks')}
            <h3>Start building your script</h3>
            <p>Drag a block from the left, then snap blocks together.<br>Begin with an <b>Events</b> block, such as “when clicked”.</p>
          </div>
        </div>
        <div class="logic-script-host" data-script-host hidden></div>
        <aside class="logic-side">
          <div class="logic-side-head"><h3>Learn &amp; help</h3><button class="icon-btn small" data-toggle-side title="Hide panel">${icon('chevron-right')}</button></div>
          <div class="logic-side-tabs">
            <button data-side-tab="help" class="active">Block help</button>
            <button data-side-tab="learn">Learning</button>
          </div>
          <div class="logic-side-body" data-side-body></div>
        </aside>
      </div>
      <div class="logic-statusbar">
        <span><i class="dot-status"></i> Ready</span>
        <span data-block-count>0 blocks</span>
        <span>Drag blocks to connect them</span>
        <span style="margin-left:auto">Tip: right-click a block for more options</span>
      </div>`;
    this.disposeScript();
    this.root.appendChild(this.overlay);
    this.bindChrome();
    this.injectWorkspace();
    this.renderSide();
    this.refreshTitle();
  }

  /* ---------------- Workspace lifecycle ---------------- */
  injectWorkspace() {
    const target = this.overlay.querySelector('#blocklyDiv');
    this.loading = true;
    const gridColour = getComputedStyle(document.documentElement).getPropertyValue('--canvas-dots').trim() || '#e5e3dc';
    try {
      this.workspace = window.Blockly.inject(target, {
        toolbox: buildToolbox(),
        theme: window.Blockly.Themes?.Classic,
        renderer: 'zelos',
        media: new URL('../../vendor/blockly/media/', import.meta.url).href,
        grid: { spacing: 26, length: 2, colour: gridColour, snap: true },
        zoom: { controls: true, wheel: true, startScale: 0.85, maxScale: 2.4, minScale: 0.3, scaleSpeed: 1.12, pinch: true },
        move: { scrollbars: true, drag: true, wheel: true },
        trashcan: true,
        sounds: false,
      });
    } catch (err) {
      console.error(err);
      toast('Could not start the Logic editor: ' + err.message, { tone: 'error' });
      this.close();
      return;
    }
    this.refreshFieldContext();
    const state = ownerStorePath(this.store, this.ownerType, this.ownerId)?.workspace;
    if (state && state.blocks && Array.isArray(state.blocks.blocks) && state.blocks.blocks.length) {
      try {
        window.Blockly.serialization.workspaces.load(state, this.workspace);
      } catch (err) {
        console.error('[DrawCode] Could not restore workspace', err);
        toast('Some blocks could not be restored. The workspace was kept safe.', { tone: 'warn' });
      }
    }
    this.loading = false;
    this.workspace.addChangeListener((event) => this.onWorkspaceChange(event));
    this.workspace.addChangeListener((event) => {
      if (event.type === window.Blockly.Events.SELECTED) this.onSelected(event);
    });
    this.updateEmptyHint();
    this.updateBlockCount();
    const host = this.overlay.querySelector('.logic-side');
    this._onResize = () => {
      if (!this.workspace) return;
      window.Blockly.svgResize(this.workspace);
      if (!host.classList.contains('collapsed')) this.workspace.zoomToFit?.();
    };
    window.addEventListener('resize', this._onResize);
  }

  refreshFieldContext() {
    const store = this.store;
    const page = store.page;
    const elements = [];
    for (const p of store.project.pages) {
      if (p.id !== store.currentPageId && !(this.ownerType === 'element' && elementById(store.project, this.ownerId) && p.elements.some((e) => e.id === this.ownerId))) continue;
      for (const el of p.elements) elements.push({ id: el.id, name: el.name || el.type, type: el.type, x: el.x, y: el.y });
    }
    if (this.ownerType === 'element') {
      const el = elementById(store.project, this.ownerId);
      if (el && !elements.some((e) => e.id === el.id)) elements.unshift({ id: el.id, name: el.name || el.type, type: el.type, x: el.x, y: el.y });
    }
    setFieldContext({
      ownerId: this.ownerId,
      ownerType: this.ownerType,
      pageId: page?.id || null,
      elements: elements.length ? elements : store.page.elements.map((el) => ({ id: el.id, name: el.name || el.type, type: el.type, x: el.x, y: el.y })),
      pages: store.project.pages.map((p) => ({ id: p.id, name: p.name, slug: p.slug })),
      variables: store.project.variables,
      assets: store.project.assets,
    });
  }

  onWorkspaceChange(event) {
    if (this.loading) return;
    if (event.isUiEvent) {
      if (event.type === window.Blockly.Events.TOOLBOX_ITEM_SELECT) this.onToolboxSelect(event);
      return;
    }
    this.updateBlockCount();
    this.updateEmptyHint();
    this.scheduleSave();
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), 320);
  }

  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.workspace) return;
    let state;
    try {
      state = window.Blockly.serialization.workspaces.save(this.workspace);
    } catch (err) {
      console.error('[DrawCode] Could not serialize workspace', err);
      return;
    }
    const target = ownerStorePath(this.store, this.ownerType, this.ownerId);
    if (!target) return;
    const empty = !state?.blocks?.blocks?.length;
    const previous = target.workspace;
    if (empty && !previous) return;
    if (empty) target.workspace = null;
    else target.workspace = deepClone(state);
    this.store.mutate(() => {}, { history: false, emit: false });
    this.store.emit('save', { state: this.store.saveState, lastSavedAt: this.store.lastSavedAt });
    this.store.emit('change', { source: 'logic', full: false, ids: [] });
  }

  onSelected(event) {
    const id = event.newElementId;
    if (!id || !this.workspace) { this.selectedBlockType = null; this.renderSide(); return; }
    const block = this.workspace.getBlockById(id);
    this.selectedBlockType = block ? block.type : null;
    this.renderSide();
  }

  onToolboxSelect() {
    this.updateEmptyHint();
  }

  updateEmptyHint() {
    const hint = this.overlay?.querySelector('[data-empty-hint]');
    if (!hint || !this.workspace) return;
    hint.hidden = this.workspace.getAllBlocks(false).length > 0;
  }

  updateBlockCount() {
    const el = this.overlay?.querySelector('[data-block-count]');
    if (!el || !this.workspace) return;
    const count = this.workspace.getAllBlocks(false).length;
    el.textContent = `${count} block${count === 1 ? '' : 's'}`;
  }

  /* ---------------- Script languages ---------------- */

  setLanguage(language) {
    if (!this.overlay || this.language === language) return;
    if (this.language === 'blocks') this.save();
    this.language = language;
    this.overlay.classList.toggle('is-script', language !== 'blocks');
    this.overlay.querySelectorAll('[data-logic-lang]').forEach((button) => {
      button.classList.toggle('active', button.dataset.logicLang === language);
    });
    const host = this.overlay.querySelector('[data-script-host]');
    const workspace = this.overlay.querySelector('.logic-workspace');
    const side = this.overlay.querySelector('.logic-side');
    const scriptMode = language !== 'blocks';
    host.hidden = !scriptMode;
    workspace.hidden = scriptMode;
    side.hidden = scriptMode;
    if (!scriptMode) {
      this.disposeScript();
      setTimeout(() => {
        if (!this.workspace) return;
        window.Blockly.svgResize(this.workspace);
        this.workspace.zoomToFit?.();
      }, 80);
      return;
    }
    this.openScript();
  }

  openScript() {
    const host = this.overlay?.querySelector('[data-script-host]');
    if (!host || this.language === 'blocks') return;
    this.disposeScript();
    host.innerHTML = '';
    this.scriptEditor = new ScriptEditor({
      store: this.store,
      ownerType: this.ownerType,
      ownerId: this.ownerId,
      host,
      language: this.language,
      showLanguageTabs: false,
      onLanguageChange: (language) => {
        this.overlay.querySelectorAll('[data-logic-lang]').forEach((button) => {
          button.classList.toggle('active', button.dataset.logicLang === language);
        });
      },
    }).mount();
  }

  disposeScript() {
    if (!this.scriptEditor) return;
    try { this.scriptEditor.destroy(); } catch (err) { console.warn('[DrawCode] Script editor cleanup failed', err); }
    this.scriptEditor = null;
  }

  /* ---------------- Chrome / toolbar ---------------- */
  bindChrome() {
    this.overlay.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => this.close()));
    this.overlay.querySelectorAll('[data-logic-lang]').forEach((btn) => {
      btn.addEventListener('click', () => this.setLanguage(btn.dataset.logicLang));
    });
    this.overlay.addEventListener('click', (event) => {
      if (event.target.closest('[data-close]')) this.disposeScript();
    });
    this.overlay.querySelector('[data-clear]')?.addEventListener('click', async () => {
      const count = this.workspace?.getAllBlocks(false).length || 0;
      if (!count) return;
      const ok = await confirmDialog({ title: 'Clear this workspace?', message: 'Every block in this script will be removed. You can undo this with Ctrl+Z after closing.', confirmLabel: 'Clear blocks', danger: true, icon: 'trash' });
      if (!ok || !this.workspace) return;
      this.workspace.clear();
      this.save();
      toast('Workspace cleared.', { tone: 'info' });
    });
    this.overlay.querySelector('[data-fit]')?.addEventListener('click', () => this.workspace?.zoomToFit?.());
    this.overlay.querySelector('[data-vars]')?.addEventListener('click', () => this.openVariables());
    this.overlay.querySelector('[data-toggle-side]')?.addEventListener('click', () => {
      const side = this.overlay.querySelector('.logic-side');
      side.classList.toggle('collapsed');
      setTimeout(() => { this.workspace && window.Blockly.svgResize(this.workspace); }, 200);
    });
    this.overlay.querySelectorAll('[data-side-tab]').forEach((btn) => btn.addEventListener('click', () => {
      this.sideTab = btn.dataset.sideTab;
      this.overlay.querySelectorAll('[data-side-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      this.renderSide();
    }));
    const select = this.overlay.querySelector('[data-target-select]');
    select.addEventListener('change', () => {
      this.save();
      const [type, id] = select.value.split(':');
      this.ownerType = type;
      this.ownerId = type === 'global' ? null : id || null;
      this.refreshTitle();
      this.reloadWorkspace();
      this.openScript();
    });
    const search = this.overlay.querySelector('[data-block-search]');
    search.addEventListener('input', () => this.renderSearch(search.value.trim()));
    search.addEventListener('focus', () => { if (search.value.trim()) this.renderSearch(search.value.trim()); });
    const closeSearch = (e) => {
      if (!this.overlay.querySelector('.logic-search-wrap')?.contains(e.target)) {
        this.overlay.querySelector('[data-search-results]').hidden = true;
      }
    };
    document.addEventListener('pointerdown', closeSearch);
    this._removeSearchListener = () => document.removeEventListener('pointerdown', closeSearch);
    this.overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.overlay.querySelector('.blocklyWidgetDiv:not([style*="display: none"])')) this.close();
    }, true);
    this.renderTargetSelect();
  }

  refreshTitle() {
    const meta = ownerLabel(this.store, this.ownerType, this.ownerId);
    this.overlay.querySelector('[data-owner-title]').textContent = meta.title;
    this.overlay.querySelector('[data-owner-badge]').textContent = meta.badge;
    this.overlay.querySelector('[data-owner-subtitle]').textContent = meta.subtitle;
    const select = this.overlay.querySelector('[data-target-select]');
    const value = this.ownerType === 'global' ? 'global' : `${this.ownerType}:${this.ownerId}`;
    select.value = value;
  }

  renderTargetSelect() {
    const store = this.store;
    const select = this.overlay.querySelector('[data-target-select]');
    const options = [`<option value="global">Global · all pages</option>`];
    let pageOptions = '';
    for (const page of store.project.pages) {
      pageOptions += `<option value="page:${page.id}">Page · ${escapeHtml(page.name)}</option>`;
    }
    options.push(`<optgroup label="Pages">${pageOptions}</optgroup>`);
    let elements = '';
    for (const page of store.project.pages) {
      for (const el of page.elements) {
        elements += `<option value="element:${el.id}">${escapeHtml(page.name)} · ${escapeHtml(el.name || el.type)}</option>`;
      }
    }
    options.push(`<optgroup label="Elements">${elements || '<option disabled>No elements yet</option>'}</optgroup>`);
    select.innerHTML = options.join('');
    this.refreshTitle();
  }

  reloadWorkspace() {
    if (!this.workspace) return;
    this.loading = true;
    try {
      this.workspace.clear();
      this.refreshFieldContext();
      const state = ownerStorePath(this.store, this.ownerType, this.ownerId)?.workspace;
      if (state?.blocks?.blocks?.length) {
        window.Blockly.serialization.workspaces.load(state, this.workspace);
      }
      this.workspace.zoomToFit?.();
    } catch (err) {
      console.error(err);
    } finally {
      this.loading = false;
    }
    this.selectedBlockType = null;
    this.renderSide();
    this.updateEmptyHint();
    this.updateBlockCount();
  }

  /* ---------------- Search ---------------- */
  renderSearch(query) {
    const results = this.overlay.querySelector('[data-search-results]');
    if (!query) { results.hidden = true; return; }
    const q = query.toLowerCase();
    const matches = ALL_BLOCK_DEFS.filter((b) => (b.label || '').toLowerCase().includes(q) || (b.type || '').includes(q) || (b.help || '').toLowerCase().includes(q)).slice(0, 22);
    results.hidden = false;
    results.innerHTML = matches.length
      ? `<div class="sr-head">${matches.length} block${matches.length === 1 ? '' : 's'}</div>` + matches.map((b) => `<button class="logic-search-result" data-block-type="${b.type}"><span class="dot" style="background:${b.colour}"></span><span>${escapeHtml(b.label)}</span><span class="sr-cat">${escapeHtml(b.category)}</span></button>`).join('')
      : `<div class="logic-search-empty">No blocks match “${escapeHtml(query)}”.</div>`;
    results.querySelectorAll('[data-block-type]').forEach((btn) => btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.addBlockNearViewport(btn.dataset.blockType);
      results.hidden = true;
      const search = this.overlay.querySelector('[data-block-search]');
      search.value = '';
    }));
  }

  addBlockNearViewport(type) {
    if (!this.workspace) return;
    try {
      const block = this.workspace.newBlock(type);
      block.initSvg?.();
      block.render?.();
      const metrics = this.workspace.getMetrics?.();
      const x = metrics ? metrics.viewLeft / (metrics.scale || 1) + 100 : 80;
      const y = metrics ? metrics.viewTop / (metrics.scale || 1) + 100 : 80;
      block.moveBy(x, y);
      block.select?.();
      this.workspace.centerOnBlock?.(block.id);
      this.updateEmptyHint();
      this.updateBlockCount();
      this.scheduleSave();
    } catch (err) {
      console.error(err);
      toast('Could not add that block.', { tone: 'warn' });
    }
  }

  /* ---------------- Side panel ---------------- */
  renderSide() {
    const body = this.overlay?.querySelector('[data-side-body]');
    if (!body) return;
    if (this.sideTab === 'learn') {
      body.innerHTML = `
        <div class="learn-card"><strong>1. Start with an event</strong><p>Scripts begin when something happens: a click, a key press, a page loading. Drag an Events block first.</p></div>
        <div class="learn-card"><strong>2. Add actions</strong><p>Snap Appearance and Actions blocks under the event. Change text, colours, pages or visibility.</p></div>
        <div class="learn-card"><strong>3. Store information</strong><p>Use Variables to remember values like a score or a visitor's name between actions.</p></div>
        <div class="learn-card"><strong>4. Test in Preview</strong><p>Close the editor and press <b>Run</b>. Preview runs the same exported website you will publish.</p></div>
        <div class="learn-card"><strong>Good to know</strong><p>Blocks in the same script run one after another. Use <b>Wait</b> to add a pause, and <b>Repeat</b> to run things more than once.</p></div>`;
      return;
    }
    const meta = this.selectedBlockType ? BLOCK_META[this.selectedBlockType] : null;
    if (!meta) {
      body.innerHTML = `
        <div class="logic-help-title">${icon('blocks')}Pick a block to learn about it</div>
        <div class="logic-help-desc">Click a block in your workspace, or choose a category on the left and hover over its blocks. Help appears here.</div>
        <div class="logic-help-hint">The left toolbox is grouped by purpose. You can search for any block at the top of the screen.</div>
        <div style="margin-top:14px" class="section-title">Popular starting blocks</div>
        ${['rc_when_clicked', 'rc_when_page_ready', 'rc_set_text', 'rc_show_toast', 'rc_navigate_page', 'rc_wait'].map((type) => {
          const b = BLOCK_META[type];
          if (!b) return '';
          return `<button class="logic-search-result" data-help-type="${type}"><span class="dot" style="background:${b.colour}"></span><span>${escapeHtml(b.label)}</span><span class="sr-cat">${escapeHtml(b.category)}</span></button>`;
        }).join('')}`;
      body.querySelectorAll('[data-help-type]').forEach((btn) => btn.addEventListener('click', () => {
        this.selectedBlockType = btn.dataset.helpType;
        this.renderSide();
      }));
      return;
    }
    const cat = BLOCK_CATEGORIES.find((c) => c.label === meta.category);
    body.innerHTML = `
      <div class="logic-help-title"><span class="dot" style="background:${meta.colour}"></span>${escapeHtml(meta.label)}</div>
      <div class="logic-help-desc">${escapeHtml(meta.help || '')}</div>
      <div class="logic-help-cat"><span class="dot" style="background:${meta.colour}"></span>${escapeHtml(meta.category)}</div>
      ${cat ? `<div class="logic-help-hint">${escapeHtml(cat.description)}</div>` : ''}
      <div style="margin-top:14px"><button class="btn small block" data-add-selected>${icon('plus')}<span>Add this block</span></button></div>`;
    body.querySelector('[data-add-selected]')?.addEventListener('click', () => this.addBlockNearViewport(this.selectedBlockType));
  }

  /* ---------------- Variables ---------------- */
  async openVariables() {
    const body = document.createElement('div');
    const store = this.store;
    const renderList = () => {
      const vars = store.project.variables;
      body.innerHTML = `
        <div class="stack">
          ${vars.length ? vars.map((v) => `<div class="prop-inline" style="padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius-xs);background:var(--panel-2);margin-bottom:5px">
            <span><b>${escapeHtml(v.name)}</b><span style="color:var(--muted);font-size:10px;margin-left:7px">${v.scope === 'global' ? 'Global' : 'Element'}</span></span>
            <span style="display:flex;gap:2px">
              <button class="icon-btn small" data-rename="${v.id}" title="Rename">${icon('pencil')}</button>
              <button class="icon-btn small" data-del="${v.id}" title="Delete">${icon('trash')}</button>
            </span>
          </div>`).join('') : `<div class="logic-help-empty">${icon('variable')}<div>No variables yet. Variables remember values like scores, names or a theme choice.</div></div>`}
        </div>
        <button class="btn small block primary" data-new>${icon('plus')}<span>Create variable</span></button>
        <div class="logic-help-hint" style="margin-top:12px">Variables appear in the Variables category and inside block dropdowns. A variable created here is available on every page.</div>`;
      body.querySelector('[data-new]')?.addEventListener('click', async () => {
        const name = await promptDialog({ title: 'New variable', label: 'Variable name', placeholder: 'score', icon: 'variable', confirmLabel: 'Create' });
        if (!name || !name.trim()) return;
        store.mutate(() => createVariable(store.project, name.trim(), 'global', ''), { label: 'Create variable' });
        this.refreshFieldContext();
        renderList();
        toast(`Created “${name.trim()}”. Reopen a dropdown to see it.`, { tone: 'success' });
      });
      body.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', async () => {
        const v = store.project.variables.find((x) => x.id === b.dataset.rename);
        if (!v) return;
        const name = await promptDialog({ title: 'Rename variable', label: 'Variable name', value: v.name, icon: 'variable' });
        if (!name || !name.trim()) return;
        store.mutate(() => { v.name = name.trim(); }, { label: 'Rename variable' });
        this.refreshFieldContext();
        renderList();
      }));
      body.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        const v = store.project.variables.find((x) => x.id === b.dataset.del);
        if (!v) return;
        const ok = await confirmDialog({ title: 'Delete variable?', message: `“${escapeHtml(v.name)}” will be removed. Blocks that use it may stop working.`, confirmLabel: 'Delete', danger: true, icon: 'trash' });
        if (!ok) return;
        store.mutate(() => { store.project.variables = store.project.variables.filter((x) => x.id !== v.id); }, { label: 'Delete variable' });
        this.refreshFieldContext();
        renderList();
      }));
    };
    renderList();
    openModal({
      title: 'Variables', subtitle: 'Values your scripts can remember and change.', icon: 'variable', size: 'md', body,
      buttons: [{ label: 'Done', variant: 'primary', onClick: () => {} }],
    });
  }

  /* ---------------- Close ---------------- */
  close() {
    if (!this.overlay) return;
    this.save();
    try { this._removeSearchListener?.(); } catch { /* ignore */ }
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    if (this.workspace) {
      try { this.workspace.dispose(); } catch { /* ignore */ }
      this.workspace = null;
    }
    this.overlay.remove();
    this.overlay = null;
    this.root.innerHTML = '';
    this.store.emit('change', { source: 'logic-close', full: true, ids: [] });
  }
}
