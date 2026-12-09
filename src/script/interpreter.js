/* Tree-walking interpreter for DrawCode scripts.

   One interpreter runs both languages because both front-ends produce the same
   syntax tree. It is sandboxed: no eval, no DOM access, no filesystem, no
   network. Every run has a step budget and a time limit, so a runaway loop
   stops with an error instead of freezing the editor. */

export class ScriptError extends Error {
  constructor(message, line = 1) {
    super(message);
    this.name = 'ScriptError';
    this.line = line;
  }
}

export class PauseSignal extends Error {
  constructor(line, env) {
    super(`Paused at line ${line}.`);
    this.name = 'PauseSignal';
    this.line = line;
    this.env = env;
  }
}

class ReturnSignal { constructor(value) { this.value = value; } }
class BreakSignal { }
class ContinueSignal { }

export class Env {
  constructor(parent = null) {
    this.parent = parent;
    this.vars = new Map();
    this.consts = new Set();
  }

  declare(name, value, isConst = false) {
    this.vars.set(name, value);
    if (isConst) this.consts.add(name); else this.consts.delete(name);
  }

  hasOwn(name) { return this.vars.has(name); }

  find(name) {
    let env = this;
    while (env) {
      if (env.vars.has(name)) return env;
      env = env.parent;
    }
    return null;
  }

  get(name, line) {
    const env = this.find(name);
    if (!env) throw new ScriptError(`“${name}” is not defined. Did you declare it with let or assign it first?`, line);
    return env.vars.get(name);
  }

  assign(name, value, line) {
    const env = this.find(name);
    if (!env) throw new ScriptError(`Cannot assign to “${name}” because it is not defined. Use let ${name} = … first.`, line);
    if (env.consts.has(name)) throw new ScriptError(`“${name}” is a constant and cannot be changed.`, line);
    env.vars.set(name, value);
    return value;
  }

  /* Plain values only, for the variables panel. */
  snapshot(limit = 40) {
    const out = {};
    const chain = [];
    let env = this;
    while (env) { chain.unshift(env); env = env.parent; }
    for (const scope of chain) {
      for (const [key, value] of scope.vars) {
        if (typeof value === 'function') continue;
        if (value && typeof value === 'object' && (value.__api || value.__fn)) continue;
        if (Object.keys(out).length >= limit) return out;
        out[key] = value;
      }
    }
    return out;
  }
}

const native = (fn) => {
  fn.__native = true;
  return fn;
};

export { native };

const isNative = (value) => typeof value === 'function' && value.__native === true;

function truthy(value) {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return true;
  return !!value;
}

function describe(value) {
  if (value === null || value === undefined) return 'nothing';
  if (typeof value === 'string') return `“${value}”`;
  if (Array.isArray(value)) return `a list of ${value.length}`;
  if (typeof value === 'object') return 'an object';
  if (typeof value === 'function') return 'a function';
  return String(value);
}

export class Interpreter {
  constructor(options = {}) {
    this.maxSteps = options.maxSteps || 2_000_000;
    this.timeLimitMs = options.timeLimitMs || 1500;
    this.breakpoints = options.breakpoints instanceof Set ? options.breakpoints : new Set(options.breakpoints || []);
    this.loadModule = options.loadModule || null;
    this.steps = 0;
    this.deadline = 0;
    this.onLine = options.onLine || null;
  }

  tick(line) {
    this.steps += 1;
    if (this.steps > this.maxSteps) {
      throw new ScriptError('The script used too many steps. Check for a loop that never ends.', line);
    }
    if ((this.steps & 2047) === 0) {
      if (typeof performance !== 'undefined' && performance.now() > this.deadline) {
        throw new ScriptError('The script ran longer than its time limit and was stopped.', line);
      }
    }
  }

  run(program, globalEnv, options = {}) {
    this.steps = 0;
    this.deadline = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + this.timeLimitMs;
    const env = globalEnv || new Env();
    this.rootEnv = env;
    const fns = {};
    for (const node of program.body) {
      if (node.kind === 'Fn' || node.kind === 'Event') {
        fns[node.name] = { __fn: true, name: node.name, params: node.params, body: node.body, env };
        env.declare(node.name, fns[node.name]);
      }
    }
    for (const node of program.body) {
      if (node.kind === 'Fn' || node.kind === 'Event') continue;
      this.execute(node, env);
    }
    if (options.onLine && program.body.length) options.onLine(program.body[program.body.length - 1].line);
    return { env, fns };
  }

  /* Run one handler with a smaller budget, so a slow frame cannot freeze the editor. */
  runHandler(fn, args = [], options = {}) {
    this.steps = 0;
    this.maxSteps = options.maxSteps || 400_000;
    this.timeLimitMs = options.timeLimitMs || 40;
    this.deadline = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + this.timeLimitMs;
    try {
      return this.callFunction(fn, args, 1);
    } finally {
      this.maxSteps = 2_000_000;
      this.timeLimitMs = options.restoreTimeLimit || 1500;
    }
  }

