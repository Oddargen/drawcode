/* Python front-end for DrawCode's scripting.

   This is a deliberate subset of Python: variables, if/elif/else, while,
   for-in, def, return, break/continue, lists, dicts, and the shared DrawCode
   API. It compiles to the same syntax tree as Drawzee, so both languages run on
   one interpreter, one standard library and one graphics API. */

import { DrawzeeError } from './lexer.js';

const KEYWORDS = new Set([
  'def', 'if', 'elif', 'else', 'while', 'for', 'in', 'return', 'break',
  'continue', 'import', 'from', 'pass', 'True', 'False', 'None', 'and', 'or', 'not',
]);

const OPERATORS = [
  '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '//', '**',
  '+', '-', '*', '/', '%', '=', '<', '>', '(', ')', '{', '}', '[', ']', ',', '.', ':',
];

function tokenizePython(source) {
  const text = String(source ?? '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const tokens = [];
  const indents = [0];
  let depth = 0;

  const isIdentifier = (ch) => /[A-Za-z_]/.test(ch);
  const isIdentifierPart = (ch) => /[A-Za-z0-9_]/.test(ch);

  lines.forEach((rawLine, lineIndex) => {
    const lineNumber = lineIndex + 1;
    let index = 0;

    if (!rawLine.trim()) return;
    if (depth === 0) {
      let indent = 0;
      while (index < rawLine.length && (rawLine[index] === ' ' || rawLine[index] === '\t')) {
        indent += rawLine[index] === '\t' ? 4 : 1;
        index += 1;
      }
      if (rawLine[index] === '#') return;
      if (indent > indents[indents.length - 1]) {
        indents.push(indent);
        tokens.push({ type: 'indent', value: null, line: lineNumber, column: 1 });
      } else {
        while (indent < indents[indents.length - 1]) {
          indents.pop();
          tokens.push({ type: 'dedent', value: null, line: lineNumber, column: 1 });
        }
        if (indent !== indents[indents.length - 1]) {
          throw new DrawzeeError('Inconsistent indentation. Use the same number of spaces for each block.', lineNumber);
        }
      }
    }

    while (index < rawLine.length) {
      const ch = rawLine[index];
      if (ch === ' ' || ch === '\t') { index += 1; continue; }
      if (ch === '#') break;

      if (ch === '"' || ch === "'") {
        const quote = ch;
        const start = index;
        index += 1;
        let value = '';
        while (index < rawLine.length && rawLine[index] !== quote) {
          if (rawLine[index] === '\\') {
            const next = rawLine[index + 1];
            value += next === 'n' ? '\n' : next === 't' ? '\t' : next;
            index += 2;
            continue;
          }
          value += rawLine[index];
          index += 1;
        }
        if (index >= rawLine.length) throw new DrawzeeError('Unclosed string.', lineNumber);
        index += 1;
        tokens.push({ type: 'string', value, line: lineNumber, column: start + 1 });
        continue;
      }

      if (/[0-9]/.test(ch)) {
        const start = index;
        while (index < rawLine.length && /[0-9]/.test(rawLine[index])) index += 1;
        if (rawLine[index] === '.') {
          index += 1;
          while (index < rawLine.length && /[0-9]/.test(rawLine[index])) index += 1;
        }
        tokens.push({ type: 'number', value: Number(rawLine.slice(start, index)), line: lineNumber, column: start + 1 });
        continue;
      }

      if (isIdentifier(ch)) {
        const start = index;
        while (index < rawLine.length && isIdentifierPart(rawLine[index])) index += 1;
        const word = rawLine.slice(start, index);
        tokens.push({ type: KEYWORDS.has(word) ? 'keyword' : 'name', value: word, line: lineNumber, column: start + 1 });
        continue;
      }

      const op = OPERATORS.find((candidate) => rawLine.startsWith(candidate, index));
      if (op) {
        index += op.length;
        if (op === '(' || op === '[' || op === '{') depth += 1;
        if (op === ')' || op === ']' || op === '}') depth = Math.max(0, depth - 1);
        tokens.push({ type: 'op', value: op, line: lineNumber, column: index - op.length + 1 });
        continue;
      }

      throw new DrawzeeError(`Unexpected character “${ch}”.`, lineNumber);
    }

    if (depth === 0) tokens.push({ type: 'newline', value: null, line: lineNumber, column: rawLine.length + 1 });
  });

  while (indents.length > 1) {
    indents.pop();
    tokens.push({ type: 'dedent', value: null, line: lines.length, column: 1 });
  }
  tokens.push({ type: 'eof', value: null, line: lines.length, column: 1 });
  return tokens;
}

export class PythonParser {
  constructor(tokens) {
    this.tokens = tokens;
    this.index = 0;
  }

  get token() { return this.tokens[this.index]; }

  advance() {
    const token = this.tokens[this.index];
    if (this.index < this.tokens.length - 1) this.index += 1;
    return token;
  }

  check(type, value) {
    const token = this.token;
    if (!token || token.type !== type) return false;
    return value === undefined || token.value === value;
  }

  match(type, value) {
    if (!this.check(type, value)) return null;
    return this.advance();
  }

  expect(type, value, message) {
    if (this.check(type, value)) return this.advance();
    const found = this.token.type === 'eof' ? 'the end of the file' : `“${this.token.value}”`;
    throw new DrawzeeError(message || `Expected ${value ?? type}, found ${found}.`, this.token.line);
  }

  skipNewlines() {
    while (this.check('newline')) this.advance();
  }

  parseProgram() {
    const body = [];
    this.skipNewlines();
    while (!this.check('eof')) {
      body.push(this.statement());
      this.skipNewlines();
    }
    return { kind: 'Program', body, line: 1 };
  }

  block() {
    this.expect('op', ':', 'Expected “:” after the condition.');
    this.expect('newline', undefined, 'Expected a new line and an indented block.');
    this.expect('indent', undefined, 'Expected an indented block. Add four spaces.');
    const body = [];
    this.skipNewlines();
    while (!this.check('dedent') && !this.check('eof')) {
      body.push(this.statement());
      this.skipNewlines();
    }
    this.match('dedent');
    return body;
  }

  statement() {
    const token = this.token;
    const line = token.line;

    if (token.type === 'keyword') {
      if (token.value === 'def') {
        this.advance();
        const name = this.expect('name', undefined, 'Expected a function name after “def”.').value;
        return { kind: 'Fn', name, params: this.parameters(), body: this.block(), line };
      }
      if (token.value === 'if') return this.ifStatement();
      if (token.value === 'while') {
        this.advance();
        const test = this.expression();
        return { kind: 'While', test, body: this.block(), line };
      }
      if (token.value === 'for') {
        this.advance();
        const name = this.expect('name', undefined, 'Expected a loop variable after “for”.').value;
        this.expect('keyword', 'in', 'Expected “in” in the loop.');
        const iterable = this.expression();
        return { kind: 'ForEach', name, iterable, body: this.block(), line };
      }
      if (token.value === 'return') {
        this.advance();
        const value = this.check('newline') || this.check('eof') ? null : this.expression();
        this.match('newline');
        return { kind: 'Return', value, line };
      }
      if (token.value === 'break') { this.advance(); this.match('newline'); return { kind: 'Break', line }; }
      if (token.value === 'continue') { this.advance(); this.match('newline'); return { kind: 'Continue', line }; }
      if (token.value === 'pass') { this.advance(); this.match('newline'); return { kind: 'ExprStmt', expression: { kind: 'Null', line }, line }; }
      if (token.value === 'import' || token.value === 'from') return this.importStatement();
      throw new DrawzeeError(`“${token.value}” cannot start a line here.`, line);
    }

    const expression = this.expression();
    const next = this.token;
    if (this.check('op', '=')) {
      this.advance();
      const value = this.expression();
      this.match('newline');
      // In Python a plain assignment also creates the name, so the runtime may
      // declare a new variable instead of reporting an unknown name.
      return { kind: 'Assign', target: expression, value, line, declare: true };
    }
    if (next.type === 'op' && ['+=', '-=', '*=', '/='].includes(next.value)) {
      this.advance();
      const value = this.expression();
      this.match('newline');
      const operator = next.value[0];
      return { kind: 'Assign', target: expression, value: { kind: 'Binary', operator, left: expression, right: value, line }, line };
    }
    this.match('newline');
    return { kind: 'ExprStmt', expression, line };
  }

  parameters() {
    this.expect('op', '(');
    const params = [];
    while (!this.check('op', ')') && !this.check('eof')) {
      params.push(this.expect('name', undefined, 'Expected a parameter name.').value);
      if (!this.match('op', ',')) break;
    }
    this.expect('op', ')');
    return params;
  }

  ifStatement() {
    const line = this.token.line;
    this.expect('keyword', 'if');
    const test = this.expression();
    const cons = this.block();
    let alt = null;
    this.skipNewlines();
    if (this.check('keyword', 'elif')) {
      alt = [this.ifStatementFromElif()];
    } else if (this.match('keyword', 'else')) {
      alt = this.block();
    }
    return { kind: 'If', test, cons, alt, line };
  }

  ifStatementFromElif() {
    const line = this.token.line;
    this.expect('keyword', 'elif');
    const test = this.expression();
    const cons = this.block();
    let alt = null;
    this.skipNewlines();
    if (this.check('keyword', 'elif')) alt = [this.ifStatementFromElif()];
    else if (this.match('keyword', 'else')) alt = this.block();
    return { kind: 'If', test, cons, alt, line };
  }

  importStatement() {
    const line = this.token.line;
    const names = [];
    if (this.match('keyword', 'from')) {
      const source = this.expect('name', undefined, 'Expected a module name.').value;
      this.expect('keyword', 'import');
      while (!this.check('newline') && !this.check('eof')) {
        if (this.match('op', '*')) { names.push('*'); continue; }
        names.push(this.expect('name').value);
        if (!this.match('op', ',')) break;
      }
      this.match('newline');
      return { kind: 'Import', names, source, line };
    }
    this.advance();
    const source = this.expect('name', undefined, 'Expected a module name.').value;
    this.match('newline');
    return { kind: 'Import', names: [], source, line };
  }

  expression() { return this.logicalOr(); }

  logicalOr() {
    let left = this.logicalAnd();
    while (this.check('keyword', 'or')) {
      const line = this.advance().line;
      left = { kind: 'Logical', operator: '||', left, right: this.logicalAnd(), line };
    }
    return left;
  }

  logicalAnd() {
    let left = this.logicalNot();
    while (this.check('keyword', 'and')) {
      const line = this.advance().line;
      left = { kind: 'Logical', operator: '&&', left, right: this.logicalNot(), line };
    }
    return left;
  }

  logicalNot() {
    if (this.check('keyword', 'not')) {
      const line = this.advance().line;
      return { kind: 'Unary', operator: '!', argument: this.logicalNot(), line };
    }
    return this.comparison();
  }

  comparison() {
    let left = this.additive();
    while (this.token.type === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(this.token.value)) {
      const operator = this.advance().value;
      const line = this.tokens[this.index - 1].line;
      left = { kind: 'Binary', operator, left, right: this.additive(), line };
    }
    return left;
  }

  additive() {
    let left = this.term();
    while (this.token.type === 'op' && ['+', '-'].includes(this.token.value)) {
      const operator = this.advance().value;
      const line = this.tokens[this.index - 1].line;
      left = { kind: 'Binary', operator, left, right: this.term(), line };
    }
    return left;
  }

  term() {
    let left = this.unary();
    while (this.token.type === 'op' && ['*', '/', '%', '//', '**'].includes(this.token.value)) {
      const operator = this.advance().value;
      const line = this.tokens[this.index - 1].line;
      if (operator === '//') {
        left = { kind: 'Call', callee: { kind: 'Ident', name: 'floor', line }, args: [{ kind: 'Binary', operator: '/', left, right: this.unary(), line }], line };
        continue;
      }
      if (operator === '**') {
        left = { kind: 'Call', callee: { kind: 'Ident', name: 'pow', line }, args: [left, this.unary()], line };
        continue;
      }
      left = { kind: 'Binary', operator, left, right: this.unary(), line };
    }
    return left;
  }

  unary() {
    if (this.check('op', '-')) {
      const token = this.advance();
      return { kind: 'Unary', operator: '-', argument: this.unary(), line: token.line };
    }
    return this.call();
  }

  call() {
    let node = this.primary();
    for (;;) {
      if (this.check('op', '(')) {
        const line = this.token.line;
        this.advance();
        const args = [];
        while (!this.check('op', ')') && !this.check('eof')) {
          args.push(this.expression());
          if (!this.match('op', ',')) break;
        }
        this.expect('op', ')');
        node = { kind: 'Call', callee: node, args, line };
        continue;
      }
      if (this.check('op', '.')) {
        const line = this.advance().line;
        const property = this.expect('name', undefined, 'Expected a property name after “.”.');
        node = { kind: 'Member', object: node, property: property.value, line };
        continue;
      }
      if (this.check('op', '[')) {
        const line = this.advance().line;
        const index = this.expression();
        this.expect('op', ']');
        node = { kind: 'Index', object: node, index, line };
        continue;
      }
      break;
    }
    return node;
  }

  primary() {
    const token = this.token;
    if (token.type === 'number') { this.advance(); return { kind: 'Number', value: token.value, line: token.line }; }
    if (token.type === 'string') { this.advance(); return { kind: 'String', value: token.value, line: token.line }; }
    if (token.type === 'name') { this.advance(); return { kind: 'Ident', name: token.value, line: token.line }; }
    if (token.type === 'keyword') {
      if (token.value === 'True') { this.advance(); return { kind: 'Boolean', value: true, line: token.line }; }
      if (token.value === 'False') { this.advance(); return { kind: 'Boolean', value: false, line: token.line }; }
      if (token.value === 'None') { this.advance(); return { kind: 'Null', line: token.line }; }
    }
    if (this.check('op', '(')) {
      this.advance();
      const inner = this.expression();
      this.expect('op', ')');
      return inner;
    }
    if (this.check('op', '[')) {
      this.advance();
      const elements = [];
      while (!this.check('op', ']') && !this.check('eof')) {
        elements.push(this.expression());
        if (!this.match('op', ',')) break;
      }
      this.expect('op', ']');
      return { kind: 'Array', elements, line: token.line };
    }
    if (this.check('op', '{')) {
      this.advance();
      const properties = [];
      while (!this.check('op', '}') && !this.check('eof')) {
        const keyToken = this.token;
        if (keyToken.type !== 'string' && keyToken.type !== 'name' && keyToken.type !== 'number') {
          throw new DrawzeeError('Expected a dictionary key.', keyToken.line);
        }
        this.advance();
        this.expect('op', ':');
        properties.push({ key: String(keyToken.value), value: this.expression() });
        if (!this.match('op', ',')) break;
      }
      this.expect('op', '}');
      return { kind: 'Object', properties, line: token.line };
    }
    const found = token.type === 'eof' ? 'the end of the file' : `“${token.value}”`;
    throw new DrawzeeError(`Unexpected ${found}.`, token.line);
  }
}

export function parsePython(source) {
  return new PythonParser(tokenizePython(source)).parseProgram();
}
