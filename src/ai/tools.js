/* Tools the local assistant may call.

   Every tool edits the live project through the store, so each action is
   undoable with Ctrl+Z exactly like a manual edit. Tools never touch the
   network or the file system. */

import { CATALOG_BY_TYPE, createElement, elementById } from '../elements/catalog.js';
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

export const TOOLS = [
  fn('get_context', 'Read the project, the current page, its elements and the current selection. Call this before you change anything.'),
  fn('add_element', 'Add an element to the current page.', {
    type: { type: 'string', description: 'Element type, for example heading, paragraph, button, image, card, navbar.' },
    text: { type: 'string', description: 'Visible text, for elements that show text.' },
    x: { type: 'number', description: 'Left position in page pixels. Omit to centre it.' },
    y: { type: 'number', description: 'Top position in page pixels. Omit to place it below the other elements.' },
  }, ['type']),
  fn('set_element_text', 'Replace the text of an element.', {
    element_id: { type: 'string', description: 'Element id from get_context, or "selected".' },
    text: { type: 'string' },
  }, ['element_id', 'text']),
  fn('move_element', 'Move an element on the page.', {
    element_id: { type: 'string' },
    x: { type: 'number' },
    y: { type: 'number' },
  }, ['element_id', 'x', 'y']),
  fn('resize_element', 'Set the width and height of an element.', {
    element_id: { type: 'string' },
    width: { type: 'number' },
    height: { type: 'number' },
  }, ['element_id', 'width', 'height']),
  fn('rename_element', 'Rename an element in the layers list.', {
    element_id: { type: 'string' },
    name: { type: 'string' },
  }, ['element_id', 'name']),
  fn('set_element_style', 'Change colours or typography of an element.', {
    element_id: { type: 'string' },
    color: { type: 'string', description: 'Text colour, for example #1a1a18.' },
    background: { type: 'string', description: 'Background colour or transparent.' },
    font_size: { type: 'number' },
    border_radius: { type: 'number' },
    text_align: { type: 'string', enum: ['left', 'center', 'right'] },
  }, ['element_id']),
  fn('delete_element', 'Delete one element from the current page.', {
    element_id: { type: 'string' },
  }, ['element_id']),
  fn('add_page', 'Add a new empty page to the project.', {
    name: { type: 'string' },
  }, ['name']),
  fn('go_to_page', 'Switch the editor to another page.', {
    page: { type: 'string', description: 'Page id, slug or name.' },
  }, ['page']),
  fn('set_page_background', 'Set the background colour of the current page.', {
    color: { type: 'string' },
  }, ['color']),
  fn('set_device', 'Switch the canvas between desktop, tablet and mobile.', {
    device: { type: 'string', enum: ['desktop', 'tablet', 'mobile'] },
  }, ['device']),
  fn('run_preview', 'Open the live preview of the website.'),
  fn('save_project', 'Save the project to this browser.'),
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
  };
}

export function pageSnapshot(store) {
  const page = store.page;
  return {
    project: store.project.name,
    device: store.device,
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

function finish(store, ok, summary, extra = {}) {
  return { ok, summary, selection: store.selection, ...extra };
}

function number(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/* Run one tool. Always resolves: a failure comes back as { ok: false }. */
export async function runTool(name, args = {}, ctx = {}) {
  const { store, canvas } = ctx;
  if (!store) return { ok: false, summary: 'The editor is not ready.' };

  switch (name) {
    case 'get_context':
      return finish(store, true, 'Read the current page.', { context: pageSnapshot(store) });

    case 'add_element': {
      const type = String(args.type || '').toLowerCase();
      const def = CATALOG_BY_TYPE[type];
      if (!def) {
        return { ok: false, summary: `There is no element called "${type}".` };
      }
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

    case 'delete_element': {
      const target = resolveElement(store, args.element_id);
      if (!target) return { ok: false, summary: 'That element is not on the current page.' };
      const label = target.name || target.type;
      store.select([target.id]);
      store.deleteSelection();
      return finish(store, true, `Deleted “${label}”.`);
    }

    case 'add_page': {
      const name = String(args.name || '').trim() || 'Page';
      const page = createPage(name, { slug: uniqueSlug(store.project, name) });
      store.mutate((project) => {
        project.pages.push(page);
      }, { label: `Add page ${name}`, source: 'assistant', full: true });
      store.setCurrentPage(page.id);
      return finish(store, true, `Added the page “${name}”.`, { page: { id: page.id, name: page.name } });
    }

    case 'go_to_page': {
      const page = findPageRef(store.project, String(args.page || ''));
      if (!page) return { ok: false, summary: 'There is no page with that name.' };
      store.setCurrentPage(page.id);
      return finish(store, true, `Switched to “${page.name}”.`, { page: { id: page.id, name: page.name } });
    }

    case 'set_page_background': {
      const color = String(args.color || '').trim();
      if (!color) return { ok: false, summary: 'Give the page a colour.' };
      store.mutate((project, s) => {
        s.page.background = color;
      }, { label: 'Page background', source: 'assistant', full: true });
      return finish(store, true, `Set the page background to ${color}.`);
    }

    case 'set_device': {
      const device = String(args.device || '');
      if (!['desktop', 'tablet', 'mobile'].includes(device)) return { ok: false, summary: 'Choose desktop, tablet or mobile.' };
      store.setDevice(device);
      return finish(store, true, `Switched the canvas to ${device}.`);
    }

    case 'run_preview':
      ctx.openPreview?.();
      return finish(store, true, 'Opened the live preview.');

    case 'save_project':
      await ctx.save?.();
      return finish(store, true, 'Saved the project.');

    default:
      return { ok: false, summary: `There is no tool called "${name}".` };
  }
}
