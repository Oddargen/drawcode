/* Shared graphics API and runtime for Drawzee and the Python subset.

   Both languages call the same objects: draw, animation, input, math, physics
   and events. The runtime owns a canvas, a scene of retained objects, a tween
   list, pointer and key state, and one animation frame loop.

   Scripts are sandboxed: they only get these objects and plain values. There is
   no DOM, no fetch, no storage and no eval. Each run has a step and time limit;
   each frame handler has a smaller limit so a slow script cannot freeze the
   editor. */

import { Env, Interpreter, ScriptError, PauseSignal, native } from './interpreter.js';

const TAU = Math.PI * 2;

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export class ScriptRuntime {
  constructor(options = {}) {
    this.canvas = options.canvas || null;
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.width = options.width || 1200;
    this.height = options.height || 900;
    this.onStatus = options.onStatus || (() => {});
    this.onLog = options.onLog || (() => {});
    this.onError = options.onError || (() => {});
    this.onPause = options.onPause || (() => {});

    this.scene = [];
    this.tweens = [];
    this.handlers = {};
    this.modules = [];
    this.breakpoints = new Set();
    this.keys = new Set();
    this.pointer = { x: 0, y: 0, down: false, inside: false };
    this.gravity = 0;
    this.running = false;
    this.raf = null;
    this.lastTime = 0;
    this.fps = 0;
    this.frameMs = 0;
    this.error = null;
    this.images = new Map();
    this.inDrawHandler = false;
    this.interpreter = null;
    this.env = null;
    this.mounted = false;
    this._bound = {};
  }

  /* ---------------- canvas ---------------- */

  setCanvas(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    if (this.canvas) {
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }
  }

  setSize(width, height) {
    this.width = width;
    this.height = height;
    if (this.canvas) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.render();
  }

  mount() {
    if (this.mounted || !this.canvas) return;
    this.mounted = true;
    const canvas = this.canvas;

    this._bound.move = (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * this.width;
      const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * this.height;
      this.pointer.x = x;
      this.pointer.y = y;
      this.pointer.inside = x >= 0 && y >= 0 && x <= this.width && y <= this.height;
      const hovered = this.objectAt(x, y);
      if (hovered && this.handlers.hover) this.callHandler(this.handlers.hover, [hovered, x, y]);
    };
    this._bound.down = (event) => {
      if (event.button !== 0) return;
      this.pointer.down = true;
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * this.width;
      const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * this.height;
      this.pointer.x = x;
      this.pointer.y = y;
      const target = this.objectAt(x, y);
      if (this.handlers.click) this.callHandler(this.handlers.click, [x, y, target]);
    };
    this._bound.up = () => { this.pointer.down = false; };
    this._bound.leave = () => { this.pointer.down = false; this.pointer.inside = false; };
    this._bound.keydown = (event) => {
      const target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const key = String(event.key || '');
      if (!key) return;
      this.keys.add(key.toLowerCase());
      if (this.handlers.key) this.callHandler(this.handlers.key, [key]);
    };
    this._bound.keyup = (event) => { this.keys.delete(String(event.key || '').toLowerCase()); };

    canvas.addEventListener('pointermove', this._bound.move);
    canvas.addEventListener('pointerdown', this._bound.down);
    window.addEventListener('pointerup', this._bound.up);
    canvas.addEventListener('pointerleave', this._bound.leave);
    window.addEventListener('keydown', this._bound.keydown);
    window.addEventListener('keyup', this._bound.keyup);
  }

  unmount() {
    if (!this.mounted) return;
    this.mounted = false;
    const canvas = this.canvas;
    canvas?.removeEventListener('pointermove', this._bound.move);
    canvas?.removeEventListener('pointerdown', this._bound.down);
    window.removeEventListener('pointerup', this._bound.up);
    canvas?.removeEventListener('pointerleave', this._bound.leave);
    window.removeEventListener('keydown', this._bound.keydown);
    window.removeEventListener('keyup', this._bound.keyup);
  }

  objectAt(x, y) {
    for (let i = this.scene.length - 1; i >= 0; i -= 1) {
      const obj = this.scene[i];
      if (obj.visible === false) continue;
      if (obj.type === 'circle') {
        const dx = x - obj.x;
        const dy = y - obj.y;
        if (dx * dx + dy * dy <= obj.r * obj.r) return obj;
        continue;
      }
      if (obj.type === 'line') continue;
      const w = obj.w || 0;
      const h = obj.h || 0;
      if (x >= obj.x && x <= obj.x + w && y >= obj.y && y <= obj.y + h) return obj;
    }
    return null;
  }

  /* ---------------- run control ---------------- */

  setModules(modules = []) {
    this.modules = modules;
  }

  setBreakpoints(lines) {
    this.breakpoints = lines instanceof Set ? lines : new Set(lines || []);
  }

  /* program is an AST from compileSource(); options: { language, maxSteps } */
  start(program, options = {}) {
    this.stop();
    this.error = null;
    this.scene = [];
    this.tweens = [];
    this.handlers = {};
    this.render();

    const api = this.createApi();
    const env = new Env();
    for (const [name, value] of Object.entries(api)) {
      if (name.startsWith('__')) continue;
      env.declare(name, value);
    }
    this.env = env;

    const interpreter = new Interpreter({
      maxSteps: options.maxSteps || 2_000_000,
      timeLimitMs: options.timeLimitMs || 1200,
      breakpoints: this.breakpoints,
      loadModule: (name, line) => this.loadModule(name, line),
    });
    this.interpreter = interpreter;

    try {
      const result = interpreter.run(program, env);
      const fns = result.fns || {};
      this.handlers = {
        update: fns.on_update || null,
        draw: fns.on_draw || null,
        click: fns.on_click || null,
        hover: fns.on_hover || null,
        key: fns.on_key || null,
      };
    } catch (err) {
      if (err instanceof PauseSignal) {
        this.reportPause(err);
        return false;
      }
      this.reportError(err);
      return false;
    }

    this.mount();
    this.running = true;
    this.lastTime = 0;
    this.loopStart = performance.now();
    const animated = this.handlers.update || this.handlers.draw || this.tweens.length
      || this.gravity !== 0 || this.scene.some((obj) => obj.vx || obj.vy);
    if (animated) {
      this.raf = requestAnimationFrame((ts) => this.frame(ts));
      this.status();
    } else {
      this.render();
      this.running = false;
      this.status();
    }
    return true;
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.status();
  }

  reset() {
    this.stop();
    this.scene = [];
    this.tweens = [];
    this.handlers = {};
    this.pointer.down = false;
    this.keys.clear();
    if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
    this.status();
  }

  dispose() {
    this.stop();
    this.unmount();
    this.reset();
  }

  status() {
    this.onStatus({
      running: this.running,
      fps: Math.round(this.fps),
      objects: this.scene.length,
      ms: Math.round(this.frameMs * 100) / 100,
    });
  }

  reportError(err) {
    this.error = err;
    this.stop();
    const info = {
      message: err?.message || String(err),
      line: err?.line || null,
      name: err?.name || 'Error',
    };
    this.onError(info);
    this.status();
  }

  reportPause(signal) {
    this.stop();
    const vars = signal.env ? signal.env.snapshot() : {};
    this.onPause({ line: signal.line, vars });
    this.status();
  }

  callHandler(fn, args = []) {
    if (!fn || !this.running) return;
    try {
      this.interpreter.maxSteps = 400_000;
      this.interpreter.timeLimitMs = 40;
      this.interpreter.steps = 0;
      this.interpreter.deadline = performance.now() + 40;
      this.interpreter.callFunction(fn, args, 1);
    } catch (err) {
      if (err instanceof PauseSignal) { this.reportPause(err); return; }
      this.reportError(err);
    } finally {
      this.interpreter.maxSteps = 2_000_000;
      this.interpreter.timeLimitMs = 1200;
    }
  }

  loadModule(name, line) {
    const module = this.modules.find((item) => item.name === name || `${item.name}.dz` === name || `${item.name}.py` === name);
    if (!module) throw new ScriptError(`Module “${name}” was not found. Add it under Modules in the Logic editor.`, line);
    // Importing the compiler here keeps the cycle out of the module graph.
    const parser = module.language === 'python' ? window.__drawcodeParsePython : window.__drawcodeParseDrawzee;
    if (!parser) throw new ScriptError('Script compiler is not available.', line);
    let program;
    try {
      program = parser(module.code || '');
    } catch (err) {
      throw new ScriptError(`Module “${name}”: ${err.message}`, err.line || line);
    }
    const api = this.createApi();
    const env = new Env();
    for (const [key, value] of Object.entries(api)) {
      if (key.startsWith('__')) continue;
      env.declare(key, value);
    }
    const interpreter = new Interpreter({ loadModule: (inner, at) => this.loadModule(inner, at) });
    const result = interpreter.run(program, env);
    const exports = { ...result.fns };
    for (const [key, value] of env.vars) {
      if (key in api) continue;
      exports[key] = value;
    }
    return { exports };
  }

  /* ---------------- frame loop ---------------- */

  frame(timestamp) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((ts) => this.frame(ts));
    if (!this.lastTime) this.lastTime = timestamp;
    const raw = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;
    const dt = clampNumber(raw, 0, 0.05);
    this.fps = raw > 0 ? this.fps * 0.8 + (1 / raw) * 0.2 : this.fps;

    const started = performance.now();
    try {
      // Objects created by the previous draw handler live for one frame.
      this.scene = this.scene.filter((obj) => !obj.transient);
      if (this.handlers.update) this.callHandler(this.handlers.update, [dt]);
      this.stepPhysics(dt);
      this.stepTweens(dt);
      this.render();
      if (this.handlers.draw) {
        this.inDrawHandler = true;
        this.callHandler(this.handlers.draw, []);
        this.inDrawHandler = false;
        if (this.scene.some((obj) => obj.transient)) this.render();
      }
      if (this.scene.length > 4000) {
        this.reportError(new ScriptError('The scene has more than 4000 objects. Create objects once and animate them instead of drawing in on_update.', 1));
        return;
      }
    } catch (err) {
      this.reportError(err);
      return;
    }
    this.frameMs = performance.now() - started;
    if ((this.frameCount = (this.frameCount || 0) + 1) % 10 === 0) this.status();
  }

  stepPhysics(dt) {
    for (const obj of this.scene) {
      if (!obj.vx && !obj.vy && !this.gravity) continue;
      obj.vy = (obj.vy || 0) + this.gravity * dt;
      obj.x += (obj.vx || 0) * dt;
      obj.y += (obj.vy || 0) * dt;
    }
  }

  stepTweens(dt) {
    if (!this.tweens.length) return;
    this.tweens = this.tweens.filter((tween) => {
      if (tween.paused) return true;
      tween.elapsed += dt;
      const raw = tween.duration <= 0 ? 1 : clampNumber(tween.elapsed / tween.duration, 0, 1);
      const p = smoothstep(raw);
      for (const key of Object.keys(tween.to)) {
        const from = tween.from[key] ?? 0;
        tween.target[key] = from + (tween.to[key] - from) * p;
      }
      if (raw >= 1) { tween.done = true; tween.onDone?.(); return false; }
      return true;
    });
  }

  /* ---------------- scene objects ---------------- */

  addObject(type, props) {
    const obj = {
      type,
      x: 0, y: 0, w: 0, h: 0, r: 0,
      color: '#1a1a18', stroke: null, lineWidth: 2,
      rotation: 0, scale: 1, opacity: 1, visible: true,
      vx: 0, vy: 0,
      ...props,
      transient: this.inDrawHandler,
    };
    this.scene.push(obj);
    return obj;
  }

  render() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.width, this.height);
    for (const obj of this.scene) this.paint(obj);
  }

  paint(obj) {
    if (obj.visible === false) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = clampNumber(obj.opacity, 0, 1);
    const originX = obj.type === 'circle' ? obj.x : obj.x;
    const originY = obj.type === 'circle' ? obj.y : obj.y;
    ctx.translate(originX, originY);
    if (obj.rotation) ctx.rotate((obj.rotation * Math.PI) / 180);
    if (obj.scale !== 1) ctx.scale(obj.scale, obj.scale);
    ctx.translate(-originX, -originY);

    ctx.lineWidth = obj.lineWidth || 2;
    ctx.strokeStyle = obj.stroke || obj.color;
    ctx.fillStyle = obj.color;

    switch (obj.type) {
      case 'rect':
        if (obj.radius) {
          roundRect(ctx, obj.x, obj.y, obj.w, obj.h, obj.radius);
          ctx.fill();
          if (obj.stroke) ctx.stroke();
        } else {
          if (obj.color) ctx.fillRect(obj.x, obj.y, obj.w, obj.h);
          if (obj.stroke) ctx.strokeRect(obj.x, obj.y, obj.w, obj.h);
        }
        break;
      case 'circle':
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, Math.max(0, obj.r), 0, TAU);
        if (obj.color) ctx.fill();
        if (obj.stroke) ctx.stroke();
        break;
      case 'line':
        ctx.beginPath();
        ctx.moveTo(obj.x, obj.y);
        ctx.lineTo(obj.x2, obj.y2);
        ctx.stroke();
        break;
      case 'polygon': {
        const points = obj.points || [];
        if (points.length) {
          ctx.beginPath();
          points.forEach((point, index) => {
            const px = Array.isArray(point) ? point[0] : point.x;
            const py = Array.isArray(point) ? point[1] : point.y;
            if (index === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.closePath();
          if (obj.color) ctx.fill();
          if (obj.stroke) ctx.stroke();
        }
        break;
      }
      case 'arc':
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, Math.max(0, obj.r), obj.start || 0, obj.end || TAU);
        ctx.stroke();
        break;
      case 'text':
        ctx.font = `${obj.size || 24}px "Segoe UI", system-ui, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(String(obj.text ?? ''), obj.x, obj.y);
        break;
      case 'image': {
        const image = this.getImage(obj.src);
        if (image) ctx.drawImage(image, obj.x, obj.y, obj.w, obj.h);
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  getImage(src) {
    if (!src) return null;
    if (this.images.has(src)) {
      const image = this.images.get(src);
      return image.complete && image.naturalWidth ? image : null;
    }
    const image = new Image();
    image.onload = () => this.render();
    image.src = src;
    this.images.set(src, image);
    return null;
  }

  /* ---------------- API objects ---------------- */

  createApi() {
    const runtime = this;

    const draw = {
      __api: true,
      rect(x, y, w, h, color = '#1a1a18', options = {}) {
        return runtime.addObject('rect', { x, y, w, h, color, ...options });
      },
      circle(x, y, r, color = '#1a1a18', options = {}) {
        return runtime.addObject('circle', { x, y, r, color, ...options });
      },
      line(x1, y1, x2, y2, color = '#1a1a18', width = 2) {
        return runtime.addObject('line', { x: x1, y: y1, x2, y2, color, lineWidth: width });
      },
      polygon(x, y, radius, sides, color = '#1a1a18', options = {}) {
        let points = null;
        if (Array.isArray(x)) {
          points = x;
          color = y ?? color;
        } else {
          const count = Math.max(3, Math.round(sides || 5));
          points = Array.from({ length: count }, (_, index) => {
            const angle = (index / count) * TAU - Math.PI / 2;
            return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
          });
        }
        return runtime.addObject('polygon', { x: 0, y: 0, points, color, ...options });
      },
      text(text, x, y, size = 24, color = '#1a1a18') {
        return runtime.addObject('text', { text: String(text), x, y, size, color });
      },
      image(src, x, y, w, h) {
        return runtime.addObject('image', { src, x, y, w, h });
      },
      arc(x, y, r, start, end, color = '#1a1a18', width = 2) {
        return runtime.addObject('arc', { x, y, r, start: start || 0, end: end ?? TAU, color, lineWidth: width });
      },
      clear() {
        runtime.scene = [];
        runtime.render();
      },
      remove(obj) {
        runtime.scene = runtime.scene.filter((item) => item !== obj);
      },
    };

    const tween = (target, to, duration = 0.6) => {
      const from = {};
      for (const key of Object.keys(to)) from[key] = target[key] ?? 0;
      const entry = { target, to, from, duration, elapsed: 0, paused: false, done: false };
      runtime.tweens.push(entry);
      return entry;
    };

    const animation = {
      __api: true,
      move(target, a, b, c) {
        const opts = a && typeof a === 'object' ? a : { x: a, y: b, duration: c };
        const to = {};
        if (opts.x !== undefined) to.x = Number(opts.x);
        if (opts.y !== undefined) to.y = Number(opts.y);
        return tween(target, to, opts.duration ?? 0.6);
      },
      rotate(target, degrees, duration = 0.6) {
        const opts = degrees && typeof degrees === 'object' ? degrees : { to: degrees, duration };
        return tween(target, { rotation: Number(opts.to ?? opts.degrees ?? 0) }, opts.duration ?? 0.6);
      },
      scale(target, factor, duration = 0.6) {
        const opts = factor && typeof factor === 'object' ? factor : { to: factor, duration };
        return tween(target, { scale: Number(opts.to ?? opts.factor ?? 1) }, opts.duration ?? 0.6);
      },
      fade(target, opacity, duration = 0.6) {
        const opts = opacity && typeof opacity === 'object' ? opacity : { to: opacity, duration };
        return tween(target, { opacity: Number(opts.to ?? opts.opacity ?? 0) }, opts.duration ?? 0.6);
      },
      play(entry) {
        if (!entry || !Array.isArray(runtime.tweens)) return entry;
        entry.elapsed = 0;
        entry.paused = false;
        entry.done = false;
        if (!runtime.tweens.includes(entry)) runtime.tweens.push(entry);
        return entry;
      },
    };

    const mathApi = {
      __api: true,
      PI: Math.PI,
      TAU,
      sin: native((angle) => Math.sin(Number(angle))),
      cos: native((angle) => Math.cos(Number(angle))),
      tan: native((angle) => Math.tan(Number(angle))),
      sqrt: native((value) => Math.sqrt(Number(value))),
      abs: native((value) => Math.abs(Number(value))),
      floor: native((value) => Math.floor(Number(value))),
      ceil: native((value) => Math.ceil(Number(value))),
      round: native((value) => Math.round(Number(value))),
      min: native((a, b) => Math.min(Number(a), Number(b))),
      max: native((a, b) => Math.max(Number(a), Number(b))),
      random(min = 0, max) {
        const low = Number(min);
        if (max === undefined) return Math.random() * low;
        const high = Number(max);
        return low + Math.random() * (high - low);
      },
      clamp: native((value, min, max) => Math.min(Number(max), Math.max(Number(min), Number(value)))),
      dist: native((x1, y1, x2, y2) => Math.hypot(Number(x2) - Number(x1), Number(y2) - Number(y1))),
    };

    const input = {
      __api: true,
      get mouse_x() { return runtime.pointer.x; },
      get mouse_y() { return runtime.pointer.y; },
      get mouse_pressed() { return runtime.pointer.down; },
      get mouse_inside() { return runtime.pointer.inside; },
      key_pressed: native((key) => runtime.keys.has(String(key).toLowerCase())),
    };

    const physics = {
      __api: true,
      get gravity() { return runtime.gravity; },
      set gravity(value) { runtime.gravity = Number(value) || 0; },
      velocity(obj, vx, vy) {
        if (obj && typeof obj === 'object') {
          obj.vx = Number(vx) || 0;
          obj.vy = Number(vy) || 0;
        }
        return obj;
      },
      collides(a, b) {
        if (!a || !b) return false;
        const boxA = { x: a.x, y: a.y, w: a.w || (a.r ? a.r * 2 : 0), h: a.h || (a.r ? a.r * 2 : 0) };
        const boxB = { x: b.x, y: b.y, w: b.w || (b.r ? b.r * 2 : 0), h: b.h || (b.r ? b.r * 2 : 0) };
        if (a.type === 'circle' && a.r) { boxA.x = a.x - a.r; boxA.y = a.y - a.r; }
        if (b.type === 'circle' && b.r) { boxB.x = b.x - b.r; boxB.y = b.y - b.r; }
        return boxA.x < boxB.x + boxB.w && boxA.x + boxA.w > boxB.x
          && boxA.y < boxB.y + boxB.h && boxA.y + boxA.h > boxB.y;
      },
    };

    const events = {
      __api: true,
      on_click(handler) { runtime.handlers.click = handler; return handler; },
      on_hover(handler) { runtime.handlers.hover = handler; return handler; },
      on_update(handler) { runtime.handlers.update = handler; return handler; },
    };

    const globals = {
      print: native((...args) => {
        const text = args.map((value) => (typeof value === 'string' ? value : JSON.stringify(value))).join(' ');
        runtime.onLog(text);
        return null;
      }),
      len: native((value) => (value === null || value === undefined ? 0 : value.length ?? Object.keys(value).length)),
      range: native((start, stop) => {
        const from = stop === undefined ? 0 : Number(start);
        const to = stop === undefined ? Number(start) : Number(stop);
        const out = [];
        for (let i = from; i < to; i += 1) out.push(i);
        return out;
      }),
      keys: native((value) => (value && typeof value === 'object' ? Object.keys(value) : [])),
      str: native((value) => String(value ?? '')),
      num: native((value) => Number(value)),
      floor: native((value) => Math.floor(Number(value))),
      pow: native((a, b) => Number(a) ** Number(b)),
      width: runtime.width,
      height: runtime.height,
    };

    return { __api: true, draw, animation, input, math: mathApi, physics, events, ...globals };
  }
}

function roundRect(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
