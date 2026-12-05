/* Modal dialogs and toasts. */
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';

const openStack = [];

export function toast(message, opts = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const tone = opts.tone || 'info';
  const iconName = tone === 'success' ? 'check-circle' : tone === 'error' ? 'alert-circle' : tone === 'warn' || tone === 'warning' ? 'alert-triangle' : 'info';
  const el = document.createElement('div');
  el.className = `toast ${tone === 'warning' ? 'warn' : tone}`;
  el.innerHTML = `${icon(iconName)}<div class="toast-body">${opts.title ? `<strong>${escapeHtml(opts.title)}</strong>` : ''}<span>${escapeHtml(message)}</span></div>`;
  host.appendChild(el);
  const remove = () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 200);
  };
  setTimeout(remove, opts.duration || 3400);
  el.addEventListener('click', remove);
  return el;
}

export function openModal(options = {}) {
  const root = document.getElementById('overlayRoot') || document.body;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const size = options.size ? ` ${options.size}` : '';
  backdrop.innerHTML = `<div class="modal${size}" role="dialog" aria-modal="true" aria-label="${escapeHtml(options.title || 'Dialog')}">
    <div class="modal-head">
      ${options.icon ? `<div class="modal-head-icon">${icon(options.icon)}</div>` : ''}
      <div class="modal-head-text"><h2>${escapeHtml(options.title || '')}</h2>${options.subtitle ? `<p>${escapeHtml(options.subtitle)}</p>` : ''}</div>
      <button class="modal-close" data-modal-close aria-label="Close">${icon('x')}</button>
    </div>
    <div class="modal-body${options.noPad ? ' no-pad' : ''}"></div>
    ${options.footer === false ? '' : '<div class="modal-foot"></div>'}
  </div>`;
  const modal = backdrop.querySelector('.modal');
  const body = backdrop.querySelector('.modal-body');
  if (options.body instanceof Node) body.appendChild(options.body);
  else body.innerHTML = options.body || '';

  const close = (result) => {
    if (!backdrop.isConnected) return;
    backdrop.remove();
    const idx = openStack.indexOf(entry);
    if (idx >= 0) openStack.splice(idx, 1);
    options.onClose?.(result);
    document.removeEventListener('keydown', onKey);
  };
  root.appendChild(backdrop);
  const entry = { backdrop, modal, close };
  openStack.push(entry);
  const onKey = (e) => {
    if (e.key === 'Escape' && openStack[openStack.length - 1] === entry) {
      e.stopPropagation();
      close(null);
    }
  };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) close(null);
  });
  backdrop.querySelector('[data-modal-close]')?.addEventListener('click', () => close(null));

  const foot = backdrop.querySelector('.modal-foot');
  if (foot) {
    if (options.footerLeft) {
      const left = document.createElement('div');
      left.className = 'left';
      if (options.footerLeft instanceof Node) left.appendChild(options.footerLeft);
      else left.innerHTML = options.footerLeft;
      foot.appendChild(left);
    }
    for (const item of options.buttons || []) {
      if (item.spacer) { foot.appendChild(document.createElement('span')).className = 'spacer'; continue; }
      if (item.type === 'html') {
        const wrap = document.createElement('div');
        wrap.innerHTML = item.html;
        foot.appendChild(wrap);
        continue;
      }
      const btn = document.createElement('button');
      btn.className = `btn ${item.variant || ''}`.trim();
      btn.innerHTML = item.icon ? `${icon(item.icon)}<span>${escapeHtml(item.label || '')}</span>` : escapeHtml(item.label || '');
      if (item.disabled) btn.disabled = true;
      btn.addEventListener('click', async () => {
        if (item.close === false) {
          await item.onClick?.(close, backdrop, modal);
        } else {
          const keep = await item.onClick?.(close, backdrop, modal);
          if (keep !== false) close(item.value ?? null);
        }
      });
      foot.appendChild(btn);
    }
  }

  options.onMount?.(modal, close, body);
  setTimeout(() => {
    const auto = modal.querySelector('[autofocus]') || modal.querySelector('.modal-body input, .modal-body textarea, .modal-body select');
    auto?.focus();
  }, 50);
  return { close, modal, backdrop };
}

