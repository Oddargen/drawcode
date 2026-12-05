/* Scratch-style block definitions for website programming. */
export const BLOCK_COLORS = {
  events: '#f7b13d',
  appearance: '#4f8cff',
  actions: '#22c1a4',
  control: '#a56bff',
  logic: '#f25f8b',
  operators: '#38bdf8',
  variables: '#ff8a3d',
  forms: '#2dd4bf',
  timing: '#eab308',
  lists: '#c084fc',
  pages: '#60a5fa',
};

/* Field context is swapped by the editor each time a workspace is opened. */
let fieldContext = {
  ownerId: null,
  ownerType: 'element',
  pageId: null,
  elements: [],
  pages: [],
  variables: [],
  assets: [],
};

export function setFieldContext(ctx) {
  fieldContext = {
    ...fieldContext,
    ...ctx,
    elements: (ctx?.elements || []).slice().sort((a, b) => (a.y || 0) - (b.y || 0)),
    pages: ctx?.pages || [],
    variables: ctx?.variables || [],
    assets: ctx?.assets || [],
  };
}

export function getFieldContext() { return fieldContext; }

function elementOptions(opts = {}) {
  const out = [['this element', 'this']];
  if (opts.page) out.push(['the page', 'page']);
  if (opts.any) out.push(['any element', 'any']);
  for (const el of fieldContext.elements.slice(0, 120)) {
    if (opts.excludeSelf && el.id === fieldContext.ownerId) continue;
    const name = (el.name || el.type || el.id).slice(0, 34);
    out.push([name, el.id]);
  }
  return out;
}

function pageOptions(opts = {}) {
  const out = [];
  if (opts.any) out.push(['any page', 'any']);
  if (opts.current) out.unshift(['this page', 'this']);
  for (const p of fieldContext.pages) out.push([p.name, p.id]);
  if (!out.length) out.push(['Home', 'this']);
  return out;
}

function variableOptions() {
  const vars = fieldContext.variables;
  if (!vars.length) return [['(no variables yet)', '']];
  return vars.map((v) => [`${v.name}${v.scope === 'global' ? '' : ' (element)'}`, v.id]);
}

function audioOptions() {
  const audio = fieldContext.assets.filter((a) => a.kind === 'audio');
  if (!audio.length) return [['(upload audio in Assets)', '']];
  return audio.map((a) => [a.name, `asset:${a.id}`]);
}

