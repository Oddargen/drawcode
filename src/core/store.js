/* Central application state: project, selection, canvas viewport and history. */
import { Emitter } from './emitter.js';
import { History } from './history.js';
import { deepClone, uid, clamp } from './util.js';
import { createProject, homePage, findPage, nextZ, resolveVisual, resolveDrawing } from './model.js';
import { elementById, pageOfElement } from '../elements/catalog.js';

export class Store extends Emitter {
  constructor() {
    super();
    this.project = createProject();
    this.currentPageId = this.project.pages[0].id;
    this.selection = [];
    this.device = 'desktop';
    this.zoom = 1;
    this.pan = { x: 40, y: 40 };
    this.tool = 'select';
    this.grid = { visible: true, size: 20, snap: true };
    this.rightTab = 'design';
    this.dirty = false;
    this.saveState = 'saved';
    this.lastSavedAt = null;
    this.history = new History();
    this.clipboard = null;
    this.styleClipboard = null;
    this.assetUrls = new Map();
    this.assetBlobs = new Map();
    this.drawSettings = {
      tool: 'select',
      stroke: '#6c5cff',
      fill: 'none',
      strokeWidth: 2,
      opacity: 1,
      dash: 'solid',
      radius: 8,
      polygonSides: 5,
    };
    this.settingsTheme = localStorage.getItem('drawcode.theme') || 'light';
    this._gestureDepth = 0;
  }

  /* ---------------- Project lifecycle ---------------- */
  setProject(project, opts = {}) {
    this.project = project;
    this.currentPageId = opts.pageId || homePage(project)?.id || project.pages[0]?.id;
    this.selection = [];
    this.dirty = !!opts.dirty;
    this.saveState = opts.dirty ? 'dirty' : 'saved';
    this.lastSavedAt = opts.savedAt || null;
    if (opts.resetHistory !== false) this.history.reset();
    this.grid = {
      visible: project.settings.grid !== false,
      size: project.settings.gridSize || 20,
      snap: project.settings.snap !== false,
    };
    this.emit('project', { project });
    this.emit('page', { page: this.page });
    this.emit('selection', { selection: [] });
    this.emit('history', this.historyState());
    this.emit('save', { state: this.saveState, lastSavedAt: this.lastSavedAt });
    this.emit('change', { full: true, source: 'project', ids: [] });
  }

  get page() {
    return findPage(this.project, this.currentPageId) || this.project.pages[0];
  }

  get deviceKey() {
    return this.device;
  }

  get deviceWidth() {
    if (this.device === 'tablet') return 850;
    if (this.device === 'mobile') return 390;
    return this.page?.width || 1200;
  }

  get scale() { return this.zoom; }

  setDevice(device) {
    if (!['desktop', 'tablet', 'mobile'].includes(device)) return;
    this.device = device;
    this.emit('device', { device });
  }

  setCurrentPage(pageId) {
    if (!findPage(this.project, pageId)) return;
    this.currentPageId = pageId;
    this.selection = [];
    this.emit('page', { page: this.page });
    this.emit('selection', { selection: [] });
    this.emit('change', { full: true, source: 'page' });
  }

  setZoom(zoom, anchor = null) {
    const next = clamp(zoom, 0.1, 3);
    if (anchor && this.zoom !== next) {
      const ratio = next / this.zoom;
      this.pan = {
        x: anchor.x - (anchor.x - this.pan.x) * ratio,
        y: anchor.y - (anchor.y - this.pan.y) * ratio,
      };
    }
    this.zoom = next;
    this.emit('viewport', { zoom: this.zoom, pan: this.pan });
  }

  setPan(pan) {
    this.pan = { ...pan };
    this.emit('viewport', { zoom: this.zoom, pan: this.pan });
  }

  setTool(tool) {
    this.tool = tool;
    this.emit('tool', { tool });
  }

  setGrid(patch) {
    this.grid = { ...this.grid, ...patch };
    this.project.settings.grid = this.grid.visible;
    this.project.settings.gridSize = this.grid.size;
    this.project.settings.snap = this.grid.snap;
    this.emit('grid', this.grid);
    this.emit('change', { source: 'grid' });
  }

  setRightTab(tab) {
    this.rightTab = tab;
    this.emit('right-tab', { tab });
  }

  /* ---------------- Dirty / save state ---------------- */
  markDirty(label = 'Edit') {
    this.dirty = true;
    if (this.saveState !== 'saving') this.saveState = 'dirty';
    this.project.updatedAt = Date.now();
    this.emit('save', { state: this.saveState, lastSavedAt: this.lastSavedAt });
  }

