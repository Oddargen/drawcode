/* Live preview of the actual exported website inside a sandboxed frame. */
import { buildPreviewHtml } from '../exporter/site-builder.js';
import { exportSinglePreviewUrl } from '../exporter/export.js';
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { toast } from './dialog.js';

const DEVICES = {
  desktop: { label: 'Desktop', w: 1280, h: 800 },
  tablet: { label: 'Tablet', w: 834, h: 1040 },
  mobile: { label: 'Phone', w: 390, h: 780 },
};

export class Preview {
  constructor(store) {
    this.store = store;
    this.root = document.getElementById('previewRoot');
    this.overlay = null;
    this.iframe = null;
    this.device = 'desktop';
    this.currentPage = { name: 'Home', slug: 'index' };
    this._onMessage = (e) => this.onMessage(e);
    this._blobUrls = [];
  }

  mount() {
    return this;
  }

  async open(opts = {}) {
    if (this.overlay) return;
    this.device = opts.device && this.device !== 'desktop' ? this.device : 'desktop';
    if (this.store.device !== 'desktop') this.device = this.store.device;
    this.root.innerHTML = '';
    this.overlay = document.createElement('div');
    this.overlay.className = 'preview-overlay';
    this.overlay.innerHTML = `
      <div class="preview-topbar">
        <div class="preview-title"><span class="live-dot"></span>Preview</div>
        <span class="preview-url" data-url>index.html</span>
        <div class="preview-controls">
          <div class="segmented" data-devices>
            <button data-preview-device="desktop" title="Desktop">${icon('desktop')}</button>
            <button data-preview-device="tablet" title="Tablet">${icon('tablet')}</button>
            <button data-preview-device="mobile" title="Phone">${icon('mobile')}</button>
          </div>
          <span class="vdivider"></span>
          <button class="btn" data-restart title="Restart preview">${icon('refresh')}<span>Restart</span></button>
          <button class="btn" data-newtab title="Open in a new browser tab">${icon('external-link')}<span>Open tab</span></button>
          <button class="btn primary" data-close>${icon('x')}<span>Close preview</span></button>
        </div>
      </div>
      <div class="preview-stage">
        <div class="preview-frame-wrap" data-frame-wrap>
          <iframe class="preview-frame" data-preview-frame title="Website preview" sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"></iframe>
          <div class="preview-size-tag" data-size-tag></div>
        </div>
      </div>
      <div class="preview-statusbar">
        <span><i class="dot"></i> Running exported website</span>
        <span data-preview-page>Home</span>
        <span data-preview-msg>Click, type and use Logic scripts exactly like a real visitor.</span>
      </div>`;
    this.root.appendChild(this.overlay);
    this.iframe = this.overlay.querySelector('[data-preview-frame]');
    this.bind();
    this.applyDevice();
    window.addEventListener('message', this._onMessage);
    await this.reload();
  }

  bind() {
    this.overlay.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.overlay.querySelector('[data-restart]').addEventListener('click', () => this.reload(true));
    this.overlay.querySelector('[data-newtab]').addEventListener('click', () => this.openTab());
    this.overlay.querySelectorAll('[data-preview-device]').forEach((btn) => btn.addEventListener('click', () => {
      this.device = btn.dataset.previewDevice;
      this.applyDevice();
    }));
    this.overlay.querySelector('[data-devices]').addEventListener('click', () => this.applyDevice());
  }

  applyDevice() {
    const d = DEVICES[this.device] || DEVICES.desktop;
    const wrap = this.overlay.querySelector('[data-frame-wrap]');
    const stage = this.overlay.querySelector('.preview-stage');
    const availW = Math.max(280, stage.clientWidth - 52);
    const availH = Math.max(320, stage.clientHeight - 52);
    const scale = Math.min(1, availW / d.w, availH / d.h);
    wrap.style.width = `${Math.round(d.w * scale)}px`;
    wrap.style.height = `${Math.round(d.h * scale)}px`;
    wrap.classList.toggle('mobile', this.device === 'mobile');
    wrap.classList.toggle('desktop', this.device === 'desktop');
    this.iframe.style.width = `${d.w}px`;
    this.iframe.style.height = `${d.h}px`;
    this.iframe.style.transform = `scale(${scale})`;
    this.iframe.style.transformOrigin = '0 0';
    this.iframe.style.position = 'absolute';
    this.iframe.style.left = '0';
    this.iframe.style.top = '0';
    this.iframe.style.borderRadius = this.device === 'mobile' ? '24px' : '8px';
    this.overlay.querySelector('[data-size-tag]').textContent = `${d.w} × ${d.h} · ${Math.round(scale * 100)}%`;
    this.overlay.querySelectorAll('[data-preview-device]').forEach((b) => b.classList.toggle('active', b.dataset.previewDevice === this.device));
  }

  async reload(isRestart = false) {
    if (!this.iframe) return;
    const status = this.overlay.querySelector('[data-preview-msg]');
    try {
      if (status) status.textContent = 'Building preview…';
      const html = await buildPreviewHtml(this.store.project, this.store, { currentPageId: this.store.currentPageId });
      this.iframe.srcdoc = html;
      this.overlay.querySelector('[data-url]').textContent = `preview://${(this.store.project.settings?.siteTitle || this.store.project.name || 'website').toLowerCase().replace(/\s+/g, '-')}/index.html`;
      if (status) status.textContent = 'Press Restart after changing content or scripts.';
      if (isRestart) toast('Preview restarted.', { tone: 'info', duration: 1600 });
    } catch (err) {
      console.error(err);
      if (status) { status.textContent = 'Preview failed: ' + err.message; status.classList.add('err'); }
      toast('Could not build the preview: ' + err.message, { tone: 'error' });
    }
  }

  async openTab() {
    try {
      const url = await exportSinglePreviewUrl(this.store.project, this.store);
      this._blobUrls.push(url);
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      toast('Could not open a new tab: ' + err.message, { tone: 'error' });
    }
  }

  onMessage(e) {
    if (!this.overlay || !this.iframe) return;
    if (!e.data || e.data.source !== 'drawcode-preview') return;
    if (e.source !== this.iframe.contentWindow) return;
    const status = this.overlay.querySelector('[data-preview-msg]');
    if (e.data.type === 'error') {
      if (status) {
        status.textContent = 'Script error: ' + e.data.message;
        status.classList.add('err');
      }
    } else if (e.data.type === 'page') {
      const page = this.store.project.pages.find((p) => p.id === e.data.pageId);
      if (page) {
        this.currentPage = page;
        const label = this.overlay.querySelector('[data-preview-page]');
        if (label) label.textContent = page.name;
      }
    } else if (e.data.type === 'ready') {
      if (status) {
        status.classList.remove('err');
        status.textContent = 'Click, type and use Logic scripts exactly like a real visitor.';
      }
    }
  }

  close() {
    if (!this.overlay) return;
    window.removeEventListener('message', this._onMessage);
    for (const url of this._blobUrls) { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }
    this._blobUrls = [];
    this.overlay.remove();
    this.overlay = null;
    this.iframe = null;
    this.root.innerHTML = '';
  }
}
