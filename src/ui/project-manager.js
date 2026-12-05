/* Project persistence: autosave, save state, open/new/import/backup and manager. */
import {
  saveProjectRecord, loadProjectRecord, listProjectRecords, deleteProjectRecord,
  duplicateProjectRecord, renameProjectRecord, projectFromPortableJson, estimateStorage,
} from '../storage/project-storage.js';
import { loadProjectAssets } from '../storage/assets.js';
import { createProject } from '../core/model.js';
import { debounce, formatBytes, formatDate, escapeHtml, readFileAsText } from '../core/util.js';
import { icon } from './icons.js';
import { openModal, toast, confirmDialog, promptDialog } from './dialog.js';
import { exportProjectFile } from '../exporter/export.js';

export class ProjectManager {
  constructor(store, opts = {}) {
    this.store = store;
    this.onLoaded = opts.onLoaded || (() => {});
    this.saving = false;
    this.pendingSave = false;
    this.lastError = null;
    this.autosave = debounce(() => this.flushSave(), 900);
  }

  init() {
    this.store.on('change', () => {
      if (this.store.settingsTheme) {
        const nameInput = document.getElementById('projectName');
        if (nameInput && document.activeElement !== nameInput && nameInput.value !== this.store.project.name) {
          nameInput.value = this.store.project.name;
        }
      }
      this.autosave();
    });
    this.store.on('save', ({ state }) => this.renderSaveState(state));
    this.renderSaveState(this.store.saveState);
    document.getElementById('btnSave')?.addEventListener('click', async () => {
      await this.saveNow(true);
    });
    const nameInput = document.getElementById('projectName');
    if (nameInput) {
      nameInput.value = this.store.project.name;
      nameInput.addEventListener('change', () => {
        const name = nameInput.value.trim() || 'Untitled Website';
        nameInput.value = name;
        if (name === this.store.project.name) return;
        this.store.mutate((project) => {
          project.name = name;
          if (!project.settings.siteTitle || project.settings.siteTitle === 'Untitled Website') project.settings.siteTitle = name;
        }, { label: 'Rename project' });
      });
      nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') nameInput.blur();
        if (e.key === 'Escape') { nameInput.value = this.store.project.name; nameInput.blur(); }
        e.stopPropagation();
      });
    }
    document.getElementById('projectMenuBtn')?.addEventListener('click', () => this.openManager());
    window.addEventListener('beforeunload', (e) => {
      if (this.store.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.store.dirty) this.flushSave();
    });
    setInterval(() => { if (this.store.dirty) this.flushSave(); }, 12000);
    return this;
  }

  renderSaveState(state) {
    const el = document.getElementById('saveState');
    const status = document.getElementById('statusSave');
    const labels = { saved: 'Saved', saving: 'Saving…', dirty: 'Unsaved changes', error: 'Save failed' };
    const text = labels[state] || 'Saved';
    if (el) {
      el.textContent = text;
      el.className = `save-state ${state === 'dirty' ? 'dirty' : state === 'saving' ? 'saving' : state === 'error' ? 'error' : ''}`;
      el.title = state === 'saved' && this.store.lastSavedAt ? `Last saved ${formatDate(this.store.lastSavedAt)}` : text;
    }
    if (status) status.textContent = state === 'saved' && this.store.lastSavedAt ? `Saved ${new Date(this.store.lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : text;
  }

  async flushSave() {
    if (this.saving) { this.pendingSave = true; return; }
    if (!this.store.dirty) return;
    this.saving = true;
    this.store.markSaving();
    try {
      await saveProjectRecord(this.store.project);
      this.lastError = null;
      this.store.markSaved();
      this.renderSaveState('saved');
    } catch (err) {
      console.error(err);
      this.lastError = err;
      this.store.saveState = 'error';
      this.renderSaveState('error');
      toast('Could not save to browser storage. Try exporting a project backup.', { tone: 'error' });
    } finally {
      this.saving = false;
      if (this.pendingSave) {
        this.pendingSave = false;
        if (this.store.dirty) setTimeout(() => this.flushSave(), 50);
      }
    }
  }

  async saveNow(showToast = false) {
    this.autosave.cancel();
    await this.flushSave();
    if (showToast && !this.lastError) toast('Project saved in your browser.', { tone: 'success' });
  }

  async loadProject(project, opts = {}) {
    this.store.assetUrls.clear();
    this.store.assetBlobs.clear();
    try {
      await loadProjectAssets(project, this.store);
    } catch (err) {
      console.warn('Could not load all assets', err);
    }
    this.store.setProject(project, { savedAt: opts.savedAt || Date.now() });
    document.getElementById('projectName').value = project.name;
    document.title = `${project.name} — DrawCode`;
    this.onLoaded(project);
  }

  async openProject(id) {
    const loaded = await loadProjectRecord(id);
    if (!loaded) { toast('That project could not be found.', { tone: 'warn' }); return; }
    if (this.store.dirty) await this.saveNow();
    await this.loadProject(loaded.project, { savedAt: loaded.updatedAt });
    toast(`Opened “${loaded.project.name}”.`, { tone: 'success' });
    document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
  }

  async newProject(name = 'Untitled Website') {
    if (this.store.dirty) await this.saveNow();
    const project = createProject(name);
    await saveProjectRecord(project);
    await this.loadProject(project, { savedAt: Date.now() });
    toast('Started a new website.', { tone: 'success' });
    document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
  }

  async importProjectFile(file) {
    try {
      const text = await readFileAsText(file);
      const project = await projectFromPortableJson(text, this.store);
      if (this.store.dirty) await this.saveNow();
      await saveProjectRecord(project);
      await this.loadProject(project, { savedAt: Date.now() });
      toast(`Imported “${project.name}”.`, { tone: 'success' });
      document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
    } catch (err) {
      console.error(err);
      toast('Import failed: ' + (err.message || err), { tone: 'error' });
    }
  }

  async openManager() {
    await this.renderManager();
  }

  async renderManager() {
    const records = await listProjectRecords();
    const storage = await estimateStorage();
    const body = document.createElement('div');
    const currentId = this.store.project.id;
    body.innerHTML = `
      <div class="flex" style="gap:7px;margin-bottom:14px">
        <button class="btn primary" data-new>${icon('plus')}<span>New website</span></button>
        <button class="btn" data-import>${icon('upload')}<span>Import project</span></button>
        <button class="btn" data-backup>${icon('save')}<span>Backup current</span></button>
        <input type="file" accept=".json,application/json" hidden data-import-file>
      </div>
      <div class="export-section-title" style="margin-top:0">Your websites</div>
      <div class="project-list" data-list></div>
      <div class="dialog-note">${icon('database')}<div>Projects are stored securely in this browser using IndexedDB. Clearing browser data removes them, so download a <b>Backup</b> for anything important.</div></div>
      ${storage ? `<div class="prop-help" style="margin-top:8px">Browser storage: ${formatBytes(storage.usage)} used of about ${formatBytes(storage.quota)}.</div>` : ''}`;
    const list = body.querySelector('[data-list]');
    const renderList = () => {
      list.innerHTML = records.length ? records.map((r) => `
        <div class="project-row ${r.id === currentId ? 'current' : ''}" data-project="${r.id}">
          <div class="project-thumb">${icon('globe')}</div>
          <div class="p-info">
            <div class="p-name">${escapeHtml(r.name)}${r.id === currentId ? ' <span class="pill accent" style="margin-left:4px">Open</span>' : ''}</div>
            <div class="p-meta">${r.pageCount} page${r.pageCount === 1 ? '' : 's'} · edited ${formatDate(r.updatedAt)}</div>
          </div>
          <div class="p-actions">
            <button class="icon-btn small" data-rename="${r.id}" title="Rename">${icon('pencil')}</button>
            <button class="icon-btn small" data-copy="${r.id}" title="Duplicate">${icon('copy')}</button>
            <button class="icon-btn small danger" data-delete="${r.id}" title="Delete">${icon('trash')}</button>
          </div>
        </div>`).join('') : `<div class="empty-state"><div class="big-icon">${icon('folder')}</div><strong>No saved websites yet</strong><p>Create a new website or import a backup.</p></div>`;
      list.querySelectorAll('[data-project]').forEach((row) => row.addEventListener('click', async (e) => {
        if (e.target.closest('button')) return;
        await this.openProject(row.dataset.project);
      }));
      list.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const rec = records.find((r) => r.id === b.dataset.rename);
        const name = await promptDialog({ title: 'Rename website', label: 'Website name', value: rec?.name || '', icon: 'pencil' });
        if (!name || !name.trim()) return;
        await renameProjectRecord(b.dataset.rename, name.trim());
        if (b.dataset.rename === this.store.project.id) {
          this.store.mutate((project) => { project.name = name.trim(); }, { label: 'Rename project' });
        }
        records.splice(0, records.length, ...(await listProjectRecords()));
        renderList();
      }));
      list.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const copy = await duplicateProjectRecord(b.dataset.copy);
        if (copy) toast(`Duplicated as “${copy.name}”.`, { tone: 'success' });
        records.splice(0, records.length, ...(await listProjectRecords()));
        renderList();
      }));
      list.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const rec = records.find((r) => r.id === b.dataset.delete);
        if (b.dataset.delete === this.store.project.id) {
          toast('You cannot delete the website that is currently open.', { tone: 'warn' });
          return;
        }
        const ok = await confirmDialog({ title: 'Delete website?', message: `“${escapeHtml(rec?.name || 'This website')}” and all of its pages will be removed from this browser. This cannot be undone.`, confirmLabel: 'Delete website', danger: true, icon: 'trash' });
        if (!ok) return;
        await deleteProjectRecord(b.dataset.delete);
        records.splice(0, records.length, ...(await listProjectRecords()));
        renderList();
      }));
    };
    renderList();

    const importInput = body.querySelector('[data-import-file]');
    body.querySelector('[data-new]').addEventListener('click', async () => {
      const name = await promptDialog({ title: 'New website', label: 'Website name', value: 'My Website', icon: 'globe', confirmLabel: 'Create website' });
      if (!name) return;
      await this.newProject(name.trim() || 'My Website');
    });
    body.querySelector('[data-import]').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (file) await this.importProjectFile(file);
    });
    body.querySelector('[data-backup]').addEventListener('click', async () => {
      const result = await exportProjectFile(this.store.project, this.store);
      toast(`Backup downloaded: ${result.filename}`, { tone: 'success' });
    });

    openModal({
      title: 'Projects',
      subtitle: 'Manage websites saved in this browser.',
      icon: 'folder',
      size: 'md',
      body,
      footer: false,
    });
  }
}
