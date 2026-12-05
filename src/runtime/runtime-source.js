/* The website runtime is emitted verbatim into preview and exported sites.
   Keep it dependency-free and self-contained. */
export const RUNTIME_SOURCE = String.raw`
(function () {
  'use strict';
  if (window.RC && window.RC._loaded) return;
  var SITE = window.__RC_SITE__ || {};
  var MODE = SITE.mode || 'single';
  var RC = window.RC = { _loaded: true, _started: false };
  var handlers = {};
  var varMeta = {};
  var varValues = {};
  var lists = {};
  var timers = {};
  var contexts = [];
  var modalCache = {};
  var currentPageId = SITE.currentPageId || (SITE.pages && SITE.pages[0] && SITE.pages[0].id) || null;
  var errorTimes = [];
  var MAX_LOOP_TICKS = 200000;
  var CANCEL = { name: 'DrawCodeCancel' };

  function sitePages() { return SITE.pages || []; }
  function pageById(id) { for (var i = 0; i < sitePages().length; i++) if (sitePages()[i].id === id) return sitePages()[i]; return null; }
  function pageByRef(ref) {
    if (!ref) return null;
    var s = String(ref).trim().toLowerCase();
    for (var i = 0; i < sitePages().length; i++) {
      var p = sitePages()[i];
      if (p.id === ref || String(p.slug).toLowerCase() === s || String(p.name).toLowerCase() === s) return p;
    }
    return null;
  }
  function actorName(id) {
    var meta = (SITE.elements || {})[id];
    return meta && meta.name ? meta.name : id;
  }
  function isPreview() {
    try { return document.body && document.body.getAttribute('data-rc-preview') === '1'; } catch (e) { return false; }
  }
  function postToEditor(msg) {
    if (!isPreview()) return;
    try { parent.postMessage(Object.assign({ source: 'drawcode-preview' }, msg), '*'); } catch (e) { /* ignore */ }
  }
  function reportError(err, owner) {
    if (err === CANCEL || (err && err.name === 'DrawCodeCancel')) return;
    var message = err && err.message ? err.message : String(err);
    console.error('[DrawCode]', err);
    var now = Date.now();
    errorTimes = errorTimes.filter(function (t) { return now - t < 8000; });
    if (errorTimes.length < 3) {
      errorTimes.push(now);
      RC.notify(null, 'Script error' + (owner ? ' (' + actorName(owner) + ')' : '') + ': ' + message, 'error');
    }
    postToEditor({ type: 'error', message: message, owner: owner || null });
  }

  /* ---------------- Event registry ---------------- */
  RC.on = function (type, target, fn, owner) {
    if (typeof target === 'function') { owner = fn; fn = target; target = 'any'; }
    if (!handlers[type]) handlers[type] = [];
    handlers[type].push({ type: type, target: String(target || 'any'), fn: fn, owner: owner || null, id: type + ':' + Math.random().toString(36).slice(2) });
    return handlers[type][handlers[type].length - 1].id;
  };
  RC.off = function (type, id) {
    if (!handlers[type]) return;
    handlers[type] = handlers[type].filter(function (h) { return h.id !== id; });
  };
  RC.stopAll = function (ctx) {
    for (var i = 0; i < contexts.length; i++) {
      contexts[i].cancelled = true;
      (contexts[i].waits || []).forEach(function (w) { clearTimeout(w); });
    }
    if (ctx) ctx.cancelled = true;
  };

  function makeContext(owner) {
    return { cancelled: false, ticks: 0, started: Date.now(), waits: [], owner: owner || null, id: Math.random().toString(36).slice(2) };
  }

  function runHandler(reg, payload) {
    var ctx = makeContext(reg.owner);
    contexts.push(ctx);
    if (contexts.length > 60) RC.stopAll(null);
    try {
      var result = reg.fn(payload || {}, ctx);
      if (result && typeof result.then === 'function') {
        result.catch(function (err) { reportError(err, reg.owner); }).finally(function () {
          var i = contexts.indexOf(ctx); if (i >= 0) contexts.splice(i, 1);
        });
      } else {
        var i2 = contexts.indexOf(ctx); if (i2 >= 0) contexts.splice(i2, 1);
      }
    } catch (err) {
      reportError(err, reg.owner);
      var i3 = contexts.indexOf(ctx); if (i3 >= 0) contexts.splice(i3, 1);
    }
  }

  function emit(type, target, payload) {
    var list = handlers[type];
    if (!list || !list.length) return;
    payload = payload || {};
    payload.type = type;
    payload.target = target;
    var copy = list.slice();
    for (var i = 0; i < copy.length; i++) {
      var reg = copy[i];
      if (reg.target === 'any' || reg.target === String(target)) runHandler(reg, payload);
    }
  }

  /* ---------------- Async helpers ---------------- */
  RC.tick = function (ctx) {
    ctx = ctx || makeContext(null);
    ctx.ticks++;
    if (ctx.cancelled) throw CANCEL;
    if (ctx.ticks > MAX_LOOP_TICKS) {
      throw new Error('A loop was stopped after ' + MAX_LOOP_TICKS + ' iterations. Add a "wait" block inside long loops.');
    }
    if (ctx.ticks % 40 === 0) {
      return new Promise(function (resolve) { setTimeout(resolve, 0); });
    }
    return Promise.resolve();
  };
  RC.wait = function (ctx, seconds) {
    var ms = Math.max(0, Number(seconds) || 0) * 1000;
    if (!ctx) ctx = makeContext(null);
    return new Promise(function (resolve, reject) {
      if (ctx.cancelled) return reject(CANCEL);
      var timer = setTimeout(function () {
        ctx.waits = (ctx.waits || []).filter(function (t) { return t !== timer; });
        if (ctx.cancelled) reject(CANCEL); else resolve();
      }, ms);
      ctx.waits = ctx.waits || [];
      ctx.waits.push(timer);
    });
  };

  /* ---------------- Element resolution ---------------- */
  function resolve(target) {
    if (!target) return null;
    if (target === 'page') return document.querySelector('.rc-site-page.rc-active') || document.body;
    if (target === 'body') return document.body;
    var el = document.getElementById(String(target));
    return el || null;
  }
  function requireEl(target) {
    var el = resolve(target);
    if (!el) {
      throw new Error('The element "' + actorName(target) + '" could not be found. It may have been deleted, or it lives on another page.');
    }
    return el;
  }
  RC.getEl = function (target) { return resolve(target); };

  function fieldOf(el) {
    if (!el) return null;
    if (el.matches && el.matches('input, textarea, select')) return el;
    return el.querySelector('input, textarea, select');
  }
  function textNode(el) {
    if (!el) return null;
    var type = el.getAttribute('data-rc-type');
    if (type === 'input' || type === 'textarea' || type === 'select' || type === 'search' || type === 'slider') {
      return fieldOf(el) || el;
    }
    var node = el.querySelector('[data-rc-text]');
    if (node) return node;
    if (type === 'button' || type === 'submit') return el.querySelector('[data-rc-btn]') || el;
    if (type === 'badge') return el.querySelector('span') || el;
    return el;
  }
  function setTextOf(el, value) {
    if (!el) return;
    var node = textNode(el);
    if (!node) return;
    if (node.matches && node.matches('input, textarea, select')) {
      node.value = value === null || value === undefined ? '' : String(value);
    } else {
      node.textContent = value === null || value === undefined ? '' : String(value);
    }
  }
  function getTextOf(el) {
    if (!el) return '';
    var node = textNode(el);
    if (!node) return '';
    if (node.matches && node.matches('input, textarea, select')) return node.value;
    return node.textContent || '';
  }

  function ensureField(el) {
    if (!el) return null;
    if (el.matches && el.matches('input, textarea, select')) return el;
    return el.querySelector('input, textarea, select');
  }

  /* ---------------- Appearance ---------------- */
  RC.setText = function (ctx, target, value) { setTextOf(requireEl(target), value); };
  RC.getText = function (target) { return getTextOf(resolve(target)); };
  RC.changeText = function (ctx, target, value) { var el = requireEl(target); setTextOf(el, (getTextOf(el) || '') + (value === null || value === undefined ? '' : String(value))); };
  RC.setBackground = function (ctx, target, color) {
    var el = requireEl(target);
    el.style.backgroundColor = color || '';
    if (color) el.style.backgroundImage = 'none';
  };
  RC.setTextColor = function (ctx, target, color) { requireEl(target).style.color = color || ''; };
  RC.changeSize = function (ctx, target, axis, delta) {
    var el = requireEl(target);
    var current = axis === 'width' ? el.offsetWidth : el.offsetHeight;
    var next = Math.max(1, current + (Number(delta) || 0));
    if (axis === 'width') el.style.width = next + 'px'; else el.style.height = next + 'px';
  };
  RC.setSize = function (ctx, target, axis, value) {
    var el = requireEl(target);
    var next = Math.max(1, Number(value) || 0);
    if (axis === 'width') el.style.width = next + 'px'; else el.style.height = next + 'px';
  };
  RC.changeOpacity = function (ctx, target, delta) {
    var el = requireEl(target);
    var current = el.style.opacity === '' ? 1 : Number(el.style.opacity);
    el.style.opacity = String(Math.max(0, Math.min(1, current + (Number(delta) || 0))));
  };
  RC.setOpacity = function (ctx, target, value) {
    requireEl(target).style.opacity = String(Math.max(0, Math.min(1, Number(value) || 0)));
  };
  RC.show = function (ctx, target) {
    var el = requireEl(target);
    el.style.display = '';
    el.removeAttribute('aria-hidden');
    el.removeAttribute('hidden');
  };
  RC.hide = function (ctx, target) {
    var el = requireEl(target);
    el.style.display = 'none';
    el.setAttribute('aria-hidden', 'true');
  };
  RC.toggle = function (ctx, target) {
    var el = requireEl(target);
    if (el.style.display === 'none' || getComputedStyle(el).display === 'none') RC.show(ctx, target); else RC.hide(ctx, target);
  };
  RC.setImage = function (ctx, target, src) {
    var el = requireEl(target);
    var url = RC.assetUrl(src);
    var img = el.tagName === 'IMG' ? el : el.querySelector('img');
    if (!img) {
      img = document.createElement('img');
      img.style.width = '100%'; img.style.height = '100%'; img.style.objectFit = 'cover';
      el.innerHTML = ''; el.appendChild(img);
    }
    img.src = url || '';
  };
  RC.setBorderColor = function (ctx, target, color) {
    var el = requireEl(target);
    el.style.borderColor = color || '';
    if (color) {
      var style = getComputedStyle(el);
      if (!parseFloat(style.borderTopWidth)) el.style.borderWidth = '2px';
      if (!style.borderTopStyle || style.borderTopStyle === 'none') el.style.borderStyle = 'solid';
    }
  };
  RC.changeFontSize = function (ctx, target, delta) {
    var el = requireEl(target);
    var size = parseFloat(getComputedStyle(el).fontSize) || 16;
    el.style.fontSize = Math.max(6, size + (Number(delta) || 0)) + 'px';
  };
  RC.addClass = function (ctx, target, cls) { var el = requireEl(target); String(cls || '').split(/\s+/).filter(Boolean).forEach(function (c) { el.classList.add(c); }); };
  RC.removeClass = function (ctx, target, cls) { var el = requireEl(target); String(cls || '').split(/\s+/).filter(Boolean).forEach(function (c) { el.classList.remove(c); }); };

  /* ---------------- Actions ---------------- */
  RC.navigate = function (ctx, ref) {
    var page = pageByRef(ref);
    if (!page) throw new Error('No page matches "' + ref + '".');
    if (MODE === 'multi') {
      var base = page.slug || 'index';
      window.location.href = base + '.html';
      return;
    }
    if (page.id === currentPageId) return;
    try { history.pushState(null, '', '#/' + page.slug); } catch (e) { /* ignore */ }
    activatePage(page.id);
  };
  RC.openUrl = function (ctx, url) {
    var clean = String(url || '').trim();
    if (!clean || /^javascript:/i.test(clean)) return;
    window.open(clean, '_blank', 'noopener');
  };
  RC.goBack = function () { history.back(); };
  RC.scrollTo = function (ctx, target) {
    var el = requireEl(target);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  RC.scrollTop = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  RC.notify = function (ctx, message, tone) {
    var host = document.getElementById('rc-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'rc-toast-host';
      host.className = 'rc-toast-host';
      document.body.appendChild(host);
    }
    var toast = document.createElement('div');
    toast.className = 'rc-toast rc-toast-' + (tone || 'info');
    var icon = tone === 'success' ? '✓' : tone === 'error' ? '!' : tone === 'warning' ? '!' : 'i';
    toast.innerHTML = '<span class="rc-toast-icon">' + icon + '</span><span class="rc-toast-text"></span>';
    toast.querySelector('.rc-toast-text').textContent = String(message === null || message === undefined ? '' : message);
    host.appendChild(toast);
    setTimeout(function () {
      toast.classList.add('rc-toast-out');
      setTimeout(function () { toast.remove(); }, 220);
    }, 3400);
  };
  RC.popup = RC.notify;

  function modalFor(id) {
    if (modalCache[id]) return modalCache[id];
    var marker = document.getElementById(id);
    if (!marker) return null;
    var title = marker.getAttribute('data-title') || '';
    var body = marker.getAttribute('data-body') || '';
    var button = marker.getAttribute('data-button') || 'Close';
    var overlay = document.createElement('div');
    overlay.className = 'rc-modal-overlay';
    overlay.setAttribute('data-rc-modal-for', id);
    var win = document.createElement('div');
    win.className = 'rc-modal-window';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'true');
    var close = document.createElement('button');
    close.className = 'rc-modal-close'; close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.innerHTML = '&times;';
    var h = document.createElement('h3'); h.textContent = title;
    var p = document.createElement('div'); p.className = 'rc-modal-body'; p.textContent = body;
    var foot = document.createElement('div'); foot.className = 'rc-modal-foot';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'rc-modal-action'; btn.textContent = button;
    foot.appendChild(btn); win.appendChild(close); win.appendChild(h); win.appendChild(p); win.appendChild(foot);
    overlay.appendChild(win);
    function closeModal() {
      overlay.classList.remove('is-open');
      marker.removeAttribute('data-open');
      document.body.classList.remove('rc-modal-open');
      setTimeout(function () { if (overlay.parentNode && !overlay.classList.contains('is-open')) overlay.remove(); }, 180);
      emit('modalclose', id, { modalId: id });
    }
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeModal(); });
    close.addEventListener('click', closeModal);
    btn.addEventListener('click', closeModal);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay.parentNode) closeModal();
    });
    modalCache[id] = { overlay: overlay, close: closeModal };
    return modalCache[id];
  }
  RC.openModal = function (ctx, id) {
    var modal = modalFor(id);
    if (!modal) throw new Error('Modal "' + actorName(id) + '" was not found.');
    document.body.appendChild(modal.overlay);
    modal.overlay.classList.add('is-open');
    document.body.classList.add('rc-modal-open');
    var marker = document.getElementById(id);
    if (marker) marker.setAttribute('data-open', '1');
    var btn = modal.overlay.querySelector('.rc-modal-close');
    if (btn) btn.focus();
    emit('modalopen', id, { modalId: id });
  };
  RC.closeModal = function (ctx, id) {
    var modal = modalCache[id];
    if (modal) modal.close();
  };
  function controlsIn(el) { return el ? Array.prototype.slice.call(el.querySelectorAll('button, input, select, textarea')) : []; }
  RC.enable = function (ctx, target) {
    var el = requireEl(target);
    controlsIn(el).forEach(function (c) { c.disabled = false; });
    el.removeAttribute('aria-disabled'); el.style.opacity = '';
  };
  RC.disable = function (ctx, target) {
    var el = requireEl(target);
    controlsIn(el).forEach(function (c) { c.disabled = true; });
    el.setAttribute('aria-disabled', 'true'); el.style.opacity = '0.55';
  };
  RC.focus = function (ctx, target) {
    var el = requireEl(target);
    var field = ensureField(el) || el;
    if (field.focus) field.focus();
  };
  RC.copyText = function (ctx, text) {
    var value = String(text === null || text === undefined ? '' : text);
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(value);
    var ta = document.createElement('textarea');
    ta.value = value; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove(); return Promise.resolve();
  };
  RC.downloadFile = function (ctx, content, filename) {
    var blob = new Blob([String(content === null || content === undefined ? '' : content)], { type: 'text/plain' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename || 'download.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  };
  RC.assetUrl = function (src) {
    var value = String(src || '');
    if (value.indexOf('asset:') === 0) {
      var id = value.slice(6);
      var assets = SITE.assets || {};
      return assets[id] || value;
    }
    return value;
  };
  RC.playSound = function (ctx, src) {
    var url = RC.assetUrl(src);
    if (!url) return;
    try {
      var audio = new Audio(url);
      audio.play().catch(function (err) { reportError(new Error('Audio could not play: ' + err.message)); });
    } catch (e) { reportError(e); }
  };

  /* ---------------- Forms ---------------- */
  function formOf(target) {
    var el = resolve(target);
    if (!el) return null;
    if (el.tagName === 'FORM') return el;
    var field = ensureField(el);
    if (field && field.form) return field.form;
    if (field && field.getAttribute('form')) return document.getElementById(field.getAttribute('form'));
    return null;
  }
  RC.getValue = function (target) {
    var el = resolve(target);
    if (!el) return '';
    var field = fieldOf(el) || el;
    if (field.matches && field.matches('input[type=checkbox], input[type=radio]')) return field.checked;
    if (field.tagName === 'SELECT' && field.multiple) return Array.prototype.map.call(field.selectedOptions, function (o) { return o.value; });
    return field.value !== undefined ? field.value : getTextOf(el);
  };
  RC.setValue = function (ctx, target, value) {
    var el = requireEl(target);
    var field = fieldOf(el) || el;
    if (field.matches && field.matches('input[type=checkbox], input[type=radio]')) field.checked = !!value;
    else if (field.value !== undefined) field.value = value;
    else setTextOf(el, value);
    var wrap = el.closest('[data-rc-id]');
    if (wrap) wrap.classList.remove('rc-field-invalid');
  };
  RC.isEmpty = function (target) {
    var v = RC.getValue(target);
    return v === '' || v === null || v === undefined || (Array.isArray(v) && v.length === 0) || v === false;
  };
  RC.validateInput = function (ctx, target, message) {
    var el = resolve(target);
    if (!el) return false;
    var value = RC.getValue(target);
    var valid = !(value === '' || value === null || value === undefined);
    el.classList.toggle('rc-field-invalid', !valid);
    if (!valid) RC.showError(ctx, target, message || 'Please fill in this field.');
    return valid;
  };
  RC.getSelected = function (target) {
    var el = resolve(target);
    if (!el) return '';
    var field = fieldOf(el);
    return field && field.value !== undefined ? field.value : '';
  };
  RC.checkCheckbox = function (ctx, target, checked) {
    var el = requireEl(target);
    var field = fieldOf(el);
    if (field) field.checked = !!checked;
  };
  RC.submitForm = function (ctx, target) {
    var form = formOf(target) || resolve(target);
    if (form && form.tagName === 'FORM') {
      if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
  };
  RC.clearForm = function (ctx, target) {
    var form = formOf(target) || resolve(target);
    if (form && form.tagName === 'FORM') form.reset();
    if (form) form.querySelectorAll('.rc-field-invalid').forEach(function (f) { f.classList.remove('rc-field-invalid'); });
  };
  RC.showError = function (ctx, target, message) {
    var el = resolve(target);
    if (el) { el.classList.add('rc-field-invalid'); var f = ensureField(el); if (f) f.classList.add('rc-field-invalid'); }
    RC.notify(ctx, message || 'Something needs attention.', 'error');
  };
  RC.showSuccess = function (ctx, target, message) {
    var el = resolve(target);
    if (el) { el.classList.remove('rc-field-invalid'); var f = ensureField(el); if (f) f.classList.remove('rc-field-invalid'); }
    RC.notify(ctx, message || 'Success!', 'success');
  };

  /* ---------------- Variables ---------------- */
  function keyFor(ref) {
    if (ref === null || ref === undefined) return '';
    var id = String(ref);
    var meta = varMeta[id];
    if (!meta) {
      for (var k in varMeta) {
        if (varMeta[k].name === id) { meta = varMeta[k]; id = k; break; }
      }
    }
    if (!meta) return 'name:' + id;
    if (meta.scope && meta.scope !== 'global') return meta.scope + '::' + meta.id;
    return meta.id;
  }
  RC.varGet = function (ref) {
    var key = keyFor(ref);
    return Object.prototype.hasOwnProperty.call(varValues, key) ? varValues[key] : 0;
  };
  RC.varSet = function (ctx, ref, value) {
    var key = keyFor(ref);
    varValues[key] = value;
    persistVars();
  };
  RC.varChange = function (ctx, ref, delta) {
    var key = keyFor(ref);
    var current = Number(varValues[key]) || 0;
    varValues[key] = current + (Number(delta) || 0);
    persistVars();
  };
  RC.varName = function (ref) {
    var meta = varMeta[ref];
    return meta ? meta.name : String(ref);
  };
  RC.declareVar = function (ctx, name, value) {
    var key = 'name:' + String(name);
    if (!Object.prototype.hasOwnProperty.call(varValues, key)) varValues[key] = value === undefined ? 0 : value;
    return varValues[key];
  };
  RC.displayVar = function (ctx, ref, target) {
    var value = RC.varGet(ref);
    if (target && target !== 'none') setTextOf(requireEl(target), value);
    return value;
  };
  RC.hideVar = function (ctx, ref, target) {
    if (target && target !== 'none') setTextOf(requireEl(target), '');
  };
  function initVars() {
    (SITE.variables || []).forEach(function (v) {
      varMeta[v.id] = v;
      var key = v.scope && v.scope !== 'global' ? v.scope + '::' + v.id : v.id;
      varValues[key] = v.value;
    });
    try {
      if (MODE === 'multi') {
        var stored = sessionStorage.getItem('rc.vars.' + (SITE.projectId || 'project'));
        if (stored) {
          var parsed = JSON.parse(stored);
          Object.keys(parsed).forEach(function (k) { varValues[k] = parsed[k]; });
        }
      }
    } catch (e) { /* storage may be unavailable */ }
  }
  function persistVars() {
    try {
      if (MODE === 'multi') sessionStorage.setItem('rc.vars.' + (SITE.projectId || 'project'), JSON.stringify(varValues));
    } catch (e) { /* ignore */ }
  }

  /* ---------------- Lists ---------------- */
  RC.listCreate = function (ctx, name, initial) {
    lists[String(name)] = Array.isArray(initial) ? initial.slice() : [];
  };
  RC.listAdd = function (ctx, name, value) {
    if (!lists[name]) lists[name] = [];
    lists[name].push(value);
  };
  RC.listRemove = function (ctx, name, value) {
    var list = lists[name] || [];
    var i = list.indexOf(value);
    if (i >= 0) list.splice(i, 1);
  };
  RC.listGet = function (name, index) {
    var list = lists[name] || [];
    var i = Math.max(1, Number(index) || 1) - 1;
    return list[i] === undefined ? '' : list[i];
  };
  RC.listLength = function (name) { return (lists[name] || []).length; };
  RC.listClear = function (ctx, name) { lists[name] = []; };
  RC.listContains = function (name, value) { return (lists[name] || []).indexOf(value) >= 0; };
  RC.listItems = function (name) { return (lists[name] || []).slice(); };

  /* ---------------- Timing ---------------- */
  RC.startTimer = function (ctx, name, seconds) {
    var key = String(name || 'timer');
    if (timers[key] && timers[key].handle) clearTimeout(timers[key].handle);
    var timer = { start: Date.now(), running: true, handle: null };
    timers[key] = timer;
    emit('timerstart', key, { timer: key });
    var duration = Number(seconds) || 0;
    if (duration > 0) {
      timer.handle = setTimeout(function () {
        timer.running = false;
        emit('timerend', key, { timer: key, elapsed: (Date.now() - timer.start) / 1000 });
      }, duration * 1000);
    }
  };
  RC.stopTimer = function (ctx, name) {
    var key = String(name || 'timer');
    var timer = timers[key];
    if (timer) {
      if (timer.handle) clearTimeout(timer.handle);
      timer.running = false;
      emit('timerend', key, { timer: key, elapsed: (Date.now() - timer.start) / 1000 });
    }
  };
  RC.elapsed = function (name) {
    var t = timers[String(name || 'timer')];
    return t ? (Date.now() - t.start) / 1000 : 0;
  };

  /* ---------------- Page helpers ---------------- */
  RC.pageName = function () { var p = pageById(currentPageId); return p ? p.name : ''; };
  RC.pageSlug = function () { var p = pageById(currentPageId); return p ? p.slug : ''; };
  RC.pageTitle = function () { return document.title; };
  RC.setPageTitle = function (ctx, title) { document.title = String(title || ''); };
  RC.navigatePage = RC.navigate;
  RC.pageChanged = function (ctx, ref) { RC.navigate(ctx, ref); };

  /* ---------------- Rendering/routing ---------------- */
  function activatePage(pageId, opts) {
    var pages = document.querySelectorAll('[data-rc-page]');
    for (var i = 0; i < pages.length; i++) {
      var on = pages[i].getAttribute('data-rc-page') === pageId;
      pages[i].classList.toggle('rc-active', on);
      pages[i].setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    var p = pageById(pageId);
    if (p) {
      currentPageId = p.id;
      document.title = p.title || p.name || document.title;
      document.body.setAttribute('data-page', p.slug);
      try { history.replaceState(null, '', '#/' + p.slug); } catch (e) { /* file:// may restrict */ }
    }
    if (!opts || !opts.silent) {
      emit('pagechange', pageId, { pageId: pageId, page: p });
      emit('pageload', pageId, { pageId: pageId, page: p });
      emit('pageready', pageId, { pageId: pageId, page: p });
      window.scrollTo(0, 0);
    }
    postToEditor({ type: 'page', pageId: pageId, url: '#' + (p ? p.slug : '') });
  }

  function bootPage() {
    if (MODE === 'multi') {
      var bodyPage = document.body.getAttribute('data-page');
      var page = pageByRef(bodyPage);
      currentPageId = page ? page.id : currentPageId;
      document.body.classList.add('rc-ready');
      emit('pagechange', currentPageId, { pageId: currentPageId });
      emit('pageload', currentPageId, { pageId: currentPageId });
      emit('pageready', currentPageId, { pageId: currentPageId });
      return;
    }
    var hash = '';
    try { hash = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')); } catch (e) { hash = ''; }
    var target = hash ? pageByRef(hash) : pageById(currentPageId);
    if (!target) target = pageByRef(SITE.homeSlug || 'index') || pageById(currentPageId);
    if (!target) target = sitePages()[0];
    if (target) activatePage(target.id, { silent: true });
    function routeToHash() {
      var slug = '';
      try { slug = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')); } catch (e) { slug = ''; }
      var p = pageByRef(slug) || pageById(currentPageId);
      if (p && p.id !== currentPageId) activatePage(p.id);
    }
    window.addEventListener('popstate', routeToHash);
    window.addEventListener('hashchange', routeToHash);
    // Notify page handlers after scripts have had a chance to register.
    setTimeout(function () {
      emit('pagechange', currentPageId, { pageId: currentPageId });
      emit('pageload', currentPageId, { pageId: currentPageId });
      emit('pageready', currentPageId, { pageId: currentPageId });
      postToEditor({ type: 'ready', pageId: currentPageId });
    }, 0);
  }

  /* ---------------- Carousel / tabs ---------------- */
  function carouselGo(car, index) {
    var track = car.querySelector('[data-rc-track]');
    if (!track) return;
    var slides = track.children.length;
    if (!slides) return;
    var next = ((index % slides) + slides) % slides;
    car.setAttribute('data-index', String(next));
    track.style.transform = 'translateX(-' + (next * 100) + '%)';
    var dots = car.querySelectorAll('[data-rc-dot]');
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('active', i === next);
  }
  function setupCarousels() {
    document.querySelectorAll('[data-rc-carousel]').forEach(function (car) {
      carouselGo(car, 0);
      var prev = car.querySelector('[data-rc-car-prev]');
      var next = car.querySelector('[data-rc-car-next]');
      if (prev) prev.addEventListener('click', function (e) { e.preventDefault(); carouselGo(car, Number(car.getAttribute('data-index') || 0) - 1); });
      if (next) next.addEventListener('click', function (e) { e.preventDefault(); carouselGo(car, Number(car.getAttribute('data-index') || 0) + 1); });
      car.querySelectorAll('[data-rc-dot]').forEach(function (dot) {
        dot.addEventListener('click', function () { carouselGo(car, Number(dot.getAttribute('data-rc-dot')) || 0); });
      });
      if (car.getAttribute('data-autoplay') === '1') {
        var interval = Math.max(1, Number(car.getAttribute('data-interval')) || 4) * 1000;
        setInterval(function () {
          if (!document.body.contains(car)) return;
          carouselGo(car, Number(car.getAttribute('data-index') || 0) + 1);
        }, interval);
      }
    });
  }
  document.addEventListener('click', function (e) {
    var tabBtn = e.target.closest && e.target.closest('[data-rc-tab]');
    if (tabBtn) {
      var container = tabBtn.closest('[data-rc-tabs]');
      if (container) {
        var index = tabBtn.getAttribute('data-rc-tab');
        container.querySelectorAll('[data-rc-tab]').forEach(function (b) { b.classList.toggle('active', b === tabBtn); });
        container.querySelectorAll('[data-rc-tab-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-rc-tab-panel') !== index; });
      }
    }
  });

  /* ---------------- DOM event delegation ---------------- */
  function bindEvents() {
    document.addEventListener('click', function (e) {
      var nav = e.target.closest && e.target.closest('[data-rc-nav]');
      if (nav && MODE === 'single') {
        e.preventDefault();
        var ref = nav.getAttribute('data-rc-nav');
        try { RC.navigate(null, ref); } catch (err) { reportError(err); }
      }
      var el = e.target.closest && e.target.closest('[data-rc-id]');
      if (!el) return;
      emit('click', el.id, { event: e, element: el });
    });

    document.addEventListener('change', function (e) {
      var el = e.target.closest && e.target.closest('[data-rc-id]');
      if (!el) return;
      var target = e.target;
      if (target.matches && target.matches('input[type=range]')) {
        var label = el.querySelector('[data-rc-slider-value]');
        if (label) label.textContent = target.value;
      }
      emit('change', el.id, {
        event: e,
        element: el,
        value: RC.getValue(el.id),
        checked: target.type === 'checkbox' || target.type === 'radio' ? target.checked : undefined
      });
    });

    document.addEventListener('submit', function (e) {
      var form = e.target.closest && e.target.closest('form[data-rc-id]');
      if (!form) return;
      e.preventDefault();
      var values = {};
      try { new FormData(form).forEach(function (v, k) { values[k] = v; }); } catch (err) { /* ignore */ }
      emit('submit', form.id, { event: e, form: form, values: values });
    }, true);

    document.addEventListener('mouseover', function (e) {
      var el = e.target.closest && e.target.closest('[data-rc-id]');
      if (!el) return;
      if (e.relatedTarget && el.contains(e.relatedTarget)) return;
      emit('mouseenter', el.id, { event: e, element: el });
    });
    document.addEventListener('mouseout', function (e) {
      var el = e.target.closest && e.target.closest('[data-rc-id]');
      if (!el) return;
      if (e.relatedTarget && el.contains(e.relatedTarget)) return;
      emit('mouseleave', el.id, { event: e, element: el });
    });

    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) && e.key !== 'Escape') return;
      emit('keypress', e.key, { event: e, key: e.key });
    });
  }

  RC.start = function () {
    if (RC._started) return;
    RC._started = true;
    initVars();
    bindEvents();
    setupCarousels();
    if (document.body) document.body.classList.add('rc-ready');
    bootPage();
    setTimeout(function () { setupCarousels(); }, 50);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { RC.start(); }, 0); }, { once: true });
  } else {
    setTimeout(function () { RC.start(); }, 0);
  }

  RC.reportError = reportError;
  RC.emit = emit;
})();
`;
