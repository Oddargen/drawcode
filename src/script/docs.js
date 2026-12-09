/* Signatures and descriptions for autocomplete and the docs panel. */

export const API_DOCS = [
  { label: 'draw.rect', insert: 'draw.rect(x, y, w, h, color)', detail: 'Rectangle', doc: 'Draw a rectangle. Returns the shape, so you can animate it.' },
  { label: 'draw.circle', insert: 'draw.circle(x, y, r, color)', detail: 'Circle', doc: 'Draw a circle at the centre point.' },
  { label: 'draw.line', insert: 'draw.line(x1, y1, x2, y2, color)', detail: 'Line', doc: 'Draw a straight line between two points.' },
  { label: 'draw.polygon', insert: 'draw.polygon(x, y, radius, sides, color)', detail: 'Polygon', doc: 'Draw a regular polygon, or pass a list of [x, y] points.' },
  { label: 'draw.text', insert: 'draw.text(text, x, y, size, color)', detail: 'Text', doc: 'Draw a line of text. The origin is the top left corner.' },
  { label: 'draw.image', insert: 'draw.image(src, x, y, w, h)', detail: 'Image', doc: 'Draw an image from a data URL or a URL that the page can load.' },
  { label: 'draw.arc', insert: 'draw.arc(x, y, r, start, end, color)', detail: 'Arc', doc: 'Draw an arc. Angles are in radians.' },
  { label: 'draw.clear', insert: 'draw.clear()', detail: 'Clear', doc: 'Remove every shape from the stage.' },
  { label: 'draw.remove', insert: 'draw.remove(shape)', detail: 'Remove one shape', doc: 'Remove a single shape that you created earlier.' },
  { label: 'animation.move', insert: 'animation.move(shape, x, y, duration)', detail: 'Move', doc: 'Glide a shape to a new position. Duration is in seconds.' },
  { label: 'animation.rotate', insert: 'animation.rotate(shape, degrees, duration)', detail: 'Rotate', doc: 'Turn a shape to an angle in degrees.' },
  { label: 'animation.scale', insert: 'animation.scale(shape, factor, duration)', detail: 'Scale', doc: 'Grow or shrink a shape.' },
  { label: 'animation.fade', insert: 'animation.fade(shape, opacity, duration)', detail: 'Fade', doc: 'Change the opacity of a shape between 0 and 1.' },
  { label: 'animation.play', insert: 'animation.play(tween)', detail: 'Play a tween', doc: 'Start an animation again that you stored in a variable.' },
  { label: 'input.mouse_x', insert: 'input.mouse_x', detail: 'Mouse x', doc: 'Pointer position across the stage, in pixels.' },
  { label: 'input.mouse_y', insert: 'input.mouse_y', detail: 'Mouse y', doc: 'Pointer position down the stage, in pixels.' },
  { label: 'input.mouse_pressed', insert: 'input.mouse_pressed', detail: 'Mouse down', doc: 'True while a mouse button is held on the stage.' },
  { label: 'input.key_pressed', insert: 'input.key_pressed("a")', detail: 'Key down', doc: 'True while a key is held. Use lower case letters and names like "arrowleft".' },
  { label: 'events.on_click', insert: 'events.on_click(handler)', detail: 'Click event', doc: 'Run a function when the stage is clicked. It receives x, y and the shape under the pointer.' },
  { label: 'events.on_hover', insert: 'events.on_hover(handler)', detail: 'Hover event', doc: 'Run a function when the pointer moves over a shape.' },
  { label: 'math.sin', insert: 'math.sin(angle)', detail: 'Sine', doc: 'Sine of an angle in radians.' },
  { label: 'math.cos', insert: 'math.cos(angle)', detail: 'Cosine', doc: 'Cosine of an angle in radians.' },
  { label: 'math.sqrt', insert: 'math.sqrt(value)', detail: 'Square root', doc: 'Square root of a number.' },
  { label: 'math.random', insert: 'math.random(min, max)', detail: 'Random number', doc: 'Random number between min and max. With one value, between 0 and that value.' },
  { label: 'math.clamp', insert: 'math.clamp(value, min, max)', detail: 'Clamp', doc: 'Keep a number inside a range.' },
  { label: 'math.dist', insert: 'math.dist(x1, y1, x2, y2)', detail: 'Distance', doc: 'Distance between two points.' },
  { label: 'physics.gravity', insert: 'physics.gravity = 400', detail: 'Gravity', doc: 'Downward force per second, applied to shapes with a velocity.' },
  { label: 'physics.velocity', insert: 'physics.velocity(shape, vx, vy)', detail: 'Velocity', doc: 'Give a shape a speed in pixels per second.' },
  { label: 'physics.collides', insert: 'physics.collides(shape_a, shape_b)', detail: 'Collision', doc: 'True when two shapes overlap.' },
  { label: 'print', insert: 'print(value)', detail: 'Print', doc: 'Write a line to the Output panel.' },
  { label: 'range', insert: 'range(10)', detail: 'Range', doc: 'A list of numbers, for for loops.' },
  { label: 'len', insert: 'len(list)', detail: 'Length', doc: 'Number of items in a list, or characters in text.' },
];

