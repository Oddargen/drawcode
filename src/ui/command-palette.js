/* Command palette: keyboard-first access to every editor action. */
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { CATEGORIES } from '../elements/catalog.js';

const PANEL_COMMANDS = [
  ['elements', 'Elements library', 'plus-square'],
  ['draw', 'Drawing tools', 'pen'],
  ['pages', 'Pages', 'pages'],
  ['layers', 'Layers', 'layers'],
  ['assets', 'Assets', 'image'],
  ['components', 'Components', 'component'],
];

/* Loose match so “adpar” finds “Add paragraph”. */
function subsequence(text, query) {
  if (!query) return true;
  const hay = text.toLowerCase();
  let at = 0;
  for (const ch of query) {
    at = hay.indexOf(ch, at);
    if (at === -1) return false;
    at += 1;
  }
  return true;
}

function buildCommands(ctx) {
  const { store, canvas, leftPanel } = ctx;
  const list = [];
  const add = (group, label, command) => list.push({ group, label, icon: 'plus', ...command });

  for (const category of CATEGORIES) {
    for (const item of category.items) {
      add('Add element', `Add ${item.label}`, {
        icon: item.icon,
        hint: category.label,
        run: () => canvas?.addElementCenter(item.type),
      });
    }
  }

  for (const [panel, label, iconName] of PANEL_COMMANDS) {
    add('Panels', `Open ${label}`, {
      icon: iconName,
      run: () => { ctx.showPanel('left'); leftPanel?.setPanel(panel); },
    });
  }
  add('Panels', 'Toggle elements panel', { icon: 'panel-left', hint: 'Ctrl Alt L', run: () => ctx.togglePanel('left') });
  add('Panels', 'Toggle inspector', { icon: 'panel-right', hint: 'Ctrl Alt R', run: () => ctx.togglePanel('right') });
  add('Panels', 'Browse templates', { icon: 'sparkles', run: () => ctx.openTemplates() });

  add('Canvas', 'Toggle grid', { icon: 'grid', hint: 'G', run: () => store.setGrid({ visible: !store.grid.visible }) });
  add('Canvas', 'Toggle snapping', { icon: 'magnet', hint: 'Shift G', run: () => store.setGrid({ snap: !store.grid.snap }) });
  add('Canvas', 'Zoom in', { icon: 'plus', hint: 'Ctrl +', run: () => canvas?.zoomBy(1.15) });
  add('Canvas', 'Zoom out', { icon: 'minus', hint: 'Ctrl -', run: () => canvas?.zoomBy(1 / 1.15) });
  add('Canvas', 'Reset zoom to 100%', { icon: 'crosshair', hint: 'Ctrl 0', run: () => store.setZoom(1) });
  add('Canvas', 'Fit page to view', { icon: 'maximize', hint: 'Shift 1', run: () => canvas?.fitToView() });
  add('Canvas', 'Desktop canvas', { icon: 'desktop', run: () => store.setDevice('desktop') });
  add('Canvas', 'Tablet canvas', { icon: 'tablet', run: () => store.setDevice('tablet') });
  add('Canvas', 'Mobile canvas', { icon: 'mobile', run: () => store.setDevice('mobile') });
  add('Canvas', 'Switch light or dark editor', { icon: 'moon', run: () => ctx.toggleTheme() });

  add('Selection', 'Duplicate selection', { icon: 'copy-plus', hint: 'Ctrl D', run: () => store.duplicateSelection(20) });
  add('Selection', 'Delete selection', { icon: 'trash', hint: 'Del', run: () => store.deleteSelection() });
  add('Selection', 'Select everything on the page', { icon: 'cursor', hint: 'Ctrl A', run: () => store.selectAll() });
  add('Selection', 'Bring to front', { icon: 'arrow-up', run: () => store.bringSelectionToFront() });
  add('Selection', 'Send to back', { icon: 'arrow-down', run: () => store.sendSelectionToBack() });
  add('Selection', 'Group selection', { icon: 'component', hint: 'Ctrl G', run: () => store.groupSelection() });
  add('Selection', 'Ungroup selection', { icon: 'component', hint: 'Ctrl Shift G', run: () => store.ungroupSelection() });
  add('Selection', 'Copy style', { icon: 'copy', hint: 'Ctrl Alt C', run: () => ctx.copyStyle() });
  add('Selection', 'Paste style', { icon: 'clipboard', hint: 'Ctrl Alt V', run: () => ctx.pasteStyle() });

  const ARRANGE = [
    ['left', 'Align left', 'align-left'],
    ['center-h', 'Align centre', 'align-center'],
    ['right', 'Align right', 'align-right'],
    ['top', 'Align top', 'arrow-up'],
    ['center-v', 'Align middle', 'align-center'],
    ['bottom', 'Align bottom', 'arrow-down'],
  ];
  for (const [dir, label, iconName] of ARRANGE) {
    add('Arrange', label, { icon: iconName, run: () => store.alignSelection(dir) });
  }
  add('Arrange', 'Distribute evenly across', { icon: 'move-horizontal', run: () => store.distributeSelection('horizontal') });
  add('Arrange', 'Distribute evenly down', { icon: 'grip-vertical', run: () => store.distributeSelection('vertical') });

  add('Project', 'Find in project', { icon: 'search', hint: 'Ctrl Shift F', run: () => ctx.findInProject() });
  add('Project', 'Save project', { icon: 'save', hint: 'Ctrl S', run: () => ctx.save() });
  add('Project', 'Preview website', { icon: 'play', hint: 'Ctrl Enter', run: () => ctx.openPreview() });
  add('Project', 'Export website', { icon: 'download', run: () => ctx.openExport() });
  add('Project', 'Publish website', { icon: 'globe', run: () => ctx.openPublish?.() });
  add('Project', 'Open visual logic', { icon: 'blocks', run: () => ctx.openLogic() });
  add('Project', 'Open projects', { icon: 'folder', run: () => ctx.openProjects() });
  add('Project', 'Settings', { icon: 'settings', run: () => ctx.openSettings() });
  add('Project', 'Keyboard shortcuts', { icon: 'keyboard', run: () => ctx.openHelp('shortcuts') });
  add('Project', 'Ask the local assistant', { icon: 'sparkles', hint: 'Ctrl Shift K', run: () => ctx.openAssistant?.() });

  return list;
}

