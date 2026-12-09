/* Element library: catalog metadata, default styles and element factory. */
import { uid } from '../core/util.js';

export const FONT_STACK = "'Segoe UI', Inter, system-ui, -apple-system, sans-serif";
export const FONT_CHOICES = [
  { label: 'Segoe UI', value: FONT_STACK },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: "'Times New Roman', Times, serif" },
  { label: 'Trebuchet MS', value: "'Trebuchet MS', sans-serif" },
  { label: 'Courier New', value: "'Courier New', monospace" },
  { label: 'Monospace', value: 'ui-monospace, Consolas, monospace' },
  { label: 'System UI', value: 'system-ui, sans-serif' },
];

export const SHADOW_PRESETS = [
  { label: 'None', value: 'none' },
  { label: 'Soft', value: '0 4px 14px rgba(20, 30, 60, 0.08)' },
  { label: 'Medium', value: '0 10px 30px rgba(20, 30, 60, 0.14)' },
  { label: 'Large', value: '0 24px 60px rgba(20, 30, 60, 0.2)' },
  { label: 'Glow', value: '0 0 32px rgba(108, 92, 255, 0.45)' },
];

export const GRADIENT_PRESETS = [
  { label: 'None', value: '' },
  { label: 'Violet → Blue', value: 'linear-gradient(135deg, #7c6cff 0%, #4f8cff 100%)' },
  { label: 'Sunset', value: 'linear-gradient(135deg, #ff7a59 0%, #ff3d81 100%)' },
  { label: 'Mint', value: 'linear-gradient(135deg, #14b8a6 0%, #22d3ee 100%)' },
  { label: 'Midnight', value: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' },
  { label: 'Warm', value: 'linear-gradient(135deg, #fbbf24 0%, #f97316 100%)' },
  { label: 'Aurora', value: 'linear-gradient(135deg, #a78bfa 0%, #22d3ee 40%, #34d399 100%)' },
];

export function defaultStyle() {
  return {
    background: 'transparent',
    backgroundImage: '',
    color: '#1a1d27',
    fontFamily: FONT_STACK,
    fontSize: 16,
    fontWeight: 400,
    fontStyle: 'normal',
    textAlign: 'left',
    lineHeight: 1.5,
    letterSpacing: 0,
    textDecoration: 'none',
    textTransform: 'none',
    borderWidth: 0,
    borderStyle: 'solid',
    borderColor: '#e2e5ee',
    borderRadius: 0,
    padding: 0,
    margin: 0,
    opacity: 1,
    boxShadow: 'none',
    cursor: 'default',
    overflow: 'visible',
    backdropFilter: '',
    transform: '',
  };
}

export const CATEGORIES = [
  {
    id: 'basic',
    label: 'Basic',
    items: [
      { type: 'text', label: 'Text', icon: 'type', w: 220, h: 28, props: { text: 'A line of text' }, style: { fontSize: 15 } },
      { type: 'heading', label: 'Heading', icon: 'heading', w: 560, h: 68, props: { text: 'Your headline goes here', level: 'h1' }, style: { fontSize: 46, fontWeight: 800, lineHeight: 1.12, letterSpacing: -0.5 } },
      { type: 'paragraph', label: 'Paragraph', icon: 'align-left', w: 460, h: 76, props: { text: 'Write a short paragraph that introduces your idea. Keep it clear, warm and to the point.' }, style: { fontSize: 16, lineHeight: 1.6, color: '#5b6474' } },
      { type: 'button', label: 'Button', icon: 'square', w: 152, h: 44, props: { text: 'Button', href: '', pageId: '', action: 'none', formId: '' }, style: { background: '#6c5cff', color: '#ffffff', borderRadius: 10, fontWeight: 600, fontSize: 14, textAlign: 'center', cursor: 'pointer' } },
      { type: 'link', label: 'Link', icon: 'link', w: 150, h: 24, props: { text: 'Learn more', href: '#', pageId: '' }, style: { color: '#4f7dff', textDecoration: 'underline', fontSize: 14 } },
      { type: 'image', label: 'Image', icon: 'image', w: 380, h: 250, props: { src: '', assetId: '', alt: 'Image description', fit: 'cover' }, style: { borderRadius: 12, background: '#eef1f7' } },
      { type: 'video', label: 'Video', icon: 'video', w: 480, h: 270, props: { src: '', poster: '', controls: true }, style: { borderRadius: 12, background: '#0b0d12', color: '#fff' } },
      { type: 'icon', label: 'Icon', icon: 'star', w: 48, h: 48, props: { icon: 'star', color: '#6c5cff', strokeWidth: 1.8 }, style: { color: '#6c5cff' } },
      { type: 'divider', label: 'Divider', icon: 'minus', w: 380, h: 10, props: {}, style: { color: '#d7dce8' } },
      { type: 'rectangle', label: 'Rectangle', icon: 'square', w: 240, h: 150, props: {}, style: { background: '#eef1f7', borderRadius: 12 } },
      { type: 'circle', label: 'Circle', icon: 'circle', w: 140, h: 140, props: {}, style: { background: '#eef1f7', borderRadius: 999 } },
      { type: 'container', label: 'Container', icon: 'box', w: 440, h: 300, props: {}, style: { background: '#ffffff', borderRadius: 14, borderWidth: 1, borderColor: '#e6e9f1' } },
      { type: 'card', label: 'Card', icon: 'layout', w: 320, h: 220, props: {}, style: { background: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#e6e9f1', boxShadow: '0 10px 30px rgba(20,30,60,0.08)' } },
      { type: 'navbar', label: 'Navbar', icon: 'panel-left', w: 1200, h: 72, props: { brand: 'Acme', links: [{ label: 'Home', pageId: '' }, { label: 'About', pageId: '' }, { label: 'Contact', pageId: '' }] }, style: { background: '#ffffff', color: '#141824', borderWidth: 0, boxShadow: '0 1px 0 rgba(20,30,60,0.08)', fontSize: 15 } },
      { type: 'footer', label: 'Footer', icon: 'panel-right', w: 1200, h: 150, props: { text: '© 2026 Acme. All rights reserved.', links: [{ label: 'Privacy', pageId: '' }, { label: 'Contact', pageId: '' }] }, style: { background: '#0e1220', color: '#aab3c5', fontSize: 13 } },
      { type: 'section', label: 'Section', icon: 'frame', w: 1200, h: 420, props: {}, style: { background: '#f6f7fb', borderRadius: 0 } },
    ],
  },
  {
    id: 'forms',
    label: 'Form elements',
    items: [
      { type: 'input', label: 'Input', icon: 'input', w: 320, h: 44, props: { placeholder: 'Enter text…', name: 'field', inputType: 'text', formId: '', required: false }, style: { background: '#ffffff', borderWidth: 1, borderColor: '#d7dce8', borderRadius: 8, padding: 12, fontSize: 14, color: '#1a1d27' } },
      { type: 'textarea', label: 'Textarea', icon: 'align-justify', w: 320, h: 110, props: { placeholder: 'Write a message…', name: 'message', formId: '', rows: 4, required: false }, style: { background: '#ffffff', borderWidth: 1, borderColor: '#d7dce8', borderRadius: 8, padding: 10, fontSize: 14, color: '#1a1d27' } },
      { type: 'checkbox', label: 'Checkbox', icon: 'check', w: 200, h: 26, props: { label: 'Remember me', checked: false, name: 'checkbox', formId: '' }, style: { fontSize: 13, color: '#333a49' } },
      { type: 'radio', label: 'Radio', icon: 'target', w: 200, h: 26, props: { label: 'Option one', checked: false, name: 'choice', formId: '' }, style: { fontSize: 13, color: '#333a49' } },
      { type: 'select', label: 'Dropdown', icon: 'list', w: 320, h: 44, props: { options: ['Option one', 'Option two', 'Option three'], name: 'select', formId: '' }, style: { background: '#ffffff', borderWidth: 1, borderColor: '#d7dce8', borderRadius: 8, fontSize: 14, padding: 10, color: '#1a1d27' } },
      { type: 'form', label: 'Form', icon: 'form', w: 380, h: 280, props: { formName: 'contact', action: 'none' }, style: { background: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#e6e9f1', boxShadow: '0 10px 30px rgba(20,30,60,0.08)' } },
      { type: 'submit', label: 'Submit', icon: 'check-circle', w: 160, h: 44, props: { text: 'Submit', formId: '' }, style: { background: '#16a37f', color: '#ffffff', borderRadius: 8, fontWeight: 600, fontSize: 14, textAlign: 'center', cursor: 'pointer' } },
      { type: 'search', label: 'Search', icon: 'search', w: 320, h: 44, props: { placeholder: 'Search…', name: 'search', formId: '' }, style: { background: '#ffffff', borderWidth: 1, borderColor: '#d7dce8', borderRadius: 22, padding: 14, fontSize: 14, color: '#1a1d27' } },
      { type: 'file', label: 'File input', icon: 'folder', w: 320, h: 44, props: { name: 'file', formId: '', accept: '' }, style: { background: '#f7f8fb', borderWidth: 1, borderColor: '#d7dce8', borderRadius: 8, fontSize: 12, color: '#5b6474' } },
    ],
  },
  {
    id: 'advanced',
    label: 'Advanced',
    items: [
      { type: 'modal', label: 'Modal', icon: 'panel-right', w: 420, h: 230, props: { title: 'Modal title', body: 'Add any message here. Modals are opened and closed with Logic blocks.', buttonText: 'Close', initiallyOpen: false, open: false }, style: { background: '#141822', color: '#f2f4f9', borderRadius: 14, boxShadow: '0 30px 100px rgba(0,0,0,0.55)', padding: 0 } },
      { type: 'tabs', label: 'Tabs', icon: 'folder', w: 440, h: 220, props: { tabs: [{ label: 'Overview', content: 'The first tab panel. Click a tab in preview to switch panels.' }, { label: 'Details', content: 'The second tab panel shows different content.' }, { label: 'More', content: 'Add or remove tabs in the properties panel.' }], active: 0 }, style: { background: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e6e9f1', padding: 12, fontSize: 13, color: '#1a1d27' } },
      { type: 'accordion', label: 'Accordion', icon: 'list', w: 440, h: 240, props: { items: [{ title: 'How does this work?', content: 'The accordion uses native details and summary elements, so it works everywhere.' }, { title: 'Can I style it?', content: 'Every color, border and font can be changed from the properties panel.' }, { title: 'Does it export?', content: 'Yes — the exported website contains the same interactive accordion.' }] }, style: { background: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e6e9f1', padding: 10, fontSize: 13, color: '#1a1d27' } },
      { type: 'gallery', label: 'Gallery', icon: 'images', w: 440, h: 300, props: { images: [], assetIds: [], columns: 2, gap: 8 }, style: { borderRadius: 12, background: '#f3f5fa' } },
      { type: 'carousel', label: 'Carousel', icon: 'images', w: 540, h: 320, props: { images: [], assetIds: [], autoplay: false, interval: 4, showDots: true }, style: { borderRadius: 14, background: '#eef1f7' } },
      { type: 'progress', label: 'Progress', icon: 'move-horizontal', w: 340, h: 54, props: { label: 'Progress', value: 65, showValue: true }, style: { color: '#6c5cff', fontSize: 12, fontWeight: 600 } },
      { type: 'slider', label: 'Slider', icon: 'toggle', w: 340, h: 44, props: { min: 0, max: 100, value: 50, name: 'slider' }, style: {} },
      { type: 'table', label: 'Table', icon: 'table', w: 460, h: 200, props: { header: true, rows: [['Name', 'Role', 'Status'], ['Ada Lovelace', 'Engineer', 'Active'], ['Grace Hopper', 'Admiral', 'Active']], name: 'table' }, style: { background: '#ffffff', borderWidth: 1, borderColor: '#e6e9f1', borderRadius: 10, fontSize: 12.5, color: '#1a1d27' } },
      { type: 'alert', label: 'Alert', icon: 'alert-circle', w: 400, h: 58, props: { text: 'This is an informational alert.', tone: 'info', icon: true }, style: { background: '#eaf2ff', color: '#1d4ed8', borderRadius: 8, fontSize: 12.5, padding: 12, borderWidth: 1, borderColor: '#c7dcff' } },
      { type: 'tooltip', label: 'Tooltip', icon: 'help', w: 170, h: 32, props: { text: 'Hover me', tip: 'Helpful tooltip text', icon: true }, style: { color: '#4f5b74', fontSize: 13 } },
      { type: 'badge', label: 'Badge', icon: 'star', w: 90, h: 28, props: { text: 'New' }, style: { background: '#6c5cff', color: '#ffffff', borderRadius: 999, fontSize: 11, fontWeight: 700, textAlign: 'center' } },
      { type: 'spinner', label: 'Loading', icon: 'refresh', w: 48, h: 48, props: { label: '' }, style: { color: '#6c5cff' } },
    ],
  },
];

export const CATALOG = CATEGORIES.flatMap((c) => c.items.map((item) => ({ ...item, category: c.id, categoryLabel: c.label })));
export const CATALOG_BY_TYPE = Object.fromEntries(CATALOG.map((item) => [item.type, item]));

export const ELEMENT_LABELS = Object.fromEntries(CATALOG.map((item) => [item.type, item.label]));

export function createElement(type, opts = {}) {
  const def = CATALOG_BY_TYPE[type];
  if (!def) throw new Error(`Unknown element type: ${type}`);
  const base = {
    id: opts.id || uid('el'),
    type,
    name: opts.name || def.label,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    w: opts.w ?? def.w,
    h: opts.h ?? def.h,
    rotation: 0,
    z: opts.z ?? 1,
    props: { ...(def.props || {}), ...(opts.props || {}) },
    style: { ...defaultStyle(), ...(def.style || {}), ...(opts.style || {}) },
    responsive: { tablet: {}, mobile: {} },
    classes: '',
    attrs: '',
    a11yLabel: '',
    visible: true,
    locked: false,
    groupId: null,
    componentId: null,
    scripts: { workspace: null, code: { drawzee: '', python: '' }, language: 'drawzee' },
  };
  for (const key of ['x', 'y', 'w', 'h', 'rotation', 'z']) {
    if (opts[key] !== undefined) base[key] = opts[key];
  }
  return base;
}

export function createDrawing(type, opts = {}) {
  const base = {
    id: opts.id || uid('dr'),
    kind: 'drawing',
    type,
    name: opts.name || drawingLabel(type),
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    w: opts.w ?? 100,
    h: opts.h ?? 100,
    rotation: 0,
    z: opts.z ?? 1,
    points: opts.points || [],
    sides: opts.sides || 5,
    text: opts.text || 'Text',
    stroke: opts.stroke || '#6c5cff',
    fill: opts.fill || 'none',
    strokeWidth: opts.strokeWidth ?? 2,
    opacity: opts.opacity ?? 1,
    dash: opts.dash || 'solid',
    radius: opts.radius || 0,
    groupId: opts.groupId || null,
    visible: true,
    locked: false,
    scripts: { workspace: null, code: { drawzee: '', python: '' }, language: 'drawzee' },
  };
  return base;
}

export function drawingLabel(type) {
  return { rect: 'Rectangle', roundrect: 'Rounded rect', ellipse: 'Ellipse', circle: 'Circle', line: 'Line', arrow: 'Arrow', polygon: 'Polygon', path: 'Pencil', text: 'Drawing text' }[type] || 'Drawing';
}

export function allItems(project) {
  if (!project) return [];
  const items = [];
  for (const page of project.pages) {
    for (const el of page.elements) items.push({ ...el, pageId: page.id, pageName: page.name });
    for (const d of page.drawings || []) items.push({ ...d, pageId: page.id, pageName: page.name, isDrawing: true });
  }
  return items;
}

export function elementById(project, id) {
  for (const page of project.pages) {
    const el = page.elements.find((e) => e.id === id);
    if (el) return el;
    const d = (page.drawings || []).find((e) => e.id === id);
    if (d) return d;
  }
  return null;
}

export function pageOfElement(project, id) {
  for (const page of project.pages) {
    if (page.elements.some((e) => e.id === id)) return page;
    if ((page.drawings || []).some((e) => e.id === id)) return page;
  }
  return null;
}

export function displayName(el, project) {
  if (!el) return 'Missing element';
  const page = project ? pageOfElement(project, el.id) : null;
  return `${el.name || ELEMENT_LABELS[el.type] || el.type}${page ? '' : ''}`;
}

/* Style helpers shared by renderer + exporter. */
export function styleToCss(style, options = {}) {
  const s = style || {};
  const css = [];
  if (s.background && s.background !== 'transparent') css.push(`background-color:${s.background}`);
  if (s.backgroundImage) css.push(`background-image:${s.backgroundImage}`);
  if (s.color) css.push(`color:${s.color}`);
  if (s.fontFamily) css.push(`font-family:${s.fontFamily}`);
  if (s.fontSize) css.push(`font-size:${s.fontSize}px`);
  if (s.fontWeight) css.push(`font-weight:${s.fontWeight}`);
  if (s.fontStyle && s.fontStyle !== 'normal') css.push(`font-style:${s.fontStyle}`);
  if (s.textAlign) css.push(`text-align:${s.textAlign}`);
  if (s.lineHeight) css.push(`line-height:${s.lineHeight}`);
  if (s.letterSpacing) css.push(`letter-spacing:${s.letterSpacing}px`);
  if (s.textDecoration && s.textDecoration !== 'none') css.push(`text-decoration:${s.textDecoration}`);
  if (s.textTransform && s.textTransform !== 'none') css.push(`text-transform:${s.textTransform}`);
  if (s.borderWidth) {
    css.push(`border:${s.borderWidth}px ${s.borderStyle || 'solid'} ${s.borderColor || 'transparent'}`);
  } else if (s.borderColor) {
    css.push(`border-color:${s.borderColor}`);
  }
  if (s.borderRadius) css.push(`border-radius:${typeof s.borderRadius === 'number' ? s.borderRadius + 'px' : s.borderRadius}`);
  if (s.padding) css.push(`padding:${s.padding}px`);
  if (s.margin) css.push(`margin:${s.margin}px`);
  if (s.boxShadow && s.boxShadow !== 'none') css.push(`box-shadow:${s.boxShadow}`);
  if (s.backdropFilter) css.push(`backdrop-filter:${s.backdropFilter}`);
  if (s.cursor && s.cursor !== 'default') css.push(`cursor:${s.cursor}`);
  if (s.overflow && s.overflow !== 'visible') css.push(`overflow:${s.overflow}`);
  if (s.transform) css.push(`transform:${s.transform}`);
  if (options.includeOpacity !== false && s.opacity !== undefined && s.opacity !== 1) css.push(`opacity:${s.opacity}`);
  return css.join(';');
}
