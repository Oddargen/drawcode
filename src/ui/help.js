/* Help centre: guided tutorials, shortcuts and how DrawCode works. */
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { openModal, toast } from './dialog.js';

const SHORTCUTS = [
  { group: 'Editing', rows: [
    ['Undo', ['Ctrl', 'Z']], ['Redo', ['Ctrl', 'Y']], ['Copy', ['Ctrl', 'C']], ['Paste', ['Ctrl', 'V']],
    ['Duplicate', ['Ctrl', 'D']], ['Delete selection', ['Del']], ['Select all', ['Ctrl', 'A']], ['Save project', ['Ctrl', 'S']],
    ['Copy style', ['Ctrl', 'Alt', 'C']], ['Paste style', ['Ctrl', 'Alt', 'V']],
  ]},
  { group: 'Workspace', rows: [
    ['Command palette', ['Ctrl', 'K']], ['Find in project', ['Ctrl', 'Shift', 'F']], ['Elements panel', ['Ctrl', 'Alt', 'L']], ['Inspector', ['Ctrl', 'Alt', 'R']],
  ]},
  { group: 'Canvas', rows: [
    ['Pan canvas', ['Space', 'drag']], ['Zoom', ['Ctrl', 'wheel']], ['Fit page', ['Shift', '1']],
    ['Nudge selection', ['←↑↓→']], ['Nudge 10px', ['Shift', '←↑↓→']], ['Cancel drag', ['Esc']],
  ]},
  { group: 'Tools', rows: [
    ['Select tool', ['V']], ['Hand tool', ['H']], ['Draw tool', ['P']], ['Quick add heading', ['T']],
    ['Toggle grid', ['G']], ['Toggle snap', ['Shift', 'G']], ['Preview website', ['Ctrl', 'Enter']],
  ]},
  { group: 'Text', rows: [
    ['Edit text', ['Double-click']], ['Finish editing', ['Enter']], ['New line', ['Shift', 'Enter']],
    ['Cancel editing', ['Esc']], ['Line break in paragraph', ['Enter']],
  ]},
];

const GUIDES = [
  {
    title: 'Design on a real canvas',
    icon: 'frame',
    text: 'Drag elements from the left onto the page. Select anything to move, resize or rotate it. Use the device buttons to design tablet and phone versions without duplicating your work.',
  },
  {
    title: 'Make it move with Logic',
    icon: 'blocks',
    text: 'Open Logic to connect visual blocks. Start with an Events block like “when clicked”, then snap Actions underneath. Scripts run in the preview and in the exported website.',
  },
  {
    title: 'Pages that link together',
    icon: 'pages',
    text: 'Add pages from the Pages panel. Buttons and navbar links can point to another page by name, so navigation works offline in both export formats.',
  },
  {
    title: 'Keep your own media',
    icon: 'image',
    text: 'Upload images, audio and video in Assets. Files are stored in your browser and embedded into the export, so nothing is sent to a server and nothing breaks when you go offline.',
  },
  {
    title: 'Export once, run anywhere',
    icon: 'download',
    text: 'Choose a single HTML file for sharing, or a ZIP folder for hosting. Both include every page, style, image and script. Open index.html directly — no installation or server needed.',
  },
];

