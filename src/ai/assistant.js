/* Local assistant agent: a small tool loop over a model that runs on this device.

   The editor only talks to the address the user connects. If no local model
   server is running, the assistant stays idle and the rest of DrawCode works
   exactly as before. */

import { detectDevice, deviceSummary, recommendModels } from './device.js';
import { listModels, chatCompletion, normalizeEndpoint } from './client.js';
import { TOOLS, runTool } from './tools.js';

const SETTINGS_KEY = 'drawcode.ai';
const MAX_ROUNDS = 5;
const HISTORY_LIMIT = 24;

export const DEFAULT_SETTINGS = { endpoint: 'http://127.0.0.1:11434', model: '' };

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch = {}) {
  const next = { ...loadSettings(), ...patch };
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* storage disabled */ }
  return next;
}

function contextLine(store) {
  const page = store.page;
  const selection = store.selection.length
    ? store.project.pages
      .flatMap((p) => p.elements)
      .filter((el) => store.selection.includes(el.id))
      .map((el) => `${el.name} (${el.id})`)
      .join(', ')
    : 'nothing selected';
  return `Project “${store.project.name}”, page “${page.name}” (${store.device}), ${page.elements.length} elements on this page. Selection: ${selection}.`;
}

function systemPrompt(store, device, toolsAvailable) {
  const lines = [
    'You are the assistant inside DrawCode, a visual website builder that runs in the browser.',
    'Change the project only through the provided tools.',
    'Call get_context before you use an element id, and never invent ids.',
    'Answer in at most three short sentences of plain English.',
    'If a request is vague, ask one short question instead of guessing.',
    'Use search_project before replace_text, and prefer replace_text over editing one element at a time.',
    'Call undo when the user says your last change was wrong.',
    'Never claim an edit you did not make with a tool.',
    `Device: ${deviceSummary(device)}.`,
    contextLine(store),
  ];
  if (!toolsAvailable) {
    lines.push('Tool calling is unavailable here. Reply in text only and tell the user which step to do by hand.');
  }
  return lines.join('\n');
}

export class LocalAssistant {
  constructor(context = {}) {
    this.ctx = context;
    this.settings = loadSettings();
    this.device = detectDevice();
    this.messages = [];
    this.busy = false;
  }

  configure({ endpoint, model } = {}) {
    const next = {};
    if (endpoint !== undefined) next.endpoint = normalizeEndpoint(endpoint);
    if (model !== undefined) next.model = model;
    const changed = next.endpoint !== undefined && next.endpoint !== this.settings.endpoint
      || next.model !== undefined && next.model !== this.settings.model;
    this.settings = saveSettings(next);
    if (changed) this.reset();
    return this.settings;
  }

  reset() {
    this.messages = [];
  }

  get ready() {
    return !!this.settings.endpoint && !!this.settings.model;
  }

  /* Ask the local server which models it has, and recommend one for this device. */
  async connect(endpoint = this.settings.endpoint) {
    const base = normalizeEndpoint(endpoint);
    const models = await listModels(base);
    return { endpoint: base, models, recommendations: recommendModels(models, this.device) };
  }

  async ask(text, onEvent = () => {}) {
    const message = String(text || '').trim();
    if (!message) return '';
    if (this.busy) throw new Error('Wait for the current answer first.');
    if (!this.ready) throw new Error('Connect a local model first.');

    this.busy = true;
    this.messages.push({ role: 'user', content: message });
    let toolsAvailable = true;

    try {
      for (let round = 0; round < MAX_ROUNDS; round += 1) {
        onEvent({ type: 'status', text: round === 0 ? 'Thinking' : 'Working' });
        let reply;
        try {
          reply = await chatCompletion({
            endpoint: this.settings.endpoint,
            model: this.settings.model,
            messages: [
              { role: 'system', content: systemPrompt(this.ctx.store, this.device, toolsAvailable) },
              ...this.messages.slice(-HISTORY_LIMIT),
            ],
            tools: toolsAvailable ? TOOLS : [],
          });
        } catch (err) {
          // Small models may not support tools at all. Retry once in plain chat mode.
          if (toolsAvailable) {
            toolsAvailable = false;
            round -= 1;
            continue;
          }
          throw err;
        }

        if (!reply.toolCalls.length) {
          const answer = reply.content.trim() || 'The model returned an empty answer.';
          this.messages.push({ role: 'assistant', content: answer });
          return answer;
        }

        this.messages.push({
          role: 'assistant',
          content: reply.content || '',
          tool_calls: reply.toolCalls.map((call) => ({
            id: call.id,
            type: 'function',
            function: { name: call.name, arguments: call.raw || JSON.stringify(call.args) },
          })),
        });

        for (const call of reply.toolCalls) {
          const result = await runTool(call.name, call.args, this.ctx);
          onEvent({ type: 'tool', name: call.name, result });
          this.messages.push({
            role: 'tool',
            tool_call_id: call.id,
            name: call.name,
            content: JSON.stringify(result),
          });
        }
      }
      throw new Error('The model kept asking for tools without finishing. Try a smaller request.');
    } finally {
      this.busy = false;
      if (this.messages.length > HISTORY_LIMIT * 2) {
        this.messages = this.messages.slice(-HISTORY_LIMIT);
      }
    }
  }
}
