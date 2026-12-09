/* DrawCode bootstrap: wire the store, canvas, panels, dialogs and shortcuts. */
import { Store } from './core/store.js';
import { createProject } from './core/model.js';
import { clamp } from './core/util.js';
import { CanvasEngine } from './canvas/canvas.js';
import { LeftPanel } from './ui/left-panel.js';
import { PropertiesPanel } from './ui/properties.js';
import { LogicEditor } from './ui/logic.js';
import { Preview } from './ui/preview.js';
import { ProjectManager } from './ui/project-manager.js';
import { openExportDialog } from './ui/export-dialog.js';
import { openPublishDialog } from './ui/publish.js';
import { openSettingsDialog } from './ui/settings.js';
import { openHelpDialog } from './ui/help.js';
import { openCommandPalette } from './ui/command-palette.js';
import { openAssistant } from './ui/assistant.js';
import { openFind } from './ui/find.js';
import { startTour } from './ui/onboarding.js';
import { openTemplatesDialog } from './templates/templates.js';
import { hydrateIcons, icon } from './ui/icons.js';
import { toast, closeTopModal } from './ui/dialog.js';
import {
  getLastProjectId, loadProjectRecord, listProjectRecords, saveProjectRecord,
} from './storage/project-storage.js';

const store = new Store();
let canvas = null;
let leftPanel = null;
let properties = null;
let logic = null;
let preview = null;
let projectManager = null;

const $ = (id) => document.getElementById(id);

/* ---------------- Theme ---------------- */

function applyTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  store.settingsTheme = next;
  document.documentElement.dataset.theme = next;
  const btn = $('statusTheme');
  if (btn) {
    btn.innerHTML = icon(next === 'dark' ? 'sun' : 'moon');
    btn.title = next === 'dark' ? 'Switch to light editor' : 'Switch to dark editor';
  }
}

function toggleTheme() {
  store.setTheme(store.settingsTheme === 'dark' ? 'light' : 'dark');
}

/* ---------------- Panels and layout ---------------- */

const PANEL_KEY = 'drawcode.panels';
const panelState = { left: false, right: false };

function initPanels() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PANEL_KEY) || 'null'); } catch { saved = null; }
  if (saved && typeof saved === 'object') {
    panelState.left = !!saved.left;
    panelState.right = !!saved.right;
  } else {
    // Narrow windows start with both panels collapsed so the canvas keeps the room.
    const narrow = window.innerWidth < 1000;
    panelState.left = narrow;
    panelState.right = narrow;
  }
  applyPanels();
}

function applyPanels() {
  const app = $('app');
  if (app) {
    app.classList.toggle('hide-left', panelState.left);
    app.classList.toggle('hide-right', panelState.right);
  }
  const left = $('btnPanelLeft');
  const right = $('btnPanelRight');
  if (left) {
    left.classList.toggle('active', !panelState.left);
    left.title = `${panelState.left ? 'Show' : 'Hide'} elements panel (Ctrl+Alt+L)`;
  }
  if (right) {
    right.classList.toggle('active', !panelState.right);
    right.title = `${panelState.right ? 'Show' : 'Hide'} inspector (Ctrl+Alt+R)`;
  }
}

function setPanelHidden(side, hidden) {
  panelState[side] = hidden;
  try { localStorage.setItem(PANEL_KEY, JSON.stringify(panelState)); } catch { /* storage disabled */ }
  applyPanels();
  requestAnimationFrame(() => canvas?.fitToView());
}

function togglePanel(side) { setPanelHidden(side, !panelState[side]); }
function showPanel(side) { if (panelState[side]) setPanelHidden(side, false); }

/* ---------------- Styles and commands ---------------- */

function copyStyle() {
  const ok = store.copyStyle();
  toast(ok ? 'Style copied. Paste it onto another element.' : 'Select an element to copy its style.', { tone: ok ? 'success' : 'info', duration: 1700 });
}

function pasteStyle() {
  const ok = store.pasteStyle();
  toast(ok ? 'Style applied.' : 'Copy a style first.', { tone: ok ? 'success' : 'info', duration: 1500 });
}

function openLogic() {
  const selected = store.selectedAny();
  if (selected) logic?.open('element', selected.id);
  else logic?.open('page', store.currentPageId);
}

function paletteContext() {
  return {
    store,
    canvas,
    leftPanel,
    showPanel,
    togglePanel,
    copyStyle,
    pasteStyle,
    toggleTheme,
    save: () => projectManager?.saveNow(true),
    openPreview: () => preview?.open(),
    openExport: () => openExportDialog(store),
    openPublish: () => openPublishDialog(store),
    openLogic,
    openProjects: () => projectManager?.openManager(),
    openSettings: () => openSettingsDialog(store),
    openHelp: (tab) => openHelpDialog(store, tab ? { tab } : {}),
    openTemplates: () => openTemplatesDialog(store),
    openAssistant: openAssistantPanel,
    findInProject,
  };
}

