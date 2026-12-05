/* JavaScript code generation from custom Blockly blocks.
   Generated code only calls the restricted, documented RC runtime API. */
import { ALL_BLOCK_DEFS, BLOCK_META } from './definitions.js';

const EVENT_TYPES = new Set(
  ALL_BLOCK_DEFS.filter((b) => b.category === 'Events').map((b) => b.type)
);

let codegenContext = { ownerId: null, ownerType: 'element', pageId: null };
let loopCounter = 0;

export function setCodegenContext(ctx) {
  codegenContext = { ...codegenContext, ...ctx };
}

export function getCodegenContext() { return codegenContext; }

function q(value) { return JSON.stringify(value === undefined ? '' : value); }
function val(block, name, fallback = '') {
  const code = generator.valueToCode(block, name, ORDER_NONE);
  return code || fallback;
}
function num(block, name, fallback = '0') {
  return val(block, name, fallback);
}
function targetOf(block, field = 'TARGET') {
  const value = block.getFieldValue(field);
  if (value === 'this') return codegenContext.ownerType === 'page' ? 'page' : codegenContext.ownerId;
  return value;
}
function pageTargetOf(block) {
  const value = block.getFieldValue('PAGE');
  if (value === 'this') return codegenContext.pageId || 'any';
  return value;
}
function eventBody(type, target, block) {
  // Event blocks are Scratch-style hats: their script hangs off the next connection.
  const next = block.getNextBlock();
  let body = '';
  if (next) {
    const code = generator.blockToCode(next);
    body = indent(Array.isArray(code) ? code[0] : code, 2);
  }
  const owner = codegenContext.ownerId;
  return `RC.on(${q(type)}, ${q(target)}, async function (event, ctx) {\n${body}}, ${q(owner)});\n`;
}
function indent(code, spaces = 2) {
  const pad = ' '.repeat(spaces);
  return String(code || '').split('\n').map((line) => (line ? pad + line : line)).join('\n');
}
function safeVar(name, fallback = 'item') {
  const cleaned = String(name || '').replace(/[^A-Za-z0-9_]/g, '_');
  if (!cleaned || /^[0-9]/.test(cleaned)) return 'v_' + (cleaned || fallback);
  return 'v_' + cleaned;
}

let generator = null;
let ORDER_NONE = 99;

export function getGenerator() {
  if (!generator && window.Blockly?.JavaScript) {
    generator = window.Blockly.JavaScript;
    ORDER_NONE = generator.ORDER_NONE ?? 99;
  }
  return generator;
}

