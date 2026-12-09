/* Tools the local assistant may call.

   Every tool edits the live project through the store, so each action is
   undoable with Ctrl+Z exactly like a manual edit. Tools never touch the
   network or the file system. */

import { CATALOG_BY_TYPE, createElement, elementById, pageOfElement } from '../elements/catalog.js';
import { addElement, findPageRef, createPage, uniqueSlug } from '../core/model.js';

const STYLE_KEYS = {
  color: 'color',
  background: 'background',
  font_size: 'fontSize',
  border_radius: 'borderRadius',
  text_align: 'textAlign',
};

const fn = (name, description, properties = {}, required = []) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, required, additionalProperties: false },
  },
});

const elementIdProp = { type: 'string', description: 'Element id from get_context, or "selected".' };

export const TOOLS = [
  /* ---- reading ---- */
  fn('get_context', 'Read the project, the current page, its elements and the current selection. Call this before you change anything.'),
  fn('search_project', 'Find text in every page. Use it before a replacement or when the user asks where something is.', {
    query: { type: 'string', description: 'Text to look for, case-insensitive.' },
  }, ['query']),

  /* ---- elements ---- */
  fn('add_element', 'Add an element to the current page.', {
    type: { type: 'string', description: 'Element type, for example heading, paragraph, button, image, card, navbar.' },
    text: { type: 'string', description: 'Visible text, for elements that show text.' },
    x: { type: 'number', description: 'Left position in page pixels. Omit to centre it.' },
    y: { type: 'number', description: 'Top position in page pixels. Omit to place it below the other elements.' },
  }, ['type']),
  fn('set_element_text', 'Replace the text of one element.', { element_id: elementIdProp, text: { type: 'string' } }, ['element_id', 'text']),
  fn('replace_text', 'Replace every occurrence of a word or phrase in all pages in one step. Reports how many were replaced.', {
    find: { type: 'string', description: 'Exact text to replace, case-sensitive.' },
    replace: { type: 'string', description: 'Replacement text. Use an empty string to delete the text.' },
  }, ['find', 'replace']),
  fn('move_element', 'Move an element on the page.', { element_id: elementIdProp, x: { type: 'number' }, y: { type: 'number' } }, ['element_id', 'x', 'y']),
  fn('resize_element', 'Set the width and height of an element.', {
    element_id: elementIdProp,
    width: { type: 'number' },
    height: { type: 'number' },
  }, ['element_id', 'width', 'height']),
  fn('rename_element', 'Rename an element in the layers list.', { element_id: elementIdProp, name: { type: 'string' } }, ['element_id', 'name']),
  fn('set_element_style', 'Change colours or typography of an element.', {
    element_id: elementIdProp,
    color: { type: 'string', description: 'Text colour, for example #1a1a18.' },
    background: { type: 'string', description: 'Background colour or transparent.' },
    font_size: { type: 'number' },
    border_radius: { type: 'number' },
    text_align: { type: 'string', enum: ['left', 'center', 'right'] },
  }, ['element_id']),
  fn('set_element_visible', 'Show or hide an element.', {
    element_id: elementIdProp,
    visible: { type: 'boolean' },
  }, ['element_id', 'visible']),
  fn('select_element', 'Select one element so the user sees it. Switches page if needed.', { element_id: elementIdProp }, ['element_id']),
  fn('duplicate_element', 'Copy an element and select the copy.', { element_id: elementIdProp }, ['element_id']),
  fn('delete_element', 'Delete one element from the current page.', { element_id: elementIdProp }, ['element_id']),

  /* ---- arranging ---- */
  fn('align_selection', 'Align the selected items to one edge of their shared box.', {
    edge: { type: 'string', enum: ['left', 'center-h', 'right', 'top', 'center-v', 'bottom'] },
  }, ['edge']),
  fn('distribute_selection', 'Give three or more selected items equal gaps.', {
    axis: { type: 'string', enum: ['horizontal', 'vertical'] },
  }, ['axis']),

  /* ---- pages and project ---- */
  fn('add_page', 'Add a new empty page to the project.', { name: { type: 'string' } }, ['name']),
  fn('go_to_page', 'Switch the editor to another page.', {
    page: { type: 'string', description: 'Page id, slug or name.' },
  }, ['page']),
  fn('rename_page', 'Rename a page. Its web address stays the same.', { page: { type: 'string' }, name: { type: 'string' } }, ['page', 'name']),
  fn('delete_page', 'Delete a page. The home page cannot be deleted.', { page: { type: 'string' } }, ['page']),
  fn('set_page_background', 'Set the background colour of the current page.', { color: { type: 'string' } }, ['color']),
  fn('set_project_name', 'Rename the whole project.', { name: { type: 'string' } }, ['name']),

  /* ---- editor ---- */
  fn('set_device', 'Switch the canvas between desktop, tablet and mobile.', {
    device: { type: 'string', enum: ['desktop', 'tablet', 'mobile'] },
  }, ['device']),
  fn('set_theme', 'Switch the editor between the light and dark interface.', {
    theme: { type: 'string', enum: ['light', 'dark'] },
  }, ['theme']),
  fn('fit_view', 'Fit the whole page into the canvas view.'),
  fn('run_preview', 'Open the live preview of the website.'),
  fn('open_export', 'Open the export dialog with the single file, ZIP and project backup options.'),
  fn('save_project', 'Save the project to this browser.'),

  /* ---- history ---- */
  fn('undo', 'Undo the last change in the project.'),
  fn('redo', 'Redo the change that was undone last.'),
];