  markSaving() {
    this.saveState = 'saving';
    this.emit('save', { state: this.saveState, lastSavedAt: this.lastSavedAt });
  }

  markSaved(at = Date.now()) {
    this.dirty = false;
    this.saveState = 'saved';
    this.lastSavedAt = at;
    this.emit('save', { state: 'saved', lastSavedAt: at });
  }

  /* ---------------- Mutation & history ---------------- */
  mutate(fn, opts = {}) {
    const { history = true, label = 'Edit', source = 'ui', ids = [], full = false, emit = true } = opts;
    const before = history ? deepClone(this.project) : null;
    fn(this.project, this);
    this.project.updatedAt = Date.now();
    if (history && before) this.history.push(before, label);
    this.markDirty(label);
    if (emit) this.emit('change', { project: this.project, ids, full, source, label });
    this.emit('history', this.historyState());
    return this.project;
  }

  /* Silent mutation used during live drags. */
  mutateLive(fn) {
    fn(this.project, this);
    this.dirty = true;
  }

  beginGesture(label = 'Edit') {
    this._gestureDepth++;
    if (this._gestureDepth === 1) this.history.begin(this.project, label);
  }

  endGesture(opts = {}) {
    this._gestureDepth = Math.max(0, this._gestureDepth - 1);
    if (this._gestureDepth === 0) {
      this.history.end(this.project);
      this.markDirty();
      this.emit('change', { source: opts.source || 'gesture', ids: opts.ids || [], full: true });
      this.emit('history', this.historyState());
    }
  }

  historyState() {
    return { canUndo: this.history.canUndo(), canRedo: this.history.canRedo() };
  }

  undo() {
    const entry = this.history.undo(this.project);
    if (!entry) return false;
    this._restore(entry.snapshot);
    this.emit('history', this.historyState());
    return true;
  }

  redo() {
    const entry = this.history.redo(this.project);
    if (!entry) return false;
    this._restore(entry.snapshot);
    this.emit('history', this.historyState());
    return true;
  }

  _restore(snapshot) {
    this.project = snapshot;
    if (!findPage(this.project, this.currentPageId)) {
      this.currentPageId = this.project.pages[0]?.id;
    }
    this.selection = this.selection.filter((id) => pageOfElement(this.project, id)?.id === this.currentPageId);
    this.markDirty('Undo');
    this.emit('page', { page: this.page });
    this.emit('selection', { selection: this.selection });
    this.emit('change', { full: true, source: 'undo', ids: [] });
    this.emit('save', { state: this.saveState, lastSavedAt: this.lastSavedAt });
  }

  /* ---------------- Selection ---------------- */
  get selectionCount() { return this.selection.length; }

  isSelected(id) { return this.selection.includes(id); }

  select(ids, opts = {}) {
    const next = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (opts.toggle) {
      const set = new Set(this.selection);
      for (const id of next) {
        if (set.has(id)) set.delete(id); else set.add(id);
      }
      this.selection = [...set];
    } else if (opts.add) {
      this.selection = [...new Set([...this.selection, ...next])];
    } else {
      this.selection = [...new Set(next)];
    }
    this.emit('selection', { selection: this.selection });
  }

  clearSelection() { this.select([]); }

  selectAll() {
    const ids = [...this.page.elements.map((e) => e.id), ...(this.page.drawings || []).map((d) => d.id)];
    this.select(ids);
  }

  /* Returns the selected elements and drawings themselves, not copies, so panels
     that edit them (position, size, style, content) change the project model. */
  selectedEntities() {
    const ids = new Set(this.selection);
    const entities = [];
    for (const el of this.page.elements) {
      if (!ids.has(el.id)) continue;
      if (el.kind !== 'element') {
        Object.defineProperty(el, 'kind', { value: 'element', enumerable: false, configurable: true, writable: true });
      }
      entities.push(el);
    }
    for (const d of this.page.drawings || []) if (ids.has(d.id)) entities.push(d);
    return entities;
  }

  selectedElement() {
    if (this.selection.length !== 1) return null;
    const found = this.page.elements.find((e) => e.id === this.selection[0]);
    return found || null;
  }

  selectedAny() {
    if (this.selection.length !== 1) return null;
    return elementById(this.project, this.selection[0]);
  }

