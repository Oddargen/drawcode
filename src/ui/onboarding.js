/* First-run guided tour. */
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';

const STEPS = [
  {
    title: 'Welcome to DrawCode',
    text: 'This is a complete website builder that runs on your computer. Design visually, add behaviour with blocks, then export a real website that works offline.',
    target: null,
    placement: 'center',
  },
  {
    title: 'Add anything',
    text: 'The Elements panel contains text, headings, images, buttons, forms, galleries, drawings and more. Click an element to add it, or drag it exactly where you want it on the page.',
    target: '#leftPanel',
    placement: 'right',
  },
  {
    title: 'Design on the canvas',
    text: 'Select an element to move, resize or rotate it. Drag on empty space to marquee-select. Hold Space to pan and Ctrl + wheel to zoom. The device buttons let you design phone and tablet layouts.',
    target: '#canvasScroll',
    placement: 'center',
  },
  {
    title: 'Change every detail',
    text: 'The right panel edits the selected element: position, size, text, colours, fonts, borders, shadows and responsive overrides. Select nothing to edit the page itself.',
    target: '#rightbar',
    placement: 'left',
  },
  {
    title: 'Make it interactive',
    text: 'Open Logic to build scripts with Blocks. Start with an Events block, like “when clicked”, then snap Actions underneath. It is real code generation without typing code.',
    target: '#btnLogic',
    placement: 'bottom',
  },
  {
    title: 'Test and export',
    text: 'Press Run to test the actual exported website. When it feels right, press Export for a single HTML file or a ZIP website folder — no server or account needed.',
    target: '#btnRun',
    placement: 'bottom',
  },
];

export function startTour(store) {
  const root = document.getElementById('tourRoot');
  if (!root) return;
  root.innerHTML = '';
  let index = 0;
  const backdrop = document.createElement('div');
  backdrop.className = 'tour-backdrop';
  const spotlight = document.createElement('div');
  spotlight.className = 'tour-spotlight';
  const card = document.createElement('div');
  card.className = 'tour-card';
  root.append(backdrop, spotlight, card);

  const cleanup = () => {
    root.innerHTML = '';
    window.removeEventListener('resize', position);
  };

  const finish = () => {
    store.mutate((project) => { project.settings.showOnboarding = false; }, { history: false, emit: false, label: 'Tour' });
    cleanup();
  };

  const position = () => {
    const step = STEPS[index];
    const targetEl = step.target ? document.querySelector(step.target) : null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!targetEl || step.placement === 'center') {
      spotlight.style.display = 'none';
      const w = 340;
      card.style.left = `${Math.max(20, (vw - w) / 2)}px`;
      card.style.top = `${Math.max(20, (vh - 240) / 2)}px`;
      return;
    }
    const r = targetEl.getBoundingClientRect();
    const pad = 6;
    spotlight.style.display = '';
    spotlight.style.left = `${Math.max(4, r.left - pad)}px`;
    spotlight.style.top = `${Math.max(4, r.top - pad)}px`;
    spotlight.style.width = `${Math.min(vw - 8, r.width + pad * 2)}px`;
    spotlight.style.height = `${Math.min(vh - 8, r.height + pad * 2)}px`;
    const cardW = 320;
    const gap = 16;
    let left = r.right + gap;
    let top = Math.min(Math.max(14, r.top), vh - 250);
    if (step.placement === 'left') left = r.left - cardW - gap;
    if (step.placement === 'bottom') { left = Math.min(Math.max(14, r.left - cardW / 2 + r.width / 2), vw - cardW - 14); top = r.bottom + gap; }
    if (left < 14 || left + cardW > vw - 14) {
      left = Math.min(Math.max(14, (vw - cardW) / 2), vw - cardW - 14);
      top = r.bottom + gap < vh - 240 ? r.bottom + gap : Math.max(14, r.top - 260);
    }
    if (top + 230 > vh - 14) top = Math.max(14, vh - 244);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };

  const render = () => {
    const step = STEPS[index];
    card.innerHTML = `
      <div class="tour-step">Step ${index + 1} of ${STEPS.length}</div>
      <h3>${escapeHtml(step.title)}</h3>
      <p>${escapeHtml(step.text)}</p>
      <div class="tour-actions">
        <div class="tour-dots">${STEPS.map((_, i) => `<i class="${i === index ? 'active' : ''}"></i>`).join('')}</div>
        <div class="flex" style="gap:6px">
          ${index > 0 ? `<button class="btn small ghost" data-back>Back</button>` : `<button class="btn small ghost" data-skip>Skip</button>`}
          <button class="btn small primary" data-next>${index === STEPS.length - 1 ? 'Start building' : 'Next'}</button>
        </div>
      </div>`;
    card.querySelector('[data-next]').addEventListener('click', () => {
      if (index >= STEPS.length - 1) { finish(); return; }
      index++;
      render();
    });
    card.querySelector('[data-back]')?.addEventListener('click', () => { index = Math.max(0, index - 1); render(); });
    card.querySelector('[data-skip]')?.addEventListener('click', finish);
    position();
  };

  window.addEventListener('resize', position);
  render();
}
