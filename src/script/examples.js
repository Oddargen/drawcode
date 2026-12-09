/* Starter scripts for both languages, shown in the Logic editor. */

const BOUNCE_DRAWZEE = `// Bounce: a ball that follows gravity and the walls.
const W = width;
const H = height;
const ball = draw.circle(W / 2, 120, 34, "#1a1a18");

let vx = 220;
let vy = 0;

physics.gravity = 900;

on_update(dt) {
  ball.x = ball.x + vx * dt;
  ball.y = ball.y + vy * dt;
  vy = vy + physics.gravity * dt;

  if (ball.x < ball.r) { ball.x = ball.r; vx = -vx; }
  if (ball.x > W - ball.r) { ball.x = W - ball.r; vx = -vx; }
  if (ball.y > H - ball.r) { ball.y = H - ball.r; vy = -vy * 0.82; }
}

on_click(x, y) {
  ball.x = x;
  ball.y = y;
  print("Moved the ball to", x, y);
}
`;

const BOUNCE_PYTHON = `# Bounce: the same scene in Python.
W = width
H = height
ball = draw.circle(W / 2, 120, 34, "#1a1a18")

vx = 220
vy = 0

physics.gravity = 900


def on_update(dt):
    ball.x = ball.x + vx * dt
    ball.y = ball.y + vy * dt
    vy = vy + physics.gravity * dt

    if ball.x < ball.r:
        ball.x = ball.r
        vx = -vx
    if ball.x > W - ball.r:
        ball.x = W - ball.r
        vx = -vx
    if ball.y > H - ball.r:
        ball.y = H - ball.r
        vy = -vy * 0.82


def on_click(x, y):
    ball.x = x
    ball.y = y
    print("Moved the ball to", x, y)
`;

const SHAPES_DRAWZEE = `// A small poster drawn with the API.
draw.rect(80, 80, 320, 320, "#f1f0ec", { radius: 24 });
draw.circle(240, 240, 110, "#1a1a18");
draw.line(80, 440, 400, 440, "#9b9a95", 2);

const title = draw.text("Drawzee", 80, 480, 44, "#1a1a18");
animation.fade(title, 0.2, 2);
animation.fade(title, 1, 2);

draw.polygon(720, 240, 120, 6, "#1f6c9f");
draw.arc(720, 240, 160, 0, math.PI * 1.2, "#1a1a18", 4);
draw.text("A tiny language for drawing", 80, 560, 22, "#787774");
`;

const SHAPES_PYTHON = `# A small poster drawn with the API.
draw.rect(80, 80, 320, 320, "#f1f0ec", { "radius": 24 })
draw.circle(240, 240, 110, "#1a1a18")
draw.line(80, 440, 400, 440, "#9b9a95", 2)
draw.text("Python in DrawCode", 80, 480, 40, "#1a1a18")
draw.polygon(720, 240, 120, 6, "#1f6c9f")
draw.arc(720, 240, 160, 0, 3.6, "#1a1a18", 4)
print("Shapes drawn", len(range(3)))
`;

const WAVE_DRAWZEE = `// A wave made from animated bars.
const bars = [];
const base = height - 120;

for (let i = 0; i < 18; i = i + 1) {
  const bar = draw.rect(60 + i * 32, base, 20, 40, "#1a1a18");
  bars.push(bar);
}

let t = 0;

on_update(dt) {
  t = t + dt;
  for (let i = 0; i < bars.length; i = i + 1) {
    const wave = math.sin(t * 2 + i * 0.45);
    bars[i].h = 40 + math.clamp(wave, -1, 1) * 120 + 120;
    bars[i].y = base - bars[i].h;
  }
}
`;

export const EXAMPLES = {
  drawzee: [
    { id: 'shapes', label: 'Poster shapes', code: SHAPES_DRAWZEE },
    { id: 'bounce', label: 'Bouncing ball', code: BOUNCE_DRAWZEE },
    { id: 'wave', label: 'Sine wave bars', code: WAVE_DRAWZEE },
  ],
  python: [
    { id: 'shapes', label: 'Poster shapes', code: SHAPES_PYTHON },
    { id: 'bounce', label: 'Bouncing ball', code: BOUNCE_PYTHON },
  ],
};

export const DEFAULT_SNIPPETS = {
  drawzee: `// Drawzee runs on the stage to the right.
// Every shape you create is kept and painted each frame.

const card = draw.rect(80, 80, 320, 200, "#f1f0ec", { radius: 18 });
const title = draw.text("Hello from Drawzee", 104, 112, 28, "#1a1a18");

let t = 0;

on_update(dt) {
  t = t + dt;
  card.y = 80 + math.sin(t * 2) * 12;
  title.y = card.y + 32;
}
`,
  python: `# Python runs on the stage to the right.
# This is a subset of Python: no classes, no standard library.

card = draw.rect(80, 80, 320, 200, "#f1f0ec", { "radius": 18 })
title = draw.text("Hello from Python", 104, 112, 28, "#1a1a18")

t = 0


def on_update(dt):
    t = t + dt
    card.y = 80 + math.sin(t * 2) * 12
    title.y = card.y + 32
`,
};