export function installGenerators() {
  const gen = getGenerator();
  if (!gen) throw new Error('Blockly JavaScript generator is unavailable.');
  if (gen._rcInstalled) return gen;
  gen._rcInstalled = true;
  gen.INDENT = '  ';

  const F = gen.forBlock;

  /* ---------------- Events ---------------- */
  F['rc_when_clicked'] = (block) => eventBody('click', targetOf(block), block);
  F['rc_when_page_loaded'] = (block) => eventBody('pageload', pageTargetOf(block), block);
  F['rc_when_page_ready'] = (block) => eventBody('pageready', pageTargetOf(block), block);
  F['rc_when_mouse_enter'] = (block) => eventBody('mouseenter', targetOf(block), block);
  F['rc_when_mouse_leave'] = (block) => eventBody('mouseleave', targetOf(block), block);
  F['rc_when_key'] = (block) => eventBody('keypress', block.getFieldValue('KEY'), block);
  F['rc_when_submit'] = (block) => eventBody('submit', targetOf(block), block);
  F['rc_when_input_change'] = (block) => eventBody('change', targetOf(block), block);
  F['rc_when_checkbox_change'] = (block) => eventBody('change', targetOf(block), block);
  F['rc_when_page_change'] = (block) => eventBody('pagechange', pageTargetOf(block), block);
  F['rc_when_timer_start'] = (block) => eventBody('timerstart', block.getFieldValue('TIMER'), block);
  F['rc_when_timer_end'] = (block) => eventBody('timerend', block.getFieldValue('TIMER'), block);

  /* ---------------- Appearance ---------------- */
  F['rc_set_text'] = (block) => `await RC.setText(ctx, ${q(targetOf(block))}, ${val(block, 'VALUE', '""')});\n`;
  F['rc_change_text'] = (block) => `await RC.changeText(ctx, ${q(targetOf(block))}, ${val(block, 'VALUE', '""')});\n`;
  F['rc_change_background'] = (block) => `await RC.setBackground(ctx, ${q(targetOf(block))}, ${val(block, 'COLOR', '""')});\n`;
  F['rc_set_background_color'] = (block) => `await RC.setBackground(ctx, ${q(targetOf(block))}, ${q(block.getFieldValue('COLOR'))});\n`;
  F['rc_set_text_color'] = (block) => `await RC.setTextColor(ctx, ${q(targetOf(block))}, ${q(block.getFieldValue('COLOR'))});\n`;
  F['rc_change_width'] = (block) => `await RC.changeSize(ctx, ${q(targetOf(block))}, "width", ${num(block, 'VALUE', '0')});\n`;
  F['rc_change_height'] = (block) => `await RC.changeSize(ctx, ${q(targetOf(block))}, "height", ${num(block, 'VALUE', '0')});\n`;
  F['rc_change_opacity'] = (block) => `await RC.changeOpacity(ctx, ${q(targetOf(block))}, ${num(block, 'VALUE', '0')});\n`;
  F['rc_show'] = (block) => `await RC.show(ctx, ${q(targetOf(block))});\n`;
  F['rc_hide'] = (block) => `await RC.hide(ctx, ${q(targetOf(block))});\n`;
  F['rc_toggle_visibility'] = (block) => `await RC.toggle(ctx, ${q(targetOf(block))});\n`;
  F['rc_set_image'] = (block) => `await RC.setImage(ctx, ${q(targetOf(block))}, ${val(block, 'SRC', '""')});\n`;
  F['rc_set_border_color'] = (block) => `await RC.setBorderColor(ctx, ${q(targetOf(block))}, ${q(block.getFieldValue('COLOR'))});\n`;
  F['rc_change_font_size'] = (block) => `await RC.changeFontSize(ctx, ${q(targetOf(block))}, ${num(block, 'VALUE', '0')});\n`;
  F['rc_add_class'] = (block) => `await RC.addClass(ctx, ${q(targetOf(block))}, ${q(block.getFieldValue('CLASS'))});\n`;
  F['rc_remove_class'] = (block) => `await RC.removeClass(ctx, ${q(targetOf(block))}, ${q(block.getFieldValue('CLASS'))});\n`;

  /* ---------------- Actions ---------------- */
  F['rc_navigate'] = (block) => `await RC.navigate(ctx, ${q(block.getFieldValue('PAGE'))});\n`;
  F['rc_open_url'] = (block) => `await RC.openUrl(ctx, ${val(block, 'URL', '""')});\n`;
  F['rc_go_back'] = () => 'RC.goBack();\n';
  F['rc_scroll_to'] = (block) => `await RC.scrollTo(ctx, ${q(targetOf(block))});\n`;
  F['rc_scroll_top'] = () => 'RC.scrollTop();\n';
  F['rc_notify'] = (block) => `await RC.notify(ctx, ${val(block, 'MESSAGE', '""')}, ${q(block.getFieldValue('TONE'))});\n`;
  F['rc_popup'] = (block) => `await RC.popup(ctx, ${val(block, 'MESSAGE', '""')}, "info");\n`;
  F['rc_open_modal'] = (block) => `await RC.openModal(ctx, ${q(targetOf(block))});\n`;
  F['rc_close_modal'] = (block) => `await RC.closeModal(ctx, ${q(targetOf(block))});\n`;
  F['rc_enable'] = (block) => `await RC.enable(ctx, ${q(targetOf(block))});\n`;
  F['rc_disable'] = (block) => `await RC.disable(ctx, ${q(targetOf(block))});\n`;
  F['rc_focus'] = (block) => `await RC.focus(ctx, ${q(targetOf(block))});\n`;
  F['rc_submit_form'] = (block) => `await RC.submitForm(ctx, ${q(targetOf(block))});\n`;
  F['rc_clear_form'] = (block) => `await RC.clearForm(ctx, ${q(targetOf(block))});\n`;
  F['rc_copy_text'] = (block) => `await RC.copyText(ctx, ${val(block, 'TEXT', '""')});\n`;
  F['rc_download_file'] = (block) => `await RC.downloadFile(ctx, ${val(block, 'CONTENT', '""')}, ${val(block, 'FILENAME', '"download.txt"')});\n`;
  F['rc_play_sound'] = (block) => `await RC.playSound(ctx, ${q(block.getFieldValue('SRC'))});\n`;

  /* ---------------- Control ---------------- */
  F['rc_if'] = (block) => {
    const cond = val(block, 'CONDITION', 'false');
    return `if (${cond}) {\n${generator.statementToCode(block, 'DO')}}\n`;
  };
  F['rc_if_else'] = (block) => {
    const cond = val(block, 'CONDITION', 'false');
    const doCode = generator.statementToCode(block, 'DO');
    const elseCode = generator.statementToCode(block, 'ELSE');
    return `if (${cond}) {\n${doCode}} else {\n${elseCode}}\n`;
  };
  F['rc_repeat_n'] = (block) => {
    const id = `i${++loopCounter}`;
    const count = val(block, 'COUNT', '10');
    return `for (let ${id} = 0; ${id} < Math.max(0, Math.floor(Number(${count}) || 0)); ${id}++) {\n  await RC.tick(ctx);\n${generator.statementToCode(block, 'DO')}}\n`;
  };
  F['rc_repeat_until'] = (block) => {
    const cond = val(block, 'CONDITION', 'false');
    return `while (!(${cond})) {\n  await RC.tick(ctx);\n${generator.statementToCode(block, 'DO')}}\n`;
  };
  F['rc_forever'] = (block) => {
    return `while (true) {\n  await RC.tick(ctx);\n${generator.statementToCode(block, 'DO')}}\n`;
  };
  F['rc_repeat'] = (block) => {
    const id = `i${++loopCounter}`;
    const listName = block.getFieldValue('LIST') || 'list';
    const varName = safeVar(block.getFieldValue('VAR'));
    return `for (const ${varName} of RC.listItems(${q(listName)})) {\n  await RC.tick(ctx);\n${generator.statementToCode(block, 'DO')}}\n`;
  };
  F['rc_wait'] = (block) => `await RC.wait(ctx, ${num(block, 'SECONDS', '1')});\n`;
  F['rc_stop_script'] = () => 'return;\n';
  F['rc_stop_all'] = () => 'RC.stopAll(ctx);\nreturn;\n';

  /* ---------------- Logic ---------------- */
  F['rc_true'] = () => ['true', ORDER_NONE];
  F['rc_false'] = () => ['false', ORDER_NONE];
  F['rc_and'] = (block) => [`(${val(block, 'A', 'false')} && ${val(block, 'B', 'false')})`, ORDER_NONE];
  F['rc_or'] = (block) => [`(${val(block, 'A', 'false')} || ${val(block, 'B', 'false')})`, ORDER_NONE];
  F['rc_not'] = (block) => [`!(${val(block, 'VALUE', 'false')})`, ORDER_NONE];
  F['rc_equals'] = (block) => [`(String(${val(block, 'A', '""')}) === String(${val(block, 'B', '""')}))`, ORDER_NONE];
  F['rc_not_equals'] = (block) => [`(String(${val(block, 'A', '""')}) !== String(${val(block, 'B', '""')}))`, ORDER_NONE];
  F['rc_gt'] = (block) => [`(Number(${val(block, 'A', '0')}) > Number(${val(block, 'B', '0')}))`, ORDER_NONE];
  F['rc_lt'] = (block) => [`(Number(${val(block, 'A', '0')}) < Number(${val(block, 'B', '0')}))`, ORDER_NONE];
  F['rc_gte'] = (block) => [`(Number(${val(block, 'A', '0')}) >= Number(${val(block, 'B', '0')}))`, ORDER_NONE];
  F['rc_lte'] = (block) => [`(Number(${val(block, 'A', '0')}) <= Number(${val(block, 'B', '0')}))`, ORDER_NONE];
  F['rc_is_empty'] = (block) => [`RC.isEmpty(${q(targetOf(block))})`, ORDER_NONE];
  F['rc_contains_text'] = (block) => [`(String(${val(block, 'A', '""')}).indexOf(String(${val(block, 'B', '""')})) >= 0)`, ORDER_NONE];

  /* ---------------- Operators ---------------- */
  F['rc_add'] = (block) => [`(Number(${val(block, 'A', '0')}) + Number(${val(block, 'B', '0')}))`, ORDER_NONE];
  F['rc_subtract'] = (block) => [`(Number(${val(block, 'A', '0')}) - Number(${val(block, 'B', '0')}))`, ORDER_NONE];
  F['rc_multiply'] = (block) => [`(Number(${val(block, 'A', '1')}) * Number(${val(block, 'B', '1')}))`, ORDER_NONE];
  F['rc_divide'] = (block) => [`(Number(${val(block, 'A', '0')}) / (Number(${val(block, 'B', '1')}) || 1))`, ORDER_NONE];
  F['rc_modulo'] = (block) => [`(Number(${val(block, 'A', '0')}) % (Number(${val(block, 'B', '1')}) || 1))`, ORDER_NONE];
  F['rc_random'] = (block) => {
    const a = val(block, 'A', '1'); const b = val(block, 'B', '10');
    return [`(Math.floor(Math.random() * (Number(${b}) - Number(${a}) + 1)) + Number(${a}))`, ORDER_NONE];
  };
  F['rc_join'] = (block) => [`(String(${val(block, 'A', '""')}) + String(${val(block, 'B', '""')}))`, ORDER_NONE];
  F['rc_contains'] = (block) => [`(String(${val(block, 'A', '""')}).indexOf(String(${val(block, 'B', '""')})) >= 0)`, ORDER_NONE];
  F['rc_text_length'] = (block) => [`String(${val(block, 'VALUE', '""')}).length`, ORDER_NONE];
  F['rc_to_number'] = (block) => [`Number(${val(block, 'VALUE', '0')})`, ORDER_NONE];
  F['rc_round'] = (block) => [`Math.round(Number(${val(block, 'VALUE', '0')}))`, ORDER_NONE];
  F['rc_number'] = (block) => [String(Number(block.getFieldValue('NUM')) || 0), ORDER_NONE];
  F['rc_text_value'] = (block) => [q(block.getFieldValue('TEXT') || ''), ORDER_NONE];

  /* ---------------- Variables ---------------- */
  F['rc_var_create'] = (block) => `RC.declareVar(ctx, ${q(block.getFieldValue('NAME') || 'variable')}, ${val(block, 'VALUE', '0')});\n`;
  F['rc_var_set'] = (block) => `RC.varSet(ctx, ${q(block.getFieldValue('VAR'))}, ${val(block, 'VALUE', '0')});\n`;
  F['rc_var_change'] = (block) => `RC.varChange(ctx, ${q(block.getFieldValue('VAR'))}, ${val(block, 'VALUE', '1')});\n`;
  F['rc_var_get'] = (block) => [`RC.varGet(${q(block.getFieldValue('VAR'))})`, ORDER_NONE];
  F['rc_var_show'] = (block) => `await RC.setText(ctx, ${q(targetOf(block))}, RC.varGet(${q(block.getFieldValue('VAR'))}));\n`;
  F['rc_var_hide'] = (block) => `await RC.setText(ctx, ${q(targetOf(block))}, "");\n`;

  /* ---------------- Forms ---------------- */
  F['rc_get_input'] = (block) => [`RC.getValue(${q(targetOf(block))})`, ORDER_NONE];
  F['rc_set_input'] = (block) => `await RC.setValue(ctx, ${q(targetOf(block))}, ${val(block, 'VALUE', '""')});\n`;
  F['rc_validate_input'] = (block) => `RC.validateInput(ctx, ${q(targetOf(block))}, ${val(block, 'MESSAGE', '"Please fill in this field."')});\n`;
  F['rc_input_empty'] = (block) => [`RC.isEmpty(${q(targetOf(block))})`, ORDER_NONE];
  F['rc_get_selected'] = (block) => [`RC.getSelected(${q(targetOf(block))})`, ORDER_NONE];
  F['rc_check_checkbox'] = (block) => `RC.checkCheckbox(ctx, ${q(targetOf(block))}, ${block.getFieldValue('STATE') === 'true' ? 'true' : 'false'});\n`;
  F['rc_submit_form2'] = (block) => `await RC.submitForm(ctx, ${q(targetOf(block))});\n`;
  F['rc_clear_form2'] = (block) => `await RC.clearForm(ctx, ${q(targetOf(block))});\n`;
  F['rc_show_error'] = (block) => `await RC.showError(ctx, ${q(targetOf(block))}, ${val(block, 'MESSAGE', '""')});\n`;
  F['rc_show_success'] = (block) => `await RC.showSuccess(ctx, ${q(targetOf(block))}, ${val(block, 'MESSAGE', '""')});\n`;

  /* ---------------- Timing ---------------- */
  F['rc_wait_seconds'] = (block) => `await RC.wait(ctx, ${num(block, 'SECONDS', '1')});\n`;
  F['rc_start_timer'] = (block) => `RC.startTimer(ctx, ${q(block.getFieldValue('TIMER'))}, ${num(block, 'SECONDS', '0')});\n`;
  F['rc_stop_timer'] = (block) => `RC.stopTimer(ctx, ${q(block.getFieldValue('TIMER'))});\n`;
  F['rc_repeat_interval'] = (block) => {
    const seconds = num(block, 'SECONDS', '1');
    return `while (true) {\n  await RC.wait(ctx, Math.max(0.05, Number(${seconds}) || 1));\n  await RC.tick(ctx);\n${generator.statementToCode(block, 'DO')}}\n`;
  };
  F['rc_elapsed'] = (block) => [`RC.elapsed(${q(block.getFieldValue('TIMER'))})`, ORDER_NONE];

  /* ---------------- Lists ---------------- */
  F['rc_list_create'] = (block) => `RC.listCreate(ctx, ${q(block.getFieldValue('NAME'))});\n`;
  F['rc_list_add'] = (block) => `RC.listAdd(ctx, ${q(block.getFieldValue('NAME'))}, ${val(block, 'VALUE', '""')});\n`;
  F['rc_list_remove'] = (block) => `RC.listRemove(ctx, ${q(block.getFieldValue('NAME'))}, ${val(block, 'VALUE', '""')});\n`;
  F['rc_list_get'] = (block) => [`RC.listGet(${q(block.getFieldValue('NAME'))}, ${val(block, 'INDEX', '1')})`, ORDER_NONE];
  F['rc_list_length'] = (block) => [`RC.listLength(${q(block.getFieldValue('NAME'))})`, ORDER_NONE];
  F['rc_list_clear'] = (block) => `RC.listClear(ctx, ${q(block.getFieldValue('NAME'))});\n`;
  F['rc_list_contains'] = (block) => [`RC.listContains(${q(block.getFieldValue('NAME'))}, ${val(block, 'VALUE', '""')})`, ORDER_NONE];

  /* ---------------- Pages ---------------- */
  F['rc_get_current_page'] = () => ['RC.pageName()', ORDER_NONE];
  F['rc_navigate_page'] = (block) => `await RC.navigate(ctx, ${q(block.getFieldValue('PAGE'))});\n`;
  F['rc_get_page_title'] = () => ['RC.pageTitle()', ORDER_NONE];
  F['rc_set_page_title'] = (block) => `await RC.setPageTitle(ctx, ${val(block, 'TITLE', '""')});\n`;
  F['rc_get_page_slug'] = () => ['RC.pageSlug()', ORDER_NONE];

  return gen;
}