export function openHelpDialog(store, opts = {}) {
  const body = document.createElement('div');
  const tab = opts.tab || 'start';
  const render = () => {
    body.innerHTML = `
      <div class="help-tabs">
        <button data-help-tab="start" class="${tab === 'start' ? 'active' : ''}">Getting started</button>
        <button data-help-tab="logic" class="${tab === 'logic' ? 'active' : ''}">Logic</button>
        <button data-help-tab="shortcuts" class="${tab === 'shortcuts' ? 'active' : ''}">Shortcuts</button>
        <button data-help-tab="export" class="${tab === 'export' ? 'active' : ''}">Exporting</button>
        <button data-help-tab="about" class="${tab === 'about' ? 'active' : ''}">About</button>
      </div>
      <div data-help-content></div>`;
    body.querySelectorAll('[data-help-tab]').forEach((b) => b.addEventListener('click', () => {
      opts.tab = b.dataset.helpTab;
      render();
    }));
    const content = body.querySelector('[data-help-content]');
    content.innerHTML = contentFor(opts.tab, store);
    if (opts.tab === 'shortcuts') content.querySelector('[data-restart-tour]')?.addEventListener('click', () => {
      document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
      window.dispatchEvent(new CustomEvent('drawcode:start-tour'));
    });
  };
  render();
  return openModal({
    title: 'Help & learning',
    subtitle: 'Everything you need to build and publish your first website.',
    icon: 'help',
    size: 'lg',
    body,
    buttons: [
      { label: 'Watch the tour', icon: 'sparkles', close: false, onClick: () => {
        document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
        window.dispatchEvent(new CustomEvent('drawcode:start-tour'));
      } },
      { label: 'Done', variant: 'primary', onClick: () => {} },
    ],
  });
}