const KEYS = [
  ['any key', 'any'], ['Enter', 'Enter'], ['Escape', 'Escape'], ['Space', ' '],
  ['Arrow Up', 'ArrowUp'], ['Arrow Down', 'ArrowDown'], ['Arrow Left', 'ArrowLeft'], ['Arrow Right', 'ArrowRight'],
  ['A', 'a'], ['B', 'b'], ['C', 'c'], ['D', 'd'], ['E', 'e'], ['F', 'f'], ['G', 'g'], ['H', 'h'],
  ['I', 'i'], ['J', 'j'], ['K', 'k'], ['L', 'l'], ['M', 'm'], ['N', 'n'], ['O', 'o'], ['P', 'p'],
  ['Q', 'q'], ['R', 'r'], ['S', 's'], ['T', 't'], ['U', 'u'], ['V', 'v'], ['W', 'w'], ['X', 'x'],
  ['Y', 'y'], ['Z', 'z'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'],
  ['6', '6'], ['7', '7'], ['8', '8'], ['9', '9'],
];

function b(type, label, help, json) {
  return { type, label, help, json: { type, ...json } };
}

const EVENTS = [
  b('rc_when_clicked', 'When clicked', 'Runs the blocks below whenever the chosen element is clicked.', {
    message0: 'when %1 is clicked', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_page_loaded', 'When page loads', 'Runs when a page is loaded or opened by navigation.', {
    message0: 'when %1 loads', args0: [{ type: 'field_dropdown', name: 'PAGE', options: () => pageOptions({ any: true, current: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_page_ready', 'When page is ready', 'Runs after the page has loaded and the website is ready.', {
    message0: 'when %1 is ready', args0: [{ type: 'field_dropdown', name: 'PAGE', options: () => pageOptions({ any: true, current: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_mouse_enter', 'When mouse enters', 'Runs when the pointer moves onto the chosen element.', {
    message0: 'when mouse enters %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: false }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_mouse_leave', 'When mouse leaves', 'Runs when the pointer leaves the chosen element.', {
    message0: 'when mouse leaves %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: false }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_key', 'When key pressed', 'Runs when a keyboard key is pressed anywhere on the page.', {
    message0: 'when key %1 is pressed', args0: [{ type: 'field_dropdown', name: 'KEY', options: KEYS }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_submit', 'When form submitted', 'Runs when a form is submitted. Choose "any element" to listen to every form.', {
    message0: 'when form %1 is submitted', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_input_change', 'When input changes', 'Runs when the value of an input, textarea or dropdown changes.', {
    message0: 'when input %1 changes', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_checkbox_change', 'When checkbox changes', 'Runs when a checkbox or radio button is toggled.', {
    message0: 'when checkbox %1 changes', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_page_change', 'When page changes', 'Runs when the website navigates to another page.', {
    message0: 'when page changes to %1', args0: [{ type: 'field_dropdown', name: 'PAGE', options: () => pageOptions({ any: true }) }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_timer_start', 'When timer starts', 'Runs when a named timer starts.', {
    message0: 'when timer %1 starts', args0: [{ type: 'field_input', name: 'TIMER', text: 'timer' }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
  b('rc_when_timer_end', 'When timer ends', 'Runs when a named timer reaches its duration or is stopped.', {
    message0: 'when timer %1 ends', args0: [{ type: 'field_input', name: 'TIMER', text: 'timer' }],
    nextStatement: null, hat: 'cap', colour: BLOCK_COLORS.events,
  }),
];

const APPEARANCE = [
  b('rc_set_text', 'Set text', 'Replaces the text of an element. Use the element dropdown to target another element.', {
    message0: 'set text of %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ page: true }) }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_change_text', 'Change text', 'Adds to the end of an element\'s existing text.', {
    message0: 'change text of %1 by %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ page: true }) }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_change_background', 'Change background', 'Sets an element\'s background color from a value. You can drop a color value here.', {
    message0: 'set background of %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ page: true }) }, { type: 'input_value', name: 'COLOR' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_set_background_color', 'Set background color', 'Sets an element\'s background to a chosen color.', {
    message0: 'set background color of %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ page: true }) }, { type: 'field_colour', name: 'COLOR', colour: '#6c5cff' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_set_text_color', 'Set text color', 'Changes the text color of an element.', {
    message0: 'set text color of %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ page: true }) }, { type: 'field_colour', name: 'COLOR', colour: '#111827' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_change_width', 'Change width', 'Increases or decreases an element\'s width by a number of pixels. Use a negative number to shrink.', {
    message0: 'change width of %1 by %2 px',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_change_height', 'Change height', 'Increases or decreases an element\'s height by a number of pixels.', {
    message0: 'change height of %1 by %2 px',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_change_opacity', 'Change opacity', 'Adds to or subtracts from an element\'s opacity. Values are between 0 and 1.', {
    message0: 'change opacity of %1 by %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_show', 'Show element', 'Makes a hidden element visible.', {
    message0: 'show %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_hide', 'Hide element', 'Hides an element without deleting it.', {
    message0: 'hide %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_toggle_visibility', 'Toggle visibility', 'Shows the element if it is hidden, and hides it if it is visible.', {
    message0: 'toggle visibility of %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_set_image', 'Set image', 'Changes the image source of an image or gallery element.', {
    message0: 'set image of %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'SRC' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_set_border_color', 'Set border color', 'Changes an element\'s border color and adds a border if needed.', {
    message0: 'set border color of %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'field_colour', name: 'COLOR', colour: '#6c5cff' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_change_font_size', 'Change font size', 'Increases or decreases the font size of an element by pixels.', {
    message0: 'change font size of %1 by %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_add_class', 'Add CSS class', 'Adds one or more CSS classes to an element.', {
    message0: 'add class %2 to %1',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'field_input', name: 'CLASS', text: 'highlight' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
  b('rc_remove_class', 'Remove CSS class', 'Removes one or more CSS classes from an element.', {
    message0: 'remove class %2 from %1',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'field_input', name: 'CLASS', text: 'highlight' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.appearance,
  }),
];

const ACTIONS = [
  b('rc_navigate', 'Navigate to page', 'Moves the visitor to another page of this website.', {
    message0: 'navigate to page %1', args0: [{ type: 'field_dropdown', name: 'PAGE', options: () => pageOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_open_url', 'Open URL', 'Opens a web address in a new browser tab.', {
    message0: 'open URL %1', args0: [{ type: 'input_value', name: 'URL' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_go_back', 'Go back', 'Returns the visitor to the previous browser history entry.', {
    message0: 'go back in browser history', previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_scroll_to', 'Scroll to element', 'Smoothly scrolls the page so the chosen element is visible.', {
    message0: 'scroll to %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_scroll_top', 'Scroll to top', 'Smoothly scrolls the page back to the top.', {
    message0: 'scroll to top', previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_notify', 'Show notification', 'Shows a small toast notification at the corner of the page.', {
    message0: 'show notification %1 type %2',
    args0: [{ type: 'input_value', name: 'MESSAGE' }, { type: 'field_dropdown', name: 'TONE', options: [['info', 'info'], ['success', 'success'], ['warning', 'warning'], ['error', 'error']] }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_popup', 'Show popup', 'Shows a popup message. Popups are the same friendly toast messages used by notifications.', {
    message0: 'show popup %1', args0: [{ type: 'input_value', name: 'MESSAGE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_open_modal', 'Open modal', 'Opens a modal element. Choose the modal you want to display.', {
    message0: 'open modal %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_close_modal', 'Close modal', 'Closes a modal that is currently open.', {
    message0: 'close modal %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_enable', 'Enable element', 'Enables a disabled button or form field.', {
    message0: 'enable %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_disable', 'Disable element', 'Disables a button or form field so it cannot be used.', {
    message0: 'disable %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_focus', 'Focus element', 'Puts the text cursor into an input element.', {
    message0: 'focus %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_submit_form', 'Submit form', 'Submits a form, exactly as if the visitor pressed its submit button.', {
    message0: 'submit form %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_clear_form', 'Clear form', 'Resets all of the fields inside a form.', {
    message0: 'clear form %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_copy_text', 'Copy text', 'Copies text to the visitor\'s clipboard.', {
    message0: 'copy %1 to clipboard', args0: [{ type: 'input_value', name: 'TEXT' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_download_file', 'Download file', 'Downloads a text file containing the given content.', {
    message0: 'download %1 as file %2',
    args0: [{ type: 'input_value', name: 'CONTENT' }, { type: 'input_value', name: 'FILENAME' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
  b('rc_play_sound', 'Play sound', 'Plays an audio asset. Upload audio files in the Assets panel first.', {
    message0: 'play sound %1', args0: [{ type: 'field_dropdown', name: 'SRC', options: () => audioOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.actions,
  }),
];

const CONTROL = [
  b('rc_if', 'If', 'Runs the blocks inside only when the condition is true.', {
    message0: 'if %1 then %2',
    args0: [{ type: 'input_value', name: 'CONDITION' }, { type: 'input_statement', name: 'DO' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_if_else', 'If / else', 'Runs one set of blocks when the condition is true, and another when it is false.', {
    message0: 'if %1 then %2 else %3',
    args0: [{ type: 'input_value', name: 'CONDITION' }, { type: 'input_statement', name: 'DO' }, { type: 'input_statement', name: 'ELSE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_repeat', 'Repeat for each', 'Runs the blocks once for every item in a list.', {
    message0: 'repeat for each %1 in list %2',
    args0: [{ type: 'field_input', name: 'VAR', text: 'item' }, { type: 'field_input', name: 'LIST', text: 'list' }],
    message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_repeat_n', 'Repeat N times', 'Runs the blocks a fixed number of times.', {
    message0: 'repeat %1 times %2',
    args0: [{ type: 'input_value', name: 'COUNT' }, { type: 'input_statement', name: 'DO' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_repeat_until', 'Repeat until', 'Runs the blocks over and over until the condition becomes true.', {
    message0: 'repeat until %1 %2',
    args0: [{ type: 'input_value', name: 'CONDITION' }, { type: 'input_statement', name: 'DO' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_forever', 'Forever', 'Runs the blocks forever. It is stopped when all scripts are stopped or the page closes.', {
    message0: 'forever %1', args0: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_wait', 'Wait', 'Pauses this script for a number of seconds.', {
    message0: 'wait %1 seconds', args0: [{ type: 'input_value', name: 'SECONDS' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_stop_script', 'Stop this script', 'Stops the script that is currently running.', {
    message0: 'stop this script', previousStatement: null, colour: BLOCK_COLORS.control,
  }),
  b('rc_stop_all', 'Stop all scripts', 'Stops every running script on the page.', {
    message0: 'stop all scripts', previousStatement: null, colour: BLOCK_COLORS.control,
  }),
];

const LOGIC = [
  b('rc_true', 'True', 'A value that is always true.', {
    message0: 'true', output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_false', 'False', 'A value that is always false.', {
    message0: 'false', output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_and', 'And', 'True only when both values are true.', {
    message0: '%1 and %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_or', 'Or', 'True when at least one value is true.', {
    message0: '%1 or %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_not', 'Not', 'Reverses true and false.', {
    message0: 'not %1', args0: [{ type: 'input_value', name: 'VALUE' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_equals', 'Equal to', 'True when two values are the same.', {
    message0: '%1 = %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_not_equals', 'Not equal to', 'True when two values are different.', {
    message0: '%1 ≠ %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_gt', 'Greater than', 'True when the first number is greater than the second.', {
    message0: '%1 > %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_lt', 'Less than', 'True when the first number is smaller than the second.', {
    message0: '%1 < %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_gte', 'Greater than or equal', 'True when the first number is greater than or equal to the second.', {
    message0: '%1 ≥ %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_lte', 'Less than or equal', 'True when the first number is smaller than or equal to the second.', {
    message0: '%1 ≤ %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_is_empty', 'Is empty', 'True when an input, textarea or dropdown has no value.', {
    message0: '%1 is empty', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
  b('rc_contains_text', 'Contains', 'True when the first piece of text contains the second.', {
    message0: '%1 contains %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.logic,
  }),
];

const OPERATORS = [
  b('rc_add', 'Add', 'Adds two numbers together.', {
    message0: '%1 + %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_subtract', 'Subtract', 'Subtracts the second number from the first.', {
    message0: '%1 − %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_multiply', 'Multiply', 'Multiplies two numbers.', {
    message0: '%1 × %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_divide', 'Divide', 'Divides the first number by the second.', {
    message0: '%1 ÷ %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_modulo', 'Modulo', 'Returns the remainder after division.', {
    message0: '%1 mod %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_random', 'Random number', 'Picks a random whole number between two values (inclusive).', {
    message0: 'pick random %1 to %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_join', 'Join text', 'Joins two values together as text.', {
    message0: 'join %1 %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'String', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_contains', 'Contains text', 'True when the first text contains the second text.', {
    message0: '%1 contains %2', args0: [{ type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.operators,
  }),
  b('rc_text_length', 'Text length', 'Counts the number of characters in a piece of text.', {
    message0: 'length of %1', args0: [{ type: 'input_value', name: 'VALUE' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_to_number', 'Convert to number', 'Turns text into a number.', {
    message0: 'convert %1 to number', args0: [{ type: 'input_value', name: 'VALUE' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_round', 'Round number', 'Rounds a number to the nearest whole number.', {
    message0: 'round %1', args0: [{ type: 'input_value', name: 'VALUE' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_number', 'Number', 'A number value.', {
    message0: '%1', args0: [{ type: 'field_number', name: 'NUM', value: 1 }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
  b('rc_text_value', 'Text', 'A piece of text. Type anything you like.', {
    message0: '%1', args0: [{ type: 'field_input', name: 'TEXT', text: 'Hello' }],
    output: 'String', outputShape: 2, colour: BLOCK_COLORS.operators,
  }),
];

const VARIABLES = [
  b('rc_var_create', 'Create variable', 'Creates a variable at runtime if it does not already exist. Variables created in the Variables panel are available in the dropdowns.', {
    message0: 'create variable %1 = %2',
    args0: [{ type: 'field_input', name: 'NAME', text: 'score' }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.variables,
  }),
  b('rc_var_set', 'Set variable', 'Sets a variable to a new value.', {
    message0: 'set %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'VAR', options: variableOptions }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.variables,
  }),
  b('rc_var_change', 'Change variable', 'Adds a number to a variable.', {
    message0: 'change %1 by %2',
    args0: [{ type: 'field_dropdown', name: 'VAR', options: variableOptions }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.variables,
  }),
  b('rc_var_get', 'Get variable', 'Reads the value of a variable.', {
    message0: 'value of %1', args0: [{ type: 'field_dropdown', name: 'VAR', options: variableOptions }],
    output: 'String', outputShape: 2, colour: BLOCK_COLORS.variables,
  }),
  b('rc_var_show', 'Show variable', 'Displays a variable\'s value inside a text element.', {
    message0: 'show variable %1 in %2',
    args0: [{ type: 'field_dropdown', name: 'VAR', options: variableOptions }, { type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.variables,
  }),
  b('rc_var_hide', 'Hide variable', 'Clears a variable\'s value from a text element.', {
    message0: 'hide variable %1 from %2',
    args0: [{ type: 'field_dropdown', name: 'VAR', options: variableOptions }, { type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.variables,
  }),
];

const FORMS = [
  b('rc_get_input', 'Get input value', 'Reads the current value of an input. Works with checkboxes too.', {
    message0: 'value of input %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    output: 'String', outputShape: 2, colour: BLOCK_COLORS.forms,
  }),
  b('rc_set_input', 'Set input value', 'Puts a value into an input, textarea, checkbox or dropdown.', {
    message0: 'set input %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'VALUE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
  b('rc_validate_input', 'Validate input', 'Checks that an input is not empty and shows an error if it is.', {
    message0: 'validate input %1 with message %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'input_value', name: 'MESSAGE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
  b('rc_input_empty', 'Input is empty', 'True when an input has no value.', {
    message0: 'input %1 is empty', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.forms,
  }),
  b('rc_get_selected', 'Get selected option', 'Reads the selected value from a dropdown or select element.', {
    message0: 'selected option of %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }],
    output: 'String', outputShape: 2, colour: BLOCK_COLORS.forms,
  }),
  b('rc_check_checkbox', 'Set checkbox', 'Checks or unchecks a checkbox.', {
    message0: 'set checkbox %1 to %2',
    args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions() }, { type: 'field_dropdown', name: 'STATE', options: [['checked', 'true'], ['unchecked', 'false']] }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
  b('rc_submit_form2', 'Submit form', 'Submits a form element.', {
    message0: 'submit form %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
  b('rc_clear_form2', 'Clear form', 'Clears every field in a form.', {
    message0: 'clear form %1', args0: [{ type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
  b('rc_show_error', 'Display error', 'Shows an error message and highlights a field.', {
    message0: 'show error %1 for %2',
    args0: [{ type: 'input_value', name: 'MESSAGE' }, { type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
  b('rc_show_success', 'Display success', 'Shows a success message and clears any field error.', {
    message0: 'show success %1 for %2',
    args0: [{ type: 'input_value', name: 'MESSAGE' }, { type: 'field_dropdown', name: 'TARGET', options: () => elementOptions({ any: true }) }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.forms,
  }),
];

const TIMING = [
  b('rc_wait_seconds', 'Wait seconds', 'Pauses this script for a number of seconds.', {
    message0: 'wait %1 seconds', args0: [{ type: 'input_value', name: 'SECONDS' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.timing,
  }),
  b('rc_start_timer', 'Start timer', 'Starts a named timer. Give it a duration in seconds, or 0 to time manually.', {
    message0: 'start timer %1 for %2 seconds',
    args0: [{ type: 'field_input', name: 'TIMER', text: 'timer' }, { type: 'input_value', name: 'SECONDS' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.timing,
  }),
  b('rc_stop_timer', 'Stop timer', 'Stops a named timer and triggers "when timer ends".', {
    message0: 'stop timer %1', args0: [{ type: 'field_input', name: 'TIMER', text: 'timer' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.timing,
  }),
  b('rc_repeat_interval', 'Repeat every interval', 'Repeats the blocks inside every N seconds until scripts are stopped.', {
    message0: 'repeat every %1 seconds %2',
    args0: [{ type: 'input_value', name: 'SECONDS' }, { type: 'input_statement', name: 'DO' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.timing,
  }),
  b('rc_elapsed', 'Elapsed time', 'Returns how many seconds have passed since a timer started.', {
    message0: 'elapsed time of timer %1', args0: [{ type: 'field_input', name: 'TIMER', text: 'timer' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.timing,
  }),
];

const LISTS = [
  b('rc_list_create', 'Create list', 'Creates an empty list, replacing any list with the same name.', {
    message0: 'create list %1', args0: [{ type: 'field_input', name: 'NAME', text: 'list' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.lists,
  }),
  b('rc_list_add', 'Add to list', 'Adds an item to the end of a list.', {
    message0: 'add %1 to list %2',
    args0: [{ type: 'input_value', name: 'VALUE' }, { type: 'field_input', name: 'NAME', text: 'list' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.lists,
  }),
  b('rc_list_remove', 'Remove from list', 'Removes the first matching item from a list.', {
    message0: 'remove %1 from list %2',
    args0: [{ type: 'input_value', name: 'VALUE' }, { type: 'field_input', name: 'NAME', text: 'list' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.lists,
  }),
  b('rc_list_get', 'Get list item', 'Gets an item from a list. Item numbers start at 1.', {
    message0: 'item %1 of list %2',
    args0: [{ type: 'input_value', name: 'INDEX' }, { type: 'field_input', name: 'NAME', text: 'list' }],
    output: 'String', outputShape: 2, colour: BLOCK_COLORS.lists,
  }),
  b('rc_list_length', 'List length', 'Counts the items in a list.', {
    message0: 'length of list %1', args0: [{ type: 'field_input', name: 'NAME', text: 'list' }],
    output: 'Number', outputShape: 2, colour: BLOCK_COLORS.lists,
  }),
  b('rc_list_clear', 'Clear list', 'Removes every item from a list.', {
    message0: 'clear list %1', args0: [{ type: 'field_input', name: 'NAME', text: 'list' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.lists,
  }),
  b('rc_list_contains', 'List contains', 'True when a list contains an item.', {
    message0: 'list %1 contains %2',
    args0: [{ type: 'field_input', name: 'NAME', text: 'list' }, { type: 'input_value', name: 'VALUE' }],
    output: 'Boolean', outputShape: 1, colour: BLOCK_COLORS.lists,
  }),
];

const PAGES = [
  b('rc_get_current_page', 'Current page', 'The name of the page the visitor is on.', {
    message0: 'current page', output: 'String', outputShape: 2, colour: BLOCK_COLORS.pages,
  }),
  b('rc_navigate_page', 'Go to page', 'Navigates to another page. This is the same action as "Navigate to page".', {
    message0: 'go to page %1', args0: [{ type: 'field_dropdown', name: 'PAGE', options: () => pageOptions() }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.pages,
  }),
  b('rc_get_page_title', 'Page title', 'The current title shown in the browser tab.', {
    message0: 'page title', output: 'String', outputShape: 2, colour: BLOCK_COLORS.pages,
  }),
  b('rc_set_page_title', 'Set page title', 'Changes the title shown in the browser tab.', {
    message0: 'set page title to %1', args0: [{ type: 'input_value', name: 'TITLE' }],
    previousStatement: null, nextStatement: null, colour: BLOCK_COLORS.pages,
  }),
  b('rc_get_page_slug', 'Page URL name', 'The short URL name of the current page (for example "about").', {
    message0: 'page URL name', output: 'String', outputShape: 2, colour: BLOCK_COLORS.pages,
  }),
];

export const BLOCK_CATEGORIES = [
  { id: 'events', label: 'Events', colour: BLOCK_COLORS.events, blocks: EVENTS, description: 'Start a script when something happens on your website.' },
  { id: 'appearance', label: 'Appearance', colour: BLOCK_COLORS.appearance, blocks: APPEARANCE, description: 'Change how elements look: text, colors, size and visibility.' },
  { id: 'actions', label: 'Actions', colour: BLOCK_COLORS.actions, blocks: ACTIONS, description: 'Make things happen: navigate, open modals, notify and more.' },
  { id: 'control', label: 'Control', colour: BLOCK_COLORS.control, blocks: CONTROL, description: 'Repeat blocks, make decisions and wait.' },
  { id: 'logic', label: 'Logic', colour: BLOCK_COLORS.logic, blocks: LOGIC, description: 'Compare values and combine true/false conditions.' },
  { id: 'operators', label: 'Operators', colour: BLOCK_COLORS.operators, blocks: OPERATORS, description: 'Math and text building blocks, plus number and text values.' },
  { id: 'variables', label: 'Variables', colour: BLOCK_COLORS.variables, blocks: VARIABLES, description: 'Store values like scores, names and themes.', buttons: [{ text: '＋  Create variable…', callbackKey: 'CREATE_VARIABLE' }, { text: '⚙  Manage variables…', callbackKey: 'MANAGE_VARIABLES' }] },
  { id: 'forms', label: 'Inputs & Forms', colour: BLOCK_COLORS.forms, blocks: FORMS, description: 'Read, validate and clear form fields.' },
  { id: 'timing', label: 'Timing', colour: BLOCK_COLORS.timing, blocks: TIMING, description: 'Timers, waits and repeated intervals.' },
  { id: 'lists', label: 'Lists & Data', colour: BLOCK_COLORS.lists, blocks: LISTS, description: 'Work with lists of items.' },
  { id: 'pages', label: 'Pages', colour: BLOCK_COLORS.pages, blocks: PAGES, description: 'Read and change page information.' },
];

export const ALL_BLOCK_DEFS = BLOCK_CATEGORIES.flatMap((category) =>
  category.blocks.map((block) => ({ ...block, category: category.label, colour: category.colour }))
);

export const BLOCK_META = Object.fromEntries(ALL_BLOCK_DEFS.map((block) => [block.type, block]));

let defined = false;
export function defineBlocks() {
  if (defined) return;
  if (!window.Blockly) throw new Error('Blockly failed to load.');
  const json = ALL_BLOCK_DEFS.map((block) => ({ ...block.json, tooltip: block.help }));
  window.Blockly.common.defineBlocksWithJsonArray(json);
  defined = true;
}
