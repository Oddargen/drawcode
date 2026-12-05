/* Website and editor settings dialog. */
import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { openModal, toast, confirmDialog } from './dialog.js';
import { clearResponsive } from '../core/model.js';

export function openSettingsDialog(store) {
  const project = store.project;
  const body = document.createElement('div');
  const theme = store.settingsTheme || 'dark';
  body.innerHTML = `
    <div class="export-section-title">Website</div>
    <div class="dialog-grid">
      <div class="field full"><label>Website name</label><input class="input" data-setting="name" value="${escapeHtml(project.name)}" spellcheck="false"></div>
      <div class="field full"><label>Browser tab title</label><input class="input" data-setting="siteTitle" value="${escapeHtml(project.settings.siteTitle || project.name)}" spellcheck="false"><span class="prop-help">Shown in the tab of the exported website.</span></div>
      <div class="field full"><label>Meta description</label><textarea class="textarea" rows="2" data-setting="description" spellcheck="false">${escapeHtml(project.settings.description || '')}</textarea></div>
    </div>

    <div class="export-section-title">Canvas</div>
    <div class="dialog-grid">
      <div class="field"><label>Grid size (px)</label><input class="input" type="number" min="4" max="100" step="2" data-setting-number="gridSize" value="${project.settings.gridSize || 20}"></div>
      <div class="field"><label>Snapping</label><select class="select" data-setting-bool="snap">
        <option value="true" ${project.settings.snap !== false ? 'selected' : ''}>Snap to grid and guides</option>
        <option value="false" ${project.settings.snap === false ? 'selected' : ''}>Free positioning</option>
      </select></div>
      <div class="field"><label>Show grid</label><select class="select" data-setting-bool="grid">
        <option value="true" ${project.settings.grid !== false ? 'selected' : ''}>Show grid</option>
        <option value="false" ${project.settings.grid === false ? 'selected' : ''}>Hide grid</option>
      </select></div>
      <div class="field"><label>Autosave</label><select class="select" data-setting-bool="autosave">
        <option value="true" ${project.settings.autosave !== false ? 'selected' : ''}>Save automatically</option>
        <option value="false" ${project.settings.autosave === false ? 'selected' : ''}>Only when I press Save</option>
      </select></div>
    </div>

    <div class="export-section-title">Editor appearance</div>
    <div class="radio-cards">
      <label class="radio-card ${theme === 'dark' ? 'selected' : ''}"><input type="radio" name="editor-theme" value="dark" ${theme === 'dark' ? 'checked' : ''}><div class="rc-icon">${icon('moon')}</div><div class="rc-body"><strong>Dark editor</strong><span>Comfortable for long design sessions. Websites are still designed with their own colours.</span></div></label>
      <label class="radio-card ${theme === 'light' ? 'selected' : ''}"><input type="radio" name="editor-theme" value="light" ${theme === 'light' ? 'checked' : ''}><div class="rc-icon">${icon('sun')}</div><div class="rc-body"><strong>Light editor</strong><span>A brighter workspace for well-lit rooms.</span></div></label>
    </div>

    <div class="export-section-title">Learning</div>
    <label class="prop-inline" style="cursor:pointer"><span>Show beginner hints and tooltips</span><input type="checkbox" data-setting-bool="learningMode" ${project.settings.learningMode ? 'checked' : ''} style="accent-color:var(--accent)"></label>

    <details style="margin-top:14px"><summary style="cursor:pointer;font-size:11.5px;font-weight:700;color:var(--text-dim)">Advanced</summary>
      <div class="field" style="margin-top:9px"><label>Global CSS</label><textarea class="textarea" rows="4" data-setting="globalCss" spellcheck="false" style="font-family:var(--font-mono);font-size:11px">${escapeHtml(project.settings.globalCss || '')}</textarea><span class="prop-help">Optional CSS appended to every exported page.</span></div>
      <div class="dialog-note warn">${icon('alert-triangle')}<div>Clearing responsive overrides cannot be undone. Use the undo button after closing settings if you change your mind.</div></div>
      <button class="btn small block danger" data-clear-overrides style="margin-top:8px">${icon('rotate-ccw')}<span>Clear all responsive overrides</span></button>
    </details>`;

  const apply = (el, commit = true) => {
    const key = el.dataset.setting;
    if (key === 'name') {
      store.mutate((p) => {
        p.name = el.value || 'Untitled Website';
        if (!p.settings.siteTitle || p.settings.siteTitle === '') p.settings.siteTitle = p.name;
        p.settings.siteTitle = p.settings.siteTitle || p.name;
      }, { label: 'Website settings' });
      document.getElementById('projectName').value = store.project.name;
      document.title = `${store.project.name} — DrawCode`;
    } else if (key) {
      store.mutate((p) => { p.settings[key] = el.value; }, { label: 'Website settings' });
    } else if (el.dataset.settingNumber) {
      const key2 = el.dataset.settingNumber;
      store.mutate((p) => { p.settings[key2] = Number(el.value) || 20; }, { label: 'Canvas settings' });
      store.setGrid({ size: Number(el.value) || 20 });
    } else if (el.dataset.settingBool) {
      const key2 = el.dataset.settingBool;
      const value = el.tagName === 'SELECT' ? el.value === 'true' : el.checked;
      store.mutate((p) => { p.settings[key2] = value; }, { label: 'Settings' });
      if (key2 === 'grid') store.setGrid({ visible: value });
      if (key2 === 'snap') store.setGrid({ snap: value });
    }
  };

  body.addEventListener('change', (e) => {
    const el = e.target;
    if (el.matches('[data-setting], [data-setting-number], [data-setting-bool]')) apply(el);
    if (el.matches('input[name="editor-theme"]')) {
      store.setTheme(el.value);
      body.querySelectorAll('.radio-card').forEach((c) => c.classList.remove('selected'));
      el.closest('.radio-card').classList.add('selected');
    }
  });
  body.addEventListener('input', (e) => {
    if (e.target.matches('[data-setting-number]')) apply(e.target);
  });
  body.addEventListener('keydown', (e) => e.stopPropagation());

  body.querySelector('[data-clear-overrides]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Clear responsive overrides?', message: 'Every tablet and phone position, size and style override will be removed. Elements return to their desktop layout on smaller screens.', confirmLabel: 'Clear overrides', danger: true, icon: 'rotate-ccw' });
    if (!ok) return;
    store.mutate((project2) => {
      for (const page of project2.pages) {
        for (const el of page.elements) clearResponsive(el, 'tablet'), clearResponsive(el, 'mobile');
        for (const d of page.drawings || []) clearResponsive(d, 'tablet'), clearResponsive(d, 'mobile');
      }
    }, { label: 'Clear responsive overrides' });
    toast('Responsive overrides cleared.', { tone: 'success' });
  });

  openModal({
    title: 'Settings',
    subtitle: 'Website details, canvas behaviour and editor appearance.',
    icon: 'settings',
    size: 'md',
    body,
    buttons: [{ label: 'Done', variant: 'primary', onClick: () => {} }],
  });
}