function elementLine(el) {
  return {
    id: el.id,
    type: el.type,
    name: el.name,
    text: typeof el.props?.text === 'string' ? el.props.text.slice(0, 140) : '',
    x: Math.round(el.x || 0),
    y: Math.round(el.y || 0),
    w: Math.round(el.w || 0),
    h: Math.round(el.h || 0),
    visible: el.visible !== false,
  };
}

export function pageSnapshot(store) {
  const page = store.page;
  return {
    project: store.project.name,
    device: store.device,
    theme: store.settingsTheme,
    page: { id: page.id, name: page.name, slug: page.slug, width: page.width, height: page.height, background: page.background },
    pages: store.project.pages.map((p) => ({ id: p.id, name: p.name, slug: p.slug, home: !!p.isHome, elements: p.elements.length })),
    elements: page.elements.slice(0, 120).map(elementLine),
    selection: store.selection,
    elementTypes: Object.keys(CATALOG_BY_TYPE),
  };
}

function resolveElement(store, id) {
  if (!id) return null;
  if (id === 'selected' || id === 'selection') return store.selectedAny();
  return elementById(store.project, id);
}

function selectableBy(store, id) {
  const target = resolveElement(store, id);
  if (!target) return null;
  const page = pageOfElement(store.project, target.id);
  if (page && page.id !== store.currentPageId) store.setCurrentPage(page.id);
  return target;
}

function finish(store, ok, summary, extra = {}) {
  return { ok, summary, selection: store.selection, ...extra };
}