  /* ---------------- Style clipboard ---------------- */
  copyStyle() {
    const entity = this.selectedAny();
    if (!entity || entity.kind === 'drawing' || !entity.style) return false;
    this.styleClipboard = deepClone(entity.style);
    return true;
  }

  pasteStyle() {
    if (!this.styleClipboard) return false;
    const targets = this.page.elements.filter((el) => this.selection.includes(el.id));
    if (!targets.length) return false;
    const style = this.styleClipboard;
    this.mutate((project) => {
      for (const target of targets) {
        const real = elementById(project, target.id);
        if (real) real.style = deepClone(style);
      }
    }, { label: 'Paste style', ids: targets.map((el) => el.id) });
    return true;
  }

  /* ---------------- Stack order ---------------- */
  bringSelectionToFront() {
    const entities = this.selectedEntities();
    if (!entities.length) return false;
    const ids = new Set(this.selection);
    this.mutate((project, store) => {
      const all = [...store.page.elements, ...(store.page.drawings || [])];
      let maxZ = Math.max(0, ...all.filter((x) => !ids.has(x.id)).map((x) => x.z || 0));
      for (const entity of entities) {
        const real = elementById(project, entity.id);
        if (real) real.z = ++maxZ;
      }
    }, { label: 'Bring to front', ids: this.selection });
    return true;
  }

  sendSelectionToBack() {
    const entities = this.selectedEntities();
    if (!entities.length) return false;
    const ids = new Set(this.selection);
    this.mutate((project, store) => {
      const all = [...store.page.elements, ...(store.page.drawings || [])];
      const others = all.filter((x) => !ids.has(x.id)).map((x) => x.z || 0);
      let minZ = others.length ? Math.min(...others) : 2;
      for (const entity of entities) {
        const real = elementById(project, entity.id);
        if (real) real.z = Math.max(1, --minZ);
      }
    }, { label: 'Send to back', ids: this.selection });
    return true;
  }

  /* ---------------- Arrange ---------------- */
  _selectionBoxes() {
    return this.selectedEntities().map((entity) => {
      const view = entity.kind === 'drawing' ? resolveDrawing(entity, this.device) : resolveVisual(entity, this.device);
      return { entity, x: view.x, y: view.y, w: view.w, h: view.h };
    });
  }

  _placeEntity(entity, x, y) {
    const nx = Math.round(x);
    const ny = Math.round(y);
    if (this.device === 'desktop') {
      entity.x = nx;
      entity.y = ny;
      return;
    }
    if (!entity.responsive) entity.responsive = { tablet: {}, mobile: {} };
    if (!entity.responsive[this.device]) entity.responsive[this.device] = {};
    entity.responsive[this.device].x = nx;
    entity.responsive[this.device].y = ny;
  }

  /* dir: left | right | center-h | top | bottom | center-v */
  alignSelection(dir) {
    const boxes = this._selectionBoxes();
    if (!boxes.length) return false;
    const minX = Math.min(...boxes.map((b) => b.x));
    const minY = Math.min(...boxes.map((b) => b.y));
    const maxX = Math.max(...boxes.map((b) => b.x + b.w));
    const maxY = Math.max(...boxes.map((b) => b.y + b.h));
    this.mutate(() => {
      for (const box of boxes) {
        let nx = box.x;
        let ny = box.y;
        if (dir === 'left') nx = minX;
        if (dir === 'right') nx = maxX - box.w;
        if (dir === 'center-h') nx = (minX + maxX) / 2 - box.w / 2;
        if (dir === 'top') ny = minY;
        if (dir === 'bottom') ny = maxY - box.h;
        if (dir === 'center-v') ny = (minY + maxY) / 2 - box.h / 2;
        this._placeEntity(box.entity, nx, ny);
      }
    }, { label: 'Align', ids: this.selection });
    return true;
  }

  /* Even gaps between three or more items, keeping the outer two in place. */
  distributeSelection(axis = 'horizontal') {
    const boxes = this._selectionBoxes();
    if (boxes.length < 3) return false;
    const horizontal = axis !== 'vertical';
    const sorted = [...boxes].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const start = horizontal ? first.x : first.y;
    const end = horizontal ? last.x + last.w : last.y + last.h;
    const total = sorted.reduce((sum, box) => sum + (horizontal ? box.w : box.h), 0);
    const gap = (end - start - total) / (sorted.length - 1);
    let cursor = start;
    const positions = sorted.map((box) => {
      const at = cursor;
      cursor += (horizontal ? box.w : box.h) + gap;
      return at;
    });
    this.mutate(() => {
      sorted.forEach((box, index) => {
        if (horizontal) this._placeEntity(box.entity, positions[index], box.y);
        else this._placeEntity(box.entity, box.x, positions[index]);
      });
    }, { label: horizontal ? 'Distribute horizontally' : 'Distribute vertically', ids: this.selection });
    return true;
  }