export function openCommandPalette(ctx) {
  const open = document.querySelector('.palette-backdrop');
  if (open) { open.remove(); return; }

  const all = buildCommands(ctx);
  const backdrop = document.createElement('div');
  backdrop.className = 'palette-backdrop';
  backdrop.innerHTML = `
    <div class="palette" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="palette-input-row">
        ${icon('search')}
        <input class="palette-input" type="text" placeholder="Search actions, elements and panels" autocomplete="off" spellcheck="false" aria-label="Search commands">
        <kbd>Esc</kbd>
      </div>
      <div class="palette-list" role="listbox" aria-label="Commands"></div>
      <div class="palette-foot"><span>Up and down to move</span><span>Enter to run</span><span>Ctrl K for this list</span></div>
    </div>`;
  document.body.appendChild(backdrop);

  const input = backdrop.querySelector('.palette-input');
  const list = backdrop.querySelector('.palette-list');
  let shown = [];
  let active = 0;

  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey, true);
  };

  const run = (index) => {
    const command = shown[index];
    if (!command) return;
    close();
    command.run();
  };

  const render = (keepScroll = true) => {
    const query = input.value.trim().toLowerCase();
    shown = all.filter((command) => subsequence(`${command.label} ${command.hint || ''}`, query));
    if (!shown.length) {
      list.innerHTML = `<div class="palette-empty">Nothing matches “${escapeHtml(input.value.trim())}”.</div>`;
      return;
    }
    active = Math.max(0, Math.min(active, shown.length - 1));
    let html = '';
    let group = '';
    shown.forEach((command, index) => {
      if (command.group !== group) {
        group = command.group;
        html += `<div class="palette-group">${escapeHtml(group)}</div>`;
      }
      html += `<button class="palette-item${index === active ? ' active' : ''}" data-index="${index}" role="option" aria-selected="${index === active}">
        ${icon(command.icon)}<span>${escapeHtml(command.label)}</span>${command.hint ? `<kbd class="palette-hint">${escapeHtml(command.hint)}</kbd>` : ''}
      </button>`;
    });
    list.innerHTML = html;
    if (keepScroll) list.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const move = (delta) => {
    if (!shown.length) return;
    active = (active + delta + shown.length) % shown.length;
    render();
  };

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); move(1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); move(-1); return; }
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run(active); }
  }

  input.addEventListener('input', () => { active = 0; render(false); });
  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-index]');
    if (row) run(Number(row.dataset.index));
  });
  list.addEventListener('mousemove', (e) => {
    const row = e.target.closest('[data-index]');
    if (!row) return;
    const index = Number(row.dataset.index);
    if (index === active) return;
    active = index;
    list.querySelectorAll('[data-index]').forEach((item) => {
      const isActive = Number(item.dataset.index) === active;
      item.classList.toggle('active', isActive);
      item.setAttribute('aria-selected', String(isActive));
    });
  });
  backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey, true);

  render();
  input.focus();
}