function number(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function textProps(el) {
  const props = el.props || {};
  return [props.text, props.brand, props.placeholder, props.alt].filter((value) => typeof value === 'string' && value);
}

/* Run one tool. Always resolves: a failure comes back as { ok: false }. */
export async function runTool(name, args = {}, ctx = {}) {
  const { store, canvas } = ctx;
  if (!store) return { ok: false, summary: 'The editor is not ready.' };

  switch (name) {
    case 'get_context':
      return finish(store, true, 'Read the current page.', { context: pageSnapshot(store) });

    case 'search_project': {
      const query = String(args.query || '').trim().toLowerCase();
      if (!query) return { ok: false, summary: 'Give a word or phrase to look for.' };
      const matches = [];
      for (const page of store.project.pages) {
        for (const el of page.elements) {
          const haystack = [el.name, ...textProps(el)].filter(Boolean).join(' ').toLowerCase();
          if (!haystack.includes(query)) continue;
          matches.push({
            page: page.name,
            page_id: page.id,
            element_id: el.id,
            name: el.name,
            text: textProps(el).join(' ').slice(0, 120),
          });
          if (matches.length >= 12) break;
        }
        if (matches.length >= 12) break;
      }
      return finish(store, true, matches.length ? `${matches.length} match${matches.length === 1 ? '' : 'es'}.` : 'No matches.', { matches });
    }

    case 'replace_text': {
      const find = String(args.find ?? '');
      if (!find) return { ok: false, summary: 'Give the text to replace.' };
      const replace = String(args.replace ?? '');
      let occurrences = 0;
      let elements = 0;
      store.mutate((project) => {
        for (const page of project.pages) {
          for (const el of page.elements) {
            const props = el.props || {};
            let touched = false;
            for (const key of ['text', 'brand', 'placeholder', 'alt']) {
              if (typeof props[key] !== 'string' || !props[key].includes(find)) continue;
              occurrences += props[key].split(find).length - 1;
              props[key] = props[key].split(find).join(replace);
              touched = true;
            }
            if (touched) elements += 1;
          }
        }
      }, { label: 'Replace text', source: 'assistant', full: true });
      if (!occurrences) return { ok: false, summary: `“${find}” was not found in any page.` };
      return finish(store, true, `Replaced ${occurrences} in ${elements} element${elements === 1 ? '' : 's'}.`, { occurrences, elements });
    }

    case 'add_element': {
      const type = String(args.type || '').toLowerCase();
      const def = CATALOG_BY_TYPE[type];
      if (!def) return { ok: false, summary: `There is no element called "${type}".` };
      const text = typeof args.text === 'string' ? args.text : '';
      const props = text && Object.prototype.hasOwnProperty.call(def.props || {}, 'text') ? { text } : {};
      const el = createElement(type, { props });
      const page = store.page;
      const bottom = page.elements.reduce((max, item) => Math.max(max, item.y + item.h), 80);
      el.x = number(args.x, Math.round((page.width - el.w) / 2));
      el.y = number(args.y, Math.round(bottom + 24));
      store.mutate((project, s) => {
        addElement(project, s.page, el);
      }, { label: `Add ${def.label}`, source: 'assistant', ids: [el.id] });
      store.select([el.id]);
      return finish(store, true, `Added a ${def.label.toLowerCase()}${text ? `: “${text.slice(0, 60)}”` : ''}.`, { element: elementLine(el) });
    }

    case 'set_element_text': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      const text = String(args.text ?? '');
      store.mutate((project) => {
        const real = elementById(project, target.id);
        if (real) real.props = { ...(real.props || {}), text };
      }, { label: 'Set text', source: 'assistant', ids: [target.id] });
      return finish(store, true, `Changed the text of “${target.name}”.`, { element: elementLine(elementById(store.project, target.id)) });
    }

    case 'move_element': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      store.mutate((project) => {
        const real = elementById(project, target.id);
        if (real) {
          real.x = number(args.x, real.x);
          real.y = number(args.y, real.y);
        }
      }, { label: 'Move element', source: 'assistant', ids: [target.id] });
      return finish(store, true, `Moved “${target.name}”.`);
    }

    case 'resize_element': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      store.mutate((project) => {
        const real = elementById(project, target.id);
        if (real) {
          real.w = Math.max(1, number(args.width, real.w));
          real.h = Math.max(1, number(args.height, real.h));
        }
      }, { label: 'Resize element', source: 'assistant', ids: [target.id] });
      return finish(store, true, `Resized “${target.name}”.`);
    }

    case 'rename_element': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      const label = String(args.name || '').trim();
      if (!label) return { ok: false, summary: 'Give the element a name.' };
      store.mutate((project) => {
        const real = elementById(project, target.id);
        if (real) real.name = label;
      }, { label: 'Rename element', source: 'assistant', ids: [target.id] });
      return finish(store, true, `Renamed the element to “${label}”.`);
    }

    case 'set_element_style': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      const patch = {};
      for (const [key, styleKey] of Object.entries(STYLE_KEYS)) {
        if (args[key] === undefined || args[key] === '') continue;
        patch[styleKey] = key === 'font_size' || key === 'border_radius' ? number(args[key], 0) : String(args[key]);
      }
      if (!Object.keys(patch).length) return { ok: false, summary: 'No style values were given.' };
      store.mutate((project) => {
        const real = elementById(project, target.id);
        if (real) real.style = { ...(real.style || {}), ...patch };
      }, { label: 'Style element', source: 'assistant', ids: [target.id] });
      return finish(store, true, `Updated the style of “${target.name}”.`);
    }

    case 'set_element_visible': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      const visible = args.visible !== false;
      store.mutate((project) => {
        const real = elementById(project, target.id);
        if (real) real.visible = visible;
      }, { label: visible ? 'Show element' : 'Hide element', source: 'assistant', ids: [target.id] });
      return finish(store, true, `${visible ? 'Showing' : 'Hid'} “${target.name}”.`);
    }

    case 'select_element': {
      const target = selectableBy(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not in the project.' };
      store.select([target.id]);
      return finish(store, true, `Selected “${target.name}”.`, { element: elementLine(target) });
    }

    case 'duplicate_element': {
      const target = selectableBy(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not in the project.' };
      store.select([target.id]);
      store.duplicateSelection(20);
      const copy = store.selectedAny();
      return finish(store, true, `Copied “${target.name}”.`, { element: copy ? elementLine(copy) : null });
    }

    case 'delete_element': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      const label = target.name || target.type;
      store.select([target.id]);
      store.deleteSelection();
      return finish(store, true, `Deleted “${label}”.`);
    }

    case 'align_selection': {
      const edge = String(args.edge || '');
      if (!['left', 'center-h', 'right', 'top', 'center-v', 'bottom'].includes(edge)) {
        return { ok: false, summary: 'Choose left, center-h, right, top, center-v or bottom.' };
      }
      if (!store.selection.length) return { ok: false, summary: 'Select something first.' };
      store.alignSelection(edge);
      return finish(store, true, `Aligned ${store.selection.length} item${store.selection.length === 1 ? '' : 's'} to ${edge}.`);
    }

    case 'distribute_selection': {
      const axis = String(args.axis || 'horizontal');
      if (!['horizontal', 'vertical'].includes(axis)) return { ok: false, summary: 'Choose horizontal or vertical.' };
      const ok = store.distributeSelection(axis);
      if (!ok) return { ok: false, summary: 'Select at least three items on the current page.' };
      return finish(store, true, `Spread ${store.selection.length} items ${axis} with even gaps.`);
    }

    case 'add_page': {
      const pageName = String(args.name || '').trim() || 'Page';
      const page = createPage(pageName, { slug: uniqueSlug(store.project, pageName) });
      store.mutate((project) => {
        project.pages.push(page);
      }, { label: `Add page ${pageName}`, source: 'assistant', full: true });
      store.setCurrentPage(page.id);
      return finish(store, true, `Added the page “${pageName}”.`, { page: { id: page.id, name: page.name } });
    }

    case 'go_to_page': {
      const page = findPageRef(store.project, String(args.page || ''));
      if (!page) return { ok: false, summary: 'There is no page with that name.' };
      store.setCurrentPage(page.id);
      return finish(store, true, `Switched to “${page.name}”.`, { page: { id: page.id, name: page.name } });
    }

    case 'rename_page': {
      const page = findPageRef(store.project, String(args.page || ''));
      if (!page) return { ok: false, summary: 'There is no page with that name.' };
      const nextName = String(args.name || '').trim();
      if (!nextName) return { ok: false, summary: 'Give the page a name.' };
      const previous = page.name;
      store.mutate((project) => {
        const real = findPageRef(project, page.id);
        if (!real) return;
        if (real.title === previous) real.title = nextName;
        real.name = nextName;
      }, { label: `Rename page to ${nextName}`, source: 'assistant', full: true });
      return finish(store, true, `Renamed the page to “${nextName}”. The web address stays ${page.isHome ? 'index' : page.slug}.`);
    }

    case 'delete_page': {
      const page = findPageRef(store.project, String(args.page || ''));
      if (!page) return { ok: false, summary: 'There is no page with that name.' };
      if (page.isHome) return { ok: false, summary: 'The home page cannot be deleted. Rename it instead.' };
      if (store.project.pages.length < 2) return { ok: false, summary: 'A project needs at least one page.' };
      const removedIds = new Set(page.elements.map((el) => el.id));
      store.mutate((project) => {
        project.pages = project.pages.filter((item) => item.id !== page.id);
        project.variables = project.variables.filter((variable) => variable.scope === 'global' || !removedIds.has(variable.scope));
      }, { label: `Delete page ${page.name}`, source: 'assistant', full: true });
      if (store.currentPageId === page.id) {
        const next = store.project.pages.find((item) => item.isHome) || store.project.pages[0];
        store.setCurrentPage(next.id);
      }
      return finish(store, true, `Deleted the page “${page.name}”.`);
    }

    case 'set_page_background': {
      const color = String(args.color || '').trim();
      if (!color) return { ok: false, summary: 'Give the page a colour.' };
      store.mutate((project, s) => {
        s.page.background = color;
      }, { label: 'Page background', source: 'assistant', full: true });
      return finish(store, true, `Set the page background to ${color}.`);
    }

    case 'set_project_name': {
      const nextName = String(args.name || '').trim();
      if (!nextName) return { ok: false, summary: 'Give the project a name.' };
      const previous = store.project.name;
      store.mutate((project) => {
        if (project.settings?.siteTitle === previous) project.settings.siteTitle = nextName;
        project.name = nextName;
      }, { label: 'Rename project', source: 'assistant', full: true });
      return finish(store, true, `Renamed the project to “${nextName}”.`);
    }

    case 'set_device': {
      const device = String(args.device || '');
      if (!['desktop', 'tablet', 'mobile'].includes(device)) return { ok: false, summary: 'Choose desktop, tablet or mobile.' };
      store.setDevice(device);
      return finish(store, true, `Switched the canvas to ${device}.`);
    }

    case 'set_theme': {
      const theme = String(args.theme || '');
      if (!['light', 'dark'].includes(theme)) return { ok: false, summary: 'Choose light or dark.' };
      store.setTheme(theme);
      return finish(store, true, `Switched the editor to the ${theme} theme.`);
    }

    case 'fit_view':
      ctx.fitView?.();
      return finish(store, true, 'Fit the page into the view.');

    case 'run_preview':
      ctx.openPreview?.();
      return finish(store, true, 'Opened the live preview.');

    case 'open_export':
      ctx.openExport?.();
      return finish(store, true, 'Opened the export dialog.');

    case 'save_project':
      await ctx.save?.();
      return finish(store, true, 'Saved the project.');

    case 'undo': {
      const ok = store.undo();
      return finish(store, ok, ok ? 'Undid the last change.' : 'There is nothing to undo.');
    }

    case 'redo': {
      const ok = store.redo();
      return finish(store, ok, ok ? 'Redid the change.' : 'There is nothing to redo.');
    }

    default:
      return { ok: false, summary: `There is no tool called "${name}".` };
  }
}
