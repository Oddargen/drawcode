# Drawzee and Python scripts in DrawCode

The Logic panel has three modes: **Blocks** (Blockly), **Drawzee** and **Python**.
Drawzee and Python share one graphics API, one stage and one set of events, so a
drawing behaves the same in both languages. Each language keeps its own code.

## Drawzee

Drawzee is a small language built for DrawCode. The syntax is close to
JavaScript, so it stays familiar, but the runtime is held to a small, safe core.

```text
// shapes are created once and painted on every frame
const card = draw.rect(80, 80, 320, 200, "#f1f0ec", { radius: 18 });
let t = 0;

on_update(dt) {
  t = t + dt;
  card.y = 80 + math.sin(t * 2) * 12;
}

on_click(pointer_x, pointer_y) {
  draw.circle(pointer_x, pointer_y, 18, "#e4694b");
}
```

### Syntax

| Feature | Example |
| --- | --- |
| Variable | `let speed = 5;` |
| Constant | `const gravity = 980;` |
| Condition | `if (speed > 3) { … } else { … }` |
| While loop | `while (i < 10) { i = i + 1; }` |
| For loop | `for (let i = 0; i < 10; i = i + 1) { … }` |
| For each | `for (item in items) { … }` |
| Function | `fn wave(amplitude) { return math.sin(t) * amplitude; }` |
| Event | `on_update(dt) { … }` |
| Array | `let points = [[0, 0], [40, 0], [20, 30]];` |
| Object | `let style = { color: "#1a1a18", radius: 12 };` |
| Import | `import "helpers.dz";` or `import { wave } from "helpers.dz";` |
| Comment | `// one line` or `/* block */` |

Statements end with `;`. Blocks use `{ }`. `let` makes a variable, `const` makes
a constant, and assigning to a constant stops with an error.

### Events

| Event | Arguments | Runs |
| --- | --- | --- |
| `on_update(dt)` | `dt` seconds since the last frame | Before every frame |
| `on_draw()` | none | During every frame, after `on_update` |
| `on_click(x, y)` | Pointer position on the stage | When the stage is clicked |
| `on_key(key)` | Key name, for example `"a"` | When a key is pressed |
| `on_hover(x, y)` | Pointer position | While the pointer moves over the stage |

A script can also return a value from a function. `return` leaves a function,
`break` and `continue` work inside loops.

## Drawing API

Every `draw` call adds a shape to the stage. Shapes stay until you remove them,
so a script usually creates shapes once and then changes their properties.

| Call | Signature | Notes |
| --- | --- | --- |
| `draw.rect` | `(x, y, w, h, color, options)` | `options`: `radius`, `rotation`, `opacity`, `stroke` |
| `draw.circle` | `(x, y, r, color, options)` | `x` and `y` are the centre |
| `draw.line` | `(x1, y1, x2, y2, color, width)` | |
| `draw.polygon` | `(x, y, r, sides, color)` or `(points, color)` | Points are `[[x, y], …]` |
| `draw.text` | `(text, x, y, size, color)` | `x` and `y` are the baseline start |
| `draw.image` | `(src, x, y, w, h)` | `src` is a URL or data URI |
| `draw.arc` | `(x, y, r, start, end, color, width)` | Angles in radians |
| `draw.remove` | `(shape)` | Deletes one shape |
| `draw.clear` | `()` | Clears the stage |

Each call returns the shape object, so you can change `x`, `y`, `w`, `h`,
`rotation`, `opacity`, `color` and more later. Shapes created inside `on_draw`
live for one frame only; this is how you draw trails or particles.

## Animation API

| Call | Signature | Notes |
| --- | --- | --- |
| `animation.move` | `(shape, x, y, duration, options)` | `easing`: `"linear"`, `"ease"`, `"bounce"` |
| `animation.rotate` | `(shape, degrees, duration)` | Adds to the current rotation |
| `animation.scale` | `(shape, factor, duration)` | Scales width and height |
| `animation.fade` | `(shape, opacity, duration)` | `0` to `1` |
| `animation.play` | `(tween)` | Restarts a finished tween |