  /* ---------------- Clipboard ---------------- */
  copySelection() {
    const entities = this.selectedEntities();
    if (!entities.length) return false;
    this.clipboard = {
      pageId: this.page.id,
      entities: deepClone(entities),
    };
    return true;
  }

  pasteClipboard(offset = 20) {
    if (!this.clipboard?.entities?.length) return false;
    const page = this.page;
    const groupMap = new Map();
    const newIds = [];
    this.beginGesture('Paste');
    this.mutateLive((project, store) => {
      for (const entity of this.clipboard.entities) {
        const clone = deepClone(entity);
        delete clone.kind;
        clone.id = uid(entity.kind === 'drawing' ? 'dr' : 'el');
        newIds.push(clone.id);
        if (clone.groupId) {
          if (!groupMap.has(clone.groupId)) groupMap.set(clone.groupId, uid('grp'));
          clone.groupId = groupMap.get(clone.groupId);
        }
        clone.x += offset;
        clone.y += offset;
        clone.name = `${clone.name || 'Item'} copy`;
        if (entity.kind === 'drawing') {
          clone.z = nextZ(page);
          page.drawings.push(clone);
        } else {
          clone.z = nextZ(page);
          page.elements.push(clone);
        }
      }
    });
    this.endGesture({ source: 'paste', ids: newIds });
    this.select(newIds);
    return true;
  }

  duplicateSelection(offset = 20) {
    const entities = this.selectedEntities();
    if (!entities.length) return false;
    this.clipboard = { pageId: this.page.id, entities: deepClone(entities) };
    return this.pasteClipboard(offset);
  }

  deleteSelection() {
    if (!this.selection.length) return false;
    const ids = new Set(this.selection);
    const label = this.selection.length > 1 ? `Delete ${this.selection.length} items` : 'Delete item';
    this.mutate((project, store) => {
      const page = store.page;
      page.elements = page.elements.filter((e) => !ids.has(e.id));
      page.drawings = (page.drawings || []).filter((d) => !ids.has(d.id));
      // Remove element-scoped variables that belonged to deleted elements
      project.variables = project.variables.filter((v) => v.scope === 'global' || !ids.has(v.scope));
    }, { label, source: 'delete', ids: [...ids] });
    this.clearSelection();
    return true;
  }

  groupSelection() {
    const ids = this.selection;
    if (ids.length < 2) return false;
    const groupId = uid('grp');
    this.mutate((project, store) => {
      for (const el of store.page.elements) if (ids.includes(el.id)) el.groupId = groupId;
      for (const d of store.page.drawings) if (ids.includes(d.id)) d.groupId = groupId;
    }, { label: 'Group', ids });
    return true;
  }

  ungroupSelection() {
    const ids = new Set(this.selection);
    if (!ids.size) return false;
    this.mutate((project, store) => {
      for (const el of store.page.elements) if (ids.has(el.id)) el.groupId = null;
      for (const d of store.page.drawings) if (ids.has(d.id)) d.groupId = null;
    }, { label: 'Ungroup', ids: [...ids] });
    return true;
  }

  getGroupMembers(id) {
    const entity = this.page.elements.find((e) => e.id === id) || this.page.drawings.find((d) => d.id === id);
    if (!entity?.groupId) return [id];
    return [
      ...this.page.elements.filter((e) => e.groupId === entity.groupId).map((e) => e.id),
      ...this.page.drawings.filter((d) => d.groupId === entity.groupId).map((d) => d.id),
    ];
  }

  /* ---------------- Assets ---------------- */
  setAssetUrl(id, url) { if (url) this.assetUrls.set(id, url); }
  assetUrl(id) { return id ? this.assetUrls.get(id) || '' : ''; }
  resolveAsset(id) { return this.assetUrl(id); }

  /* ---------------- Theme ---------------- */
  setTheme(theme) {
    this.settingsTheme = theme === 'light' ? 'light' : 'dark';
    localStorage.setItem('drawcode.theme', this.settingsTheme);
    document.documentElement.dataset.theme = this.settingsTheme;
    this.emit('theme', { theme: this.settingsTheme });
  }
}