  executeBlock(body, env) {
    for (const node of body) this.execute(node, env);
  }

  execute(node, env) {
    this.tick(node.line);
    if (this.breakpoints.has(node.line)) throw new PauseSignal(node.line, env);
    if (this.onLine) this.onLine(node.line);

    switch (node.kind) {
      case 'VarDecl': {
        const value = node.init ? this.evaluate(node.init, env) : null;
        env.declare(node.name, value, node.declKind === 'const');
        return null;
      }
      case 'ExprStmt':
        return this.evaluate(node.expression, env);
      case 'If': {
        if (truthy(this.evaluate(node.test, env))) this.executeBlock(node.cons, new Env(env));
        else if (node.alt) this.executeBlock(node.alt, new Env(env));
        return null;
      }
      case 'While': {
        let guard = 0;
        while (truthy(this.evaluate(node.test, env))) {
          this.tick(node.line);
          if (++guard > 1_000_000) throw new ScriptError('Loop ran too many times.', node.line);
          try {
            this.executeBlock(node.body, new Env(env));
          } catch (err) {
            if (err instanceof BreakSignal) break;
            if (err instanceof ContinueSignal) continue;
            throw err;
          }
        }
        return null;
      }
      case 'For': {
        const scope = new Env(env);
        if (node.init) this.execute(node.init, scope);
        let guard = 0;
        while (!node.test || truthy(this.evaluate(node.test, scope))) {
          this.tick(node.line);
          if (++guard > 1_000_000) throw new ScriptError('Loop ran too many times.', node.line);
          try {
            this.executeBlock(node.body, new Env(scope));
          } catch (err) {
            if (err instanceof BreakSignal) break;
            if (!(err instanceof ContinueSignal)) throw err;
          }
          if (node.update) this.evaluate(node.update, scope);
        }
        return null;
      }
      case 'ForEach': {
        const items = this.evaluate(node.iterable, env);
        const list = Array.isArray(items) ? [...items] : typeof items === 'string' ? items.split('') : [];
        if (!Array.isArray(items) && typeof items !== 'string') {
          throw new ScriptError(`A for loop needs a list, but got ${describe(items)}.`, node.line);
        }
        for (const item of list) {
          this.tick(node.line);
          const scope = new Env(env);
          scope.declare(node.name, item);
          try {
            this.executeBlock(node.body, scope);
          } catch (err) {
            if (err instanceof BreakSignal) break;
            if (err instanceof ContinueSignal) continue;
            throw err;
          }
        }
        return null;
      }
      case 'Assign': {
        const value = this.evaluate(node.value, env);
        this.assignTarget(node.target, value, env, node.line, node.declare);
        return value;
      }
      case 'Fn':
      case 'Event':
        env.declare(node.name, { __fn: true, name: node.name, params: node.params, body: node.body, env });
        return null;
      case 'Return':
        throw new ReturnSignal(node.value ? this.evaluate(node.value, env) : null);
      case 'Break':
        throw new BreakSignal();
      case 'Continue':
        throw new ContinueSignal();
      case 'Import': {
        if (!this.loadModule) throw new ScriptError('Imports are not available in this run.', node.line);
        const loaded = this.loadModule(node.source, node.line);
        if (!loaded) throw new ScriptError(`Module “${node.source}” was not found.`, node.line);
        if (!node.names.length) {
          env.declare(node.source.replace(/\.(dz|py)$/, '').replace(/[^A-Za-z0-9_]/g, '_'), loaded.exports || {});
          return null;
        }
        for (const name of node.names) {
          if (name === '*') {
            for (const [key, value] of Object.entries(loaded.exports || {})) env.declare(key, value);
            continue;
          }
          if (!loaded.exports || !(name in loaded.exports)) {
            throw new ScriptError(`Module “${node.source}” has no export called “${name}”.`, node.line);
          }
          env.declare(name, loaded.exports[name]);
        }
        return null;
      }
      default:
        throw new ScriptError(`This statement is not supported: ${node.kind}.`, node.line);
    }
  }

  assignTarget(target, value, env, line, declare = false) {
    if (target.kind === 'Ident') {
      if (declare && !env.find(target.name)) {
        (this.rootEnv || env).declare(target.name, value);
        return value;
      }
      env.assign(target.name, value, line);
      return value;
    }
    if (target.kind === 'Member' || target.kind === 'Index') {
      const object = this.evaluate(target.object, env);
      const key = target.kind === 'Index' ? this.evaluate(target.index, env) : target.property;
      if (object === null || object === undefined) throw new ScriptError('Cannot set a property of nothing.', line);
      object[key] = value;
      return value;
    }
    throw new ScriptError('You can only assign to a variable, a property or a list item.', line);
  }