/* Generate code for a workspace. Top-level stack blocks that are not attached
   to an event run when the page is ready. */
export function generateWorkspaceCode(workspace, ctx) {
  const gen = installGenerators();
  setCodegenContext(ctx);
  try { gen.init(workspace); } catch { /* older Blockly builds */ }
  loopCounter = 0;
  const parts = [];
  const topBlocks = workspace.getTopBlocks(true);
  for (const block of topBlocks) {
    if (block.disabled) continue;
    if (block.outputConnection) continue;
    try {
      const isEvent = EVENT_TYPES.has(block.type);
      // Event hats pull their own next stack into the handler body, so don't let
      // Blockly append it a second time outside the handler.
      const code = gen.blockToCode(block, isEvent);
      const text = Array.isArray(code) ? code[0] : code;
      if (!text || !String(text).trim()) continue;
      if (isEvent) {
        parts.push(String(text));
      } else if (block.previousConnection) {
        parts.push(`RC.on("pageready", "any", async function (event, ctx) {\n${indent(text)}${''}}, ${q(ctx.ownerId)});\n`);
      }
    } catch (err) {
      console.error('[DrawCode] Code generation failed for', block.type, err);
      parts.push(`/* Could not generate ${block.type}: ${String(err.message || err).replace(/\*\//g, '')} */\n`);
    }
  }
  return parts.join('\n');
}

export function eventBlocks() { return [...EVENT_TYPES]; }

export function describeBlock(type) {
  return BLOCK_META[type] || null;
}