function openPalette() { openCommandPalette(paletteContext()); }

function assistantContext() {
  return {
    store,
    canvas,
    openPreview: () => preview?.open(),
    openExport: () => openExportDialog(store),
    openPublish: () => openPublishDialog(store),
    fitView: () => canvas?.fitToView(),
    save: () => projectManager?.saveNow(true),
  };
}

function openAssistantPanel() { openAssistant(assistantContext()); }

function findInProject() {
  openFind(store, { onJump: () => canvas?.fitToView() });
}

/* ---------------- Toolbar state ---------------- */

function syncHistory({ canUndo, canRedo } = store.historyState()) {
  const undo = $('btnUndo');
  const redo = $('btnRedo');
  if (undo) undo.disabled = !canUndo;
  if (redo) redo.disabled = !canRedo;
}

function syncZoom() {
  const label = $('zoomLabel');
  if (label) label.textContent = `${Math.round(store.zoom * 100)}%`;
}

function syncDevice() {
  document.querySelectorAll('#deviceSwitch [data-device]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.device === store.device);
  });
}

function syncTools() {
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === store.tool);
  });
  const draw = $('toolDraw');
  if (draw) draw.classList.toggle('active', store.tool === 'draw');
}

function syncGrid() {
  const grid = $('btnGrid');
  const snap = $('btnSnap');
  if (grid) grid.classList.toggle('active', !!store.grid.visible);
  if (snap) snap.classList.toggle('active', !!store.grid.snap);
}

function setTool(tool) {
  canvas?.setTool(tool);
  if (tool === 'draw') {
    if (!store.drawSettings.tool || store.drawSettings.tool === 'select') store.drawSettings.tool = 'pencil';
    leftPanel?.setPanel('draw');
  }
  syncTools();
}

/* ---------------- Split panes ---------------- */

function setupSplitter(el, side) {
  if (!el) return;
  const varName = side === 'left' ? '--left-w' : '--right-w';
  const min = side === 'left' ? 220 : 240;
  const max = side === 'left' ? 460 : 440;
  const saved = Number(localStorage.getItem(`drawcode.${side}-width`));
  if (saved) document.documentElement.style.setProperty(varName, `${clamp(saved, min, max)}px`);
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const root = document.documentElement;
    const start = parseFloat(getComputedStyle(root).getPropertyValue(varName)) || (side === 'left' ? 260 : 276);
    document.body.classList.add('resizing-cols');
    el.classList.add('dragging');
    const move = (ev) => {
      const delta = side === 'left' ? ev.clientX - startX : startX - ev.clientX;
      const next = clamp(Math.round(start + delta), min, max);
      root.style.setProperty(varName, `${next}px`);
    };
    const up = () => {
      document.body.classList.remove('resizing-cols');
      el.classList.remove('dragging');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const value = parseFloat(getComputedStyle(root).getPropertyValue(varName));
      if (Number.isFinite(value)) localStorage.setItem(`drawcode.${side}-width`, String(Math.round(value)));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
}

/* ---------------- Keyboard shortcuts ---------------- */

function isTypingTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return true;
  if (target.closest('.blocklyWidgetDiv, .blocklyTooltipDiv, .modal-backdrop, .logic-overlay, .preview-overlay, .tour-card')) return true;
  return false;
}

function overlaysOpen() {
  return {
    logic: !!document.querySelector('.logic-overlay'),
    modal: !!document.querySelector('.modal-backdrop'),
    preview: !!document.querySelector('.preview-overlay'),
    tour: !!document.querySelector('.tour-backdrop'),
    palette: !!document.querySelector('.palette-backdrop'),
    find: !!document.querySelector('.find-backdrop'),
    assistant: !!document.querySelector('.ai-backdrop'),
  };
}

