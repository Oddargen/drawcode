/* Shared HTML renderer used by the editor canvas, preview and exporters. */
import { escapeHtml, escapeAttr, normalizeHex } from '../core/util.js';
import { resolveVisual, resolveDrawing } from '../core/model.js';
import { styleToCss, ELEMENT_LABELS } from './catalog.js';
import { icon as svgIcon } from '../ui/icons.js';

const SAFE_ATTR = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/;

export function parseCustomAttrs(text) {
  if (!text) return {};
  const out = {};
  const re = /([^\s=]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
  let match;
  while ((match = re.exec(text))) {
    const name = match[1];
    if (!SAFE_ATTR.test(name)) continue;
    if (/^on/i.test(name)) continue;
    if (['id', 'class', 'style'].includes(name.toLowerCase())) continue;
    const value = match[3] ?? match[4] ?? match[5] ?? '';
    out[name] = value;
  }
  return out;
}

function attrsToString(attrs) {
  return Object.entries(attrs)
    .map(([k, v]) => `${k}="${escapeAttr(v)}"`)
    .join(' ');
}

function resolveSrc(el, opts) {
  const props = el.props || {};
  if (props.assetId && opts.resolveAsset) {
    const url = opts.resolveAsset(props.assetId);
    if (url) return url;
  }
  if (props.src && String(props.src).startsWith('asset:')) {
    const id = props.src.slice(6);
    return opts.resolveAsset?.(id) || '';
  }
  return props.src || '';
}

function pageHref(pageId, opts) {
  if (!pageId) return '';
  if (opts.resolvePageHref) return opts.resolvePageHref(pageId);
  return '#';
}

function navAttrs(pageId, opts) {
  if (!pageId) return '';
  return ` data-rc-nav="${escapeAttr(pageId)}" href="${escapeAttr(pageHref(pageId, opts))}"`;
}

function interactiveClass(mode) {
  return mode === 'editor' ? ' rc-editor' : '';
}

/* ---------------- Element inner content ---------------- */
function renderInner(el, opts) {
  const p = el.props || {};
  const mode = opts.mode || 'editor';
  const editor = mode === 'editor';
  const cls = interactiveClass(mode);

  switch (el.type) {
    case 'text':
      return `<div class="rc-inner rc-text-inner"><span data-rc-text>${escapeHtml(p.text || '')}</span></div>`;
    case 'heading': {
      const tag = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(p.level) ? p.level : 'h1';
      return `<${tag} class="rc-h" data-rc-text>${escapeHtml(p.text || '')}</${tag}>`;
    }
    case 'paragraph':
      return `<p class="rc-p" data-rc-text>${escapeHtml(p.text || '')}</p>`;
    case 'image': {
      const src = resolveSrc(el, opts);
      const fit = p.fit || 'cover';
      if (!src) {
        return `<div class="rc-image-ph" style="border-radius:inherit;${editor ? '' : 'color:transparent'}">${editor ? `<span>${svgIcon('image')}</span><span>${escapeHtml(p.alt || 'Image')}</span>` : ''}</div>`;
      }
      return `<img src="${escapeAttr(src)}" alt="${escapeAttr(p.alt || '')}" style="width:100%;height:100%;object-fit:${escapeAttr(fit)};border-radius:inherit;pointer-events:none" draggable="false">`;
    }
    case 'video': {
      const src = resolveSrc(el, opts);
      const poster = resolveSrc({ props: { src: p.poster || '' } }, opts);
      if (!src) {
        return `<div class="rc-video-ph" style="border-radius:inherit"><span>${svgIcon('play')}</span><span style="font-size:11px">${editor ? 'Video — choose a source' : ''}</span></div>`;
      }
      return `<video src="${escapeAttr(src)}" ${poster ? `poster="${escapeAttr(poster)}"` : ''} ${p.controls !== false ? 'controls' : ''} playsinline style="width:100%;height:100%;object-fit:cover;border-radius:inherit"></video>`;
    }
    case 'icon': {
      const color = p.color || el.style?.color || '#6c5cff';
      return `<div class="rc-icon-el" style="color:${escapeAttr(color)}">${svgIcon(p.icon || 'star')}</div>`;
    }
    case 'divider':
      return `<div class="rc-divider-el"></div>`;
    case 'navbar': {
      const links = Array.isArray(p.links) ? p.links : [];
      const brand = escapeHtml(p.brand || 'Brand');
      return `<div class="rc-navbar-inner">
        <a class="rc-navbar-brand" data-rc-nav-link ${navAttrs(opts.homePageId, opts)} style="color:inherit">${brand}</a>
        <div class="rc-navbar-links">${links.map((l) => `<a ${l.pageId ? `data-rc-nav="${escapeAttr(l.pageId)}" href="${escapeAttr(pageHref(l.pageId, opts))}"` : `href="${escapeAttr(l.url || '#')}"`} style="color:inherit">${escapeHtml(l.label || 'Link')}</a>`).join('')}</div>
      </div>`;
    }
    case 'footer': {
      const links = Array.isArray(p.links) ? p.links : [];
      return `<div class="rc-footer-inner">
        <span style="color:inherit">${escapeHtml(p.text || '')}</span>
        <div class="rc-footer-links">${links.map((l) => `<a ${l.pageId ? `data-rc-nav="${escapeAttr(l.pageId)}" href="${escapeAttr(pageHref(l.pageId, opts))}"` : `href="${escapeAttr(l.url || '#')}"`} style="color:inherit">${escapeHtml(l.label || 'Link')}</a>`).join('')}</div>
      </div>`;
    }
    case 'button':
    case 'submit': {
      const isSubmit = el.type === 'submit' || p.action === 'submit';
      const formId = p.formId ? ` form="${escapeAttr(p.formId)}"` : '';
      const type = isSubmit ? 'submit' : 'button';
      return `<button type="${type}"${formId} class="rc-btn-inner" data-rc-btn>${escapeHtml(p.text || 'Button')}</button>`;
    }
    case 'link':
      return `<a class="rc-link-inner" ${p.pageId ? `data-rc-nav="${escapeAttr(p.pageId)}" href="${escapeAttr(pageHref(p.pageId, opts))}"` : `href="${escapeAttr(p.href || '#')}"`} ${p.target === '_blank' ? 'target="_blank" rel="noopener"' : ''} style="color:inherit;text-decoration:inherit">${escapeHtml(p.text || 'Link')}</a>`;
    case 'input':
    case 'search': {
      const type = el.type === 'search' ? 'search' : (p.inputType || 'text');
      return `<input class="rc-input-el${cls}" type="${escapeAttr(type)}" placeholder="${escapeAttr(p.placeholder || '')}" value="${escapeAttr(p.value || '')}" name="${escapeAttr(p.name || el.id)}" ${p.formId ? `form="${escapeAttr(p.formId)}"` : ''} ${p.required ? 'required' : ''} autocomplete="off">`;
    }
    case 'textarea':
      return `<textarea class="rc-textarea-el${cls}" placeholder="${escapeAttr(p.placeholder || '')}" name="${escapeAttr(p.name || el.id)}" rows="${Number(p.rows) || 4}" ${p.formId ? `form="${escapeAttr(p.formId)}"` : ''} ${p.required ? 'required' : ''}>${escapeHtml(p.value || '')}</textarea>`;
    case 'select': {
      const options = (p.options || []).map((o) => (typeof o === 'string' ? { label: o, value: o } : o));
      return `<select class="rc-select-el${cls}" name="${escapeAttr(p.name || el.id)}" ${p.formId ? `form="${escapeAttr(p.formId)}"` : ''}>${options.map((o, i) => `<option value="${escapeAttr(o.value ?? o.label)}" ${i === 0 ? 'selected' : ''}>${escapeHtml(o.label ?? o.value)}</option>`).join('')}</select>`;
    }
    case 'checkbox':
    case 'radio': {
      const type = el.type;
      return `<label class="rc-check-line${cls}" style="color:inherit"><input type="${type}" name="${escapeAttr(p.name || el.id)}" ${p.checked ? 'checked' : ''} ${p.formId ? `form="${escapeAttr(p.formId)}"` : ''} style="pointer-events:${mode === 'editor' ? 'none' : 'auto'}"><span>${escapeHtml(p.label || '')}</span></label>`;
    }
    case 'file':
      return `<input class="rc-input-el${cls}" type="file" name="${escapeAttr(p.name || el.id)}" ${p.accept ? `accept="${escapeAttr(p.accept)}"` : ''} ${p.formId ? `form="${escapeAttr(p.formId)}"` : ''} style="padding-top:10px;font-size:12px">`;
    case 'form':
      return editor ? `<div class="rc-form-label">Form · ${escapeHtml(p.formName || 'form')}</div>` : '';
    case 'modal':
      return editor
        ? `<div class="rc-modal-editor-label" style="position:absolute;top:-22px;left:0;font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#9d92ff;white-space:nowrap">▣ Modal · hidden until opened by Logic</div>
           <div class="rc-modal-preview" style="padding:20px;height:100%;display:flex;flex-direction:column;gap:7px;overflow:hidden">
             <strong style="font-size:16px;color:inherit">${escapeHtml(p.title || 'Modal title')}</strong>
             <div style="font-size:12px;opacity:.75;line-height:1.5">${escapeHtml(p.body || '')}</div>
             <div style="margin-top:auto"><span style="display:inline-flex;padding:6px 12px;border-radius:7px;background:rgba(124,108,255,.18);color:#b9b0ff;font-size:11px;font-weight:600">${escapeHtml(p.buttonText || 'Close')}</span></div>
           </div>`
        : '';
    case 'tabs': {
      const tabs = Array.isArray(p.tabs) ? p.tabs : [];
      const active = Math.min(Math.max(0, Number(p.active) || 0), Math.max(0, tabs.length - 1));
      return `<div class="rc-tabs-inner" data-rc-tabs style="height:100%;display:flex;flex-direction:column;min-height:0">
        <div class="rc-tabs-nav" role="tablist">${tabs.map((t, i) => `<button type="button" class="${i === active ? 'active' : ''}" data-rc-tab="${i}" style="pointer-events:${mode === 'editor' ? 'none' : 'auto'}">${escapeHtml(t.label || `Tab ${i + 1}`)}</button>`).join('')}</div>
        ${tabs.map((t, i) => `<div class="rc-tab-panel" data-rc-tab-panel="${i}" ${i !== active ? 'hidden' : ''} style="flex:1;overflow:auto">${escapeHtml(t.content || '')}</div>`).join('')}
      </div>`;
    }
    case 'accordion': {
      const items = Array.isArray(p.items) ? p.items : [];
      return `<div class="rc-accordion" style="pointer-events:${mode === 'editor' ? 'none' : 'auto'}">${items.map((it, i) => `<details ${i === 0 && p.openFirst !== false ? 'open' : ''}><summary>${escapeHtml(it.title || 'Section')}</summary><div class="rc-acc-body">${escapeHtml(it.content || '')}</div></details>`).join('')}</div>`;
    }
    case 'gallery': {
      const imgs = (p.images || []).map((src, i) => {
        const resolved = p.assetIds?.[i] ? opts.resolveAsset?.(p.assetIds[i]) : src;
        return resolved ? `<img src="${escapeAttr(resolved)}" alt="" style="pointer-events:none">` : `<div class="rc-image-ph" style="border-radius:7px">${svgIcon('image')}</div>`;
      });
      if (!imgs.length) {
        for (let i = 0; i < 4; i++) imgs.push(`<div class="rc-image-ph" style="border-radius:7px;${editor ? '' : 'opacity:.35'}">${svgIcon('image')}</div>`);
      }
      return `<div class="rc-gallery" style="grid-template-columns:repeat(${Number(p.columns) || 2},1fr);gap:${Number(p.gap) || 8}px">${imgs.join('')}</div>`;
    }
    case 'carousel': {
      const list = (p.images || []).map((src, i) => (p.assetIds?.[i] ? opts.resolveAsset?.(p.assetIds[i]) : src)).filter(Boolean);
      const slides = list.length ? list : [''];
      return `<div class="rc-carousel" data-rc-carousel data-autoplay="${p.autoplay ? '1' : '0'}" data-interval="${Number(p.interval) || 4}" style="pointer-events:${mode === 'editor' ? 'none' : 'auto'}">
        <div class="rc-carousel-track" data-rc-track>${slides.map((src) => `<div class="rc-carousel-slide">${src ? `<img src="${escapeAttr(src)}" alt="">` : `<div class="rc-image-ph" style="border-radius:0">${svgIcon('image')}</div>`}</div>`).join('')}</div>
        <button type="button" class="rc-carousel-btn prev" data-rc-car-prev aria-label="Previous">‹</button>
        <button type="button" class="rc-carousel-btn next" data-rc-car-next aria-label="Next">›</button>
        ${p.showDots !== false ? `<div class="rc-carousel-dots">${slides.map((_, i) => `<span class="rc-carousel-dot ${i === 0 ? 'active' : ''}" data-rc-dot="${i}"></span>`).join('')}</div>` : ''}
      </div>`;
    }
    case 'progress': {
      const value = Math.max(0, Math.min(100, Number(p.value) || 0));
      return `<div style="width:100%;display:flex;flex-direction:column;gap:5px;justify-content:center;height:100%">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:inherit;color:inherit"><span>${escapeHtml(p.label || '')}</span>${p.showValue !== false ? `<span data-rc-progress-value>${value}%</span>` : ''}</div>
        <div class="rc-progress-bar"><div class="rc-progress-fill" data-rc-progress style="width:${value}%;background:currentColor"></div></div>
      </div>`;
    }
    case 'slider': {
      const min = Number(p.min ?? 0), max = Number(p.max ?? 100), value = Number(p.value ?? 50);
      return `<div style="display:flex;align-items:center;gap:8px;height:100%;width:100%">
        <input class="rc-slider${cls}" type="range" min="${min}" max="${max}" value="${value}" name="${escapeAttr(p.name || el.id)}" style="flex:1;pointer-events:${mode === 'editor' ? 'none' : 'auto'}">
        <span data-rc-slider-value style="font-size:11px;min-width:26px;text-align:right">${value}</span>
      </div>`;
    }
    case 'table': {
      const rows = Array.isArray(p.rows) ? p.rows : [];
      if (!rows.length) return `<div class="rc-table-empty" style="padding:10px;font-size:11px;opacity:.6">No table data</div>`;
      const head = p.header !== false ? rows[0] : null;
      const body = p.header !== false ? rows.slice(1) : rows;
      return `<div style="width:100%;height:100%;overflow:auto;border-radius:inherit"><table class="rc-table">${head ? `<thead><tr>${head.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    case 'alert': {
      const toneIcon = { info: 'info', success: 'check-circle', warning: 'alert-triangle', danger: 'alert-circle' }[p.tone] || 'info';
      return `<div class="rc-alert-el" style="width:100%;height:100%;align-items:center">${p.icon !== false ? `<span style="flex:none;display:grid;place-items:center">${svgIcon(toneIcon)}</span>` : ''}<span>${escapeHtml(p.text || '')}</span></div>`;
    }
    case 'tooltip':
      return `<div class="rc-tooltip" style="width:100%;height:100%">${p.icon !== false ? svgIcon('help') : ''}<span>${escapeHtml(p.text || 'Hover me')}</span><span class="rc-tip-body">${escapeHtml(p.tip || '')}</span></div>`;
    case 'badge':
      return `<div style="width:100%;height:100%;display:grid;place-items:center;padding:0 8px"><span>${escapeHtml(p.text || 'New')}</span></div>`;
    case 'spinner':
      return `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px"><div class="rc-spinner"></div>${p.label ? `<span style="font-size:10px;opacity:.7">${escapeHtml(p.label)}</span>` : ''}</div>`;
    case 'text-el':
      return '';
    default:
      return '';
  }
}

/* ---------------- Element wrapper ---------------- */
export function renderElement(el, opts = {}) {
  const mode = opts.mode || 'editor';
  const device = opts.device || 'desktop';
  const visual = resolveVisual(el, device);
  if (!visual.visible) return '';
  const p = el.props || {};
  const styles = [];
  styles.push('position:absolute');
  styles.push(`left:${round2(visual.x)}px`);
  styles.push(`top:${round2(visual.y)}px`);
  styles.push(`width:${round2(visual.w)}px`);
  styles.push(`height:${round2(visual.h)}px`);
  if (visual.rotation) styles.push(`transform:rotate(${round2(visual.rotation)}deg)`);
  styles.push(`z-index:${Number(el.z) || 1}`);
  const css = styleToCss(visual.style);
  if (css) styles.push(css);

  const classes = ['rc-el', `rc-t-${el.type}`, `rcx-${el.id}`, mode === 'editor' ? 'rc-editor' : '', el.classes || '']
    .filter(Boolean).join(' ');
  const custom = parseCustomAttrs(el.attrs);
  if (el.a11yLabel) custom['aria-label'] = el.a11yLabel;

  if (el.type === 'modal' && mode !== 'editor') {
    // Hidden marker; runtime builds the actual dialog on demand.
    return `<div id="${escapeAttr(el.id)}" data-rc-id="${escapeAttr(el.id)}" data-rc-modal="${escapeAttr(el.id)}" data-rc-type="modal" data-title="${escapeAttr(p.title || '')}" data-body="${escapeAttr(p.body || '')}" data-button="${escapeAttr(p.buttonText || 'Close')}" style="display:none" aria-hidden="true"></div>`;
  }

  const tag = el.type === 'form' ? 'form' : (el.type === 'button' || el.type === 'submit') ? 'button' : 'div';
  const tagAttrs = [];
  if (tag === 'form') {
    tagAttrs.push(`novalidate`);
    if (mode === 'editor') tagAttrs.push(`onsubmit="return false"`);
  }
  if (tag === 'button') {
    tagAttrs.push(`type="button"`);
    tagAttrs.push(`data-rc-btn-root`);
  }

  return `<${tag} id="${escapeAttr(el.id)}" data-rc-id="${escapeAttr(el.id)}" data-rc-type="${escapeAttr(el.type)}" data-rc-name="${escapeAttr(el.name || '')}" class="${classes}" ${attrsToString(custom)} ${tagAttrs.join(' ')} style="${escapeAttr(styles.join(';'))}">${renderInner(el, opts)}</${tag}>`;
}

function round2(n) { return Math.round(n * 100) / 100; }

/* ---------------- Drawings ---------------- */
export function renderDrawing(drawing, opts = {}) {
  const mode = opts.mode || 'editor';
  const device = opts.device || 'desktop';
  const visual = resolveDrawing(drawing, device);
  if (!visual.visible) return '';
  const id = drawing.id;
  const stroke = drawing.stroke || '#6c5cff';
  const fill = drawing.fill && drawing.fill !== 'none' ? drawing.fill : 'none';
  const sw = Number(drawing.strokeWidth) || 2;
  const dash = drawing.dash === 'dashed' ? '8 5' : drawing.dash === 'dotted' ? '1.5 5' : '';
  const pts = drawing.points || [];
  const toPts = (points) => points.map((pt) => `${round2(pt[0] * 100)},${round2(pt[1] * 100)}`).join(' ');
  let shape = '';
  const common = `fill="${escapeAttr(fill)}" stroke="${escapeAttr(stroke)}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''} vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"`;
  switch (drawing.type) {
    case 'rect':
      shape = `<rect x="1" y="1" width="98" height="98" ${common}/>`;
      break;
    case 'roundrect':
      shape = `<rect x="1" y="1" width="98" height="98" rx="${Math.max(1, Math.min(40, Number(drawing.radius) || 8))}" ${common}/>`;
      break;
    case 'ellipse':
      shape = `<ellipse cx="50" cy="50" rx="49" ry="49" ${common}/>`;
      break;
    case 'circle':
      shape = `<circle cx="50" cy="50" r="48" ${common}/>`;
      break;
    case 'line':
      shape = `<line x1="${pts[0] ? pts[0][0] * 100 : 0}" y1="${pts[0] ? pts[0][1] * 100 : 50}" x2="${pts[1] ? pts[1][0] * 100 : 100}" y2="${pts[1] ? pts[1][1] * 100 : 50}" ${common}/>`;
      break;
    case 'arrow':
      shape = `<line x1="${pts[0] ? pts[0][0] * 100 : 0}" y1="${pts[0] ? pts[0][1] * 100 : 50}" x2="${pts[1] ? pts[1][0] * 100 : 100}" y2="${pts[1] ? pts[1][1] * 100 : 50}" ${common} marker-end="url(#arrow-${escapeAttr(id)})"/>`;
      break;
    case 'polygon': {
      const n = Math.max(3, Math.min(12, Number(drawing.sides) || 5));
      const points = [];
      for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        points.push(`${round2(50 + Math.cos(angle) * 49)},${round2(50 + Math.sin(angle) * 49)}`);
      }
      shape = `<polygon points="${points.join(' ')}" ${common}/>`;
      break;
    }
    case 'path':
      shape = pts.length > 1
        ? `<polyline points="${toPts(pts)}" ${common}/>`
        : `<circle cx="50" cy="50" r="1" fill="${escapeAttr(stroke)}"/>`;
      break;
    case 'text':
      shape = `<text x="50" y="52" text-anchor="middle" dominant-baseline="middle" fill="${escapeAttr(stroke)}" font-size="20" font-family="Segoe UI, sans-serif" font-weight="600">${escapeHtml(drawing.text || 'Text')}</text>`;
      break;
    default:
      shape = '';
  }
  const styles = `position:absolute;left:${round2(visual.x)}px;top:${round2(visual.y)}px;width:${round2(visual.w)}px;height:${round2(visual.h)}px;z-index:${Number(drawing.z) || 1};opacity:${drawing.opacity ?? 1};${visual.rotation ? `transform:rotate(${visual.rotation}deg);` : ''}pointer-events:auto`;
  const marker = drawing.type === 'arrow'
    ? `<defs><marker id="arrow-${escapeAttr(id)}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${escapeAttr(stroke)}"/></marker></defs>`
    : '';
  return `<div id="${escapeAttr(id)}" data-rc-id="${escapeAttr(id)}" data-rc-type="drawing" class="rc-drawing rc-drawing-${escapeAttr(drawing.type)} rcx-${escapeAttr(id)} ${mode === 'editor' ? 'rc-editor' : ''}" style="${escapeAttr(styles)}">
    <svg class="rc-draw-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${marker}${shape}</svg>
  </div>`;
}

/* ---------------- Page content ---------------- */
export function renderPageContent(page, opts = {}) {
  const items = [];
  for (const el of page.elements) items.push({ z: el.z, html: renderElement(el, opts) });
  for (const d of page.drawings || []) items.push({ z: d.z, html: renderDrawing(d, opts) });
  return items.sort((a, b) => a.z - b.z).map((i) => i.html).filter(Boolean).join('\n');
}

export function renderPageSettings(page, opts = {}) {
  const styles = [];
  if (page.background) styles.push(`background:${page.background}`);
  styles.push('position:relative');
  styles.push('overflow:hidden');
  if (opts.exportMode) {
    styles.push('margin:0 auto');
    styles.push('width:100%');
    styles.push(`max-width:${page.width}px`);
    styles.push(`min-height:${page.height}px`);
  } else {
    styles.push(`width:${page.width}px`);
    styles.push(`min-height:${page.height}px`);
  }
  return styles.join(';');
}

export { resolveSrc, pageHref, ELEMENT_LABELS };
