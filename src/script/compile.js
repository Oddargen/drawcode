/* Language front ends for the Logic editor. */

import { parseDrawzee } from './parser.js';
import { parsePython } from './python.js';
import { ScriptError } from './interpreter.js';

export const LANGUAGES = [
  { id: 'drawzee', label: 'Drawzee', extension: 'dz' },
  { id: 'python', label: 'Python', extension: 'py' },
];

export function compileSource(source, language = 'drawzee') {
  const text = String(source ?? '');
  if (!text.trim()) return { kind: 'Program', body: [], line: 1 };
  return language === 'python' ? parsePython(text) : parseDrawzee(text);
}

export function isValidLanguage(language) {
  return LANGUAGES.some((item) => item.id === language);
}

/* The runtime resolves module parsers through these globals, which keeps the
   interpreter free of import cycles. */
if (typeof window !== 'undefined') {
  window.__drawcodeParseDrawzee = parseDrawzee;
  window.__drawcodeParsePython = parsePython;
}

export { ScriptError };