export function closeTopModal() {
  const entry = openStack[openStack.length - 1];
  if (entry) entry.close(null);
  return !!entry;
}

export function confirmDialog(options = {}) {
  return new Promise((resolve) => {
    let resolved = false;
    openModal({
      title: options.title || 'Are you sure?',
      subtitle: options.subtitle || '',
      icon: options.icon || 'alert-triangle',
      body: `<p style="font-size:12.5px;line-height:1.6;color:var(--text-dim)">${options.message || ''}</p>${options.note ? `<div class="dialog-note ${options.noteTone || ''}">${icon('info')}<div>${options.note}</div></div>` : ''}`,
      buttons: [
        { label: options.cancelLabel || 'Cancel', onClick: () => { resolved = true; resolve(false); } },
        { label: options.confirmLabel || 'Confirm', variant: options.danger ? 'danger' : 'primary', onClick: () => { resolved = true; resolve(true); } },
      ],
      onClose: () => { if (!resolved) resolve(false); },
    });
  });
}

export function promptDialog(options = {}) {
  return new Promise((resolve) => {
    let resolved = false;
    const body = document.createElement('div');
    body.innerHTML = `<div class="field"><label>${escapeHtml(options.label || 'Value')}</label>${options.multiline
      ? `<textarea class="textarea" rows="4" autofocus>${escapeHtml(options.value || '')}</textarea>`
      : `<input class="input" autofocus value="${escapeHtml(options.value || '')}" placeholder="${escapeHtml(options.placeholder || '')}">`}</div>
      ${options.help ? `<div class="prop-help" style="margin-top:7px">${escapeHtml(options.help)}</div>` : ''}`;
    const getValue = () => body.querySelector('input, textarea')?.value ?? '';
    const finish = (value) => { resolved = true; resolve(value); };
    const { close } = openModal({
      title: options.title || 'Enter a value',
      icon: options.icon || 'pencil',
      body,
      buttons: [
        { label: 'Cancel', onClick: () => finish(null) },
        { label: options.confirmLabel || 'Save', variant: 'primary', onClick: () => finish(getValue()) },
      ],
      onClose: () => { if (!resolved) resolve(null); },
      onMount: (modal) => {
        modal.querySelector('input, textarea')?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !options.multiline) {
            e.preventDefault();
            finish(getValue());
            close();
          }
        });
      },
    });
  });
}

export function chooseDialog(options = {}) {
  return new Promise((resolve) => {
    let resolved = false;
    const body = document.createElement('div');
    body.className = 'radio-cards';
    if (options.description) {
      const desc = document.createElement('div');
      desc.className = 'dialog-note';
      desc.innerHTML = `${icon('info')}<div>${escapeHtml(options.description)}</div>`;
      body.appendChild(desc);
    }
    options.items.forEach((item, i) => {
      const label = document.createElement('label');
      label.className = `radio-card${i === 0 ? ' selected' : ''}`;
      label.innerHTML = `<input type="radio" name="choice" value="${escapeHtml(item.value)}" ${i === 0 ? 'checked' : ''}>
        ${item.icon ? `<div class="rc-icon">${icon(item.icon)}</div>` : ''}
        <div class="rc-body"><strong>${escapeHtml(item.label)}${item.tag ? ` <span class="tag">${escapeHtml(item.tag)}</span>` : ''}</strong><span>${escapeHtml(item.description || '')}</span></div>`;
      label.querySelector('input').addEventListener('change', () => {
        body.querySelectorAll('.radio-card').forEach((c) => c.classList.remove('selected'));
        label.classList.add('selected');
      });
      body.appendChild(label);
    });
    const finish = (value) => { resolved = true; resolve(value); };
    openModal({
      title: options.title || 'Choose an option',
      icon: options.icon || 'sparkles',
      body,
      buttons: [
        { label: 'Cancel', onClick: () => finish(null) },
        {
          label: options.confirmLabel || 'Continue', variant: 'primary',
          onClick: () => finish(body.querySelector('input:checked')?.value ?? null),
        },
      ],
      onClose: () => { if (!resolved) resolve(null); },
    });
  });
}

export { icon };
