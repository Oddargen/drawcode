/* Drawzee lexer: turns source text into tokens with line numbers.

   Drawzee is a small, C-like language for DrawCode. The lexer is also used by
   the script editor to colour text, so every token keeps its offsets. */

export class DrawzeeError extends Error {
  constructor(message, line = 1, column = 1) {
    super(message);
    this.name = 'DrawzeeError';
    this.line = line;
    this.column = column;
  }
}

const KEYWORDS = new Set([
  'let', 'const', 'if', 'else', 'while', 'for', 'in', 'fn', 'return',
  'break', 'continue', 'import', 'from', 'true', 'false', 'null',
]);

const OPERATORS = [
  '===', '!==', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=',
  '+', '-', '*', '/', '%', '=', '<', '>', '!', '(', ')', '{', '}', '[', ']',
  ',', ';', '.', ':',
];

const isDigit = (ch) => ch >= '0' && ch <= '9';
const isIdentStart = (ch) => /[A-Za-z_$]/.test(ch);
const isIdentPart = (ch) => /[A-Za-z0-9_$]/.test(ch);

export function tokenize(source) {
  const tokens = [];
  const text = String(source ?? '');
  let index = 0;
  let line = 1;
  let lineStart = 0;

  const push = (type, value, start) => {
    tokens.push({ type, value, line, column: start - lineStart + 1, start, end: index });
  };

  while (index < text.length) {
    const ch = text[index];

    if (ch === '\n') {
      index += 1;
      line += 1;
      lineStart = index;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') { index += 1; continue; }

    // Comments
    if (ch === '/' && text[index + 1] === '/') {
      while (index < text.length && text[index] !== '\n') index += 1;
      continue;
    }
    if (ch === '/' && text[index + 1] === '*') {
      const start = index;
      index += 2;
      while (index < text.length && !(text[index] === '*' && text[index + 1] === '/')) {
        if (text[index] === '\n') { line += 1; lineStart = index + 1; }
        index += 1;
      }
      if (index >= text.length) throw new DrawzeeError('Unclosed /* comment.', line);
      index += 2;
      void start;
      continue;
    }

    // Numbers
    if (isDigit(ch) || (ch === '.' && isDigit(text[index + 1]))) {
      const start = index;
      while (index < text.length && isDigit(text[index])) index += 1;
      if (text[index] === '.') {
        index += 1;
        while (index < text.length && isDigit(text[index])) index += 1;
      }
      push('number', Number(text.slice(start, index)), start);
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = index;
      index += 1;
      let value = '';
      while (index < text.length && text[index] !== quote) {
        if (text[index] === '\\') {
          const next = text[index + 1];
          value += next === 'n' ? '\n' : next === 't' ? '\t' : next === '\\' ? '\\' : next === quote ? quote : next;
          index += 2;
          continue;
        }
        if (text[index] === '\n') throw new DrawzeeError('Unclosed string.', line);
        value += text[index];
        index += 1;
      }
      if (index >= text.length) throw new DrawzeeError('Unclosed string.', line);
      index += 1;
      push('string', value, start);
      continue;
    }

    // Identifiers and keywords
    if (isIdentStart(ch)) {
      const start = index;
      while (index < text.length && isIdentPart(text[index])) index += 1;
      const word = text.slice(start, index);
      push(KEYWORDS.has(word) ? 'keyword' : 'ident', word, start);
      continue;
    }

    // Operators and punctuation
    const op = OPERATORS.find((candidate) => text.startsWith(candidate, index));
    if (op) {
      const start = index;
      index += op.length;
      push('punct', op, start);
      continue;
    }

    throw new DrawzeeError(`Unexpected character “${ch}”.`, line, index - lineStart + 1);
  }

  tokens.push({ type: 'eof', value: null, line, column: index - lineStart + 1, start: index, end: index });
  return tokens;
}
