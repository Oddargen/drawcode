/* Compiles saved Blockly workspaces into JavaScript for preview and export.
   Uses an off-screen Blockly workspace so code can be generated without opening
   the Logic editor. */
import { defineBlocks, setFieldContext } from './definitions.js';
import { installGenerators, generateWorkspaceCode } from './generator.js';

let headless = null;

function getHeadlessWorkspace() {
  if (headless) return headless;
  if (!window.Blockly) throw new Error('Blockly is not loaded.');
  defineBlocks();
  installGenerators();
  headless = new window.Blockly.Workspace();
  return headless;
}

export function compileWorkspaceState(state, ctx = {}) {
  if (!state || !state.blocks || !state.blocks.blocks || !state.blocks.blocks.length) return '';
  const workspace = getHeadlessWorkspace();
  try {
    workspace.clear();
    window.Blockly.serialization.workspaces.load(state, workspace);
    return generateWorkspaceCode(workspace, ctx);
  } catch (err) {
    console.error('[DrawCode] Could not compile workspace', err);
    return `RC.reportError(new Error(${JSON.stringify('A Logic workspace could not be compiled: ' + (err.message || err))}));\n`;
  } finally {
    try { workspace.clear(); } catch { /* ignore */ }
  }
}

/* Compile every workspace in the project.
   Returns { global, pages: {pageId: code}, elements: {elementId: code} }. */
export function compileProjectScripts(project) {
  const out = { global: '', pages: {}, elements: {} };
  const pages = project.pages.map((p) => ({ id: p.id, name: p.name, slug: p.slug }));
  const allElements = project.pages.flatMap((p) => p.elements).map((el) => ({
    id: el.id, name: el.name || el.type, type: el.type, x: el.x, y: el.y,
  }));
  const base = {
    pages, variables: project.variables || [], assets: project.assets || [],
  };
  setFieldContext({ ...base, ownerId: null, ownerType: 'global', pageId: null, elements: allElements });
  out.global = compileWorkspaceState(project.globalScripts?.workspace, {
    ownerId: null,
    ownerType: 'global',
    pageId: null,
  });
  for (const page of project.pages) {
    setFieldContext({
      ...base,
      ownerId: page.id,
      ownerType: 'page',
      pageId: page.id,
      elements: page.elements.map((el) => ({ id: el.id, name: el.name || el.type, type: el.type, x: el.x, y: el.y })),
    });
    out.pages[page.id] = compileWorkspaceState(page.scripts?.workspace, {
      ownerId: page.id,
      ownerType: 'page',
      pageId: page.id,
    });
    for (const el of page.elements) {
      setFieldContext({
        ...base,
        ownerId: el.id,
        ownerType: 'element',
        pageId: page.id,
        elements: page.elements.map((e) => ({ id: e.id, name: e.name || e.type, type: e.type, x: e.x, y: e.y })),
      });
      const code = compileWorkspaceState(el.scripts?.workspace, {
        ownerId: el.id,
        ownerType: 'element',
        pageId: page.id,
      });
      if (code) out.elements[el.id] = code;
    }
  }
  return out;
}

export function projectHasScripts(project) {
  if (project.globalScripts?.workspace) return true;
  for (const page of project.pages) {
    if (page.scripts?.workspace) return true;
    for (const el of page.elements) if (el.scripts?.workspace) return true;
  }
  return false;
}