function onKeyDown(e) {
  const typing = isTypingTarget(e.target);
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key;
  const lower = key.length === 1 ? key.toLowerCase() : key;
  const state = overlaysOpen();

  if (mod && lower === 's') {
    e.preventDefault();
    projectManager?.saveNow(true);
    return;
  }
  if (mod && key === 'Enter') {
    e.preventDefault();
    if (state.preview) preview?.close();
    else if (!state.logic && !state.modal) preview?.open();
    return;
  }
  if (state.logic || state.preview) return;
  if (mod && lower === 'k' && !state.modal && !state.tour) {
    e.preventDefault();
    openPalette();
    return;
  }
  if (mod && e.shiftKey && lower === 'k' && !state.modal && !state.tour) {
    e.preventDefault();
    openAssistantPanel();
    return;
  }
  if (state.tour) {
    if (key === 'Escape') document.getElementById('tourRoot').innerHTML = '';
    return;
  }
  if (state.modal) {
    if (key === 'Escape') { e.preventDefault(); closeTopModal(); }
    return;
  }
  if (state.palette || state.assistant || state.find || typing) return;

  if (mod) {
    switch (lower) {
      case 'z':
        e.preventDefault();
        if (e.shiftKey) store.redo(); else store.undo();
        return;
      case 'y':
        e.preventDefault();
        store.redo();
        return;
      case 'c':
        if (e.altKey) { e.preventDefault(); copyStyle(); return; }
        if (store.selection.length) { e.preventDefault(); store.copySelection(); }
        return;
      case 'f':
        if (e.shiftKey) { e.preventDefault(); findInProject(); }
        return;
      case 'v':
        if (e.altKey) { e.preventDefault(); pasteStyle(); return; }
        e.preventDefault();
        if (!store.pasteClipboard(20)) toast('Nothing to paste yet.', { tone: 'info', duration: 1500 });
        return;
      case 'l':
        if (e.altKey) { e.preventDefault(); togglePanel('left'); }
        return;
      case 'r':
        if (e.altKey) { e.preventDefault(); togglePanel('right'); }
        return;
      case 'd':
        e.preventDefault();
        if (!store.duplicateSelection(20)) toast('Select something first.', { tone: 'info', duration: 1500 });
        return;
      case 'a':
        e.preventDefault();
        store.selectAll();
        return;
      case 'g':
        e.preventDefault();
        if (e.shiftKey) store.ungroupSelection(); else store.groupSelection();
        return;
      case '0':
        e.preventDefault();
        store.setZoom(1);
        return;
      case '=':
      case '+':
        e.preventDefault();
        canvas?.zoomBy(1.15);
        return;
      case '-':
        e.preventDefault();
        canvas?.zoomBy(1 / 1.15);
        return;
      default:
        return;
    }
  }

  switch (key) {
    case 'Delete':
    case 'Backspace':
      if (store.selection.length) { e.preventDefault(); store.deleteSelection(); }
      break;
    case 'Escape':
      if (canvas?.drag) canvas.cancelDrag();
      else store.clearSelection();
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
    case 'ArrowUp':
    case 'ArrowDown': {
      if (!store.selection.length) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
      const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
      canvas?.nudgeSelection(dx, dy);
      break;
    }
    case 'v':
    case 'V':
      setTool('select');
      break;
    case 'h':
    case 'H':
      setTool('hand');
      break;
    case 'p':
    case 'P':
      setTool('draw');
      break;
    case 't':
    case 'T':
      canvas?.addElementCenter('heading');
      break;
    case 'g':
      store.setGrid({ visible: !store.grid.visible });
      break;
    case 'G':
      if (e.shiftKey) store.setGrid({ snap: !store.grid.snap });
      break;
    case '?':
      openHelpDialog(store, { tab: 'shortcuts' });
      break;
    case '!':
    case '1':
      if (e.shiftKey) canvas?.fitToView();
      break;
    default:
      break;
  }
}

/* ---------------- Bootstrap ---------------- */

function bindToolbar() {
  $('btnUndo')?.addEventListener('click', () => store.undo());
  $('btnRedo')?.addEventListener('click', () => store.redo());
  $('btnRun')?.addEventListener('click', () => preview?.open());
  $('btnExport')?.addEventListener('click', () => openExportDialog(store));
  $('btnPublish')?.addEventListener('click', () => openPublishDialog(store));
  $('btnSettings')?.addEventListener('click', () => openSettingsDialog(store));
  $('btnHelp')?.addEventListener('click', () => openHelpDialog(store));
  $('btnLogic')?.addEventListener('click', () => openLogic());
  $('btnPalette')?.addEventListener('click', () => openPalette());
  $('btnAssistant')?.addEventListener('click', () => openAssistantPanel());
  $('btnPanelLeft')?.addEventListener('click', () => togglePanel('left'));
  $('btnPanelRight')?.addEventListener('click', () => togglePanel('right'));

  document.querySelectorAll('#deviceSwitch [data-device]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setDevice(btn.dataset.device);
      syncDevice();
    });
  });

  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });

  $('btnGrid')?.addEventListener('click', () => store.setGrid({ visible: !store.grid.visible }));
  $('btnSnap')?.addEventListener('click', () => store.setGrid({ snap: !store.grid.snap }));
  $('btnZoomIn')?.addEventListener('click', () => canvas?.zoomBy(1.15));
  $('btnZoomOut')?.addEventListener('click', () => canvas?.zoomBy(1 / 1.15));
  $('btnZoomFit')?.addEventListener('click', () => canvas?.fitToView());
  $('zoomLabel')?.addEventListener('click', () => store.setZoom(1));
  $('statusTheme')?.addEventListener('click', toggleTheme);

  window.addEventListener('drawcode:open-settings', () => openSettingsDialog(store));
  window.addEventListener('drawcode:start-tour', () => startTour(store));
  window.addEventListener('drawcode:project-loaded', () => {
    store.setDevice('desktop');
    syncAll();
    requestAnimationFrame(() => canvas?.fitToView());
  });
}

