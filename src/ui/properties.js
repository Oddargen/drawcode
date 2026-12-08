/* Right inspector: element, drawing, multi-selection and page properties. */
import {
  CATALOG_BY_TYPE, ELEMENT_LABELS, FONT_CHOICES, SHADOW_PRESETS, GRADIENT_PRESETS,
  defaultStyle, createElement, elementById,
} from '../elements/catalog.js';
import { resolveVisual, resolveDrawing, setResponsive, clearResponsive, homePage, projectStats, uniqueSlug } from '../core/model.js';
import { icon, ICON_NAMES } from './icons.js';
import { escapeHtml, clamp, slugify, deepClone, uid } from '../core/util.js';
import { pickAsset, pickAssets } from './asset-picker.js';
import { toast, confirmDialog, promptDialog } from './dialog.js';

const ALIGN_BUTTONS = [
  ['left', 'align-left', 'Align left'], ['center-h', 'align-center', 'Align centre'], ['right', 'align-right', 'Align right'],
  ['top', 'arrow-up', 'Align top'], ['center-v', 'align-center', 'Align middle'], ['bottom', 'arrow-down', 'Align bottom'],
];

const PAGE_FONTS = FONT_CHOICES;

function section(title, body, open = true, iconName = '') {
  return `<details class="prop-section" ${open ? 'open' : ''}><summary>${iconName ? icon(iconName) : ''}<span>${escapeHtml(title)}</span></summary><div class="prop-body">${body}</div></details>`;
}

function field(label, control, hint = '') {
  return `<div class="field"><label>${escapeHtml(label)}</label>${control}${hint ? `<span class="prop-help">${escapeHtml(hint)}</span>` : ''}</div>`;
}

function numInput(key, value, opts = {}) {
  return `<div class="num-field"><input class="input" type="number" data-visual="${key}" value="${Number(value) || 0}" step="${opts.step || 1}" ${opts.min !== undefined ? `min="${opts.min}"` : ''} ${opts.max !== undefined ? `max="${opts.max}"` : ''}><span class="unit-tag">${opts.unit || 'px'}</span></div>`;
}

function colorControl(key, value, opts = {}) {
  const v = value || '#ffffff';
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : '#ffffff';
  return `<div class="color-row">
    <input type="color" data-style="${key}" value="${hex}">
    <input class="input" data-style="${key}" value="${escapeHtml(v)}" spellcheck="false">
    ${opts.clear ? `<button class="clear-color" data-action="${opts.clear}" title="Clear">${icon('x')}</button>` : ''}
  </div>`;
}

