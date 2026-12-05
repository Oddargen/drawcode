/* Design canvas: rendering, selection, direct manipulation, drawing and panning. */
import { renderPageContent } from '../elements/renderer.js';
import { renderDrawing } from '../elements/renderer.js';
import { createElement, createDrawing } from '../elements/catalog.js';
import { addElement, nextZ, resolveVisual, resolveDrawing, setResponsive } from '../core/model.js';
import { clamp, uid, deepClone } from '../core/util.js';

const SNAP_TOLERANCE = 6;
const MIN_SIZE = 8;
const EDITABLE_TYPES = new Set(['text', 'heading', 'paragraph', 'badge', 'button', 'link', 'alert']);
const DRAW_TOOLS = new Set(['pencil', 'rect', 'roundrect', 'ellipse', 'circle', 'line', 'arrow', 'polygon', 'text', 'marker']);

export class CanvasEngine {
  constructor(store) {
    this.store = store;
    this.$ = (id) => document.getElementById(id);
    this.scroll = this.$('canvasScroll');
    this.stage = this.$('canvasStage');
    this.frame = this.$('pageFrame');
    this.background = this.$('pageBg');
    this.content = this.$('pageContent');
    this.selectionLayer = this.$('selectionLayer');
    this.guidesEl = this.$('guides');
    this.drawOverlay = this.$('drawOverlay');
    this.marqueeEl = this.$('marquee');
    this.gridEl = this.$('gridOverlay');
    this.spaceDown = false;
    this.drag = null;
    this.editing = null;
    this.tempDrawing = null;
    this._lastPointer = null;
    this._onPointerDown = this.onPointerDown.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerUp = this.onPointerUp.bind(this);
  }

  mount() {
    this.bindEvents();
    this.bindStore();
    this.content.classList.add('editor-mode');
    this.renderAll();
    requestAnimationFrame(() => this.fitToView());
    return this;
  }

  bindStore() {
    this.store.on('project', () => { this.renderAll(); this.fitToView(); });
    this.store.on('page', () => { this.renderAll(); requestAnimationFrame(() => this.fitToView()); });
    this.store.on('change', () => { if (!this.drag) this.renderAll(); });
    this.store.on('device', () => { this.renderAll(); requestAnimationFrame(() => this.fitToView()); });
    this.store.on('selection', () => this.renderSelection());
    this.store.on('grid', () => this.applyGrid());
    this.store.on('viewport', () => this.applyViewport());
    this.store.on('tool', () => this.updateCursor());
  }

