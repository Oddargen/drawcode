/* Client for a model server that runs on the same machine.

   The assistant talks to Ollama, LM Studio or llama.cpp through their local
   OpenAI-compatible HTTP API. The editor never contacts the internet, and this
   module is only called after the user connects from the assistant panel. */

export const ENDPOINT_PRESETS = [
  { label: 'Ollama', url: 'http://127.0.0.1:11434', note: 'Install from ollama.com, then run: ollama serve' },
  { label: 'LM Studio', url: 'http://127.0.0.1:1234', note: 'Start the local server from the Developer tab' },
  { label: 'llama.cpp', url: 'http://127.0.0.1:8080', note: 'Run llama-server with your GGUF file' },
];

export function normalizeEndpoint(raw) {
  let url = String(raw || '').trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  return url.replace(/\/+$/, '');
}

export function isLoopback(endpoint) {
  try {
    const host = new URL(normalizeEndpoint(endpoint)).hostname;
    return host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

function friendly(error, endpoint) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return `No answer from ${endpoint} in time. Is the model server running?`;
  }
  return `Could not reach ${endpoint}. Start your local model server, and allow this page origin in it. (${error?.message || error})`;
}

/* Ask the local server which models it can serve. */
export async function listModels(endpoint, opts = {}) {
  const base = normalizeEndpoint(endpoint);
  if (!base) throw new Error('Enter the address of your local model server first.');
  const signal = opts.signal || timeoutSignal(opts.timeout || 9000);
  let lastError = null;

  try {
    const res = await fetch(`${base}/api/tags`, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const models = (data.models || [])
        .map((item) => ({
          name: item.name || item.model,
          size: item.size || 0,
          family: item.details?.family || '',
          parameterSize: item.details?.parameter_size || '',
        }))
        .filter((item) => item.name);
      if (models.length) return models;
    }
  } catch (err) {
    lastError = err;
  }

  try {
    const res = await fetch(`${base}/v1/models`, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const models = (data.data || []).map((item) => ({ name: item.id, size: 0, family: '', parameterSize: '' })).filter((item) => item.name);
      if (models.length) return models;
      return [];
    }
    lastError = new Error(`The server answered ${res.status}.`);
  } catch (err) {
    lastError = err;
  }

  throw new Error(friendly(lastError, base));
}

function readArguments(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/* One chat round. Returns the reply text and any tool calls the model asked for. */
export async function chatCompletion({ endpoint, model, messages, tools, signal, timeout }) {
  const base = normalizeEndpoint(endpoint);
  if (!base) throw new Error('No local model server is configured.');
  if (!model) throw new Error('Choose a model first.');

  const body = { model, messages, temperature: 0.2, stream: false };
  if (tools && tools.length) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  let res;
  try {
    res = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal || timeoutSignal(timeout || 180000),
    });
  } catch (err) {
    throw new Error(friendly(err, base));
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`${model} at ${base} answered ${res.status}. ${detail.slice(0, 200)}`.trim());
  }

  const data = await res.json().catch(() => null);
  const message = data?.choices?.[0]?.message;
  if (!message) throw new Error('The local server sent a reply without a message.');

  const rawContent = message.content;
  const content = typeof rawContent === 'string'
    ? rawContent
    : Array.isArray(rawContent)
      ? rawContent.map((part) => part?.text || '').join('')
      : '';

  const toolCalls = (message.tool_calls || []).map((call, index) => ({
    id: call.id || `call_${Date.now()}_${index}`,
    name: call.function?.name || '',
    args: readArguments(call.function?.arguments),
    raw: typeof call.function?.arguments === 'string' ? call.function.arguments : '',
  })).filter((call) => call.name);

  return { content: content || '', toolCalls };
}