function selectControl(attr, key, value, options, opts = {}) {
  const list = options.map((o) => Array.isArray(o) ? o : [o, o]);
  return `<select class="select" ${attr}="${key}" ${opts.live ? '' : ''}>${list.map(([label, val]) => `<option value="${escapeHtml(val)}" ${String(val) === String(value) ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>`;
}

function textInput(attr, key, value, opts = {}) {
  return `<input class="input" ${attr}="${key}" value="${escapeHtml(value ?? '')}" ${opts.placeholder ? `placeholder="${escapeHtml(opts.placeholder)}"` : ''} ${opts.type ? `type="${opts.type}"` : ''} spellcheck="${opts.spellcheck ?? 'false'}">`;
}

function textArea(attr, key, value, rows = 3) {
  return `<textarea class="textarea" ${attr}="${key}" rows="${rows}" spellcheck="false">${escapeHtml(value ?? '')}</textarea>`;
}

function checkboxLine(label, attr, key, checked) {
  return `<label class="prop-inline" style="cursor:pointer"><span>${escapeHtml(label)}</span><input type="checkbox" ${attr}="${key}" ${checked ? 'checked' : ''} style="accent-color:var(--accent)"></label>`;
}

export class PropertiesPanel {
  constructor(store, canvas, leftPanel) {
    this.store = store;
    this.canvas = canvas;
    this.left = leftPanel;
    this.root = document.getElementById('propsPanel');
    this.title = document.getElementById('rightTitle');
    this.tabs = document.getElementById('rightTabs');
    this.activeField = null;
    this.activeGesture = false;
  }

  mount() {
    this.tabs?.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => {
      this.store.setRightTab(btn.dataset.tab);
      this.render();
    }));
    this.store.on('selection', () => this.render());
    this.store.on('page', () => this.render());
    this.store.on('project', () => this.render());
    this.store.on('device', () => this.render());
    this.store.on('right-tab', () => this.render());
    this.store.on('change', () => { if (!this.isEditingField()) this.render(); });
    this.root.addEventListener('input', (e) => this.onInput(e, false));
    this.root.addEventListener('change', (e) => this.onInput(e, true));
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input') && !e.target.matches('[data-table-editor]')) {
        e.target.blur();
      }
      e.stopPropagation();
    });
    this.root.addEventListener('focusout', (e) => {
      if (!this.root.contains(e.relatedTarget)) {
        setTimeout(() => this.commitActiveField(), 0);
      }
    });
    this.render();
    return this;
  }

  isEditingField() {
    const active = document.activeElement;
    return active && this.root.contains(active) && active.matches('input, textarea, select');
  }

  selected() {
    const list = this.store.selectedEntities();
    return list.length === 1 ? list[0] : null;
  }

  render() {
    const store = this.store;
    if (this.tabs) {
      this.tabs.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === store.rightTab));
    }
    if (store.selection.length === 0) {
      if (this.title) this.title.innerHTML = 'Page <span class="type-chip">Page</span>';
      this.root.innerHTML = store.rightTab === 'advanced' ? this.pageAdvanced() : this.pageDesign();
      this.bindSpecial();
      return;
    }
    const entity = this.selected();
    if (!entity) {
      if (this.title) this.title.innerHTML = `${store.selection.length} selected`;
      this.root.innerHTML = this.multiDesign();
      this.bindSpecial();
      return;
    }
    const isDrawing = entity.kind === 'drawing';
    if (this.title) {
      const label = isDrawing ? 'Drawing' : (ELEMENT_LABELS[entity.type] || entity.type);
      this.title.innerHTML = `${escapeHtml(entity.name || label)} <span class="type-chip">${escapeHtml(label)}</span>`;
    }
    this.root.innerHTML = isDrawing
      ? (store.rightTab === 'advanced' ? this.drawingAdvanced(entity) : this.drawingDesign(entity))
      : (store.rightTab === 'advanced' ? this.elementAdvanced(entity) : this.elementDesign(entity));
    this.bindSpecial();
  }

  /* ---------------- Shared sections ---------------- */
  geometrySection(entity, isDrawing) {
    const store = this.store;
    const v = isDrawing ? resolveDrawing(entity, store.device) : resolveVisual(entity, store.device);
    const device = store.device;
    const deviceLabel = device === 'desktop' ? 'desktop' : device;
    return section('Position & size', `
      ${device !== 'desktop' ? `<div class="device-tag-row">
        <button class="${device === 'desktop' ? 'active' : ''}" data-action="device-desktop">Desktop</button>
        <button class="${device === 'tablet' ? 'active' : ''}" data-action="device-tablet">Tablet</button>
        <button class="${device === 'mobile' ? 'active' : ''}" data-action="device-mobile">Mobile</button>
      </div>
      <div class="prop-help">Editing <b>${deviceLabel}</b> overrides. Changes apply only to ${deviceLabel}.</div>` : ''}
      <div class="prop-grid">
        ${field('X', numInput('x', v.x))}
        ${field('Y', numInput('y', v.y))}
      </div>
      <div class="prop-grid">
        ${field('Width', numInput('w', v.w, { min: 1 }))}
        ${field('Height', numInput('h', v.h, { min: 1 }))}
      </div>
      <div class="prop-grid">
        ${field('Rotation', numInput('rotation', v.rotation || 0, { unit: '°' }))}
        <div class="field"><label>Stack order</label><div class="seg-row">
          <button data-action="bring-front" title="Bring to front">${icon('arrow-up')}</button>
          <button data-action="send-back" title="Send to back">${icon('arrow-down')}</button>
        </div></div>
      </div>
      ${device !== 'desktop' ? `<button class="btn small block" data-action="reset-overrides">${icon('rotate-ccw')}<span>Reset ${deviceLabel} overrides</span></button>` : ''}
    `, true, 'frame');
  }

  responsiveSection(entity) {
    const store = this.store;
    if (store.device === 'desktop') return '';
    const overrides = entity.responsive?.[store.device] || {};
    return section('Responsive', `
      <div class="device-tag-row">
        <button class="${store.device === 'desktop' ? 'active' : ''}" data-action="device-desktop">Desktop</button>
        <button class="${store.device === 'tablet' ? 'active' : ''}" data-action="device-tablet">Tablet</button>
        <button class="${store.device === 'mobile' ? 'active' : ''}" data-action="device-mobile">Mobile</button>
      </div>
      ${checkboxLine('Hidden on this device', 'data-responsive-hidden', '1', !!overrides.hidden)}
      <div class="prop-help">${Object.keys(overrides).length ? 'This element has overrides for this device.' : 'No overrides yet — changes you make become overrides.'}</div>
      <button class="btn small block" data-action="reset-overrides">${icon('rotate-ccw')}<span>Clear device overrides</span></button>
    `, true, 'tablet');
  }

  visibilitySection(entity) {
    return section('Visibility', `
      ${checkboxLine('Visible', 'data-visual-field', 'visible', entity.visible !== false)}
      ${checkboxLine('Locked (cannot be moved)', 'data-visual-field', 'locked', !!entity.locked)}
    `, true, 'eye');
  }

  logicSection(entity, ownerType) {
    const has = !!entity.scripts?.workspace;
    return section('Logic', `
      <div class="prop-inline"><span>${has ? 'This element has scripts.' : 'No scripts yet.'}</span><span class="pill ${has ? 'accent' : ''}">${has ? 'Active' : 'Empty'}</span></div>
      <button class="btn small block ${has ? '' : 'primary'}" data-action="edit-logic">${icon('blocks')}<span>${has ? 'Edit logic' : 'Add logic'}</span></button>
      <div class="prop-help">Visual blocks run when visitors interact with your website.</div>
    `, true, 'blocks');
  }

  styleSection(entity) {
    const s = entity.style || defaultStyle();
    return section('Appearance', `
      <div class="field"><label>Background</label>${colorControl('background', s.background === 'transparent' ? '#ffffff' : s.background, { clear: 'clear-background' })}</div>
      <div class="field"><label>Gradient</label>${selectControl('data-style', 'backgroundImage', s.backgroundImage || '', GRADIENT_PRESETS.map((g) => [g.label, g.value]))}</div>
      <div class="field"><label>Text colour</label>${colorControl('color', s.color)}</div>
      <div class="field"><label>Font</label>${selectControl('data-style', 'fontFamily', s.fontFamily || PAGE_FONTS[0].value, PAGE_FONTS.map((f) => [f.label, f.value]))}</div>
      <div class="prop-grid">
        ${field('Size', `<div class="num-field"><input class="input" type="number" data-style="fontSize" value="${Number(s.fontSize) || 16}" min="6" max="200"><span class="unit-tag">px</span></div>`)}
        ${field('Weight', selectControl('data-style', 'fontWeight', s.fontWeight || 400, [[300, 300], [400, 400], [500, 500], [600, 600], [700, 700], [800, 800], [900, 900]]))}
      </div>
      <div class="prop-grid">
        ${field('Line height', `<input class="input" type="number" data-style="lineHeight" value="${Number(s.lineHeight) || 1.5}" step="0.05" min="0.8" max="3">`)}
        ${field('Letter spacing', `<div class="num-field"><input class="input" type="number" data-style="letterSpacing" value="${Number(s.letterSpacing) || 0}" step="0.1"><span class="unit-tag">px</span></div>`)}
      </div>
      <div class="field"><label>Alignment</label><div class="seg-row">
        <button class="${s.textAlign === 'left' ? 'active' : ''}" data-action="align-text-left">${icon('align-left')}</button>
        <button class="${s.textAlign === 'center' ? 'active' : ''}" data-action="align-text-center">${icon('align-center')}</button>
        <button class="${s.textAlign === 'right' ? 'active' : ''}" data-action="align-text-right">${icon('align-right')}</button>
        <button class="${s.textAlign === 'justify' ? 'active' : ''}" data-action="align-text-justify">${icon('align-justify')}</button>
      </div></div>
      <div class="prop-grid">
        ${field('Decoration', selectControl('data-style', 'textDecoration', s.textDecoration || 'none', [['None', 'none'], ['Underline', 'underline'], ['Line through', 'line-through']]))}
        ${field('Case', selectControl('data-style', 'textTransform', s.textTransform || 'none', [['Normal', 'none'], ['UPPER', 'uppercase'], ['lower', 'lowercase'], ['Capitalise', 'capitalize']]))}
      </div>
      <div class="prop-grid">
        <button class="btn small" data-action="copy-style" title="Copy style (Ctrl+Alt+C)">${icon('copy')}<span>Copy style</span></button>
        <button class="btn small" data-action="paste-style" title="Paste style (Ctrl+Alt+V)">${icon('clipboard')}<span>Paste style</span></button>
      </div>
    `, true, 'palette');
  }

  borderSection(entity) {
    const s = entity.style || {};
    return section('Border & effects', `
      <div class="prop-grid">
        ${field('Border width', `<div class="num-field"><input class="input" type="number" data-style="borderWidth" value="${Number(s.borderWidth) || 0}" min="0" max="40"><span class="unit-tag">px</span></div>`)}
        ${field('Radius', `<div class="num-field"><input class="input" type="number" data-style="borderRadius" value="${Number(s.borderRadius) || 0}" min="0" max="999"><span class="unit-tag">px</span></div>`)}
      </div>
      <div class="field"><label>Border colour</label>${colorControl('borderColor', s.borderColor || '#e2e5ee')}</div>
      <div class="prop-grid">
        ${field('Border style', selectControl('data-style', 'borderStyle', s.borderStyle || 'solid', [['Solid', 'solid'], ['Dashed', 'dashed'], ['Dotted', 'dotted'], ['None', 'none']]))}
        ${field('Padding', `<div class="num-field"><input class="input" type="number" data-style="padding" value="${Number(s.padding) || 0}" min="0" max="200"><span class="unit-tag">px</span></div>`)}
      </div>
      <div class="field"><label>Shadow</label>${selectControl('data-style', 'boxShadow', s.boxShadow || 'none', SHADOW_PRESETS.map((p) => [p.label, p.value]))}</div>
      <div class="prop-grid">
        ${field('Opacity', `<input class="input" type="number" data-style="opacity" value="${s.opacity ?? 1}" min="0" max="1" step="0.05">`)}
        ${field('Overflow', selectControl('data-style', 'overflow', s.overflow || 'visible', [['Visible', 'visible'], ['Hidden', 'hidden'], ['Auto', 'auto'], ['Scroll', 'scroll']]))}
      </div>
    `, false, 'box');
  }

  elementContent(el) {
    const p = el.props || {};
    switch (el.type) {
      case 'text':
      case 'paragraph':
        return section('Text', `
          ${field('Content', textArea('data-prop', 'text', p.text, el.type === 'paragraph' ? 5 : 3))}
          <button class="btn small block" data-action="edit-text-inline">${icon('type')}<span>Edit on canvas</span></button>
        `, true, 'type');
      case 'heading':
        return section('Heading', `
          ${field('Text', textArea('data-prop', 'text', p.text, 3))}
          ${field('Level', selectControl('data-prop', 'level', p.level || 'h1', [['H1 — main title', 'h1'], ['H2 — section', 'h2'], ['H3', 'h3'], ['H4', 'h4'], ['H5', 'h5'], ['H6 — smallest', 'h6']]))}
          <button class="btn small block" data-action="edit-text-inline">${icon('type')}<span>Edit on canvas</span></button>
        `, true, 'heading');
      case 'image': {
        const url = p.assetId ? this.store.assetUrl(p.assetId) : (p.src || '');
        return section('Image', `
          <div style="height:104px;border-radius:7px;overflow:hidden;background:var(--bg-soft);border:1px solid var(--border);display:grid;place-items:center">
            ${url && !String(url).startsWith('asset:') ? `<img src="${escapeHtml(url)}" style="width:100%;height:100%;object-fit:cover" alt="">` : `<span style="font-size:10.5px;color:var(--faint);text-align:center;padding:10px">${icon('image')}<br>No image selected</span>`}
          </div>
          <button class="btn small block primary" data-action="choose-image">${icon('image')}<span>${p.assetId ? 'Replace image' : 'Choose image'}</span></button>
          ${field('Or image URL', textInput('data-prop', 'src', p.src || '', { placeholder: 'https://…' }))}
          ${field('Description (alt text)', textInput('data-prop', 'alt', p.alt || '', { placeholder: 'Describe the image' }))}
          ${field('Fit', selectControl('data-prop', 'fit', p.fit || 'cover', [['Cover — fill the box', 'cover'], ['Contain — show all', 'contain'], ['Fill — stretch', 'fill']]))}
          ${p.assetId ? `<button class="btn small block" data-action="clear-asset">${icon('x')}<span>Remove image</span></button>` : ''}
        `, true, 'image');
      }
      case 'video': {
        const url = p.assetId ? this.store.assetUrl(p.assetId) : (p.src || '');
        return section('Video', `
          ${url && !String(url).startsWith('asset:') ? `<video src="${escapeHtml(url)}" controls style="width:100%;max-height:130px;border-radius:7px;background:#000"></video>` : `<div class="style-none-note">No video selected.</div>`}
          <button class="btn small block primary" data-action="choose-video">${icon('video')}<span>${p.assetId ? 'Replace video' : 'Choose video'}</span></button>
          ${field('Or video URL', textInput('data-prop', 'src', p.src || '', { placeholder: 'https://…/video.mp4' }))}
          ${field('Poster image', textInput('data-prop', 'poster', p.poster || '', { placeholder: 'Optional poster URL' }))}
          ${checkboxLine('Show controls', 'data-prop-bool', 'controls', p.controls !== false)}
        `, true, 'video');
      }
      case 'icon':
        return section('Icon', `
          ${field('Icon', selectControl('data-prop', 'icon', p.icon || 'star', ICON_NAMES.map((n) => [n, n])))}
          <div class="field"><label>Colour</label>${colorControl('color', (el.style || {}).color || '#6c5cff')}</div>
          <div style="height:64px;display:grid;place-items:center;background:var(--bg-soft);border-radius:7px">${icon(p.icon || 'star')}</div>
        `, true, 'star');
      case 'navbar':
      case 'footer':
        return section(el.type === 'navbar' ? 'Navigation bar' : 'Footer', `
          ${el.type === 'navbar' ? field('Brand text', textInput('data-prop', 'brand', p.brand || '')) : field('Footer text', textInput('data-prop', 'text', p.text || ''))}
          <div class="field"><label>Links</label><div class="stack">
            ${(p.links || []).map((link, i) => `<div class="link-editor-row">
              <div class="link-fields">
                <input class="input" data-link="${i}" data-linkfield="label" value="${escapeHtml(link.label || '')}" placeholder="Label">
                ${selectControl('data-link-page', String(i), link.pageId || '', [['No page / URL', ''], ...this.store.project.pages.map((pg) => [pg.name, pg.id])])}
                ${!link.pageId ? `<input class="input" data-link="${i}" data-linkfield="url" value="${escapeHtml(link.url || '')}" placeholder="https://…">` : ''}
              </div>
              <button class="icon-btn small" data-action="remove-link" data-index="${i}" title="Remove">${icon('x')}</button>
            </div>`).join('') || '<div class="prop-help">No links yet.</div>'}
            <button class="btn small block" data-action="add-link">${icon('plus')}<span>Add link</span></button>
          </div></div>
        `, true, 'link');
      case 'button':
      case 'submit':
        return section('Button', `
          ${field('Label', textInput('data-prop', 'text', p.text || ''))}
          ${el.type === 'button' ? `
            <div class="field"><label>When clicked</label>${selectControl('data-prop', 'action', p.action || (p.pageId ? 'page' : p.href ? 'url' : 'none'), [['Navigate to a page', 'page'], ['Open a web address', 'url'], ['Do nothing / use Logic', 'none']])}</div>
            ${p.action === 'page' || (!p.action && p.pageId) ? field('Page', selectControl('data-prop', 'pageId', p.pageId || '', [['Choose a page', ''], ...this.store.project.pages.map((pg) => [pg.name, pg.id])])) : ''}
            ${p.action === 'url' || (!p.action && p.href) ? field('Web address', textInput('data-prop', 'href', p.href || '', { placeholder: 'https://…' })) : ''}
          ` : `<div class="prop-help">Submits the form it is linked to. Link it below if it is outside the form box.</div>`}
          ${field('Connected form', selectControl('data-prop', 'formId', p.formId || '', [['Nearest form / none', ''], ...this.store.page.elements.filter((e) => e.type === 'form').map((e) => [e.name, e.id])]))}
        `, true, 'square');
      case 'link':
        return section('Link', `
          ${field('Text', textInput('data-prop', 'text', p.text || ''))}
          ${field('Page', selectControl('data-prop', 'pageId', p.pageId || '', [['No page', ''], ...this.store.project.pages.map((pg) => [pg.name, pg.id])]))}
          ${!p.pageId ? field('Web address', textInput('data-prop', 'href', p.href || '', { placeholder: 'https://…' })) : ''}
          ${checkboxLine('Open in new tab', 'data-prop-bool', 'target', p.target === '_blank')}
        `, true, 'link');
      case 'input':
      case 'search':
        return section('Input field', `
          ${field('Placeholder', textInput('data-prop', 'placeholder', p.placeholder || ''))}
          ${el.type === 'input' ? field('Type', selectControl('data-prop', 'inputType', p.inputType || 'text', [['Text', 'text'], ['Email', 'email'], ['Password', 'password'], ['Number', 'number'], ['Date', 'date'], ['Telephone', 'tel'], ['URL', 'url'], ['Colour', 'color']])) : ''}
          ${field('Field name', textInput('data-prop', 'name', p.name || ''))}
          ${field('Connected form', selectControl('data-prop', 'formId', p.formId || '', [['Not in a form', ''], ...this.store.page.elements.filter((e) => e.type === 'form').map((e) => [e.name, e.id])]))}
          ${checkboxLine('Required', 'data-prop-bool', 'required', !!p.required)}
        `, true, 'input');
      case 'textarea':
        return section('Text area', `
          ${field('Placeholder', textInput('data-prop', 'placeholder', p.placeholder || ''))}
          ${field('Field name', textInput('data-prop', 'name', p.name || ''))}
          ${field('Rows', `<input class="input" type="number" data-prop-number="rows" value="${Number(p.rows) || 4}" min="2" max="20">`)}
          ${field('Connected form', selectControl('data-prop', 'formId', p.formId || '', [['Not in a form', ''], ...this.store.page.elements.filter((e) => e.type === 'form').map((e) => [e.name, e.id])]))}
          ${checkboxLine('Required', 'data-prop-bool', 'required', !!p.required)}
        `, true, 'align-justify');
      case 'select':
        return section('Dropdown', `
          <div class="field"><label>Options</label>${textArea('data-options', 'options', (p.options || []).map((o) => typeof o === 'string' ? o : o.label).join('\n'), 4)}<span class="prop-help">One option per line.</span></div>
          ${field('Field name', textInput('data-prop', 'name', p.name || ''))}
          ${field('Connected form', selectControl('data-prop', 'formId', p.formId || '', [['Not in a form', ''], ...this.store.page.elements.filter((e) => e.type === 'form').map((e) => [e.name, e.id])]))}
        `, true, 'list');
      case 'checkbox':
      case 'radio':
        return section(el.type === 'radio' ? 'Radio button' : 'Checkbox', `
          ${field('Label', textInput('data-prop', 'label', p.label || ''))}
          ${field('Field name', textInput('data-prop', 'name', p.name || ''))}
          ${checkboxLine('Checked by default', 'data-prop-bool', 'checked', !!p.checked)}
          ${field('Connected form', selectControl('data-prop', 'formId', p.formId || '', [['Not in a form', ''], ...this.store.page.elements.filter((e) => e.type === 'form').map((e) => [e.name, e.id])]))}
        `, true, 'check');
      case 'file':
        return section('File input', `
          ${field('Field name', textInput('data-prop', 'name', p.name || ''))}
          ${field('Accepted files', textInput('data-prop', 'accept', p.accept || '', { placeholder: '.pdf,image/*' }))}
          ${field('Connected form', selectControl('data-prop', 'formId', p.formId || '', [['Not in a form', ''], ...this.store.page.elements.filter((e) => e.type === 'form').map((e) => [e.name, e.id])]))}
        `, true, 'folder');
      case 'form':
        return section('Form', `
          ${field('Form name', textInput('data-prop', 'formName', p.formName || ''))}
          <div class="prop-help">Place inputs inside this form box, or link them in each input's “Connected form” field.</div>
          ${field('Submit action', selectControl('data-prop', 'action', p.action || 'none', [['Stay on page / use Logic', 'none']]))}
        `, true, 'form');
      case 'modal':
        return section('Modal content', `
          ${field('Title', textInput('data-prop', 'title', p.title || ''))}
          ${field('Body', textArea('data-prop', 'body', p.body || '', 4))}
          ${field('Button label', textInput('data-prop', 'buttonText', p.buttonText || 'Close'))}
          <div class="prop-help">Modals stay hidden until Logic opens them with an “Open modal” block.</div>
        `, true, 'panel-right');
      case 'tabs':
        return section('Tabs', `
          <div class="stack">${(p.tabs || []).map((t, i) => `<div class="link-editor-row"><div class="link-fields">
            <input class="input" data-tab-field="label" data-index="${i}" value="${escapeHtml(t.label || '')}" placeholder="Tab label">
            <textarea class="textarea" data-tab-field="content" data-index="${i}" rows="2" placeholder="Tab content">${escapeHtml(t.content || '')}</textarea>
          </div><button class="icon-btn small" data-action="remove-tab" data-index="${i}">${icon('x')}</button></div>`).join('')}</div>
          <button class="btn small block" data-action="add-tab">${icon('plus')}<span>Add tab</span></button>
          ${field('Active tab', `<input class="input" type="number" data-prop-number="active" value="${Number(p.active) || 0}" min="0">`)}
        `, true, 'folder');
      case 'accordion':
        return section('Accordion items', `
          <div class="stack">${(p.items || []).map((t, i) => `<div class="link-editor-row"><div class="link-fields">
            <input class="input" data-acc-field="title" data-index="${i}" value="${escapeHtml(t.title || '')}" placeholder="Section title">
            <textarea class="textarea" data-acc-field="content" data-index="${i}" rows="2" placeholder="Section content">${escapeHtml(t.content || '')}</textarea>
          </div><button class="icon-btn small" data-action="remove-acc" data-index="${i}">${icon('x')}</button></div>`).join('')}</div>
          <button class="btn small block" data-action="add-acc">${icon('plus')}<span>Add section</span></button>
        `, true, 'list');
      case 'gallery':
      case 'carousel':
        return section(el.type === 'carousel' ? 'Carousel' : 'Gallery', `
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px">
            ${(p.assetIds || []).map((id, i) => `<div style="position:relative;aspect-ratio:1;border-radius:5px;overflow:hidden;background:var(--bg-soft)"><img src="${escapeHtml(this.store.assetUrl(id))}" style="width:100%;height:100%;object-fit:cover" alt=""><button class="icon-btn small" data-action="remove-gallery" data-index="${i}" style="position:absolute;top:2px;right:2px;background:rgba(0,0,0,.6)">${icon('x')}</button></div>`).join('') || '<div class="style-none-note" style="grid-column:1/-1">No images yet.</div>'}
          </div>
          <button class="btn small block primary" data-action="add-gallery">${icon('images')}<span>Choose images</span></button>
          ${el.type === 'gallery' ? `<div class="prop-grid">${field('Columns', `<input class="input" type="number" data-prop-number="columns" value="${Number(p.columns) || 2}" min="1" max="6">`)}${field('Gap', `<input class="input" type="number" data-prop-number="gap" value="${Number(p.gap) || 8}" min="0" max="40">`)}</div>` : `
            ${field('Seconds per slide', `<input class="input" type="number" data-prop-number="interval" value="${Number(p.interval) || 4}" min="1" max="30">`)}
            ${checkboxLine('Play automatically', 'data-prop-bool', 'autoplay', !!p.autoplay)}
            ${checkboxLine('Show dots', 'data-prop-bool', 'showDots', p.showDots !== false)}
          `}
        `, true, 'images');
      case 'progress':
        return section('Progress bar', `
          ${field('Label', textInput('data-prop', 'label', p.label || ''))}
          ${field('Value', `<input class="input" type="range" data-prop-number="value" value="${Number(p.value) || 0}" min="0" max="100" style="height:26px">`)}
          ${checkboxLine('Show percentage', 'data-prop-bool', 'showValue', p.showValue !== false)}
        `, true, 'move-horizontal');
      case 'slider':
        return section('Slider', `
          <div class="prop-grid">
            ${field('Minimum', `<input class="input" type="number" data-prop-number="min" value="${Number(p.min) || 0}">`)}
            ${field('Maximum', `<input class="input" type="number" data-prop-number="max" value="${Number(p.max) || 100}">`)}
          </div>
          ${field('Value', `<input class="input" type="number" data-prop-number="value" value="${Number(p.value) || 0}">`)}
          ${field('Field name', textInput('data-prop', 'name', p.name || ''))}
        `, true, 'toggle');
      case 'table':
        return section('Table', `
          ${checkboxLine('First row is a header', 'data-prop-bool', 'header', p.header !== false)}
          <div class="field"><label>Rows</label><textarea class="textarea" rows="7" data-table-editor spellcheck="false">${escapeHtml((p.rows || []).map((r) => (Array.isArray(r) ? r.join(' | ') : r)).join('\n'))}</textarea><span class="prop-help">One row per line, cells separated by | or tab.</span></div>
          <button class="btn small block primary" data-action="apply-table">${icon('check')}<span>Apply table</span></button>
        `, true, 'table');
      case 'alert':
        return section('Alert', `
          ${field('Message', textArea('data-prop', 'text', p.text || '', 3))}
          ${field('Tone', selectControl('data-prop', 'tone', p.tone || 'info', [['Information', 'info'], ['Success', 'success'], ['Warning', 'warning'], ['Danger', 'danger']]))}
          ${checkboxLine('Show icon', 'data-prop-bool', 'icon', p.icon !== false)}
        `, true, 'alert-circle');
      case 'tooltip':
        return section('Tooltip', `
          ${field('Visible text', textInput('data-prop', 'text', p.text || ''))}
          ${field('Tooltip text', textInput('data-prop', 'tip', p.tip || ''))}
          ${checkboxLine('Show help icon', 'data-prop-bool', 'icon', p.icon !== false)}
        `, true, 'help');
      case 'badge':
        return section('Badge', `
          ${field('Text', textInput('data-prop', 'text', p.text || ''))}
        `, true, 'star');
      case 'spinner':
        return section('Loading indicator', `
          ${field('Label (optional)', textInput('data-prop', 'label', p.label || ''))}
        `, true, 'refresh');
      default:
        return '';
    }
  }

  elementDesign(el) {
    const common = ['text', 'heading', 'paragraph', 'button', 'link', 'image', 'video', 'icon', 'divider', 'navbar', 'footer', 'input', 'textarea', 'select', 'checkbox', 'radio', 'file', 'form', 'submit', 'search', 'modal', 'tabs', 'accordion', 'gallery', 'carousel', 'progress', 'slider', 'table', 'alert', 'tooltip', 'badge', 'spinner'];
    return `${this.geometrySection(el, false)}
      ${this.elementContent(el)}
      ${this.styleSection(el)}
      ${this.borderSection(el)}
      ${this.visibilitySection(el)}
      ${this.responsiveSection(el)}`;
  }

  elementAdvanced(el) {
    return `${section('Identity', `
      ${field('Layer name', textInput('data-element-name', 'name', el.name || ''))}
      ${field('Type', `<input class="input" value="${escapeHtml(ELEMENT_LABELS[el.type] || el.type)}" disabled>`)}
      <div class="prop-grid">
        ${field('CSS classes', textInput('data-el-attr', 'classes', el.classes || '', { placeholder: 'my-class' }))}
        ${field('Z-index', `<input class="input" type="number" data-el-number="z" value="${Number(el.z) || 1}" min="1">`)}
      </div>
      ${field('Custom attributes', textInput('data-el-attr', 'attrs', el.attrs || '', { placeholder: 'data-example="value"' }))}
      ${field('Accessibility label', textInput('data-el-attr', 'a11yLabel', el.a11yLabel || '', { placeholder: 'Describe this for screen readers' }))}
    `, true, 'settings')}
    ${this.visibilitySection(el)}
    ${this.logicSection(el, 'element')}
    ${section('Element actions', `
      <button class="btn small block" data-action="duplicate">${icon('copy-plus')}<span>Duplicate</span></button>
      <button class="btn small block danger" data-action="delete">${icon('trash')}<span>Delete element</span></button>
    `, true, 'tool')}`;
  }

  drawingDesign(d) {
    return `${this.geometrySection(d, true)}
      ${section('Drawing style', `
        <div class="field"><label>Stroke</label>${colorControl('drawing-stroke', d.stroke || '#6c5cff')}</div>
        <div class="field"><label>Fill</label>${colorControl('drawing-fill', d.fill === 'none' ? '#ffffff' : (d.fill || '#ffffff'), { clear: 'clear-drawing-fill' })}</div>
        <div class="prop-grid">
          ${field('Stroke width', `<div class="num-field"><input class="input" type="number" data-drawing-number="strokeWidth" value="${Number(d.strokeWidth) || 2}" min="1" max="40"><span class="unit-tag">px</span></div>`)}
          ${field('Opacity', `<input class="input" type="number" data-drawing-number="opacity" value="${d.opacity ?? 1}" min="0" max="1" step="0.05">`)}
        </div>
        <div class="prop-grid">
          ${field('Line style', selectControl('data-drawing', 'dash', d.dash || 'solid', [['Solid', 'solid'], ['Dashed', 'dashed'], ['Dotted', 'dotted']]))}
          ${d.type === 'polygon' ? field('Sides', `<input class="input" type="number" data-drawing-number="sides" value="${Number(d.sides) || 5}" min="3" max="12">`) : d.type === 'roundrect' ? field('Radius', `<input class="input" type="number" data-drawing-number="radius" value="${Number(d.radius) || 8}" min="0" max="40">`) : ''}
        </div>
        ${d.type === 'text' ? field('Text', textInput('data-drawing', 'text', d.text || '')) : ''}
      `, true, 'pen')}
      ${this.visibilitySection(d)}
      ${this.responsiveSection(d)}
    `;
  }

  drawingAdvanced(d) {
    return `${section('Identity', `
      ${field('Layer name', textInput('data-element-name', 'name', d.name || ''))}
      ${field('Type', `<input class="input" value="${escapeHtml(d.type)}" disabled>`)}
      <div class="prop-grid">
        ${field('CSS classes', textInput('data-el-attr', 'classes', d.classes || '', { placeholder: 'my-class' }))}
        ${field('Z-index', `<input class="input" type="number" data-el-number="z" value="${Number(d.z) || 1}" min="1">`)}
      </div>
    `, true, 'settings')}
    ${this.visibilitySection(d)}
    ${this.logicSection(d, 'drawing')}
    ${section('Drawing actions', `
      <button class="btn small block" data-action="duplicate">${icon('copy-plus')}<span>Duplicate</span></button>
      <button class="btn small block danger" data-action="delete">${icon('trash')}<span>Delete drawing</span></button>
    `, true, 'tool')}`;
  }

  multiDesign() {
    return `${section('Selection', `
      <div class="prop-inline"><span>${this.store.selection.length} items selected</span><span class="pill accent">Multi</span></div>
      <div class="field"><label>Align to page</label><div class="seg-row">
        ${ALIGN_BUTTONS.map(([id, ic, title]) => `<button data-action="align-${id}" title="${title}">${icon(ic)}</button>`).join('')}
      </div></div>
      <button class="btn small block" data-action="group">${icon('component')}<span>Group selection</span></button>
      <button class="btn small block" data-action="ungroup">${icon('layers')}<span>Ungroup</span></button>
    `, true, 'cursor')}
    ${section('Bulk style', `
      <div class="field"><label>Background colour</label>${colorControl('background', '#ffffff', { clear: 'clear-background' })}</div>
      <div class="field"><label>Text colour</label>${colorControl('color', '#1a1d27')}</div>
    `, false, 'palette')}
    ${section('Actions', `
      <button class="btn small block" data-action="duplicate">${icon('copy-plus')}<span>Duplicate</span></button>
      <button class="btn small block danger" data-action="delete">${icon('trash')}<span>Delete selection</span></button>
    `, true, 'tool')}`;
  }

  pageDesign() {
    const page = this.store.page;
    const project = this.store.project;
    const stats = projectStats(project);
    return `${section('Page', `
      ${field('Page name', textInput('data-page', 'name', page.name))}
      ${field('Browser title', textInput('data-page', 'title', page.title || ''))}
      ${field('URL name', `<input class="input" data-page="slug" value="${escapeHtml(page.isHome ? 'index' : page.slug)}" ${page.isHome ? 'disabled' : ''}><span class="prop-help">${page.isHome ? 'The home page is always index.html.' : `This page is exported as ${escapeHtml(page.slug)}.html`}</span>`)}
      ${field('Meta description', textArea('data-page', 'metaDescription', page.metaDescription || '', 2))}
      ${checkboxLine('Home page', 'data-page-bool', 'isHome', page.isHome)}
      ${!page.isHome ? `<button class="btn small block" data-action="set-home">${icon('home')}<span>Make this the home page</span></button>` : ''}
    `, true, 'pages')}
    ${section('Canvas', `
      <div class="prop-grid">
        ${field(this.store.device === 'desktop' ? 'Page width' : 'Device width',
          this.store.device === 'desktop'
            ? `<div class="num-field"><input class="input" type="number" data-page-number="width" value="${page.width}" min="320" max="2400"><span class="unit-tag">px</span></div>`
            : `<div class="num-field"><input class="input" type="number" value="${this.store.deviceWidth}" disabled><span class="unit-tag">px</span></div>`)}
        ${field('Page height', `<div class="num-field"><input class="input" type="number" data-page-number="height" value="${page.height}" min="200" max="6000"><span class="unit-tag">px</span></div>`)}
      </div>
      <div class="field"><label>Background</label>${colorControl('page-background', page.background || '#ffffff')}</div>
      <div class="prop-help">${this.store.device === 'desktop'
        ? `Desktop canvas is ${page.width}px wide. Tablet and mobile previews use responsive overrides.`
        : `Previewing <b>${this.store.device}</b> at ${this.store.deviceWidth}px wide. Page width (${page.width}px) applies to the desktop design.`}</div>
      <button class="btn small block" data-action="fit-page">${icon('maximize')}<span>Fit page to view</span></button>
    `, true, 'frame')}
    ${section('Page actions', `
      <div class="prop-grid">
        <button class="btn small" data-action="duplicate-page">${icon('copy')}<span>Duplicate</span></button>
        <button class="btn small" data-action="new-page">${icon('plus')}<span>New page</span></button>
      </div>
      <button class="btn small block" data-action="edit-page-logic">${icon('blocks')}<span>Page Logic</span></button>
      ${this.store.project.pages.length > 1 ? `<button class="btn small block danger" data-action="delete-page">${icon('trash')}<span>Delete page</span></button>` : ''}
    `, true, 'settings')}
    ${section('Project', `
      <div class="prop-inline"><span>Website</span><span>${escapeHtml(project.name)}</span></div>
      <div class="export-stats" style="grid-template-columns:repeat(2,1fr)">
        <div class="export-stat"><strong>${stats.pages}</strong><span>Pages</span></div>
        <div class="export-stat"><strong>${stats.elements + stats.drawings}</strong><span>Objects</span></div>
        <div class="export-stat"><strong>${stats.assets}</strong><span>Assets</span></div>
        <div class="export-stat"><strong>${stats.scripts}</strong><span>Scripts</span></div>
      </div>
      <button class="btn small block" data-action="project-settings">${icon('settings')}<span>Website settings</span></button>
      <button class="btn small block" data-action="edit-global-logic">${icon('globe')}<span>Global Logic</span></button>
    `, false, 'settings')}`;
  }

  pageAdvanced() {
    const page = this.store.page;
    const project = this.store.project;
    return `${section('SEO', `
      ${field('Browser title', textInput('data-page', 'title', page.title || ''))}
      ${field('Meta description', textArea('data-page', 'metaDescription', page.metaDescription || '', 3))}
      <div class="prop-help">The title appears in the browser tab. The description is used by search engines.</div>
    `, true, 'globe')}
    ${section('Page URL', `
      ${field('URL name', `<input class="input" data-page="slug" value="${escapeHtml(page.isHome ? 'index' : page.slug)}" ${page.isHome ? 'disabled' : ''}>`)}
      ${field('Exports as', `<input class="input" value="${escapeHtml(page.slug)}.html" disabled>`)}
    `, true, 'link')}
    ${section('Page Logic', `
      <button class="btn small block" data-action="edit-page-logic">${icon('blocks')}<span>Edit page scripts</span></button>
      <div class="prop-help">Page scripts run when this page loads.</div>
    `, true, 'blocks')}
    ${section('Project settings', `
      ${field('Website name', textInput('data-project', 'name', project.name))}
      ${field('Site title', textInput('data-project-setting', 'siteTitle', project.settings.siteTitle || ''))}
      ${checkboxLine('Show grid', 'data-project-setting-bool', 'grid', project.settings.grid !== false)}
      ${checkboxLine('Snap to grid', 'data-project-setting-bool', 'snap', project.settings.snap !== false)}
      ${field('Grid size', `<input class="input" type="number" data-project-setting-number="gridSize" value="${project.settings.gridSize || 20}" min="4" max="100">`)}
      ${field('Global CSS', textArea('data-project-setting', 'globalCss', project.settings.globalCss || '', 3))}
      <button class="btn small block" data-action="project-settings">${icon('settings')}<span>Open website settings</span></button>
    `, false, 'settings')}`;
  }

  /* ---------------- Special controls ---------------- */
  bindSpecial() {
    // Delegation handles most controls; these need richer behaviour.
  }

  onInput(e, isChange) {
    const el = e.target;
    if (!el.matches('input, textarea, select')) return;
    if (el.matches('[data-table-editor]')) return;
    if (el.matches('[data-el-attr], [data-element-name], [data-page], [data-project], [data-project-setting], [data-prop], [data-style], [data-visual], [data-drawing], [data-drawing-number], [data-link], [data-link-page], [data-tab-field], [data-acc-field], [data-options]')) {
      const isSelect = el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'color';
      if (isSelect && !isChange && el.type !== 'color') return;
      if (isChange) {
        this.applyField(el, true);
        if (this.activeField) {
          this.activeField = null;
          if (this.activeGesture) {
            this.activeGesture = false;
            this.store.endGesture({ source: 'properties' });
          }
        }
        return;
      }
      if (!this.activeGesture) {
        this.activeGesture = true;
        this.activeField = el;
        this.store.beginGesture(this.labelFor(el));
      }
      this.applyField(el, false);
      this.store.emit('change', { source: 'properties-live', ids: this.store.selection });
      return;
    }
    if (el.matches('[data-responsive-hidden]')) {
      this.store.mutate((project, store) => {
        const entity = this.targetEntity(store);
        if (entity) setResponsive(entity, store.device, 'hidden', el.checked);
      }, { label: 'Responsive visibility', ids: this.store.selection });
    }
  }

  labelFor(el) {
    if (el.dataset.style) return 'Style';
    if (el.dataset.visual) return 'Resize';
    if (el.dataset.prop) return 'Edit content';
    if (el.dataset.page) return 'Page settings';
    return 'Edit';
  }

  commitActiveField() {
    if (this.activeGesture) {
      this.activeGesture = false;
      this.activeField = null;
      this.store.endGesture({ source: 'properties' });
    }
  }

  targetEntity(store) {
    return this.selected() || null;
  }

  applyField(el, commit) {
    const store = this.store;
    const entity = this.selected();
    let done = false;
    const value = () => {
      if (el.type === 'checkbox') return el.checked;
      if (el.type === 'number' || el.dataset.valueType === 'number') return el.value === '' ? 0 : Number(el.value);
      return el.value;
    };
    if (el.dataset.visual && entity) {
      const key = el.dataset.visual;
      const v = value();
      if (el.type === 'number' && el.value === '') return;
      const apply = () => this.writeEntityVisual(entity, { [key]: Number(v) });
      commit ? store.mutate(() => apply(), { label: 'Resize', ids: [entity.id] }) : store.mutateLive(apply);
      done = true;
    } else if (el.dataset.responsiveHidden && entity) {
      store.mutate((project, s) => setResponsive(entity, s.device, 'hidden', el.checked), { label: 'Responsive visibility', ids: [entity.id] });
      done = true;
    } else if (el.dataset.visualField && entity) {
      store.mutate(() => { entity[el.dataset.visualField] = el.checked; }, { label: 'Visibility', ids: [entity.id] });
      done = true;
    } else if (el.dataset.elNumber && entity) {
      store.mutate(() => { entity[el.dataset.elNumber] = Math.max(1, Number(el.value) || 1); }, { label: 'Edit element', ids: [entity.id] });
      done = true;
    } else if (el.dataset.elAttr && entity) {
      store.mutate(() => { entity[el.dataset.elAttr] = el.value; }, { label: 'Edit element', ids: [entity.id] });
      done = true;
    } else if (el.dataset.elementName && entity) {
      store.mutate(() => { entity.name = el.value; }, { label: 'Rename', ids: [entity.id] });
      done = true;
    } else if (el.dataset.style && entity) {
      const key = el.dataset.style;
      const raw = el.value;
      let parsed = raw;
      if (['fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'borderWidth', 'borderRadius', 'padding', 'opacity'].includes(key)) parsed = Number(raw);
      const patch = { [key]: parsed };
      const apply = () => {
        if (store.device === 'desktop') entity.style = { ...entity.style, ...patch };
        else setResponsive(entity, store.device, 'style', patch);
      };
      commit ? store.mutate(() => apply(), { label: 'Style', ids: [entity.id] }) : store.mutateLive(apply);
      done = true;
    } else if (el.dataset.prop && entity) {
      const key = el.dataset.prop;
      const raw = el.value;
      store.mutate(() => { entity.props[key] = raw; }, { label: 'Edit content', ids: [entity.id] });
      if (key === 'pageId' && entity.type === 'button' && raw) entity.props.action = 'page';
      done = true;
    } else if (el.dataset.propNumber && entity) {
      store.mutate(() => { entity.props[el.dataset.propNumber] = Number(el.value) || 0; }, { label: 'Edit content', ids: [entity.id] });
      done = true;
    } else if (el.dataset.propBool && entity) {
      store.mutate(() => { entity.props[el.dataset.propBool] = el.checked; }, { label: 'Edit content', ids: [entity.id] });
      done = true;
    } else if (el.dataset.options && entity) {
      const list = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
      if (commit) store.mutate(() => { entity.props.options = list; }, { label: 'Edit options', ids: [entity.id] });
      done = true;
    } else if (el.dataset.drawing && entity) {
      store.mutate(() => { entity[el.dataset.drawing] = el.value; }, { label: 'Edit drawing', ids: [entity.id] });
      done = true;
    } else if (el.dataset.drawingNumber && entity) {
      store.mutate(() => { entity[el.dataset.drawingNumber] = Number(el.value) || 0; }, { label: 'Edit drawing', ids: [entity.id] });
      done = true;
    } else if (el.dataset.drawingStroke !== undefined) {
      // handled by data-drawing
    } else if (el.dataset.page && !store.selection.length) {
      const key = el.dataset.page;
      store.mutate(() => {
        const page = store.page;
        if (key === 'slug') {
          if (page.isHome) return;
          const slug = slugify(el.value, page.slug || 'page');
          page.slug = uniqueSlug(store.project, slug, page.id);
        } else page[key] = el.value;
      }, { label: 'Page settings', source: 'page' });
      done = true;
    } else if (el.dataset.pageNumber && !store.selection.length) {
      store.mutate(() => { store.page[el.dataset.pageNumber] = clamp(Number(el.value) || 1, 200, 6000); }, { label: 'Page size', source: 'page' });
      done = true;
    } else if (el.dataset.pageBool && !store.selection.length) {
      if (el.dataset.pageBool === 'isHome') {
        this.left?.setHomePage(store.currentPageId);
      }
      done = true;
    } else if (el.dataset.project && !store.selection.length) {
      store.mutate((project) => { project.name = el.value; project.settings.siteTitle = project.settings.siteTitle || el.value; }, { label: 'Rename project' });
      done = true;
    } else if (el.dataset.projectSetting && !store.selection.length) {
      store.mutate((project) => { project.settings[el.dataset.projectSetting] = el.value; }, { label: 'Project settings' });
      done = true;
    } else if (el.dataset.projectSettingBool && !store.selection.length) {
      store.mutate((project) => { project.settings[el.dataset.projectSettingBool] = el.checked; }, { label: 'Project settings' });
      done = true;
    } else if (el.dataset.projectSettingNumber && !store.selection.length) {
      store.mutate((project) => { project.settings[el.dataset.projectSettingNumber] = Number(el.value) || 20; }, { label: 'Project settings' });
      done = true;
    } else if (el.dataset.link !== undefined && entity) {
      const index = Number(el.dataset.link);
      const key = el.dataset.linkfield;
      store.mutate(() => {
        const links = entity.props.links || [];
        if (links[index]) links[index][key] = el.value;
      }, { label: 'Edit links', ids: [entity.id] });
      done = true;
    } else if (el.dataset.linkPage !== undefined && entity) {
      const index = Number(el.dataset.linkPage);
      store.mutate(() => {
        const links = entity.props.links || [];
        if (!links[index]) return;
        if (el.value) { links[index].pageId = el.value; delete links[index].url; }
        else links[index].pageId = '';
      }, { label: 'Edit links', ids: [entity.id] });
      done = true;
    } else if (el.dataset.tabField !== undefined && entity) {
      const index = Number(el.dataset.index);
      const key = el.dataset.tabField;
      store.mutate(() => {
        const tabs = entity.props.tabs || [];
        if (tabs[index]) tabs[index][key] = el.value;
      }, { label: 'Edit tabs', ids: [entity.id] });
      done = true;
    } else if (el.dataset.accField !== undefined && entity) {
      const index = Number(el.dataset.index);
      const key = el.dataset.accField;
      store.mutate(() => {
        const items = entity.props.items || [];
        if (items[index]) items[index][key] = el.value;
      }, { label: 'Edit accordion', ids: [entity.id] });
      done = true;
    }
    return done;
  }

  writeEntityVisual(entity, patch) {
    const store = this.store;
    for (const [key, value] of Object.entries(patch)) {
      if (store.device === 'desktop') entity[key] = value;
      else {
        if (!entity.responsive) entity.responsive = { tablet: {}, mobile: {} };
        if (!entity.responsive[store.device]) entity.responsive[store.device] = {};
        entity.responsive[store.device][key] = value;
      }
    }
  }

  /* ---------------- Action buttons ---------------- */
  async onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const store = this.store;
    const entity = this.selected();
    const page = store.page;
    const pageId = page.id;
    switch (action) {
      case 'delete':
        store.deleteSelection();
        break;
      case 'duplicate':
        store.duplicateSelection();
        break;
      case 'bring-front':
        store.bringSelectionToFront();
        break;
      case 'send-back':
        store.sendSelectionToBack();
        break;
      case 'copy-style':
        toast(store.copyStyle() ? 'Style copied. Paste it onto another element.' : 'Select an element to copy its style.', { tone: 'info', duration: 1700 });
        break;
      case 'paste-style':
        toast(store.pasteStyle() ? 'Style applied.' : 'Copy a style first.', { tone: 'info', duration: 1500 });
        break;
      case 'reset-overrides':
        if (entity) store.mutate((project, s) => clearResponsive(entity, s.device), { label: 'Reset overrides', ids: [entity.id] });
        break;
      case 'clear-background':
        store.mutate((project, s) => {
          const targets = s.selection.length ? s.selectedEntities() : [];
          if (targets.length) for (const t of targets) { const real = elementById(project, t.id); if (real) real.style = { ...real.style, background: 'transparent', backgroundImage: '' }; }
        }, { label: 'Clear background', ids: store.selection });
        break;
      case 'clear-drawing-fill':
        if (entity) store.mutate(() => { entity.fill = 'none'; }, { label: 'Clear fill', ids: [entity.id] });
        break;
      case 'device-desktop': store.setDevice('desktop'); break;
      case 'device-tablet': store.setDevice('tablet'); break;
      case 'device-mobile': store.setDevice('mobile'); break;
      case 'align-text-left': this.setStyleAll('textAlign', 'left'); break;
      case 'align-text-center': this.setStyleAll('textAlign', 'center'); break;
      case 'align-text-right': this.setStyleAll('textAlign', 'right'); break;
      case 'align-text-justify': this.setStyleAll('textAlign', 'justify'); break;
      case 'align-left': case 'align-right': case 'align-center-h':
      case 'align-top': case 'align-bottom': case 'align-center-v':
        this.alignSelection(action);
        break;
      case 'group':
        if (store.groupSelection()) toast('Grouped selection.', { tone: 'success' });
        break;
      case 'ungroup':
        if (store.ungroupSelection()) toast('Ungrouped.', { tone: 'info' });
        break;
      case 'add-link':
        if (entity) store.mutate(() => { entity.props.links = [...(entity.props.links || []), { label: 'New link', pageId: '' }]; }, { label: 'Add link', ids: [entity.id] });
        break;
      case 'remove-link':
        if (entity) store.mutate(() => { entity.props.links = (entity.props.links || []).filter((_, i) => i !== Number(btn.dataset.index)); }, { label: 'Remove link', ids: [entity.id] });
        break;
      case 'add-tab':
        if (entity) store.mutate(() => { entity.props.tabs = [...(entity.props.tabs || []), { label: 'New tab', content: 'Tab content' }]; }, { label: 'Add tab', ids: [entity.id] });
        break;
      case 'remove-tab':
        if (entity) store.mutate(() => { entity.props.tabs = (entity.props.tabs || []).filter((_, i) => i !== Number(btn.dataset.index)); }, { label: 'Remove tab', ids: [entity.id] });
        break;
      case 'add-acc':
        if (entity) store.mutate(() => { entity.props.items = [...(entity.props.items || []), { title: 'New section', content: 'Section content' }]; }, { label: 'Add section', ids: [entity.id] });
        break;
      case 'remove-acc':
        if (entity) store.mutate(() => { entity.props.items = (entity.props.items || []).filter((_, i) => i !== Number(btn.dataset.index)); }, { label: 'Remove section', ids: [entity.id] });
        break;
      case 'choose-image':
      case 'choose-video': {
        if (!entity) break;
        const kind = action === 'choose-image' ? 'image' : 'video';
        const id = await pickAsset(store, { kind, value: entity.props.assetId || '', allowNone: false });
        if (id) store.mutate(() => { entity.props.assetId = id; entity.props.src = `asset:${id}`; }, { label: 'Choose media', ids: [entity.id] });
        break;
      }
      case 'clear-asset':
        if (entity) store.mutate(() => { entity.props.assetId = ''; entity.props.src = ''; }, { label: 'Remove media', ids: [entity.id] });
        break;
      case 'add-gallery': {
        if (!entity) break;
        const ids = await pickAssets(store, { values: entity.props.assetIds || [] });
        if (ids) store.mutate(() => { entity.props.assetIds = ids; entity.props.images = ids.map(() => ''); }, { label: 'Edit gallery', ids: [entity.id] });
        break;
      }
      case 'remove-gallery':
        if (entity) store.mutate(() => {
          entity.props.assetIds = (entity.props.assetIds || []).filter((_, i) => i !== Number(btn.dataset.index));
          entity.props.images = entity.props.images || [];
          entity.props.images.splice(Number(btn.dataset.index), 1);
        }, { label: 'Edit gallery', ids: [entity.id] });
        break;
      case 'apply-table': {
        const editor = this.root.querySelector('[data-table-editor]');
        if (!entity || !editor) break;
        const rows = editor.value.split('\n').filter((l) => l.trim() !== '').map((line) => line.split(/\s*\|\s*|\t/).map((c) => c.trim()));
        store.mutate(() => { entity.props.rows = rows; }, { label: 'Edit table', ids: [entity.id] });
        toast('Table updated.', { tone: 'success' });
        break;
      }
      case 'edit-logic':
        window.dispatchEvent(new CustomEvent('drawcode:open-logic', { detail: { ownerType: 'element', ownerId: entity?.id } }));
        break;
      case 'edit-text-inline':
        if (entity) this.editTextInline(entity);
        break;
      case 'duplicate-page':
        this.left?.duplicatePage(pageId);
        break;
      case 'new-page':
        this.left?.newPage();
        break;
      case 'delete-page':
        this.left?.deletePage(pageId);
        break;
      case 'set-home':
        this.left?.setHomePage(pageId);
        break;
      case 'fit-page':
        this.canvas?.fitToView();
        break;
      case 'edit-page-logic':
        window.dispatchEvent(new CustomEvent('drawcode:open-logic', { detail: { ownerType: 'page', ownerId: pageId } }));
        break;
      case 'edit-global-logic':
        window.dispatchEvent(new CustomEvent('drawcode:open-logic', { detail: { ownerType: 'global' } }));
        break;
      case 'project-settings':
        window.dispatchEvent(new CustomEvent('drawcode:open-settings'));
        break;
      default:
        break;
    }
  }

  setStyleAll(key, value) {
    const store = this.store;
    const targets = store.selectedEntities();
    if (!targets.length) return;
    store.mutate((project) => {
      for (const t of targets) {
        const real = t.kind === 'drawing' ? null : elementById(project, t.id);
        if (real) real.style = { ...real.style, [key]: value };
      }
    }, { label: 'Style', ids: store.selection });
  }

  alignSelection(dir) {
    const store = this.store;
    const items = store.selectedEntities();
    if (!items.length) return;
    const bounds = items.map((entity) => {
      const v = entity.kind === 'drawing' ? resolveDrawing(entity, store.device) : resolveVisual(entity, store.device);
      return { entity, x: v.x, y: v.y, w: v.w, h: v.h };
    });
    const minX = Math.min(...bounds.map((b) => b.x));
    const minY = Math.min(...bounds.map((b) => b.y));
    const maxX = Math.max(...bounds.map((b) => b.x + b.w));
    const maxY = Math.max(...bounds.map((b) => b.y + b.h));
    store.mutate((project, s) => {
      for (const b of bounds) {
        let nx = b.x, ny = b.y;
        if (dir === 'left') nx = minX;
        if (dir === 'right') nx = maxX - b.w;
        if (dir === 'center-h') nx = (minX + maxX) / 2 - b.w / 2;
        if (dir === 'top') ny = minY;
        if (dir === 'bottom') ny = maxY - b.h;
        if (dir === 'center-v') ny = (minY + maxY) / 2 - b.h / 2;
        if (s.device === 'desktop') { b.entity.x = Math.round(nx); b.entity.y = Math.round(ny); }
        else {
          if (!b.entity.responsive) b.entity.responsive = { tablet: {}, mobile: {} };
          if (!b.entity.responsive[s.device]) b.entity.responsive[s.device] = {};
          b.entity.responsive[s.device].x = Math.round(nx);
          b.entity.responsive[s.device].y = Math.round(ny);
        }
      }
    }, { label: 'Align', ids: store.selection });
  }

  editTextInline(entity) {
    if (!entity) return;
    const node = this.canvas?.content?.querySelector(`[data-rc-id="${CSS.escape(entity.id)}"]`);
    if (node) {
      this.canvas.store.select([entity.id]);
      this.canvas.beginTextEdit(entity, node);
    }
  }
}
