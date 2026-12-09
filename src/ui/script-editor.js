/* Logic script editor: Drawzee and Python, with a live stage.

   One panel holds the code, the stage canvas, the variable inspector, the
   output log, problems and the API docs. The stage is a real 2D canvas drawn by
   the shared runtime in src/script/api.js. */

import { icon } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { toast, openModal } from './dialog.js';
import { compileSource } from '../script/compile.js';
import { ScriptRuntime } from '../script/api.js';
import { docsFor, completionsFor } from '../script/docs.js';
import { EXAMPLES, DEFAULT_SNIPPETS } from '../script/examples.js';
import { elementById } from '../elements/catalog.js';

const KEYWORDS = {
  drawzee: new Set(['let', 'const', 'if', 'else', 'while', 'for', 'in', 'fn', 'return', 'break', 'continue', 'import', 'from', 'true', 'false', 'null']),
  python: new Set(['def', 'if', 'elif', 'else', 'while', 'for', 'in', 'return', 'break', 'continue', 'import', 'from', 'pass', 'True', 'False', 'None', 'and', 'or', 'not', 'global']),
};

function scriptRecord(store, ownerType, ownerId) {
  if (ownerType === 'global') return store.project.globalScripts;
  if (ownerType === 'page') return store.project.pages.find((page) => page.id === ownerId)?.scripts;
  return elementById(store.project, ownerId)?.scripts;
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function highlight(source, language) {
  const keywords = KEYWORDS[language] || KEYWORDS.drawzee;
  const pattern = new RegExp([
    '(\\/\\/[^\\n]*|#[^\\n]*)',
    '("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\')',
    '(\\b\\d+(?:\\.\\d+)?\\b)',
    '([A-Za-z_][A-Za-z0-9_]*)',
  ].join('|'), 'g');
  let out = '';
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    out += escapeHtml(source.slice(last, match.index));
    const [text, comment, string, number, word] = match;
    if (comment) out += `<span class="tok-comment">${escapeHtml(comment)}</span>`;
    else if (string) out += `<span class="tok-string">${escapeHtml(string)}</span>`;
    else if (number) out += `<span class="tok-number">${escapeHtml(number)}</span>`;
    else if (word && keywords.has(word)) out += `<span class="tok-key">${escapeHtml(word)}</span>`;
    else if (word && /^(draw|animation|input|math|physics|events)$/.test(word)) out += `<span class="tok-api">${escapeHtml(word)}</span>`;
    else if (word && /^on_/.test(word)) out += `<span class="tok-event">${escapeHtml(word)}</span>`;
    else out += escapeHtml(word || text || '');
    last = match.index + text.length;
  }
  out += escapeHtml(source.slice(last));
  return out;
}

function formatCode(source, language) {
  const lines = String(source).replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/\s+$/, ''));
  if (language === 'python') {
    let level = 0;
    return lines.map((line) => {
      if (!line.trim()) return '';
      if (/^\s*(elif|else|except)/.test(line)) level = Math.max(0, level - 1);
      const text = line.trim();
      const result = '    '.repeat(level) + text;
      const opens = /:\s*(#.*)?$/.test(text);
      level = opens ? level + 1 : level;
      if (/^\s*(return|break|continue|pass)/.test(text)) level = Math.max(0, level);
      return result;
    }).join('\n');
  }
  let depth = 0;
  return lines.map((line) => {
    const text = line.trim();
    if (!text) return '';
    if (text.startsWith('}')) depth = Math.max(0, depth - 1);
    const result = '  '.repeat(depth) + text;
    const opens = (text.match(/\{/g) || []).length;
    const closes = (text.match(/\}/g) || []).length;
    depth = Math.max(0, depth + opens - closes);
    return result;
  }).join('\n');
}