export const KEYWORD_DOCS = [
  { label: 'let', insert: 'let name = value', detail: 'Variable', doc: 'Declare a variable that you can change later.' },
  { label: 'const', insert: 'const name = value', detail: 'Constant', doc: 'Declare a value that never changes.' },
  { label: 'fn', insert: 'fn name(a, b) {\n  \n}', detail: 'Function', doc: 'Declare a function. Call it by name later.' },
  { label: 'if', insert: 'if (condition) {\n  \n}', detail: 'Condition', doc: 'Run a block when the condition is true.' },
  { label: 'for', insert: 'for (let i = 0; i < 10; i = i + 1) {\n  \n}', detail: 'Loop', doc: 'Repeat a block. Use for item in list to walk a list.' },
  { label: 'while', insert: 'while (condition) {\n  \n}', detail: 'While loop', doc: 'Repeat while the condition stays true.' },
  { label: 'import', insert: 'import { helper } from "module"', detail: 'Import', doc: 'Bring names from a module that you added in the Logic editor.' },
];

export const EVENT_HELP = [
  { label: 'on_update', insert: 'on_update(dt) {\n  \n}', detail: 'Every frame', doc: 'Called before each frame with the time since the last frame in seconds.' },
  { label: 'on_draw', insert: 'on_draw() {\n  \n}', detail: 'Draw every frame', doc: 'Called after the shapes are painted. Shapes you create here last one frame.' },
  { label: 'on_click', insert: 'on_click(x, y) {\n  \n}', detail: 'Stage click', doc: 'Called when the stage is clicked.' },
];

export function docsFor(language = 'drawzee') {
  const base = [...API_DOCS];
  if (language === 'drawzee') return [...base, ...KEYWORD_DOCS, ...EVENT_HELP];
  return [
    ...base.filter((item) => item.label !== 'let' && item.label !== 'const'),
    { label: 'def', insert: 'def name(a, b):\n    ', detail: 'Function', doc: 'Declare a function with an indented body.' },
    { label: 'if', insert: 'if condition:\n    ', detail: 'Condition', doc: 'Run an indented block when the condition is true.' },
    { label: 'for', insert: 'for item in items:\n    ', detail: 'Loop', doc: 'Walk a list or a range().' },
    { label: 'while', insert: 'while condition:\n    ', detail: 'While loop', doc: 'Repeat while the condition stays true.' },
    ...EVENT_HELP.map((item) => ({
      ...item,
      insert: item.insert.replace('on_update(dt) {', 'def on_update(dt):').replace('on_draw() {', 'def on_draw():').replace('on_click(x, y) {', 'def on_click(x, y):'),
    })),
  ];
}

export function completionsFor(source, language) {
  const words = new Set();
  for (const match of String(source).matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) words.add(match[0]);
  const known = docsFor(language).map((item) => item.label);
  return [...new Set([...known, ...words])];
}