  evaluate(node, env) {
    this.tick(node.line);
    switch (node.kind) {
      case 'Assign': {
        const value = this.evaluate(node.value, env);
        this.assignTarget(node.target, value, env, node.line, node.declare);
        return value;
      }
      case 'Number':
      case 'String':
      case 'Boolean':
        return node.value;
      case 'Null':
        return null;
      case 'Ident':
        return env.get(node.name, node.line);
      case 'Array':
        return node.elements.map((element) => this.evaluate(element, env));
      case 'Object': {
        const out = {};
        for (const property of node.properties) out[property.key] = this.evaluate(property.value, env);
        return out;
      }
      case 'Unary': {
        const value = this.evaluate(node.argument, env);
        return node.operator === '-' ? -Number(value) : !truthy(value);
      }
      case 'Logical': {
        const left = this.evaluate(node.left, env);
        if (node.operator === '&&') return truthy(left) ? this.evaluate(node.right, env) : left;
        return truthy(left) ? left : this.evaluate(node.right, env);
      }
      case 'Binary':
        return this.binary(node, env);
      case 'Member': {
        const object = this.evaluate(node.object, env);
        return this.getMember(object, node.property, node.line);
      }
      case 'Index': {
        const object = this.evaluate(node.object, env);
        const key = this.evaluate(node.index, env);
        if (object === null || object === undefined) throw new ScriptError('Cannot read an item of nothing.', node.line);
        return object[key];
      }
      case 'Call': {
        let thisValue;
        let callee;
        if (node.callee.kind === 'Member') {
          thisValue = this.evaluate(node.callee.object, env);
          callee = this.getMember(thisValue, node.callee.property, node.line);
        } else {
          callee = this.evaluate(node.callee, env);
        }
        if (typeof callee !== 'function') {
          const name = node.callee.kind === 'Ident' ? node.callee.name : node.callee.property;
          throw new ScriptError(`“${name}” is not a function.`, node.line);
        }
        const args = node.args.map((arg) => this.evaluate(arg, env));
        if (callee.__fn !== true) {
          try {
            return callee.apply(thisValue, args);
          } catch (err) {
            if (err instanceof ScriptError) throw err;
            throw new ScriptError(err.message || String(err), node.line);
          }
        }
        return this.callFunction(callee, args, node.line);
      }
      default:
        throw new ScriptError(`This expression is not supported: ${node.kind}.`, node.line);
    }
  }

  binary(node, env) {
    const left = this.evaluate(node.left, env);
    const right = this.evaluate(node.right, env);
    switch (node.operator) {
      case '+':
        if (typeof left === 'string' || typeof right === 'string') {
          return `${left === null ? '' : left}${right === null ? '' : right}`;
        }
        return Number(left) + Number(right);
      case '-': return Number(left) - Number(right);
      case '*': return Number(left) * Number(right);
      case '/':
        if (Number(right) === 0) throw new ScriptError('Division by zero.', node.line);
        return Number(left) / Number(right);
      case '%':
        if (Number(right) === 0) throw new ScriptError('Division by zero.', node.line);
        return Number(left) % Number(right);
      case '==': return left === right;
      case '!=': return left !== right;
      case '===': return left === right;
      case '!==': return left !== right;
      case '<': return Number(left) < Number(right);
      case '<=': return Number(left) <= Number(right);
      case '>': return Number(left) > Number(right);
      case '>=': return Number(left) >= Number(right);
      default:
        throw new ScriptError(`Unknown operator “${node.operator}”.`, node.line);
    }
  }

  getMember(object, property, line) {
    if (object === null || object === undefined) {
      throw new ScriptError(`Cannot read “${property}” of nothing.`, line);
    }
    if (Array.isArray(object)) {
      if (property === 'length') return object.length;
      if (property === 'push') return native((value) => { object.push(value); return object.length; });
      if (property === 'pop') return native(() => object.pop());
      if (property === 'join') return native((separator = ',') => object.join(separator));
      if (property === 'remove') return native((index) => object.splice(index, 1)[0]);
      const index = Number(property);
      if (Number.isInteger(index)) return object[index];
    }
    if (typeof object === 'string') {
      if (property === 'length') return object.length;
      if (property === 'upper') return native(() => object.toUpperCase());
      if (property === 'lower') return native(() => object.toLowerCase());
      const index = Number(property);
      if (Number.isInteger(index)) return object[index];
    }
    return object[property];
  }

  callFunction(fn, args, line) {
    if (!fn || fn.__fn !== true) throw new ScriptError('That value is not a function.', line);
    const env = new Env(fn.env);
    fn.params.forEach((param, index) => env.declare(param, args[index] === undefined ? null : args[index]));
    try {
      this.executeBlock(fn.body, env);
    } catch (err) {
      if (err instanceof ReturnSignal) return err.value;
      throw err;
    }
    return null;
  }
}