export class ScriptEditor {
  constructor({ store, ownerType = 'global', ownerId = null, host, language = null, showLanguageTabs = true, onLanguageChange }) {
    this.store = store;
    this.ownerType = ownerType;
    this.ownerId = ownerId;
    this.host = host;
    this.onLanguageChange = onLanguageChange || (() => {});
    this.record = scriptRecord(store, ownerType, ownerId);
    this.showLanguageTabs = showLanguageTabs;
    this.language = language === 'python' || language === 'drawzee'
      ? language
      : (this.record?.language === 'python' ? 'python' : 'drawzee');
    this.breakpoints = new Set();
    this.logs = [];
    this.problems = [];
    this.errorLine = null;
    this.live = true;
    this.saveTimer = null;
    this.runTimer = null;
    this.destroyed = false;
    this.suggestionIndex = 0;
    this.suggestions = [];
    this.runtime = null;
  }

  mount() {
    if (!this.record) {
      toast('This script target is not available.', { tone: 'warn' });
      return this;
    }
    if (!this.record.code) this.record.code = { drawzee: '', python: '' };
    if (!this.record.code[this.language]) this.record.code[this.language] = DEFAULT_SNIPPETS[this.language] || '';

    this.host.innerHTML = `
      <div class="script-shell">
        <div class="script-main">
          <div class="script-toolbar">
            <div class="script-langs" role="tablist"${this.showLanguageTabs ? '' : ' hidden'}>
              ${['drawzee', 'python'].map((id) => `<button class="script-lang${id === this.language ? ' active' : ''}" data-lang="${id}" role="tab">${id === 'python' ? 'Python' : 'Drawzee'}</button>`).join('')}
            </div>
            <span class="vdivider"></span>
            <button class="btn primary" data-run title="Run the script (Ctrl+Enter)">${icon('play')}<span>Run</span></button>
            <button class="btn" data-stop title="Stop the animation">${icon('stop')}<span>Stop</span></button>
            <button class="btn" data-reset title="Clear the stage and variables">${icon('rotate-ccw')}<span>Reset</span></button>
            <button class="btn" data-debug title="Run and pause at the first breakpoint">${icon('target')}<span>Debug</span></button>
            <span class="vdivider"></span>
            <button class="btn ghost" data-format title="Format the code">${icon('list')}<span>Format</span></button>
            <select class="select script-examples" data-examples aria-label="Example scripts">
              <option value="">Examples…</option>
              ${(EXAMPLES[this.language] || []).map((example) => `<option value="${example.id}">${escapeHtml(example.label)}</option>`).join('')}
            </select>
            <label class="script-live" title="Run again when the code changes"><input type="checkbox" data-live checked><span>Live</span></label>
            <span class="script-status" data-status>Ready</span>
          </div>
          <div class="script-code" data-code>
            <div class="script-gutter" data-gutter></div>
            <div class="script-code-wrap">
              <pre class="script-highlight" data-highlight aria-hidden="true"></pre>
              <textarea class="script-input" data-input spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Script code"></textarea>
            </div>
            <div class="script-suggestions" data-suggestions hidden></div>
          </div>
          <div class="script-error" data-error hidden></div>
          <div class="script-statusbar">
            <span data-cursor>Ln 1, Col 1</span>
            <span data-perf>Idle</span>
          </div>
        </div>
        <aside class="script-side">
          <div class="script-stage-wrap">
            <canvas class="script-stage" data-stage width="1200" height="900"></canvas>
            <div class="script-stage-hint">${icon('play')}<span>Press Run to draw on the stage</span></div>
          </div>
          <div class="script-side-tabs" role="tablist">
            <button class="active" data-tab="vars">Variables</button>
            <button data-tab="output">Output</button>
            <button data-tab="problems">Problems</button>
            <button data-tab="docs">Docs</button>
            <button data-tab="modules">Modules</button>
          </div>
          <div class="script-side-body" data-side></div>
        </aside>
      </div>`;

    const $ = (id) => this.host.querySelector(`[data-${id}]`);
    this.$ = $;
    this.input = $('input');
    this.highlightEl = $('highlight');
    this.gutter = $('gutter');
    this.stage = $('stage');
    this.sideBody = $('side');
    this.statusEl = $('status');
    this.errorEl = $('error');
    this.suggestionsEl = $('suggestions');
    this.sideTab = 'vars';

    this.input.value = this.record.code[this.language] || '';
    this.input.addEventListener('input', () => this.onInput());
    this.input.addEventListener('scroll', () => this.syncScroll());
    this.input.addEventListener('keydown', (event) => this.onKeyDown(event));
    this.input.addEventListener('click', () => this.updateCursor());
    this.input.addEventListener('keyup', () => { this.updateCursor(); this.suggest(); });
    this.input.addEventListener('blur', () => setTimeout(() => this.hideSuggestions(), 120));
    this.input.addEventListener('input', () => this.syncGutter());

    this.host.querySelectorAll('[data-lang]').forEach((button) => {
      button.addEventListener('click', () => this.setLanguage(button.dataset.lang));
    });
    this.host.querySelector('[data-run]').addEventListener('click', () => this.run());
    this.host.querySelector('[data-stop]').addEventListener('click', () => this.stop());
    this.host.querySelector('[data-reset]').addEventListener('click', () => this.reset());
    this.host.querySelector('[data-debug]').addEventListener('click', () => this.debug());
    this.host.querySelector('[data-format]').addEventListener('click', () => this.format());
    this.host.querySelector('[data-examples]').addEventListener('change', (event) => this.loadExample(event.target.value));
    this.host.querySelector('[data-live]').addEventListener('change', (event) => { this.live = event.target.checked; });

    this.host.querySelectorAll('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        this.sideTab = button.dataset.tab;
        this.host.querySelectorAll('[data-tab]').forEach((tab) => tab.classList.toggle('active', tab === button));
        this.renderSide();
      });
    });

    this.gutter.addEventListener('click', (event) => {
      const line = event.target.closest('[data-line]');
      if (!line) return;
      this.toggleBreakpoint(Number(line.dataset.line));
    });

    this.mountRuntime();
    this.renderAll();
    this.renderSide();
    this.lint();
    return this;
  }

  mountRuntime() {
    const page = this.store.page;
    this.runtime = new ScriptRuntime({
      canvas: this.stage,
      width: page?.width || 1200,
      height: page?.height || 900,
      onStatus: (state) => {
        if (this.destroyed) return;
        const perf = this.host.querySelector('[data-perf]');
        if (perf) {
          perf.textContent = state.running
            ? `${state.fps} fps · ${state.objects} shapes · ${state.ms} ms`
            : state.objects ? `${state.objects} shapes · stopped` : 'Idle';
        }
        if (state.running || state.objects) this.host.querySelector('.script-stage-hint')?.setAttribute('hidden', '');
        if (this.sideTab === 'vars') this.renderSide();
      },
      onLog: (text) => {
        this.logs.push(text);
        if (this.logs.length > 200) this.logs.shift();
        this.setStatus('Printed a line', 'ok');
        this.renderSide();
      },
      onError: (info) => {
        this.setStatus(`Error on line ${info.line}: ${info.message}`, 'error');
        this.errorLine = info.line;
        this.showError(info.message, info.line);
        this.renderSide();
        this.syncGutter();
      },
      onPause: (info) => {
        this.setStatus(`Paused at line ${info.line}`, 'warn');
        this.pausedVars = info.vars;
        this.sideTab = 'vars';
        this.host.querySelectorAll('[data-tab]').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === 'vars'));
        this.renderSide();
      },
    });
    this.runtime.setModules(this.modules());
  }

  modules() {
    const modules = this.store.project.modules;
    return Array.isArray(modules) ? modules : [];
  }

  /* ---------------- code state ---------------- */

  currentCode() { return this.input.value; }

  setLanguage(language) {
    if (language === this.language) return;
    this.saveCode();
    this.stop();
    this.language = language;
    this.record.language = language;
    if (!this.record.code[language]) this.record.code[language] = DEFAULT_SNIPPETS[language] || '';
    this.input.value = this.record.code[language];
    this.host.querySelectorAll('[data-lang]').forEach((button) => button.classList.toggle('active', button.dataset.lang === language));
    const examples = this.host.querySelector('[data-examples]');
    examples.innerHTML = `<option value="">Examples…</option>${(EXAMPLES[language] || []).map((example) => `<option value="${example.id}">${escapeHtml(example.label)}</option>`).join('')}`;
    this.errorLine = null;
    this.problems = [];
    this.renderAll();
    this.lint();
    this.onLanguageChange(language);
    this.markDirty();
  }

  saveCode() {
    if (!this.record) return;
    if (!this.record.code) this.record.code = { drawzee: '', python: '' };
    this.record.code[this.language] = this.input.value;
    this.record.language = this.language;
  }

  markDirty() {
    this.saveCode();
    this.store.markDirty('Edit script');
    this.store.emit('change', { source: 'script', full: false, ids: [] });
  }

  onInput() {
    this.renderHighlight();
    this.syncGutter();
    this.updateCursor();
    this.suggest();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.markDirty(), 500);
    clearTimeout(this.runTimer);
    if (this.live) this.runTimer = setTimeout(() => this.lint(), 350);
  }

  loadExample(id) {
    const example = (EXAMPLES[this.language] || []).find((item) => item.id === id);
    if (!example) return;
    this.input.value = example.code;
    this.renderAll();
    this.lint();
    this.markDirty();
    this.setStatus(`Loaded “${example.label}”`, 'ok');
  }

  format() {
    const before = this.input.value;
    const after = formatCode(before, this.language);
    if (after !== before) {
      this.input.value = `${after}\n`;
      this.renderAll();
      this.lint();
      this.markDirty();
      this.setStatus('Formatted', 'ok');
    }
  }

  renderAll() {
    this.renderHighlight();
    this.syncGutter();
    this.syncScroll();
    this.updateCursor();
  }

  renderHighlight() {
    this.highlightEl.innerHTML = `${highlight(this.input.value, this.language)}\n`;
  }

  syncScroll() {
    this.highlightEl.scrollTop = this.input.scrollTop;
    this.highlightEl.scrollLeft = this.input.scrollLeft;
    this.gutter.scrollTop = this.input.scrollTop;
  }

  syncGutter() {
    const lines = this.input.value.split('\n');
    this.gutter.innerHTML = lines.map((_, index) => {
      const number = index + 1;
      const classes = ['script-line'];
      if (this.breakpoints.has(number)) classes.push('has-breakpoint');
      if (this.errorLine === number) classes.push('has-error');
      return `<div class="${classes.join(' ')}" data-line="${number}">${number}</div>`;
    }).join('');
  }

  updateCursor() {
    const upto = this.input.value.slice(0, this.input.selectionStart);
    const lines = upto.split('\n');
    const cursor = this.host.querySelector('[data-cursor]');
    if (cursor) cursor.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
  }

  toggleBreakpoint(line) {
    if (this.breakpoints.has(line)) this.breakpoints.delete(line);
    else this.breakpoints.add(line);
    this.runtime.setBreakpoints(this.breakpoints);
    this.syncGutter();
  }

  /* ---------------- autocomplete ---------------- */

  suggest() {
    const value = this.input.value;
    const caret = this.input.selectionStart;
    const before = value.slice(0, caret);
    const word = (before.match(/[A-Za-z_][A-Za-z0-9_.]*$/) || [''])[0];
    if (!word || word.length < 1) { this.hideSuggestions(); return; }
    const pool = completionsFor(value, this.language);
    const matches = [...new Set(pool)].filter((item) => typeof item === 'string' && item.toLowerCase().startsWith(word.toLowerCase()) && item !== word).slice(0, 8);
    if (!matches.length) { this.hideSuggestions(); return; }
    this.suggestions = matches;
    this.suggestionIndex = 0;
    this.renderSuggestions();
  }

  renderSuggestions() {
    this.suggestionsEl.hidden = false;
    this.suggestionsEl.innerHTML = this.suggestions.map((item, index) => `<button class="script-suggestion${index === this.suggestionIndex ? ' active' : ''}" data-suggestion="${index}">${escapeHtml(item)}</button>`).join('');
    this.suggestionsEl.querySelectorAll('[data-suggestion]').forEach((button) => {
      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        this.applySuggestion(Number(button.dataset.suggestion));
      });
    });
  }

  hideSuggestions() {
    this.suggestionsEl.hidden = true;
    this.suggestions = [];
  }

  applySuggestion(index) {
    const choice = this.suggestions[index];
    if (!choice) return;
    const doc = docsFor(this.language).find((item) => item.label === choice);
    const insert = doc?.insert || choice;
    const caret = this.input.selectionStart;
    const before = this.input.value.slice(0, caret);
    const after = this.input.value.slice(caret);
    const word = (before.match(/[A-Za-z_][A-Za-z0-9_.]*$/) || [''])[0];
    const start = caret - word.length;
    this.input.value = `${before.slice(0, start)}${insert}${after}`;
    const position = start + insert.length;
    this.input.setSelectionRange(position, position);
    this.hideSuggestions();
    this.renderAll();
    this.lint();
  }

  /* ---------------- controls ---------------- */

  setStatus(text, tone = '') {
    this.statusEl.textContent = text;
    this.statusEl.dataset.tone = tone;
  }

  showError(message, line) {
    this.errorEl.hidden = false;
    this.errorEl.innerHTML = `${icon('alert-circle')}<span>Line ${line ?? '?'}: ${escapeHtml(message)}</span>`;
  }

  hideError() {
    this.errorEl.hidden = true;
    this.errorEl.innerHTML = '';
  }

  lint() {
    const source = this.input.value;
    this.problems = [];
    if (!source.trim()) {
      this.hideError();
      this.errorLine = null;
      this.setStatus('Empty script', '');
      this.renderSide();
      this.syncGutter();
      return { ok: false };
    }
    try {
      const program = compileSource(source, this.language);
      this.hideError();
      this.errorLine = null;
      this.problems = [];
      this.syncGutter();
      this.setStatus('Ready', '');
      if (this.live) this.run({ quiet: true });
      this.renderSide();
      return { ok: true, program };
    } catch (err) {
      this.errorLine = err.line || null;
      this.problems = [{ message: err.message, line: err.line || null }];
      this.showError(err.message, err.line);
      this.setStatus(`Problem on line ${err.line ?? '?'}`, 'error');
      this.renderSide();
      this.syncGutter();
      return { ok: false, error: err };
    }
  }

  run({ quiet = false } = {}) {
    const source = this.input.value;
    let program;
    try {
      program = compileSource(source, this.language);
    } catch (err) {
      this.errorLine = err.line || null;
      this.showError(err.message, err.line);
      this.setStatus(`Problem on line ${err.line ?? '?'}`, 'error');
      this.problems = [{ message: err.message, line: err.line || null }];
      this.syncGutter();
      this.renderSide();
      return false;
    }
    this.hideError();
    this.errorLine = null;
    this.logs = [];
    this.pausedVars = null;
    this.runtime.setBreakpoints(this.breakpoints);
    this.runtime.setModules(this.modules());
    this.runtime.setSize(this.store.page?.width || 1200, this.store.page?.height || 900);
    const started = this.runtime.start(program);
    if (started) {
      this.setStatus(this.runtime.running ? 'Running' : 'Drawn once', 'ok');
      if (!quiet) toast('Script running. Click the stage to test events.', { tone: 'success', duration: 2200 });
    }
    this.renderSide();
    return started;
  }

  stop() {
    this.runtime?.stop();
    this.setStatus('Stopped');
    this.renderSide();
  }

  reset() {
    this.runtime?.reset();
    this.logs = [];
    this.pausedVars = null;
    this.setStatus('Reset');
    this.renderSide();
  }

  debug() {
    if (!this.breakpoints.size) {
      const line = this.input.value.slice(0, this.input.selectionStart).split('\n').length;
      this.breakpoints.add(line);
      this.runtime.setBreakpoints(this.breakpoints);
      this.syncGutter();
      this.setStatus(`Breakpoint added on line ${line}. Run Debug again.`, 'warn');
      return;
    }
    this.setStatus('Debugging with breakpoints', 'warn');
    this.run({ quiet: true });
  }

  /* ---------------- side panel ---------------- */

  renderSide() {
    if (!this.sideBody) return;
    if (this.sideTab === 'vars') {
      const vars = this.pausedVars || this.runtime?.env?.snapshot() || {};
      const entries = Object.entries(vars).filter(([, value]) => typeof value !== 'function' && !(value && typeof value === 'object' && value.__api));
      this.sideBody.innerHTML = entries.length
        ? `<div class="script-vars">${entries.map(([key, value]) => `<div class="script-var"><span class="script-var-name">${escapeHtml(key)}</span><span class="script-var-value">${escapeHtml(formatValue(value))}</span></div>`).join('')}</div>`
        : `<div class="script-empty">${icon('variable')}<span>Variables appear here after the script runs.</span></div>`;
      return;
    }
    if (this.sideTab === 'output') {
      this.sideBody.innerHTML = this.logs.length
        ? `<div class="script-log">${this.logs.map((line) => `<div class="script-log-line">${escapeHtml(line)}</div>`).join('')}</div>`
        : `<div class="script-empty">${icon('list')}<span>print() writes here.</span></div>`;
      return;
    }
    if (this.sideTab === 'problems') {
      this.sideBody.innerHTML = this.problems.length
        ? `<div class="script-problems">${this.problems.map((problem) => `<button class="script-problem" data-problem-line="${problem.line || ''}">${icon('alert-circle')}<span>Line ${problem.line ?? '?'}: ${escapeHtml(problem.message)}</span></button>`).join('')}</div>`
        : `<div class="script-empty">${icon('check-circle')}<span>No problems found.</span></div>`;
      this.sideBody.querySelectorAll('[data-problem-line]').forEach((button) => {
        button.addEventListener('click', () => this.jumpToLine(Number(button.dataset.problemLine)));
      });
      return;
    }
    if (this.sideTab === 'docs') {
      this.sideBody.innerHTML = `<div class="script-docs">${docsFor(this.language).map((item) => `
        <button class="script-doc" data-insert="${escapeHtml(item.insert)}">
          <span class="script-doc-label">${escapeHtml(item.label)}</span>
          <span class="script-doc-text">${escapeHtml(item.doc)}</span>
        </button>`).join('')}</div>`;
      this.sideBody.querySelectorAll('[data-insert]').forEach((button) => {
        button.addEventListener('click', () => {
          const insert = button.dataset.insert;
          const caret = this.input.selectionStart;
          this.input.value = `${this.input.value.slice(0, caret)}${insert}${this.input.value.slice(caret)}`;
          this.input.focus();
          this.renderAll();
          this.lint();
          this.markDirty();
        });
      });
      return;
    }
    if (this.sideTab === 'modules') {
      const modules = this.modules();
      this.sideBody.innerHTML = `
        <div class="script-modules">
          <p class="script-module-help">Modules are extra scripts you can import with <code>import { name } from "file"</code>.</p>
          ${modules.length ? modules.map((module, index) => `<div class="script-module"><span>${escapeHtml(module.name)}</span><button class="icon-btn small danger" data-remove-module="${index}" title="Delete module">${icon('trash')}</button></div>`).join('') : '<div class="script-empty">No modules yet.</div>'}
          <button class="btn small block" data-add-module>${icon('plus')}<span>Add module</span></button>
        </div>`;
      this.sideBody.querySelector('[data-add-module]')?.addEventListener('click', () => this.addModule());
      this.sideBody.querySelectorAll('[data-remove-module]').forEach((button) => {
        button.addEventListener('click', () => {
          const index = Number(button.dataset.removeModule);
          this.store.mutate((project) => {
            project.modules = (project.modules || []).filter((_, at) => at !== index);
          }, { label: 'Delete module', source: 'script', full: true });
          this.runtime.setModules(this.modules());
          this.renderSide();
        });
      });
    }
  }

  jumpToLine(line) {
    if (!line) return;
    const lines = this.input.value.split('\n');
    const offset = lines.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0);
    this.input.focus();
    this.input.setSelectionRange(offset, offset + (lines[line - 1]?.length || 0));
    this.updateCursor();
  }

  addModule() {
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="field"><label>Module name</label><input class="input" data-name placeholder="helpers" autofocus></div>
      <div class="field"><label>Language</label><select class="select" data-module-language><option value="drawzee">Drawzee</option><option value="python">Python</option></select></div>
      <div class="field"><label>Code</label><textarea class="textarea" data-module-code rows="10" placeholder="fn greet(name) { return &quot;Hello &quot; + name; }"></textarea></div>
      <div class="prop-help">Functions and values at the top level of a module can be imported.</div>`;
    openModal({
      title: 'Add a module',
      icon: 'box',
      body,
      buttons: [
        { label: 'Cancel' },
        {
          label: 'Add module',
          variant: 'primary',
          onClick: (close) => {
            const name = body.querySelector('[data-name]').value.trim().replace(/[^A-Za-z0-9_]/g, '');
            const code = body.querySelector('[data-module-code]').value;
            const language = body.querySelector('[data-module-language]').value;
            if (!name) { toast('Give the module a name.', { tone: 'warn' }); return false; }
            try {
              compileSource(code, language);
            } catch (err) {
              toast(`Module error on line ${err.line ?? '?'}: ${err.message}`, { tone: 'error', duration: 5000 });
              return false;
            }
            this.store.mutate((project) => {
              project.modules = project.modules || [];
              project.modules.push({ name, language, code });
            }, { label: 'Add module', source: 'script', full: true });
            this.runtime.setModules(this.modules());
            this.renderSide();
            close(null);
            return true;
          },
        },
      ],
    });
  }

  onKeyDown(event) {
    if (!this.suggestionsEl.hidden && this.suggestions.length) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.suggestionIndex = (this.suggestionIndex + 1) % this.suggestions.length;
        this.renderSuggestions();
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.suggestionIndex = (this.suggestionIndex - 1 + this.suggestions.length) % this.suggestions.length;
        this.renderSuggestions();
        return;
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault();
        this.applySuggestion(this.suggestionIndex);
        return;
      }
      if (event.key === 'Escape') { this.hideSuggestions(); return; }
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.run();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = this.input.selectionStart;
      const end = this.input.selectionEnd;
      const pad = this.language === 'python' ? '    ' : '  ';
      this.input.value = `${this.input.value.slice(0, start)}${pad}${this.input.value.slice(end)}`;
      this.input.setSelectionRange(start + pad.length, start + pad.length);
      this.renderAll();
      this.markDirty();
      return;
    }
    if (event.key === 'Enter') {
      const caret = this.input.selectionStart;
      const before = this.input.value.slice(0, caret);
      const line = before.slice(before.lastIndexOf('\n') + 1);
      const indent = (line.match(/^\s*/) || [''])[0];
      const extra = /[{(:]$/.test(line.trim()) ? (this.language === 'python' ? '    ' : '  ') : '';
      event.preventDefault();
      this.input.value = `${before}\n${indent}${extra}${this.input.value.slice(caret)}`;
      const position = caret + 1 + indent.length + extra.length;
      this.input.setSelectionRange(position, position);
      this.renderAll();
      this.lint();
      this.markDirty();
    }
  }

  destroy() {
    this.saveCode();
    this.markDirty();
    this.destroyed = true;
    clearTimeout(this.saveTimer);
    clearTimeout(this.runTimer);
    this.runtime?.dispose();
    this.host.innerHTML = '';
  }
}

function formatValue(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) {
    if (value.some((item) => item && typeof item === 'object')) return `[${value.length} items]`;
    return `[${value.map((item) => (typeof item === 'string' ? `"${item}"` : String(item))).join(', ')}]`;
  }
  if (typeof value === 'object') return '{…}';
  if (typeof value === 'number') return String(Math.round(value * 1000) / 1000);
  return String(value);
}
