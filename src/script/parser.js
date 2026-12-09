/* Drawzee parser: tokens -> syntax tree.

   The tree is shared with the Python front-end (src/script/python.js), so both
   languages run on one interpreter and one graphics API. */

import { tokenize, DrawzeeError } from './lexer.js';

const BINARY_PRECEDENCE = {
  '||': 1,
  '&&': 2,
  '==': 3, '!=': 3, '===': 3, '!==': 3,
  '<': 4, '<=': 4, '>': 4, '>=': 4,
  '+': 5, '-': 5,
  '*': 6, '/': 6, '%': 6,
};

export class Parser {
  constructor(tokens, source = '') {
    this.tokens = tokens;
    this.source = source;
    this.index = 0;
  }

  get token() { return this.tokens[this.index]; }
  get line() { return this.token.line; }

  peek(offset = 1) { return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)]; }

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
    throw new DrawzeeError(message || `Expected ${value ?? type}, found ${found}.`, this.line, this.token.column);
  }

  parseProgram() {
    const body = [];
    while (!this.check('eof')) {
      if (this.match('punct', ';')) continue;
      body.push(this.statement());
    }
    return { kind: 'Program', body, line: 1 };
  }

  block() {
    this.expect('punct', '{', 'Expected “{” to start a block.');
    const body = [];
    while (!this.check('punct', '}') && !this.check('eof')) {
      if (this.match('punct', ';')) continue;
      body.push(this.statement());
    }
    this.expect('punct', '}', 'Expected “}” to close the block.');
    return body;
  }

  statement() {
    const token = this.token;
    const line = token.line;

    if (token.type === 'keyword') {
      switch (token.value) {
        case 'let':
        case 'const': {
          this.advance();
          const name = this.expect('ident', undefined, 'Expected a variable name after “let” or “const”.');
          let init = null;
          if (this.match('punct', '=')) init = this.expression();
          this.match('punct', ';');
          return { kind: 'VarDecl', declKind: token.value, name: name.value, init, line };
        }
        case 'if': return this.ifStatement();
        case 'while': {
          this.advance();
          this.expect('punct', '(');
          const test = this.expression();
          this.expect('punct', ')');
          return { kind: 'While', test, body: this.block(), line };
        }
        case 'for': return this.forStatement();
        case 'fn': {
          this.advance();
          const name = this.expect('ident', undefined, 'Expected a function name after “fn”.');
          const fn = this.functionRest(name.value, line);
          return { kind: 'Fn', name: fn.name, params: fn.params, body: fn.body, line };
        }
        case 'return': {
          this.advance();
          let value = null;
          if (!this.check('punct', ';') && !this.check('punct', '}') && !this.check('eof')) value = this.expression();
          this.match('punct', ';');
          return { kind: 'Return', value, line };
        }
        case 'break':
          this.advance();
          this.match('punct', ';');
          return { kind: 'Break', line };
        case 'continue':
          this.advance();
          this.match('punct', ';');
          return { kind: 'Continue', line };
        case 'import': return this.importStatement();
        default: break;
      }
    }

    // Bare event declarations: on_click(x, y) { ... }
    if (token.type === 'ident' && this.peek().type === 'punct' && this.peek().value === '(' && /^on_/.test(token.value)) {
      this.advance();
      const fn = this.functionRest(token.value, line);
      return { kind: 'Event', name: fn.name, params: fn.params, body: fn.body, line };
    }

    const expression = this.expression();
    this.match('punct', ';');
    return { kind: 'ExprStmt', expression, line };
  }

  ifStatement() {
    const line = this.token.line;
    this.expect('keyword', 'if');
    this.expect('punct', '(');
    const test = this.expression();
    this.expect('punct', ')');
    const cons = this.block();
    let alt = null;
    if (this.match('keyword', 'else')) {
      alt = this.check('keyword', 'if') ? [this.ifStatement()] : this.block();
    }
    return { kind: 'If', test, cons, alt, line };
  }

  forStatement() {
    const line = this.token.line;
    this.expect('keyword', 'for');

    // for name in expression { ... }
    if (this.check('ident') && this.peek().type === 'keyword' && this.peek().value === 'in') {
      const name = this.advance().value;
      this.advance();
      const iterable = this.expression();
      return { kind: 'ForEach', name, iterable, body: this.block(), line };
    }

    this.expect('punct', '(');
    let init = null;
    if (!this.check('punct', ';')) {
      if (this.check('keyword', 'let') || this.check('keyword', 'const')) {
        const declKind = this.advance().value;
        const name = this.expect('ident').value;
        let value = null;
        if (this.match('punct', '=')) value = this.expression();
        init = { kind: 'VarDecl', declKind, name, init: value, line };
      } else {
        init = { kind: 'ExprStmt', expression: this.expression(), line };
      }
    }
    this.expect('punct', ';');
    const test = this.check('punct', ';') ? null : this.expression();
    this.expect('punct', ';');
    const update = this.check('punct', ')') ? null : this.expression();
    this.expect('punct', ')');
    return { kind: 'For', init, test, update, body: this.block(), line };
  }

  functionRest(name, line) {
    this.expect('punct', '(');
    const params = [];
    while (!this.check('punct', ')') && !this.check('eof')) {
      const param = this.expect('ident', undefined, 'Expected a parameter name.');
      params.push(param.value);
      if (!this.match('punct', ',')) break;
    }
    this.expect('punct', ')');
    return { name, params, body: this.block(), line };
  }

  importStatement() {
    const line = this.token.line;
    this.expect('keyword', 'import');
    const names = [];
    if (this.match('punct', '{')) {
      while (!this.check('punct', '}') && !this.check('eof')) {
        names.push(this.expect('ident').value);
        if (!this.match('punct', ',')) break;
      }
      this.expect('punct', '}');
      this.expect('keyword', 'from', 'Expected “from” after the imported names.');
    }
    const source = this.expect('string', undefined, 'Expected a module name in quotes.').value;
    this.match('punct', ';');
    return { kind: 'Import', names, source, line };
  }

  expression() { return this.assignment(); }

  assignment() {
    const target = this.logicalOr();
    if (this.check('punct', '=')) {
      const line = this.advance().line;
      return { kind: 'Assign', target, value: this.assignment(), line };
    }
    const compound = ['+=', '-=', '*=', '/='].find((op) => this.check('punct', op));
    if (compound) {
      const line = this.advance().line;
      return { kind: 'Assign', target, value: { kind: 'Binary', operator: compound[0], left: target, right: this.assignment(), line }, line };
    }
    return target;
  }

  logicalOr() {
    let left = this.logicalAnd();
    while (this.check('punct', '||')) {
      const line = this.advance().line;
      left = { kind: 'Logical', operator: '||', left, right: this.logicalAnd(), line };
    }
    return left;
  }

  logicalAnd() {
    let left = this.equality();
    while (this.check('punct', '&&')) {
      const line = this.advance().line;
      left = { kind: 'Logical', operator: '&&', left, right: this.equality(), line };
    }
    return left;
  }

  equality() { return this.binary(() => this.comparison(), ['==', '!=', '===', '!==']); }

  comparison() { return this.binary(() => this.additive(), ['<', '<=', '>', '>=']); }

  additive() { return this.binary(() => this.multiplicative(), ['+', '-']); }

  multiplicative() { return this.binary(() => this.unary(), ['*', '/', '%']); }

  binary(next, operators) {
    let left = next();
    while (this.token.type === 'punct' && operators.includes(this.token.value)) {
      const operator = this.advance().value;
      const line = this.tokens[this.index - 1].line;
      const right = next();
      left = { kind: 'Binary', operator, left, right, line };
      void BINARY_PRECEDENCE;
    }
    return left;
  }

  unary() {
    if (this.check('punct', '-') || this.check('punct', '!')) {
      const token = this.advance();
      return { kind: 'Unary', operator: token.value, argument: this.unary(), line: token.line };
    }
    return this.call();
  }

  call() {
    let node = this.primary();
    for (;;) {
      if (this.check('punct', '(')) {
        const line = this.token.line;
        this.advance();
        const args = [];
        while (!this.check('punct', ')') && !this.check('eof')) {
          args.push(this.expression());
          if (!this.match('punct', ',')) break;
        }
        this.expect('punct', ')');
        node = { kind: 'Call', callee: node, args, line };
        continue;
      }
      if (this.check('punct', '.')) {
        const line = this.advance().line;
        const property = this.expect('ident', undefined, 'Expected a property name after “.”.');
        node = { kind: 'Member', object: node, property: property.value, line };
        continue;
      }
      if (this.check('punct', '[')) {
        const line = this.advance().line;
        const index = this.expression();
        this.expect('punct', ']');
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
    if (token.type === 'keyword' && token.value === 'true') { this.advance(); return { kind: 'Boolean', value: true, line: token.line }; }
    if (token.type === 'keyword' && token.value === 'false') { this.advance(); return { kind: 'Boolean', value: false, line: token.line }; }
    if (token.type === 'keyword' && token.value === 'null') { this.advance(); return { kind: 'Null', line: token.line }; }
    if (token.type === 'ident') { this.advance(); return { kind: 'Ident', name: token.value, line: token.line }; }
    if (this.check('punct', '(')) {
      this.advance();
      const inner = this.expression();
      this.expect('punct', ')');
      return inner;
    }
    if (this.check('punct', '[')) {
      this.advance();
      const elements = [];
      while (!this.check('punct', ']') && !this.check('eof')) {
        elements.push(this.expression());
        if (!this.match('punct', ',')) break;
      }
      this.expect('punct', ']');
      return { kind: 'Array', elements, line: token.line };
    }
    if (this.check('punct', '{')) {
      this.advance();
      const properties = [];
      while (!this.check('punct', '}') && !this.check('eof')) {
        const keyToken = this.token;
        let key;
        if (keyToken.type === 'ident' || keyToken.type === 'keyword') key = keyToken.value;
        else if (keyToken.type === 'string') key = keyToken.value;
        else throw new DrawzeeError('Expected a property name.', keyToken.line, keyToken.column);
        this.advance();
        this.expect('punct', ':');
        properties.push({ key: String(key), value: this.expression() });
        if (!this.match('punct', ',')) break;
      }
      this.expect('punct', '}');
      return { kind: 'Object', properties, line: token.line };
    }
    const found = token.type === 'eof' ? 'the end of the file' : `“${token.value}”`;
    throw new DrawzeeError(`Unexpected ${found}.`, token.line, token.column);
  }
}

export function parseDrawzee(source) {
  const tokens = tokenize(source);
  return new Parser(tokens, source).parseProgram();
}