function contentFor(tab, store) {
  if (tab === 'shortcuts') {
    return `
      <div class="shortcut-cols">
        ${SHORTCUTS.map((group) => `<div class="shortcut-group"><h4>${escapeHtml(group.group)}</h4>
          ${group.rows.map(([label, keys]) => `<div class="shortcut-row"><span>${escapeHtml(label)}</span><span class="keys">${keys.map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join('')}</span></div>`).join('')}
        </div>`).join('')}
      </div>
      <div class="dialog-note">${icon('keyboard')}<div>Shortcuts are disabled while you are typing in a text field, so normal editing still works. Mac users can use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd>.</div></div>
      <button class="btn small" data-restart-tour style="margin-top:12px">${icon('sparkles')}<span>Replay the welcome tour</span></button>`;
  }
  if (tab === 'logic') {
    return `
      <div class="dialog-note">${icon('blocks')}<div><b>Logic is visual programming.</b> Blocks snap together to make scripts. The same blocks run in preview and in your exported website.</div></div>
      <div class="section-title">Your first script</div>
      <ol style="padding-left:18px;font-size:12px;line-height:1.8;color:var(--text-dim)">
        <li>Select a button on the canvas and click <b>Logic</b> in the toolbar.</li>
        <li>Drag <b>when this element is clicked</b> from Events.</li>
        <li>Snap <b>set text</b> underneath, choose the same element and type a message.</li>
        <li>Close the editor and click <b>Run</b>. Click your button in the preview.</li>
      </ol>
      <div class="section-title">Useful ideas</div>
      <div class="dialog-grid">
        <div class="export-stat" style="text-align:left;padding:10px"><strong style="font-size:12px">Show a message</strong><span style="font-size:10.5px">Use Actions → Show toast.</span></div>
        <div class="export-stat" style="text-align:left;padding:10px"><strong style="font-size:12px">Navigate</strong><span style="font-size:10.5px">Use Pages → Go to page.</span></div>
        <div class="export-stat" style="text-align:left;padding:10px"><strong style="font-size:12px">Remember a value</strong><span style="font-size:10.5px">Use Variables → Create variable.</span></div>
        <div class="export-stat" style="text-align:left;padding:10px"><strong style="font-size:12px">Wait &amp; repeat</strong><span style="font-size:10.5px">Use Control and Timing blocks.</span></div>
      </div>
      <div class="section-title">Help inside the editor</div>
      <p style="font-size:12px;line-height:1.6;color:var(--text-dim)">Click any block in the Logic workspace to see a description in the side panel. The Learning tab has short lessons and the search box at the top finds any block by name.</p>`;
  }
  if (tab === 'export') {
    return `
      <div class="section-title">Single HTML file</div>
      <p style="font-size:12px;line-height:1.6;color:var(--text-dim)">Everything is packed into one file: every page, all CSS, images, media, and JavaScript. It works by double-clicking it on any computer, even with no internet. Use this for sharing, emailing or archiving.</p>
      <div class="section-title">Website folder (.zip)</div>
      <p style="font-size:12px;line-height:1.6;color:var(--text-dim)">Unzip the download and you get <b>index.html</b>, one HTML file per page, <b>styles/site.css</b>, <b>scripts/runtime.js</b> and an <b>assets</b> folder. Upload the contents to any static host (GitHub Pages, Netlify, an FTP server) or open index.html locally.</p>
      <div class="section-title">Before you export</div>
      <p style="font-size:12px;line-height:1.6;color:var(--text-dim)">DrawCode checks for missing images, broken page links, duplicate URLs and unlinked form fields. Errors block export; warnings let you continue. You can also download an editable project backup from the Projects menu.</p>
      <div class="dialog-note">${icon('shield')}<div>No server, no account and no cloud. Exporting happens entirely on your computer and does not upload anything.</div></div>`;
  }
  if (tab === 'about') {
    return `
      <div class="flex" style="gap:12px;align-items:center;margin-bottom:12px">
        <div style="width:46px;height:46px;border-radius:var(--radius);display:grid;place-items:center;background:var(--panel-3);border:1px solid var(--border);color:var(--text-dim)">${icon('sparkles')}</div>
        <div><div style="font-family:var(--font-display);font-size:19px;font-weight:500;letter-spacing:-.02em">DrawCode</div><div style="font-size:11px;color:var(--faint)">Visual website builder · v1.0</div></div>
      </div>
      <p style="font-size:12px;line-height:1.65;color:var(--text-dim)">DrawCode combines a design canvas, a Scratch-style programming editor and a self-contained website exporter. It runs entirely in your browser. Your websites and files never leave this computer unless you export and share them.</p>
      <div class="dialog-note">${icon('check-circle')}<div><b>No accounts. No cloud. No paid APIs.</b> Works offline after installation.</div></div>
      <div class="section-title">Built with</div>
      <div class="flex" style="gap:6px;flex-wrap:wrap"><span class="pill">Vanilla JavaScript</span><span class="pill">Blockly</span><span class="pill">JSZip</span><span class="pill">IndexedDB</span><span class="pill">SVG</span></div>
      <div class="section-title">Your data</div>
      <p style="font-size:12px;line-height:1.6;color:var(--text-dim)">Projects are saved in this browser. Clearing site data deletes them, so keep a project backup for work you care about. Exported websites are ordinary HTML files that belong to you.</p>`;
  }
  return `
    <div class="dialog-note">${icon('rocket')}<div><b>Welcome to DrawCode.</b> Design a website visually, add behaviour with blocks, then export it as a real, offline website.</div></div>
    <div class="section-title">Five things to try</div>
    <div style="display:flex;flex-direction:column;gap:8px">
      ${GUIDES.map((g, i) => `<div class="flex" style="gap:10px;padding:9px 10px;border:1px solid var(--border-soft);border-radius:8px;background:var(--panel-2)">
        <div style="width:28px;height:28px;border-radius:7px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);flex:none">${icon(g.icon)}</div>
        <div><div style="font-size:12px;font-weight:700;margin-bottom:1px">${escapeHtml(g.title)}</div><div style="font-size:11px;line-height:1.5;color:var(--muted)">${escapeHtml(g.text)}</div></div>
      </div>`).join('')}
    </div>
    <div class="section-title">Keyboard basics</div>
    <div class="flex" style="gap:14px;flex-wrap:wrap;font-size:11.5px;color:var(--text-dim)">
      <span><kbd>Ctrl</kbd> + <kbd>Z</kbd> undo</span><span><kbd>Ctrl</kbd> + <kbd>S</kbd> save</span><span><kbd>Space</kbd> pan</span><span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> preview</span>
    </div>`;
}
