# DrawCode

DrawCode is a complete, offline visual website builder that runs in your browser. It combines a Figma-style design canvas, real drawing tools, Scratch-style block programming, responsive previews and a one-click website exporter.

There is no backend, no account and no cloud service. Projects are saved in your browser with IndexedDB, and exported websites are plain HTML, CSS, JavaScript and SVG that work with no internet connection.

![DrawCode](https://img.shields.io/badge/runs-offline-6c5cff) ![No build step](https://img.shields.io/badge/build-none-16a37f) ![Blockly 11](https://img.shields.io/badge/Blockly-11.2.2-4f7dff)

## Quick start

Requirements: Node.js 18 or newer (only used to serve static files).

```bash
cd D:\drawcode
npm start
```

Open **http://127.0.0.1:5173** in a modern browser.

The app has **no build step**. `npm start` runs `tools/serve.js`, a small static file server. You can use any static server instead, for example `npx serve .` or a VS Code Live Server. The editor must be loaded over `http://` (browser security blocks ES modules and IndexedDB on `file://`). Exported websites work directly from `file://`.

To try the editor immediately, open the **Templates** panel and pick one of the 11 designs. The onboarding tour appears on first launch and can be skipped.

## What is included

### Design canvas

- 37 real HTML element types, not screenshots or flattened images.
- Drag from the library or click to place elements at the centre of the page.
- Multi-select with Shift-click or a marquee, then move, resize, rotate and align.
- Snapping, smart guides, grid overlay, zoom, pan, fit-to-view and nudge with the arrow keys.
- Copy, paste, duplicate, delete, group and ungroup.
- Inline text editing by double-clicking text, headings and buttons.
- Per-element name, lock, visibility, z-order and layer list.
- Undo/redo with gesture coalescing (up to 80 steps).
- Dark UI by default with a light theme toggle.

### Drawing tools

Pencil, marker, rectangle, rounded rectangle, ellipse, circle, line, arrow, polygon and drawing text. Drawings are stored as vector data and exported as real SVG. Stroke, fill, width, opacity, dashes, corner radius and polygon sides are configurable.

### Pages and responsive design

- Unlimited pages with a home page, titles, slugs, meta descriptions, duplication and deletion.
- Desktop design at 1200 px by default.
- Tablet (850 px) and mobile (390 px) previews with per-device overrides for position, size, rotation, visibility and style.
- Responsive overrides export as media queries and class rules, so the final site adapts without JavaScript layout hacks.
- Templates include derived tablet positions and deliberate mobile stacking.

### Assets and components

- Upload images, audio and video (up to 32 MB each).
- Files are stored as blobs in IndexedDB and are never uploaded to a server.
- Assign images to image elements, galleries and carousels, or use them as video posters and favicons.
- Reusable components: select elements or drawings, save them as a component, then insert copies on any page.
- Asset rename/delete and component rename/delete flows.
- Full-text search in every sidebar panel.

### Visual Logic with Blockly

The Logic editor uses the real Blockly library (vendored locally), not a mock UI.

- 11 categories and roughly 85 custom website-building blocks:
  - **Events** — page ready, click, hover, key press, form submit, input change, checkbox change, page change, timer start/end, interval tick.
  - **Appearance** — text, add text, background, colour, size, visibility, opacity, images, classes.
  - **Actions** — navigate, open/close modal, show toast, play sound, scroll to element, run another element’s script, stop scripts.
  - **Control** — if/else, repeat, repeat while, for each, wait, stop, comments.
  - **Logic** — comparisons, and/or/not, boolean values, contains, empty checks.
  - **Operators** — arithmetic, rounding, random, text join, length, case conversion, number and text literals.
  - **Variables** — create, set, change, get, show/hide variables, manage variables.
  - **Inputs & Forms** — read fields, validate, clear, set values, focus, submit.
  - **Timing** — wait, timers, start/stop timers, every-N-seconds loops.
  - **Lists & Data** — create lists, add/remove/get items, length, item loops, join/split.
  - **Pages** — go to page, current page name/slug, reload, query parameters.
- Scripts can attach to a page, an element or the whole project.
- Generated code is async and only calls the restricted `RC.*` runtime API; blocks never inject arbitrary JavaScript.
- Every handler is wrapped with cancellation and execution guards, so rapid navigation cannot run stale scripts forever.
- Infinite loops are detected and stopped with a visible error instead of freezing the tab.
- Event scripts use stable element IDs and page IDs, so renaming things does not break behaviour.
- Each script is persisted with the project and recompiled headlessly for preview and export.

### Preview, validation and export

- Live preview builds the **actual single-file export** in a sandboxed iframe, so what you test is what you ship.
- Preview supports desktop, tablet and phone sizes plus a restart button.
- Export validation checks missing pages, empty links, duplicate slugs, broken assets, unsupported form targets and Logic compile problems before allowing export.
- **Single HTML file** — one self-contained file with every page, style, script, drawing and image inlined. Open it from a USB stick or email attachment.
- **Website folder (.zip)** — separate `index.html`, page files, `styles/site.css`, `scripts/runtime.js`, `assets/` and a short README. Upload the unzipped folder to any static host.
- **Project backup (.json)** — complete editable project including pages, blocks, variables, components and asset data, for import on another machine.
- Single-file navigation uses `#/slug` hash routes; the ZIP uses real `.html` files.
- Exported sites have no external dependencies, no CDN and no analytics.

### Project management

- Autosave to IndexedDB with a visible save state, plus manual save.
- Project manager to create, open, rename, duplicate, delete, import and back up websites.
- Browser storage usage estimate.
- Restores the last open project after a reload.
- Startup recovery if a project record is damaged.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y` | Redo |
| `Ctrl/Cmd + C` / `V` / `D` | Copy / paste / duplicate |
| `Ctrl/Cmd + A` | Select all |
| `Ctrl/Cmd + G` | Group selection |
| `Ctrl/Cmd + Shift + G` | Ungroup |
| `Ctrl/Cmd + 0` | Reset zoom to 100% |
| `Ctrl/Cmd + +` / `-` | Zoom in / out |
| `Shift + 1` | Fit page to view |
| `Delete` / `Backspace` | Delete selection |
| Arrow keys | Nudge 1 px (Shift: 10 px) |
| `Escape` | Cancel drag, clear selection or close dialog |
| `V` / `H` / `P` | Select / hand / draw tool |
| `T` | Add a heading |
| `G` | Toggle grid |
| `Shift + G` | Toggle snapping |
| `?` | Open the shortcut help |
| `Ctrl/Cmd + Enter` | Open or close preview |
| `Space + drag` | Pan the canvas |
| `Ctrl/Cmd + wheel` | Zoom at the pointer |
| `Shift` while drawing | Constrain lines and regular shapes |

## Templates

The gallery ships with 11 complete multi-page designs:

Aurora SaaS, Atelier Studio, Saffron Restaurant, Inkwell Journal, Pulse Fitness, Lumen Photography, Northstar Advisory, Verdant Store, Summit Conference, Scholar Course and Kindred Nonprofit.

Each template contains a home page plus About and Contact pages where appropriate, with real copy, drawn artwork or vector accents, responsive overrides and valid export-ready structure. Loading a template replaces the current project, so export a backup first if you need to keep it.

## Project structure

```
drawcode/
├── index.html                 App shell
├── package.json
├── tools/
│   └── serve.js               Static-only local server
├── vendor/
│   ├── blockly/               Blockly 11.2.2 UMD build
│   └── jszip/                 JSZip 3.10.2
├── src/
│   ├── main.js                Bootstrap, shortcuts, wiring
│   ├── core/                  Store, model, history, utilities
│   ├── elements/              Element catalog, renderer and SVG drawings
│   ├── canvas/                Selection, drag, resize, rotate, drawing
│   ├── blocks/                Block definitions, generator, headless compile
│   ├── runtime/               Generated-site runtime (source string)
│   ├── exporter/              Validation, HTML/ZIP site builder, downloads
│   ├── storage/               IndexedDB projects and asset blobs
│   ├── templates/             Template data and layout builder
│   ├── ui/                    Panels, dialogs, logic editor, preview
│   └── styles/                Dark/light theme, layout, canvas, panels
└── tests/
    └── smoke.test.js          Browser smoke test
```

## Data, privacy and offline behaviour

- No network requests are made by the editor after the page loads. Blockly and JSZip are served from `vendor/`.
- Projects live in the `drawcode` IndexedDB database in your browser profile.
- Clearing site data removes local projects; download a project backup for anything important.
- Assets stay as blobs in IndexedDB and are embedded as data URLs in single-file exports or copied into `assets/` in ZIP exports.
- Exported sites do not call back to DrawCode or any third party.
- Generated scripts are restricted at runtime. Blocks cannot access the network, cookies or arbitrary browser APIs.

## Testing

The browser smoke test starts the local server, loads a template, adds and undoes an element, compiles a block script, checks live preview, exports a single file, opens it from `file://`, follows in-page navigation, exports a ZIP and inspects its contents.

```bash
npm install      # installs playwright-core (test-only)
npm test
```

Chrome or Edge is detected automatically on Windows, macOS and Linux. Set `CHROME_PATH` if your browser lives elsewhere:

```powershell
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm test
```

The application itself has no runtime dependencies; `npm install` is only needed for the automated browser test.

## Browser support and limits

- Built and tested with current Chrome and Edge. Recent Firefox and Safari should work; very old browsers may not support `structuredClone`, IndexedDB blobs or ES modules.
- The editor uses absolute positioning for precise visual layout. It is a design tool, not a document reflow engine. Responsive overrides are explicit per device.
- Audio is used through Logic actions; video and image uploads are supported directly.
- There is no cloud sync, multiplayer editing or server-side form processing. Forms can validate, read values and trigger scripts in the exported site.
- The static server is only a convenience for local development. It executes no project code.

## License

MIT.