Tweens run on the frame loop. `dt` is measured in seconds, so `duration` is also
in seconds.

## Input and events

| Name | Type | Notes |
| --- | --- | --- |
| `input.mouse_x` | number | Pointer x on the page |
| `input.mouse_y` | number | Pointer y on the page |
| `input.mouse_pressed` | boolean | True while the pointer is down |
| `input.key_pressed("a")` | boolean | True while that key is held |
| `events.on_click(fn)` | function | Registers a click handler from code |
| `events.on_hover(fn)` | function | Registers a hover handler from code |

The `on_click`, `on_hover` and `on_key` blocks at the top level are the simpler
way to listen; `events.*` is for handlers you build at run time.

## Math API

| Call | Notes |
| --- | --- |
| `math.sin(x)`, `math.cos(x)` | Radians |
| `math.sqrt(x)` | Square root |
| `math.random()` | `0` to `1`; `math.random(10)` gives `0` to `10` |
| `math.clamp(value, min, max)` | Keeps a value inside a range |

Global helpers are also available: `floor()`, `pow(a, b)`, `str()`, `num()`, `len()` and `range()`.

## Physics API

| Name | Notes |
| --- | --- |
| `physics.gravity` | Downward acceleration per second, default `0` |
| `physics.velocity(shape, vx, vy)` | Stores a velocity on the shape |
| `physics.collides(a, b)` | True when two shapes overlap |

Set `physics.gravity` to a number inside `on_update` and give shapes a velocity
to get falling motion. A shape with velocity also needs a position update, or use
`animation.move`.

## Python

DrawCode runs a **Python subset**, not CPython. It is written for this editor, so
it keeps the indentation-based syntax, the data types and the common statements,
and shares the whole Drawzee API.

Supported: `print`, variables, `if`/`elif`/`else`, `while`, `for … in range()`,
`for … in list`, `def`, `return`, `break`, `continue`, lists, dicts, comparisons,
`and`/`or`/`not`, `+=` and the other compound assignments, `upper()`/`lower()`
on strings, `len`, `str`, `int`, `range`, and `import` of project modules.

Not supported: classes, decorators, generators, exceptions, `global` and
`nonlocal`, `lambda`, pattern matching, and the real Python standard library.
`import math` and similar do not load a Python module; the math functions are
always available as `math.sin()` and so on.

Assignment declares a name when it does not exist yet. Inside a function, an
assignment to a name that exists outside the function updates the outer name.

## Limits and safety

Both runtimes are sandboxed:

- No DOM, no `fetch`, no storage, no file access. Scripts only reach the API.
- Every run has a step budget (2,000,000 steps) and a time limit (1.2 s for a run,
  40 ms per frame handler). A runaway loop stops with an error instead of freezing
  the editor.
- The stage holds at most 4,000 shapes; extra shapes are dropped with a warning.
- Handlers run inside the frame loop and never block the renderer. A handler that
  exceeds its 40 ms budget is stopped.

## Debugging

- Click a line number to set or remove a breakpoint.
- **Debug** runs the script and pauses when it reaches a breakpoint. The Variables
  tab shows the names in scope at that line.
- A pause is a snapshot: **Continue** by running again. The runtime does not resume
  from the paused line.
- Errors show the line and a message next to the editor and in the Problems tab.
- The status bar shows frames per second, shape count and frame time.

## Modules

Modules live in the **Modules** tab of the script editor. Each module has a name,
a language and its own code. Import them from a script:

```text
import "helpers.dz";              // helpers.wave()
import { wave } from "helpers.dz"; // wave()
```

A module runs once per import and its top-level `fn` and `const` declarations are
exported.

## Examples

The Examples list in the toolbar loads a full script: shapes, bounce, wave and
particles for Drawzee, and shapes and bounce for Python. All examples run as they
are.

## Where scripts run

Scripts run in the Logic editor's own stage. They are saved with the project and
travel with it. They do not run inside the exported website yet; export still uses
the compiled Logic blocks for behaviour.
