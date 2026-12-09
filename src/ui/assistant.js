/* Local assistant panel: connect a model that runs on this device and chat. */

import { icon, hydrateIcons } from './icons.js';
import { escapeHtml } from '../core/util.js';
import { toast } from './dialog.js';
import { ENDPOINT_PRESETS, normalizeEndpoint, isLoopback } from '../ai/client.js';
import { detectDevice, deviceSummary, suggestedModels } from '../ai/device.js';
import { LocalAssistant, loadSettings, saveSettings } from '../ai/assistant.js';

const WELCOME = 'Connect a model that runs on this computer. Pick a server, find the models it has, then ask for a change.';

export function openAssistant(context = {}) {
  const existing = document.querySelector('.ai-backdrop');
  if (existing) { existing.remove(); return; }

  const device = detectDevice();
  const assistant = new LocalAssistant(context);
  let recommendations = [];

  const backdrop = document.createElement('div');
  backdrop.className = 'ai-backdrop';
  backdrop.innerHTML = `
    <section class="ai-panel" role="dialog" aria-modal="true" aria-label="Local assistant">
      <header class="ai-head">
        <div class="ai-head-icon">${icon('sparkles')}</div>
        <div class="ai-head-text">
          <h2>Local assistant</h2>
          <p class="ai-status" id="aiStatus">Not connected</p>
        </div>
        <button class="icon-btn small" id="aiClear" title="Clear this chat">${icon('trash')}</button>
        <button class="icon-btn small" id="aiClose" title="Close (Esc)">${icon('x')}</button>
      </header>

      <div class="ai-connect">
        <label class="ai-endpoint">
          <span>Model server</span>
          <input id="aiEndpoint" type="text" spellcheck="false" autocomplete="off" value="${escapeHtml(loadSettings().endpoint)}" placeholder="http://127.0.0.1:11434">
        </label>
        <button class="btn" id="aiFind"><span>${icon('refresh')}</span><span>Find models</span></button>
        <div class="ai-presets" id="aiPresets">
          ${ENDPOINT_PRESETS.map((preset) => `<button class="ai-chip" data-endpoint="${escapeHtml(preset.url)}" title="${escapeHtml(preset.note)}">${escapeHtml(preset.label)}</button>`).join('')}
        </div>
      </div>

      <div class="ai-modelbar">
        <select id="aiModel" class="ai-select" aria-label="Model">
          <option value="">No model connected</option>
        </select>
        <span class="ai-device" id="aiDevice" title="This is what the editor reports about your device">${escapeHtml(deviceSummary(device))}</span>
      </div>

      <div class="ai-recs" id="aiRecs"></div>
      <div class="ai-transcript" id="aiTranscript"></div>

      <div class="ai-composer">
        <textarea id="aiInput" rows="1" placeholder="Ask for an edit, for example: add a heading and a button" spellcheck="false"></textarea>
        <button class="btn primary" id="aiSend" title="Send">
          <span>${icon('arrow-up')}</span><span>Send</span>
        </button>
      </div>
      <footer class="ai-foot">
        <span>Runs on your device. DrawCode sends nothing to the internet.</span>
        <span>Ctrl Shift K</span>
      </footer>
    </section>`;
  document.body.appendChild(backdrop);
  hydrateIcons(backdrop);

  const $ = (id) => backdrop.querySelector(`#${id}`);
  const statusEl = $('aiStatus');
  const endpointInput = $('aiEndpoint');
  const modelSelect = $('aiModel');
  const recsEl = $('aiRecs');
  const transcript = $('aiTranscript');
  const input = $('aiInput');
  const sendBtn = $('aiSend');
  let busy = false;

  const setStatus = (text, tone = '') => {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
  };

  const scrollDown = () => { transcript.scrollTop = transcript.scrollHeight; };

  const appendMessage = (role, text) => {
    const node = document.createElement('div');
    node.className = `ai-msg ai-msg-${role}`;
    const body = document.createElement('div');
    body.className = 'ai-msg-text';
    body.textContent = text;
    node.appendChild(body);
    transcript.appendChild(node);
    scrollDown();
    return node;
  };

  const appendTool = (summary) => {
    const row = document.createElement('div');
    row.className = 'ai-tool';
    row.innerHTML = `${icon('check')}<span>${escapeHtml(summary)}</span>`;
    transcript.appendChild(row);
    scrollDown();
    return row;
  };

  const appendStatus = (text) => {
    const row = document.createElement('div');
    row.className = 'ai-row-status';
    row.textContent = text;
    transcript.appendChild(row);
    scrollDown();
    return row;
  };

  /* ---------------- Model discovery ---------------- */

  const renderModels = () => {
    const current = loadSettings().model;
    const options = recommendations.map((item) => {
      const label = item.params ? `${item.name} · ${item.params}B` : item.name;
      return `<option value="${escapeHtml(item.name)}"${item.name === current ? ' selected' : ''}>${escapeHtml(label)}${item.recommended ? ' (recommended)' : ''}</option>`;
    });
    modelSelect.innerHTML = options.length
      ? options.join('')
      : '<option value="">No model connected</option>';
    if (!options.length) modelSelect.value = '';
  };

  const renderRecs = () => {
    if (!recommendations.length) { recsEl.innerHTML = ''; recsEl.hidden = true; return; }
    recsEl.hidden = false;
    recsEl.innerHTML = `
      <div class="ai-recs-title">Fits this device</div>
      ${recommendations.slice(0, 4).map((item) => `
        <div class="ai-rec" data-verdict="${item.verdict}">
          <span class="ai-rec-dot"></span>
          <span class="ai-rec-name">${escapeHtml(item.name)}</span>
          <span class="ai-rec-reason">${escapeHtml(item.reason)}</span>
        </div>`).join('')}`;
  };

  const renderSuggestions = () => {
    const suggestions = suggestedModels(device);
    if (!suggestions.length) { recsEl.hidden = true; return; }
    recsEl.hidden = false;
    recsEl.innerHTML = `
      <div class="ai-recs-title">Models for this device</div>
      ${suggestions.map((item) => `
        <div class="ai-rec" data-verdict="${item.verdict}">
          <span class="ai-rec-dot"></span>
          <span class="ai-rec-name">${escapeHtml(item.name)}</span>
          <span class="ai-rec-reason">${escapeHtml(item.note)}</span>
          <button class="ai-copy" data-pull="${escapeHtml(item.name)}" title="Copy the install command">${icon('copy')}</button>
        </div>`).join('')}`;
  };

  const copyPull = async (name) => {
    const command = `ollama pull ${name}`;
    try {
      await navigator.clipboard.writeText(command);
      toast(`Copied “${command}”. Paste it into a terminal.`, { tone: 'success', duration: 2600 });
    } catch {
      toast(`Run this in a terminal: ${command}`, { tone: 'info', duration: 6000 });
    }
  };

  const discover = async () => {
    const endpoint = normalizeEndpoint(endpointInput.value);
    if (!endpoint) { setStatus('Enter the address of your local model server.', 'error'); return; }
    endpointInput.value = endpoint;
    setStatus('Looking for a local model server…');
    $('aiFind').disabled = true;
    try {
      const result = await assistant.connect(endpoint);
      recommendations = result.recommendations;
      if (!recommendations.length) {
        setStatus('The server is running but has no models yet.', 'warn');
        renderModels();
        renderSuggestions();
        return;
      }
      const saved = loadSettings().model;
      const chosen = recommendations.some((item) => item.name === saved)
        ? saved
        : (recommendations.find((item) => item.recommended) || recommendations[0]).name;
      assistant.configure({ endpoint: result.endpoint, model: chosen });
      renderModels();
      renderRecs();
      setStatus(`Connected to ${result.endpoint.replace(/^https?:\/\//, '')}`, 'ok');
      if (!transcript.childElementCount) appendMessage('assistant', WELCOME);
      if (!isLoopback(result.endpoint)) {
        appendMessage('assistant', 'This address is not on your device. Make sure you trust it before you send project details.');
      }
    } catch (err) {
      setStatus(err.message, 'error');
      recommendations = [];
      renderModels();
      renderSuggestions();
    } finally {
      $('aiFind').disabled = false;
    }
  };

  /* ---------------- Chat ---------------- */

  const send = async () => {
    const text = input.value.trim();
    if (!text || busy) return;
    const model = modelSelect.value;
    if (!model) {
      appendMessage('assistant', 'Connect a local model first: press “Find models”.');
      return;
    }
    assistant.configure({ endpoint: endpointInput.value, model });
    input.value = '';
    input.style.height = '';
    appendMessage('user', text);
    busy = true;
    sendBtn.disabled = true;
    const statusRow = appendStatus('Thinking…');

    try {
      const answer = await assistant.ask(text, (event) => {
        if (event.type === 'status') statusRow.textContent = `${event.text}…`;
        if (event.type === 'tool') {
          statusRow.remove();
          appendTool(event.result?.summary || event.name);
          transcript.appendChild(statusRow);
        }
      });
      statusRow.remove();
      appendMessage('assistant', answer);
      setStatus(`Connected · ${model}`, 'ok');
    } catch (err) {
      statusRow.remove();
      appendMessage('assistant', `I could not finish: ${err.message}`);
      setStatus('The local server did not answer', 'error');
    } finally {
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  };

  /* ---------------- Events ---------------- */

  backdrop.addEventListener('click', (event) => {
    const preset = event.target.closest('[data-endpoint]');
    if (preset) {
      endpointInput.value = preset.dataset.endpoint;
      discover();
      return;
    }
    const pull = event.target.closest('[data-pull]');
    if (pull) { copyPull(pull.dataset.pull); return; }
  });

  $('aiFind').addEventListener('click', discover);
  $('aiClose').addEventListener('click', () => close());
  $('aiClear').addEventListener('click', () => {
    transcript.innerHTML = '';
    assistant.reset();
    appendMessage('assistant', WELCOME);
  });
  modelSelect.addEventListener('change', () => {
    assistant.configure({ endpoint: endpointInput.value, model: modelSelect.value });
    setStatus(modelSelect.value ? `Connected · ${modelSelect.value}` : 'Not connected', modelSelect.value ? 'ok' : '');
  });
  endpointInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); discover(); }
  });
  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(120, input.scrollHeight)}px`;
  });
  backdrop.addEventListener('pointerdown', (event) => { if (event.target === backdrop) close(); });

  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };
  document.addEventListener('keydown', onKey, true);

  function close() {
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
  }

  appendMessage('assistant', WELCOME);
  if (recommendations.length) renderRecs(); else renderSuggestions();
  input.focus();
  return { close };
}