function syncAll() {
  syncHistory();
  syncZoom();
  syncDevice();
  syncTools();
  syncGrid();
}

function bindStoreEvents() {
  store.on('history', syncHistory);
  store.on('viewport', syncZoom);
  store.on('zoom', syncZoom);
  store.on('device', () => { syncDevice(); syncZoom(); });
  store.on('tool', syncTools);
  store.on('grid', syncGrid);
  store.on('theme', ({ theme }) => applyTheme(theme));
  store.on('project', () => {
    syncAll();
    const nameInput = $('projectName');
    if (nameInput) nameInput.value = store.project.name;
    document.title = `${store.project.name} — DrawCode`;
    // Project settings also carry toolbar state.
    syncGrid();
  });
  store.on('page', () => syncZoom());
}

async function restoreSession() {
  let loaded = null;
  let recovered = false;
  try {
    const lastId = await getLastProjectId();
    if (lastId) {
      const record = await loadProjectRecord(lastId);
      if (record) loaded = record;
    }
    if (!loaded) {
      const list = await listProjectRecords();
      if (list.length) {
        const record = await loadProjectRecord(list[0].id);
        if (record) { loaded = record; recovered = true; }
      }
    }
  } catch (err) {
    console.warn('[DrawCode] Could not read saved projects', err);
  }

  if (loaded) {
    try {
      await projectManager.loadProject(loaded.project, { savedAt: loaded.updatedAt });
      if (recovered) toast(`Recovered “${loaded.project.name}”.`, { tone: 'info' });
      if (loaded.project.settings?.showOnboarding) {
        setTimeout(() => startTour(store), 800);
      }
      return;
    } catch (err) {
      console.error(err);
      toast('Could not open the saved project. Starting a fresh website.', { tone: 'warn' });
    }
  }

  const project = createProject('My First Website');
  try { await saveProjectRecord(project); } catch (err) { console.warn(err); }
  await projectManager.loadProject(project, { savedAt: Date.now() });
  setTimeout(() => startTour(store), 800);
}

async function boot() {
  hydrateIcons(document);
  applyTheme(store.settingsTheme);
  initPanels();

  canvas = new CanvasEngine(store).mount();
  leftPanel = new LeftPanel(store, canvas).mount();
  properties = new PropertiesPanel(store, canvas, leftPanel).mount();
  logic = new LogicEditor(store).mount();
  preview = new Preview(store).mount();
  projectManager = new ProjectManager(store, {
    onLoaded: () => {
      syncAll();
      requestAnimationFrame(() => canvas?.fitToView());
    },
  }).init();

  // Expose the app for debugging and for the built-in automation tests.
  window.drawcode = {
    store, canvas, leftPanel, properties, logic, preview, projectManager,
    saveNow: (silent) => projectManager?.saveNow(silent),
    openExport: () => openExportDialog(store),
    openPublish: () => openPublishDialog(store),
    openPalette,
    openAssistant: openAssistantPanel,
    findInProject,
    togglePanel,
    copyStyle,
    pasteStyle,
  };

  bindStoreEvents();
  bindToolbar();
  setupSplitter($('splitLeft'), 'left');
  setupSplitter($('splitRight'), 'right');
  document.addEventListener('keydown', onKeyDown);
  syncAll();

  window.addEventListener('unhandledrejection', (e) => {
    console.error('[DrawCode] Unhandled promise rejection', e.reason);
  });

  await restoreSession();
  syncAll();

  // If the browser blocks IndexedDB, still let the editor work in memory.
  if (!window.indexedDB) {
    toast('Browser storage is unavailable. Export a project backup to keep your work.', { tone: 'warn', duration: 7000 });
  }
}

boot().catch((err) => {
  console.error('[DrawCode] Failed to start', err);
  try { toast('DrawCode could not start: ' + (err?.message || err), { tone: 'error', duration: 10000 }); } catch { /* ignore */ }
});
