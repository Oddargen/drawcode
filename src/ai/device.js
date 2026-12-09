/* Device facts and model recommendations for the local assistant.

   Nothing here touches the network. The values only decide which models fit
   the machine that runs the editor, so the panel can suggest a sensible one. */

export function detectDevice() {
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  const memory = Number(nav.deviceMemory) || 0; // GB, rounded by Chromium
  const cores = Number(nav.hardwareConcurrency) || 0;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const small = typeof screen !== 'undefined' && Math.min(screen.width || 0, screen.height || 0) < 820;
  return {
    memory,
    cores,
    mobile: coarse && small,
    webgpu: !!(nav.gpu && typeof nav.gpu.requestAdapter === 'function'),
  };
}

export function deviceSummary(device) {
  const parts = [];
  parts.push(device.memory ? `about ${device.memory} GB RAM` : 'RAM not reported');
  if (device.cores) parts.push(`${device.cores} cores`);
  if (device.webgpu) parts.push('WebGPU');
  parts.push(device.mobile ? 'phone or tablet' : 'desktop');
  return parts.join(' · ');
}

/* RAM the browser and the system are unlikely to hand to model weights. */
export function memoryBudget(device) {
  const ram = device.memory || (device.mobile ? 4 : 8);
  return Math.max(0.5, ram * 0.6);
}

const SUFFIX_PARAMS = { tiny: 1, mini: 3.8, small: 7, medium: 14, large: 30, xl: 70 };

/* Model names carry the size: llama3.2:3b, qwen2.5-coder:7b, gemma2:2b. */
export function modelParams(name = '') {
  const text = String(name).toLowerCase();
  const match = text.match(/(\d+(?:\.\d+)?)\s*b(?![a-z0-9])/) || text.match(/(\d+(?:\.\d+)?)b/);
  if (match) return Number(match[1]);
  for (const [suffix, params] of Object.entries(SUFFIX_PARAMS)) {
    if (text.includes(suffix)) return params;
  }
  return 0;
}

export function modelMemoryGb(params) {
  if (!params) return 0;
  return Math.round((params * 0.75 + 1.2) * 10) / 10;
}

/* Score one model against the reported device. 0-100, higher is better. */
export function scoreModel(name, device) {
  const params = modelParams(name);
  const budget = memoryBudget(device);
  const needed = modelMemoryGb(params);
  if (!params || !needed) {
    return { name, params: 0, neededGb: 0, score: 45, verdict: 'unknown', reason: 'The name does not say how large the model is.' };
  }
  const ratio = budget / needed;
  let score;
  let verdict;
  let reason;
  if (ratio >= 2) {
    score = 95;
    verdict = 'great';
    reason = 'Comfortable fit with room left for the browser.';
  } else if (ratio >= 1.4) {
    score = 82;
    verdict = 'good';
    reason = 'Fits well on this device.';
  } else if (ratio >= 1.05) {
    score = 62;
    verdict = 'tight';
    reason = 'Close to the memory limit, so replies may be slow.';
  } else {
    score = 22;
    verdict = 'heavy';
    reason = 'Needs more memory than this device is likely to free.';
  }
  if (/coder|code/.test(String(name).toLowerCase()) && verdict !== 'heavy') score += 4;
  return { name, params, neededGb: needed, score: Math.min(100, score), verdict, reason };
}

/* Installed models, best first, with the recommended one marked. */
export function recommendModels(models, device) {
  const scored = models.map((model) => ({ ...scoreModel(model.name || model, device), name: model.name || model, size: model.size || 0 }));
  scored.sort((a, b) => b.score - a.score || b.params - a.params);
  const best = scored.find((item) => item.verdict !== 'heavy') || scored[0] || null;
  return scored.map((item) => ({ ...item, recommended: !!best && item.name === best.name }));
}

const CURATED = [
  { name: 'qwen2.5:0.5b', params: 0.5, note: 'Fastest and smallest. Good for simple edits.' },
  { name: 'llama3.2:1b', params: 1, note: 'Tiny and quick, weaker at multi-step tasks.' },
  { name: 'gemma2:2b', params: 2, note: 'Small, friendly and steady.' },
  { name: 'llama3.2:3b', params: 3, note: 'The usual starting point on a laptop.' },
  { name: 'qwen2.5-coder:7b', params: 7, note: 'Best at tool use for editor tasks.' },
  { name: 'llama3.1:8b', params: 8, note: 'Strong all-round chat and tool calls.' },
  { name: 'qwen2.5-coder:14b', params: 14, note: 'Needs a big machine with 16 GB or more.' },
];

/* Suggestions for an empty model list, filtered to what the device can hold. */
export function suggestedModels(device) {
  return CURATED
    .map((item) => ({ ...item, score: scoreModel(item.name, device).score, verdict: scoreModel(item.name, device).verdict }))
    .filter((item) => item.verdict !== 'heavy')
    .slice(0, 4);
}