  bindEvents() {
    this.scroll.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.scroll.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.scroll.addEventListener('dblclick', (e) => this.onDoubleClick(e));
    this.content.addEventListener('click', (e) => {
      // Editing canvas must never follow links or submit forms.
      if (e.target.closest('.rc-el')) e.preventDefault();
    });
    this.content.addEventListener('submit', (e) => e.preventDefault(), true);
    this.content.addEventListener('dragstart', (e) => e.preventDefault());
    this.scroll.addEventListener('dragover', (e) => this.onDragOver(e));
    this.scroll.addEventListener('dragleave', (e) => {
      if (!this.scroll.contains(e.relatedTarget)) this.scroll.classList.remove('drop-target');
      this.$('workspace')?.classList.remove('drag-over');
    });
    this.scroll.addEventListener('drop', (e) => this.onDrop(e));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !this.isTyping(e.target)) {
        this.spaceDown = true;
        this.scroll.classList.add('space-pan');
        if (!e.repeat) e.preventDefault();
      }
      if (e.key === 'Escape' && this.drag) this.cancelDrag();
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.spaceDown = false;
        this.scroll.classList.remove('space-pan');
      }
    });
    window.addEventListener('blur', () => {
      this.spaceDown = false;
      this.scroll.classList.remove('space-pan');
    });
    this.updateCursor();
  }

  isTyping(target) {
    const el = target || document.activeElement;
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  }

  /* ---------------- Rendering ---------------- */
  renderAll() {
    this.renderPage();
    this.renderSelection();
    this.applyGrid();
    this.applyViewport();
    this.updateStatus();
  }

  pageHeight() {
    const page = this.store.page;
    let bottom = page.height;
    for (const el of page.elements) {
      const v = resolveVisual(el, this.store.device);
      if (v.visible) bottom = Math.max(bottom, v.y + v.h + 60);
    }
    for (const d of page.drawings || []) {
      const v = resolveDrawing(d, this.store.device);
      if (v.visible) bottom = Math.max(bottom, v.y + v.h + 40);
    }
    return Math.ceil(bottom);
  }

  renderPage() {
    const store = this.store;
    const page = store.page;
    const width = store.deviceWidth;
    const height = this.pageHeight();
    this.frame.style.width = `${width}px`;
    this.frame.style.height = `${height}px`;
    this.frame.style.setProperty('--zoom', String(store.zoom));
    this.stage.style.width = `${width}px`;
    this.stage.style.height = `${height}px`;
    this.background.style.background = page.background || '#fff';
    this.content.innerHTML = renderPageContent(page, {
      mode: 'editor',
      device: store.device,
      resolveAsset: (id) => store.assetUrl(id),
      resolvePageHref: (id) => {
        const p = store.project.pages.find((x) => x.id === id);
        return `#/${p ? p.slug : ''}`;
      },
      homePageId: store.project.pages.find((p) => p.isHome)?.id,
    });
    if (this.editing) {
      const node = this.content.querySelector(`[data-rc-id="${CSS.escape(this.editing.id)}"]`);
      if (node) {
        const target = this.editableNode(node, this.editing.type);
        if (target) {
          target.setAttribute('contenteditable', 'true');
          target.focus();
        }
      }
    }
    this.applySelectionClasses();
    this.renderGuides([]);
  }

  applyGrid() {
    const grid = this.store.grid;
    const size = Math.max(4, Number(grid.size) || 20);
    this.frame.style.setProperty('--grid-size', `${size}px`);
    this.gridEl.style.backgroundSize = `${size}px ${size}px`;
    this.gridEl.classList.toggle('visible', !!grid.visible);
  }

  applyViewport() {
    const { x, y } = this.store.pan;
    this.stage.style.transform = `translate(${x}px, ${y}px) scale(${this.store.zoom})`;
    this.frame.style.setProperty('--zoom', String(this.store.zoom));
    const label = this.$('zoomLabel');
    if (label) label.textContent = `${Math.round(this.store.zoom * 100)}%`;
  }

  updateStatus() {
    const store = this.store;
    const page = store.page;
    const set = (id, text) => { const el = this.$(id); if (el) el.textContent = text; };
    set('canvasMeta', `${store.deviceWidth} × ${this.pageHeight()}`);
    set('statusSize', `${store.deviceWidth} × ${this.pageHeight()}`);
    set('statusPage', page.name);
    set('statusDeviceText', store.device.charAt(0).toUpperCase() + store.device.slice(1));
    const count = store.selection.length;
    let selected = 'No selection';
    if (count === 1) {
      const entity = store.selectedAny();
      selected = entity ? (entity.name || entity.type) : '1 selected';
    } else if (count > 1) {
      selected = `${count} selected`;
    }
    set('statusSelected', selected);
  }

  applySelectionClasses() {
    const ids = new Set(this.store.selection);
    this.content.querySelectorAll('[data-rc-id]').forEach((node) => {
      node.classList.toggle('rc-selected', ids.has(node.getAttribute('data-rc-id')));
    });
  }

  /* ---------------- Selection overlay ---------------- */
  renderSelection() {
    const store = this.store;
    const layer = this.selectionLayer;
    layer.innerHTML = '';
    const entities = store.selectedEntities();
    if (!entities.length) {
      this.applySelectionClasses();
      this.updateStatus();
      return;
    }
    const boxes = entities.map((entity) => {
      const v = entity.kind === 'drawing' ? resolveDrawing(entity, store.device) : resolveVisual(entity, store.device);
      return { entity, x: v.x, y: v.y, w: v.w, h: v.h, rotation: v.rotation || 0, visible: v.visible };
    }).filter((b) => b.visible);

    if (entities.length === 1 && boxes.length === 1) {
      layer.appendChild(this.makeSelectionBox(boxes[0], true));
    } else {
      for (const box of boxes) layer.appendChild(this.makeSelectionBox(box, false, true));
      if (boxes.length) {
        const minX = Math.min(...boxes.map((b) => b.x));
        const minY = Math.min(...boxes.map((b) => b.y));
        const maxX = Math.max(...boxes.map((b) => b.x + b.w));
        const maxY = Math.max(...boxes.map((b) => b.y + b.h));
        const outer = this.makeSelectionBox({
          entity: { name: `${boxes.length} items`, type: 'selection' },
          x: minX, y: minY, w: maxX - minX, h: maxY - minY, rotation: 0, visible: true,
        }, true, false);
        outer.classList.add('multi-box');
        layer.appendChild(outer);
      }
    }
    this.applySelectionClasses();
    this.updateStatus();
  }

  makeSelectionBox(box, handles, secondary = false) {
    const div = document.createElement('div');
    div.className = `sel-box${secondary ? ' secondary' : ''}${handles ? '' : ' hide-handles'}`;
    div.style.left = `${box.x}px`;
    div.style.top = `${box.y}px`;
    div.style.width = `${box.w}px`;
    div.style.height = `${box.h}px`;
    if (box.rotation) {
      div.style.transform = `rotate(${box.rotation}deg)`;
      div.style.transformOrigin = 'center center';
    }
    const entity = box.entity;
    if (!secondary) {
      const label = document.createElement('div');
      label.className = 'sel-label';
      label.textContent = entity.name || entity.type || 'Element';
      div.appendChild(label);
      const size = document.createElement('div');
      size.className = 'sel-size';
      size.textContent = `${Math.round(box.w)} × ${Math.round(box.h)}`;
      div.appendChild(size);
    }
    if (handles && !secondary) {
      for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
        const handle = document.createElement('div');
        handle.className = 'handle';
        handle.dataset.h = h;
        handle.style.left = h.includes('w') ? '0' : h.includes('e') ? '100%' : '50%';
        handle.style.top = h.includes('n') ? '0' : h.includes('s') ? '100%' : '50%';
        div.appendChild(handle);
      }
      const line = document.createElement('div');
      line.className = 'rotate-line';
      div.appendChild(line);
      const rotate = document.createElement('div');
      rotate.className = 'handle rotate-handle';
      rotate.dataset.h = 'rotate';
      div.appendChild(rotate);
    }
    return div;
  }

  /* ---------------- Pointer interaction ---------------- */
  pointFromEvent(e) {
    const rect = this.frame.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / this.store.zoom,
      y: (e.clientY - rect.top) / this.store.zoom,
      cx: e.clientX,
      cy: e.clientY,
    };
  }

  onPointerDown(e) {
    if (e.button === 1 || this.spaceDown || this.store.tool === 'hand') {
      this.startPan(e);
      return;
    }
    if (e.button !== 0) return;
    if (this.editing) this.finishTextEdit(true);
    const point = this.pointFromEvent(e);
    const handle = e.target.closest?.('.handle');
    if (handle) {
      e.preventDefault();
      e.stopPropagation();
      const entity = this.store.selectionCount === 1 ? this.store.selectedAny() : null;
      if (!entity || entity.locked) return;
      this.startHandleDrag(e, entity, handle.dataset.h, point);
      return;
    }
    if (this.store.tool === 'draw' && DRAW_TOOLS.has(this.store.drawSettings.tool)) {
      e.preventDefault();
      this.startDrawing(e, point);
      return;
    }
    const hit = e.target.closest?.('[data-rc-id]');
    if (hit && this.content.contains(hit)) {
      const id = hit.getAttribute('data-rc-id');
      if (this.editing && this.editing.id !== id) this.finishTextEdit(true);
      this.handleElementPointerDown(e, id, point);
      return;
    }
    if (e.target === this.frame || e.target === this.background || e.target === this.gridEl) {
      this.startMarquee(e, point);
    }
  }

  handleElementPointerDown(e, id, point) {
    e.preventDefault();
    const store = this.store;
    const entity = store.page.elements.find((el) => el.id === id) || (store.page.drawings || []).find((d) => d.id === id);
    if (!entity) return;
    let ids = store.getGroupMembers(id);
    if (e.shiftKey) {
      if (store.isSelected(id)) {
        store.select(ids, { toggle: true });
        return;
      }
      store.select(ids, { add: true });
      ids = store.getGroupMembers(id);
    } else if (!store.isSelected(id)) {
      store.select(ids);
    } else if (store.selection.length === 1) {
      // keep current selection for drag
    }
    const selected = new Set(store.selection);
    const movable = [...store.page.elements, ...(store.page.drawings || [])]
      .filter((item) => selected.has(item.id) && !item.locked);
    if (!movable.length) return;

    const start = {};
    for (const item of movable) {
      const v = item.kind === 'drawing' ? resolveDrawing(item, store.device) : resolveVisual(item, store.device);
      start[item.id] = { x: v.x, y: v.y };
    }
    this.drag = {
      mode: 'move', start: point, items: movable.map((i) => i.id),
      boxes: start, moved: false, shift: e.shiftKey,
      snapshot: deepClone(store.project),
    };
    store.beginGesture('Move');
    this.scroll.setPointerCapture?.(e.pointerId);
    this.scroll.classList.add('dragging-el');
  }

  startHandleDrag(e, entity, handle, point) {
    const store = this.store;
    const isDrawing = entity.kind === 'drawing' || !store.page.elements.includes(entity);
    const v = isDrawing ? resolveDrawing(entity, store.device) : resolveVisual(entity, store.device);
    const start = { x: v.x, y: v.y, w: v.w, h: v.h, rotation: v.rotation || 0 };
    if (handle === 'rotate') {
      const cx = start.x + start.w / 2;
      const cy = start.y + start.h / 2;
      this.drag = {
        mode: 'rotate', entity, start, center: { x: cx, y: cy },
        startAngle: Math.atan2(point.y - cy, point.x - cx),
        rotation: start.rotation, moved: false, pointerId: e.pointerId,
        snapshot: deepClone(store.project),
      };
    } else {
      this.drag = {
        mode: 'resize', entity, handle, start, startBox: { ...start },
        moved: false, pointerId: e.pointerId,
        snapshot: deepClone(store.project),
      };
    }
    store.beginGesture(handle === 'rotate' ? 'Rotate' : 'Resize');
    this.scroll.setPointerCapture?.(e.pointerId);
  }

  startPan(e) {
    e.preventDefault();
    this.drag = {
      mode: 'pan', start: { x: e.clientX, y: e.clientY },
      pan: { ...this.store.pan }, pointerId: e.pointerId, moved: false,
    };
    this.scroll.setPointerCapture?.(e.pointerId);
    this.scroll.classList.add('panning');
  }

  startMarquee(e, point) {
    if (!e.shiftKey) this.store.clearSelection();
    this.drag = {
      mode: 'marquee', start: point, moved: false, shift: e.shiftKey,
      addBase: e.shiftKey ? [...this.store.selection] : [],
    };
    this.marqueeEl.style.display = 'block';
    this.updateMarquee(point, point);
    this.scroll.setPointerCapture?.(e.pointerId);
  }

  startDrawing(e, point) {
    const tool = this.store.drawSettings.tool;
    const clamped = this.clampPoint(point);
    this.tempDrawing = this.makeTempDrawing(tool, clamped, clamped);
    this.drawOverlay.innerHTML = renderDrawing(this.tempDrawing, { mode: 'editor', device: this.store.device });
    this.drag = {
      mode: 'draw', tool, start: clamped, current: clamped,
      points: [clamped], pointerId: e.pointerId, moved: false,
    };
    this.scroll.setPointerCapture?.(e.pointerId);
  }

  updateMarquee(a, b) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(a.x - b.x);
    const h = Math.abs(a.y - b.y);
    this.marqueeEl.style.left = `${x}px`;
    this.marqueeEl.style.top = `${y}px`;
    this.marqueeEl.style.width = `${w}px`;
    this.marqueeEl.style.height = `${h}px`;
  }

  onPointerMove(e) {
    if (!this.drag) {
      this.trackHover(e);
      return;
    }
    const drag = this.drag;
    if (drag.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
    this._lastPointer = e;
    if (drag.mode === 'pan') {
      const dx = e.clientX - drag.start.x;
      const dy = e.clientY - drag.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true;
      this.store.setPan({ x: drag.pan.x + dx, y: drag.pan.y + dy });
      return;
    }
    const point = this.clampPoint(this.pointFromEvent(e), true);
    if (drag.mode === 'move') this.moveSelection(point, e);
    else if (drag.mode === 'resize') this.resizeSelection(point, e);
    else if (drag.mode === 'rotate') this.rotateSelection(point, e);
    else if (drag.mode === 'marquee') {
      drag.moved = true;
      this.updateMarquee(drag.start, point);
    } else if (drag.mode === 'draw') {
      drag.current = point;
      drag.moved = true;
      if (drag.tool === 'pencil' || drag.tool === 'marker') {
        const last = drag.points[drag.points.length - 1];
        if (Math.hypot(point.x - last.x, point.y - last.y) > 1.5) drag.points.push(point);
      }
      this.tempDrawing = this.makeTempDrawing(drag.tool, drag.start, point, drag.points);
      this.drawOverlay.innerHTML = renderDrawing(this.tempDrawing, { mode: 'editor', device: this.store.device });
    }
  }

  trackHover(e) {
    if (this.store.tool !== 'select' || this.spaceDown) return;
    const target = e.target.closest?.('[data-rc-id]');
    this.scroll.style.cursor = target ? 'move' : '';
  }

  clampPoint(point, allowOverflow = false) {
    const store = this.store;
    const maxX = store.deviceWidth;
    const maxY = this.pageHeight();
    if (allowOverflow) {
      return { x: clamp(point.x, -maxX, maxX * 2), y: clamp(point.y, -maxY, maxY * 2) };
    }
    return { x: clamp(point.x, 0, maxX), y: clamp(point.y, 0, maxY) };
  }

  /* ---------------- Move / resize / rotate ---------------- */
  moveSelection(point, e) {
    const drag = this.drag;
    let dx = point.x - drag.start.x;
    let dy = point.y - drag.start.y;
    if (e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0;
    }
    let guides = [];
    if (!e.altKey) {
      const bounds = this.selectionBoundsAt(dx, dy);
      const snapped = this.snapBox(bounds, e.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? 'x' : 'y') : null);
      dx += snapped.dx;
      dy += snapped.dy;
      guides = snapped.guides;
    }
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) drag.moved = true;
    this.store.mutateLive((project, store) => {
      for (const id of drag.items) {
        const entity = store.page.elements.find((el) => el.id === id) || (store.page.drawings || []).find((d) => d.id === id);
        if (!entity || entity.locked) continue;
        const base = drag.boxes[id];
        this.writeVisual(entity, { x: Math.round((base.x + dx) * 10) / 10, y: Math.round((base.y + dy) * 10) / 10 });
      }
    });
    this.renderPageContentOnly();
    this.renderSelection();
    this.renderGuides(guides);
  }

  resizeSelection(point, e) {
    const drag = this.drag;
    const s = drag.startBox;
    let dx = point.x - this.drag.start.x;
    let dy = point.y - this.drag.start.y;
    let x = s.x, y = s.y, w = s.w, h = s.h;
    const handle = drag.handle;
    if (handle.includes('e')) w = s.w + dx;
    if (handle.includes('w')) { w = s.w - dx; x = s.x + dx; }
    if (handle.includes('s')) h = s.h + dy;
    if (handle.includes('n')) { h = s.h - dy; y = s.y + dy; }
    // Shift preserves the original aspect ratio on corners.
    if (e.shiftKey && handle.length === 2) {
      const ratio = s.w / s.h;
      if (Math.abs(w / s.w - 1) > Math.abs(h / s.h - 1)) h = w / ratio;
      else w = h * ratio;
      if (handle.includes('w')) x = s.x + (s.w - w);
      if (handle.includes('n')) y = s.y + (s.h - h);
    }
    w = Math.max(MIN_SIZE, w);
    h = Math.max(MIN_SIZE, h);
    if (handle.includes('w') && w === MIN_SIZE) x = s.x + s.w - MIN_SIZE;
    if (handle.includes('n') && h === MIN_SIZE) y = s.y + s.h - MIN_SIZE;
    if (this.store.grid.snap) {
      const g = Math.max(2, this.store.grid.size);
      w = Math.max(MIN_SIZE, Math.round(w / g) * g);
      h = Math.max(MIN_SIZE, Math.round(h / g) * g);
      x = Math.round(x / g) * g;
      y = Math.round(y / g) * g;
    }
    drag.moved = true;
    const entity = drag.entity;
    this.store.mutateLive(() => {
      this.writeVisual(entity, {
        x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
      });
    });
    this.renderPageContentOnly();
    this.renderSelection();
  }

  rotateSelection(point, e) {
    const drag = this.drag;
    const angle = Math.atan2(point.y - drag.center.y, point.x - drag.center.x);
    let deg = drag.rotation + ((angle - drag.startAngle) * 180) / Math.PI;
    if (e.shiftKey) deg = Math.round(deg / 15) * 15;
    deg = Math.round(deg * 10) / 10;
    drag.moved = true;
    this.store.mutateLive(() => {
      this.writeVisual(drag.entity, { rotation: deg });
    });
    this.renderPageContentOnly();
    this.renderSelection();
  }

  selectionBoundsAt(dx, dy) {
    const store = this.store;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const id of this.drag.items) {
      const base = this.drag.boxes[id];
      if (!base) continue;
      minX = Math.min(minX, base.x + dx);
      minY = Math.min(minY, base.y + dy);
      maxX = Math.max(maxX, base.x + base.w + dx);
      maxY = Math.max(maxY, base.y + base.h + dy);
    }
    if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  snapBox(box, axis) {
    const store = this.store;
    if (!store.grid.snap) return { dx: 0, dy: 0, guides: [] };
    const grid = Math.max(2, store.grid.size);
    let dx = 0, dy = 0;
    if (axis !== 'y') dx = Math.round(box.x / grid) * grid - box.x;
    if (axis !== 'x') dy = Math.round(box.y / grid) * grid - box.y;
    const guides = [];
    if (store.grid.snap) {
      const others = [];
      const selected = new Set(this.drag.items);
      for (const el of store.page.elements) {
        if (selected.has(el.id) || !resolveVisual(el, store.device).visible) continue;
        const v = resolveVisual(el, store.device);
        others.push({ x: v.x, y: v.y, w: v.w, h: v.h });
      }
      for (const d of store.page.drawings || []) {
        if (selected.has(d.id)) continue;
        const v = resolveDrawing(d, store.device);
        if (v.visible) others.push({ x: v.x, y: v.y, w: v.w, h: v.h });
      }
      const pageW = store.deviceWidth;
      const targetX = [0, pageW / 2, pageW];
      const targetY = [0, (this.pageHeight()) / 2, this.pageHeight()];
      for (const o of others) { targetX.push(o.x, o.x + o.w / 2, o.x + o.w); targetY.push(o.y, o.y + o.h / 2, o.y + o.h); }
      const edgesX = [box.x + dx, box.x + dx + box.w / 2, box.x + dx + box.w];
      const edgesY = [box.y + dy, box.y + dy + box.h / 2, box.y + dy + box.h];
      if (axis !== 'y') {
        let best = null;
        for (let i = 0; i < edgesX.length; i++) {
          for (const t of targetX) {
            const diff = t - edgesX[i];
            if (Math.abs(diff) <= SNAP_TOLERANCE && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, line: t };
          }
        }
        if (best) { dx += best.diff; guides.push({ axis: 'v', at: best.line }); }
      }
      if (axis !== 'x') {
        let best = null;
        for (let i = 0; i < edgesY.length; i++) {
          for (const t of targetY) {
            const diff = t - edgesY[i];
            if (Math.abs(diff) <= SNAP_TOLERANCE && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, line: t };
          }
        }
        if (best) { dy += best.diff; guides.push({ axis: 'h', at: best.line }); }
      }
    }
    return { dx, dy, guides };
  }

  renderGuides(guides = []) {
    this.guidesEl.innerHTML = guides.map((g) => {
      if (g.axis === 'v') return `<div class="guide v" style="left:${Math.round(g.at)}px"></div>`;
      return `<div class="guide h" style="top:${Math.round(g.at)}px"></div>`;
    }).join('');
  }

  renderPageContentOnly() {
    const store = this.store;
    this.content.innerHTML = renderPageContent(store.page, {
      mode: 'editor',
      device: store.device,
      resolveAsset: (id) => store.assetUrl(id),
      resolvePageHref: () => '#',
    });
    this.applySelectionClasses();
  }

  writeVisual(entity, patch) {
    const store = this.store;
    if (entity.kind === 'drawing') {
      for (const [key, value] of Object.entries(patch)) {
        if (store.device === 'desktop') entity[key] = value;
        else {
          if (!entity.responsive) entity.responsive = { tablet: {}, mobile: {} };
          if (!entity.responsive[store.device]) entity.responsive[store.device] = {};
          entity.responsive[store.device][key] = value;
        }
      }
      return;
    }
    for (const [key, value] of Object.entries(patch)) {
      if (store.device === 'desktop') entity[key] = value;
      else {
        if (!entity.responsive) entity.responsive = { tablet: {}, mobile: {} };
        if (!entity.responsive[store.device]) entity.responsive[store.device] = {};
        entity.responsive[store.device][key] = value;
      }
    }
  }

  /* ---------------- Drawing ---------------- */
  makeTempDrawing(tool, start, end, points = []) {
    const settings = this.store.drawSettings;
    const type = tool === 'marker' ? 'path' : tool === 'pencil' ? 'path' : tool;
    let minX = Math.min(start.x, end.x);
    let minY = Math.min(start.y, end.y);
    let maxX = Math.max(start.x, end.x);
    let maxY = Math.max(start.y, end.y);
    let rawPoints = points.length ? points : [start, end];
    if (type === 'path') {
      for (const p of rawPoints) {
        minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
      }
    }
    const w = Math.max(2, maxX - minX);
    const h = Math.max(2, maxY - minY);
    const norm = rawPoints.map((p) => [clamp((p.x - minX) / w, 0, 1), clamp((p.y - minY) / h, 0, 1)]);
    return createDrawing(type, {
      id: 'draw-preview',
      x: minX, y: minY, w, h,
      points: type === 'path' || type === 'line' || type === 'arrow' ? norm : [],
      stroke: settings.stroke,
      fill: type === 'line' || type === 'arrow' || type === 'path' ? 'none' : settings.fill,
      strokeWidth: tool === 'marker' ? Math.max(6, settings.strokeWidth * 3) : settings.strokeWidth,
      opacity: settings.opacity,
      dash: settings.dash,
      radius: settings.radius,
      sides: settings.polygonSides,
    });
  }

  commitDrawing(activeDrag = this.drag) {
    const drag = activeDrag;
    if (!drag) return;
    const tool = drag.tool;
    let start = drag.start;
    let end = drag.current;
    const points = drag.points || [];
    if (tool === 'pencil' && points.length > 1) {
      end = points[points.length - 1];
    }
    let w = Math.abs(end.x - start.x);
    let h = Math.abs(end.y - start.y);
    if (tool === 'text') {
      this.addDrawingAt('text', start.x, start.y - 20, 160, 44);
      return;
    }
    if (tool !== 'pencil' && (w < 3 || h < 3)) {
      if (tool === 'line' || tool === 'arrow') { w = Math.max(w, 30); h = Math.max(h, 2); }
      else { w = 120; h = 90; }
    }
    if (tool === 'pencil') {
      if (!points.length || (w < 2 && h < 2)) return;
    }
    const settings = this.store.drawSettings;
    const rect = {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: Math.max(4, w),
      h: Math.max(4, h),
    };
    // Pencil bounds come from every sampled point, not only its endpoints.
    if (tool === 'pencil' && points.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of points) {
        minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
      }
      rect.x = minX; rect.y = minY;
      rect.w = Math.max(4, maxX - minX);
      rect.h = Math.max(4, maxY - minY);
    }
    const norm = (points.length ? points : [start, end]).map((p) => [
      clamp((p.x - rect.x) / rect.w, 0, 1),
      clamp((p.y - rect.y) / rect.h, 0, 1),
    ]);
    const type = tool === 'pencil' || tool === 'marker' ? 'path' : tool;
    const drawing = createDrawing(type, {
      x: Math.round(rect.x), y: Math.round(rect.y),
      w: Math.round(rect.w), h: Math.round(rect.h),
      z: nextZ(this.store.page),
      points: ['path', 'line', 'arrow'].includes(type) ? norm : [],
      stroke: settings.stroke,
      fill: ['line', 'arrow', 'path'].includes(type) ? 'none' : settings.fill,
      strokeWidth: tool === 'marker' ? Math.max(6, settings.strokeWidth * 3) : settings.strokeWidth,
      opacity: settings.opacity,
      dash: settings.dash,
      radius: settings.radius,
      sides: settings.polygonSides,
      text: 'Text',
    });
    const newId = drawing.id;
    this.store.mutate((project, store) => {
      store.page.drawings.push(drawing);
    }, { label: 'Draw shape', source: 'draw', ids: [newId] });
    this.store.select([newId]);
  }

  addDrawingAt(type, x, y, w, h) {
    const settings = this.store.drawSettings;
    const drawing = createDrawing(type, {
      x: Math.round(x), y: Math.round(y), w, h, z: nextZ(this.store.page),
      stroke: settings.stroke, fill: settings.fill, strokeWidth: settings.strokeWidth,
      opacity: settings.opacity, dash: settings.dash, sides: settings.polygonSides,
      text: 'Text',
    });
    this.store.mutate((project, store) => store.page.drawings.push(drawing), {
      label: 'Add drawing', source: 'draw', ids: [drawing.id],
    });
    this.store.select([drawing.id]);
  }

  onPointerUp(e) {
    const drag = this.drag;
    if (!drag) return;
    if (drag.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
    try { this.scroll.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    this.drag = null;
    this.scroll.classList.remove('panning', 'dragging-el');
    if (drag.mode === 'move' || drag.mode === 'resize' || drag.mode === 'rotate') {
      if (drag.moved) this.store.endGesture({ source: drag.mode, ids: this.store.selection });
      else {
        this.store.history.cancel();
        this.store._gestureDepth = 0;
      }
      this.renderGuides([]);
      this.renderAll();
    } else if (drag.mode === 'marquee') {
      this.marqueeEl.style.display = 'none';
      if (drag.moved) this.selectInRect(drag.start, this._lastPointer ? this.clampPoint(this.pointFromEvent(this._lastPointer)) : drag.start, drag);
      else if (!drag.shift) this.store.clearSelection();
    } else if (drag.mode === 'draw') {
      this.drawOverlay.innerHTML = '';
      this.tempDrawing = null;
      this.commitDrawing(drag);
      this.renderAll();
    }
    if (drag.mode === 'pan') this._lastPointer = null;
  }

  cancelDrag() {
    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;
    this.drawOverlay.innerHTML = '';
    this.marqueeEl.style.display = 'none';
    this.guidesEl.innerHTML = '';
    this.store.history.cancel();
    this.store._gestureDepth = 0;
    if (drag.snapshot && ['move', 'resize', 'rotate'].includes(drag.mode)) {
      this.store.project = drag.snapshot;
      this.store.markDirty('Edit');
    }
    this.renderAll();
  }

  selectInRect(a, b, drag) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(a.x - b.x);
    const h = Math.abs(a.y - b.y);
    if (w < 3 && h < 3) return;
    const ids = new Set(drag.addBase || []);
    const test = (entity, isDrawing) => {
      const v = isDrawing ? resolveDrawing(entity, this.store.device) : resolveVisual(entity, this.store.device);
      if (!v.visible) return false;
      return v.x < x + w && v.x + v.w > x && v.y < y + h && v.y + v.h > y;
    };
    for (const el of this.store.page.elements) if (test(el, false)) ids.add(el.id);
    for (const d of this.store.page.drawings || []) if (test(d, true)) ids.add(d.id);
    this.store.select([...ids]);
  }

  /* ---------------- Wheel / zoom ---------------- */
  onWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const rect = this.scroll.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const factor = Math.exp(-e.deltaY * 0.0015);
      this.store.setZoom(this.store.zoom * factor, anchor);
      return;
    }
    e.preventDefault();
    if (e.altKey) {
      const rect = this.scroll.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.store.setZoom(this.store.zoom * Math.exp(-e.deltaY * 0.0015), anchor);
      return;
    }
    this.store.setPan({ x: this.store.pan.x - e.deltaX, y: this.store.pan.y - e.deltaY });
  }

  zoomBy(factor) {
    const scrollRect = this.scroll.getBoundingClientRect();
    this.store.setZoom(this.store.zoom * factor, { x: scrollRect.width / 2, y: scrollRect.height / 2 });
  }

  zoomTo(zoom) {
    const scrollRect = this.scroll.getBoundingClientRect();
    this.store.setZoom(zoom, { x: scrollRect.width / 2, y: scrollRect.height / 2 });
  }

  fitToView() {
    if (!this.scroll) return;
    const vw = this.scroll.clientWidth;
    const vh = this.scroll.clientHeight;
    const pageW = this.store.deviceWidth;
    const pageH = this.pageHeight();
    const padding = 72;
    const zoom = clamp(Math.min((vw - padding * 2) / pageW, (vh - padding) / pageH), 0.12, 1.25);
    this.store.zoom = zoom;
    this.store.pan = {
      x: Math.max(28, (vw - pageW * zoom) / 2),
      y: Math.max(24, (vh - pageH * zoom) / 2),
    };
    this.applyViewport();
  }

  /* ---------------- Text editing ---------------- */
  editableNode(node, type) {
    if (type === 'button' || type === 'submit') return node.querySelector('.rc-btn-inner');
    if (type === 'link') return node.querySelector('.rc-link-inner');
    if (type === 'text') return node.querySelector('[data-rc-text]');
    if (type === 'badge') return node.querySelector('span');
    return node.querySelector('[data-rc-text]') || node.querySelector('.rc-alert-el span:last-child');
  }

  onDoubleClick(e) {
    const hit = e.target.closest?.('[data-rc-id]');
    if (!hit) return;
    const id = hit.getAttribute('data-rc-id');
    const el = this.store.page.elements.find((x) => x.id === id);
    if (!el || el.locked) return;
    if (!EDITABLE_TYPES.has(el.type)) {
      if (el.type === 'image') {
        this.store.select([id]);
        document.dispatchEvent(new CustomEvent('drawcode:focus-props', { detail: { tab: 'design' } }));
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.beginTextEdit(el, hit);
  }

  beginTextEdit(el, node) {
    if (this.editing) this.finishTextEdit(true);
    const target = this.editableNode(node, el.type);
    if (!target) return;
    const original = target.textContent;
    target.setAttribute('contenteditable', 'true');
    target.style.userSelect = 'text';
    target.focus();
    const range = document.createRange();
    range.selectNodeContents(target);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    this.editing = { id: el.id, node: target, original, type: el.type, committed: false };
    const onKey = (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        this.finishTextEdit(false);
      } else if (ev.key === 'Enter' && !ev.shiftKey && !['paragraph', 'textarea', 'alert'].includes(el.type)) {
        ev.preventDefault();
        this.finishTextEdit(true);
      } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        this.finishTextEdit(true);
      }
    };
    const onBlur = () => setTimeout(() => {
      if (this.editing?.node === target) this.finishTextEdit(true);
    }, 0);
    target.addEventListener('keydown', onKey);
    target.addEventListener('blur', onBlur);
    this.editing.cleanup = () => {
      target.removeEventListener('keydown', onKey);
      target.removeEventListener('blur', onBlur);
    };
  }

  finishTextEdit(commit = true) {
    const editing = this.editing;
    if (!editing) return;
    this.editing = null;
    try { editing.cleanup?.(); } catch { /* ignore */ }
    editing.node.removeAttribute('contenteditable');
    editing.node.style.userSelect = '';
    if (!commit) {
      this.renderPageContentOnly();
      return;
    }
    const text = String(editing.node.innerText || '').replace(/\u00a0/g, ' ').replace(/\n$/, '');
    if (text === editing.original) {
      this.renderPageContentOnly();
      return;
    }
    this.store.mutate((project, store) => {
      const el = store.page.elements.find((x) => x.id === editing.id);
      if (el) el.props.text = text;
    }, { label: 'Edit text', source: 'text', ids: [editing.id] });
  }

  /* ---------------- Drop from library ---------------- */
  onDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    this.scroll.classList.add('drop-target');
    this.$('workspace')?.classList.add('drag-over');
  }

  onDrop(e) {
    e.preventDefault();
    this.scroll.classList.remove('drop-target');
    this.$('workspace')?.classList.remove('drag-over');
    const raw = e.dataTransfer.getData('application/x-drawcode-element') || e.dataTransfer.getData('text/plain');
    if (!raw || !raw.startsWith('element:')) return;
    const type = raw.slice(8);
    const point = this.pointFromEvent(e);
    this.addElementAt(type, point.x, point.y);
  }

  addElementAt(type, x, y) {
    let el;
    try {
      el = createElement(type);
    } catch {
      return null;
    }
    const store = this.store;
    const pageW = store.deviceWidth;
    const w = Math.min(el.w, Math.max(80, pageW - 40));
    const left = clamp(Math.round(x - w / 2), 8, Math.max(8, pageW - w - 8));
    const top = clamp(Math.round(y - el.h / 2), 8, Math.max(8, this.pageHeight() - el.h - 8));
    el.x = left; el.y = top; el.w = w;
    if (store.device !== 'desktop') {
      el.responsive = { tablet: {}, mobile: {} };
      el.responsive[store.device] = { x: left, y: top, w };
    }
    const newId = el.id;
    store.mutate((project, s) => {
      addElement(project, s.page, el, { z: nextZ(s.page) });
    }, { label: `Add ${el.type}`, source: 'add', ids: [newId] });
    store.select([newId]);
    if (store.tool !== 'select') store.setTool('select');
    return el;
  }

  addElementCenter(type) {
    const el = createElement(type);
    const x = this.store.deviceWidth / 2;
    const y = Math.max(120, this.pageHeight() / 3);
    return this.addElementAt(type, x, y);
  }

  /* ---------------- Keyboard helpers used by main ---------------- */
  nudgeSelection(dx, dy) {
    const store = this.store;
    if (!store.selection.length) return false;
    const ids = new Set(store.selection);
    const entities = [...store.page.elements, ...(store.page.drawings || [])].filter((e) => ids.has(e.id) && !e.locked);
    if (!entities.length) return false;
    store.mutate((project, s) => {
      for (const entity of entities) {
        const v = entity.kind === 'drawing' ? resolveDrawing(entity, s.device) : resolveVisual(entity, s.device);
        this.writeVisual(entity, { x: Math.round(v.x + dx), y: Math.round(v.y + dy) });
      }
    }, { label: 'Nudge', source: 'nudge', ids: [...ids] });
    return true;
  }

  clearSelection() {
    this.store.clearSelection();
  }

  setTool(tool) {
    this.store.setTool(tool);
    this.updateCursor();
  }

  updateCursor() {
    const tool = this.store.tool;
    this.scroll.classList.toggle('tool-hand', tool === 'hand');
    this.scroll.classList.toggle('tool-draw', tool === 'draw');
    this.scroll.classList.remove('tool-select');
  }

  startTextTool() {
    this.store.drawSettings.tool = 'text';
    this.store.setTool('draw');
  }

  selectAll() {
    this.store.selectAll();
  }

  deleteSelection() {
    this.store.deleteSelection();
  }

  duplicateSelection() {
    this.store.duplicateSelection();
  }
}

export { DRAW_TOOLS };
