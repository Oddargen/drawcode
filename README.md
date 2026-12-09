<p align="center">
  <img src="docs/banner.png" alt="DrawCode — design websites, add logic, ship offline" width="100%">
</p>

<h1 align="center">DrawCode</h1>

<p align="center">
  <strong>A local-first visual website builder with a Figma-style canvas, real Blockly programming and standalone HTML export.</strong>
</p>

<p align="center">
  <a href="https://gggff123.github.io/drawcode/"><img src="https://img.shields.io/badge/try_it-live-16a37f?style=flat-square" alt="Live demo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/gggff123/drawcode?style=flat-square&color=6c5cff" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/runs-offline-6c5cff?style=flat-square" alt="Runs offline">
  <img src="https://img.shields.io/badge/build-none-16a37f?style=flat-square" alt="No build step">
  <img src="https://img.shields.io/badge/Blockly-11.2.2-4f7dff?style=flat-square" alt="Blockly 11.2.2">
  <a href="https://github.com/gggff123/drawcode/stargazers"><img src="https://img.shields.io/github/stars/gggff123/drawcode?style=flat-square&color=f0a92e" alt="GitHub stars"></a>
  <a href="https://github.com/gggff123/drawcode/releases"><img src="https://img.shields.io/github/v/release/gggff123/drawcode?style=flat-square&color=6c5cff" alt="Latest release"></a>
  <a href="https://github.com/gggff123/drawcode/actions/workflows/smoke.yml"><img src="https://github.com/gggff123/drawcode/actions/workflows/smoke.yml/badge.svg?branch=main" alt="Smoke test status"></a>
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FOddargen%2Fdrawcode"><img src="https://img.shields.io/badge/deploy-vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Deploy to Vercel"></a>
  <a href="#docker"><img src="https://img.shields.io/badge/deploy-docker-2496ed?style=flat-square&logo=docker&logoColor=white" alt="Deploy with Docker"></a>
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="#desktop-app">Desktop app</a> ·
  <a href="#features">Features</a> ·
  <a href="#local-assistant">Local assistant</a> ·
  <a href="#export-and-validation">Export</a> ·
  <a href="#testing">Testing</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

DrawCode is a complete visual website builder that runs entirely in your browser. Design on a real canvas, draw vector artwork, wire interactions with Scratch-style blocks, preview desktop/tablet/mobile, then export a site that works with **no internet connection**.

There is no backend, no account and no cloud service. Projects are saved locally with IndexedDB, Blockly and JSZip are vendored into the repository, and exported websites are plain HTML, CSS, JavaScript and SVG.

> **Try the live demo:** [gggff123.github.io/drawcode](https://gggff123.github.io/drawcode/) — projects are stored in your browser, not on a server.

## Why DrawCode

- **A real editor, not a mockup.** 37 HTML element types, true vector drawings, multi-select, resize, rotate, zoom, snapping, guides, layers, components, assets and undo/redo.
- **Real Blockly.** The exact Blockly library, vendored locally, with 11 categories of custom website blocks, variables, loops, waits, timers and cancellation.
- **Responsive by design.** Per-device positions, sizes, styles and visibility that compile to normal media queries.
- **One file or one folder.** Export a single self-contained `.html` file, a hostable ZIP, or a complete editable project backup.
- **Genuinely offline.** No CDN, no analytics, no telemetry, no runtime dependencies, no build step.
- **Publish when you are ready.** Send the page to Netlify from the toolbar and get a free `your-name.netlify.app` link.
- **Preview equals export.** The preview iframe loads the actual single-file export, so interactions you test are the ones you ship.

## Screenshots

![DrawCode editor](docs/screenshots/editor.png)

| Templates | Visual Logic |
| --- | --- |
| ![Template gallery](docs/screenshots/templates.png) | ![Blockly logic editor](docs/screenshots/logic.png) |

| Drawzee scripting | Python scripting |
| --- | --- |
| ![Drawzee editor with a live stage](docs/screenshots/drawzee.png) | ![Python editor with a live stage](docs/screenshots/python.png) |

| Live preview | Export |
| --- | --- |
| ![Live preview](docs/screenshots/preview.png) | ![Export dialog](docs/screenshots/export.png) |

| Tablet canvas (850 px) | Mobile canvas (390 px) |
| --- | --- |
| ![Tablet canvas](docs/screenshots/tablet.png) | ![Mobile canvas](docs/screenshots/mobile.png) |

## Quick start

Requirements: **Node.js 18+** — only used to serve static files.

```bash
git clone https://github.com/gggff123/drawcode.git
cd drawcode
npm start
```

Open **http://127.0.0.1:5173**.

There is **no build step and no install step for the app**. `npm start` runs `tools/serve.js`, a tiny static file server. Any static server works, for example `npx serve .` or the VS Code Live Server extension.

The editor must be loaded over `http://` because browsers block ES modules and IndexedDB on `file://`. **Exported websites have no such restriction** and open directly from `file://`, a USB stick or an email attachment.

Open the **Templates** panel to start from one of 11 complete designs. The onboarding tour appears on first launch and can be skipped.

## Deploy

DrawCode is a static site with no build step, so both targets serve the repository exactly as it is: no server-side code, no database, nothing to configure.

### Vercel

The button above imports this repository into your Vercel account. Keep the framework preset on **Other**, leave the build command empty and the output directory at the repository root; Vercel then serves `index.html`, `src/` and `vendor/` as plain files. Visitors still create and store their projects in their own browser.

### Docker

The image is `nginx:alpine` with the repository copied into the web root — no Node runtime and no build step inside the container.

```bash
docker build -t drawcode .
docker run --rm -p 8080:80 drawcode
```

Open **http://127.0.0.1:8080**. `docker/nginx.conf` enables gzip for CSS, JavaScript, JSON and SVG, sends `no-store` for `index.html` so a redeploy is picked up on reload, and sets `X-Content-Type-Options: nosniff`. `.dockerignore` keeps `node_modules`, tests and docs out of the image.

Every release also publishes that image to the GitHub container registry as `ghcr.io/<owner>/drawcode:<tag>` plus `:latest` for full releases, so you can run a tagged build without compiling it yourself:

```bash
docker run --rm -p 8080:80 ghcr.io/oddargen/drawcode:latest
```

A new package on GHCR starts private. Open the package settings and set the visibility to public if you want anonymous pulls.

Either way the editor must be loaded over `http://` or `https://` — browsers block ES modules and IndexedDB on `file://`. Put it behind HTTPS when you expose it publicly; projects live in the browser storage of whatever origin serves the app.

## Desktop app

The same editor also runs as a desktop app, wrapped with [Tauri 2](https://v2.tauri.app/). The wrapper is only a window: it loads `index.html`, `src/` and `vendor/` from this repository, so there is no second copy of the app, and a change to the web app shows up in the next desktop build.

```bash
npm install            # installs the Tauri CLI; Rust 1.77+ is needed to build
npm run desktop:dev    # stage the files and open a development window
npm run desktop:build  # write installers to src-tauri/target/release/bundle
```

- `npm run desktop:stage` copies `index.html`, `src/` and `vendor/` into `desktop-dist/`, which Git ignores. Tauri bundles that folder, so the desktop app always contains exactly the committed web app.
- No native APIs, no IPC bridge and no extra permissions are granted. The window only shows the editor.
- Projects and settings live in the webview storage of the app, separate from your browser profile.
- The local assistant works as it does in the browser: it reaches a model server on `127.0.0.1` and nothing else.
- Releases attach the installers: `.deb`, `.rpm` and `.AppImage` on Linux, `.msi` and `.exe` (NSIS) on Windows, and `.dmg` on macOS. The Windows and macOS builds are unsigned, so the first launch shows the usual system warning.

## Features

### Design canvas

- 37 real HTML element types, not screenshots or flattened images.
- Drag from the library or click to place elements at the centre of the page.
- Multi-select with Shift-click or a marquee, then move, resize, rotate and align.
- Snapping, smart guides, grid overlay, zoom, pan, fit-to-view and arrow-key nudging.
- Copy, paste, duplicate, delete, group and ungroup.
- Inline text editing by double-clicking text, headings and buttons.
- Per-element name, lock, visibility, z-order and layer list.
- Undo/redo with gesture coalescing (up to 80 steps).
- Warm bone light UI by default, with a matching dark theme toggle.
- Command palette (`Ctrl + K`) that searches every editor action, element and panel.
- Find in project (`Ctrl + Shift + F`): search element text, names, links and pages, then jump straight to the match.
- Align the selection to six edges and distribute three or more items with even gaps, from the inspector or the command palette.
- Copy a style from one element and paste it onto another element or a whole selection.
- Collapsible elements panel and inspector, so the canvas keeps the room in small windows.

### Drawing tools

Pencil, marker, rectangle, rounded rectangle, ellipse, circle, line, arrow, polygon and drawing text. Drawings are stored as vector data and exported as **real SVG**. Stroke, fill, width, opacity, dashes, corner radius and polygon sides are configurable.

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
- Asset and component rename/delete flows.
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

### Scripting with Drawzee and Python

Switch the Logic panel to **Drawzee** or **Python** to write scripts instead of
blocks. Both languages get syntax highlighting, autocomplete with signatures,
line errors, line numbers, formatting, breakpoints, a variables panel and a live
stage. Drawzee has its own lexer, parser and interpreter, and the Python subset
compiles to the same syntax tree, so one graphics API serves both:
`draw.*`, `animation.*`, `input.*`, `events.*`, `math.*` and `physics.*`.
Scripts are saved per language and per target, run sandboxed, and stop on a step
or time limit. See [docs/drawzee.md](docs/drawzee.md) for the language reference
and the limits.

### Project management

- Autosave to IndexedDB with a visible save state, plus manual save.
- Project manager to create, open, rename, duplicate, delete, import and back up websites.
- Browser storage usage estimate.
- Restores the last open project after a reload.
- Startup recovery if a project record is damaged.

### Local assistant

DrawCode can drive a small model that runs on your own computer. Nothing is uploaded, and the editor makes no request until you connect a model.

```bash
ollama serve            # or LM Studio or llama.cpp
ollama pull llama3.2:3b # a small model that fits most laptops
```

- Opens from the toolbar, with `Ctrl + Shift + K`, or from the command palette.
- Speaks the local OpenAI-compatible API of **Ollama** (default `http://127.0.0.1:11434`), **LM Studio** (`1234`) and **llama.cpp** (`8080`). Presets fill the address for you.
- Lists the models the server already has, scores each one against the RAM, core count and screen size the browser reports, and marks the best fit. Models that need more memory than the device can free are flagged before you load them.
- With no model installed, it suggests small models for the device and copies the `ollama pull` command you need.
- It is an agent, not a text box: 29 tools cover reading the page, adding, duplicating, moving, resizing, renaming, restyling, hiding and deleting elements, finding and replacing text across every page, aligning and distributing a selection, adding, renaming and deleting pages, renaming the project, changing the page background, switching the canvas device and editor theme, fitting the page, opening the preview and the export dialog, saving, undo and redo.
- Every tool edit goes through the normal undo history, so `Ctrl + Z` reverses it.
- A model without tool support falls back to plain answers, and the panel says so.
- Without a local server the panel only explains the setup. The editor keeps working exactly as before, offline.

## Templates

The gallery ships with **11 complete multi-page designs**:

Aurora SaaS, Atelier Studio, Saffron Restaurant, Inkwell Journal, Pulse Fitness, Lumen Photography, Northstar Advisory, Verdant Store, Summit Conference, Scholar Course and Kindred Nonprofit.

Each template contains a home page plus About and Contact pages where appropriate, with real copy, drawn artwork or vector accents, responsive overrides and valid export-ready structure. Loading a template replaces the current project, so export a backup first if you need to keep it.

## Export and validation

- Live preview builds the **actual single-file export** in a sandboxed iframe, so what you test is what you ship.
- Preview supports desktop, tablet and phone sizes plus a restart button.
- Export validation checks missing pages, empty links, duplicate slugs, broken assets, unsupported form targets and Logic compile problems before allowing export.
- **Single HTML file** — one self-contained file with every page, style, script, drawing and image inlined. Open it from a USB stick or email attachment.
- **Website folder (.zip)** — separate `index.html`, page files, `styles/site.css`, `scripts/runtime.js`, `assets/` and a short README. Upload the unzipped folder to any static host.
- **Project backup (.json)** — complete editable project including pages, blocks, variables, components and asset data, for import on another machine.
- Single-file navigation uses `#/slug` hash routes; the ZIP uses real `.html` files.
- Exported sites have no external dependencies, no CDN and no analytics.

## Publish a public link

The **Publish** button in the toolbar sends the same single-file website that
Export builds to [Netlify](https://www.netlify.com) and shows a public address
like `your-name.netlify.app`. Publishing again updates that address.

1. Make a free Netlify account and a personal access token at
   `app.netlify.com` → *User settings* → *Applications* → *Personal access tokens*.
2. Open **Publish**, paste the token and pick an address.
3. Press **Publish**. DrawCode uploads one `index.html` and shows the link.

The request goes from your browser straight to `api.netlify.com`. DrawCode has no
server and does not see the token. The token is saved in this browser only when
**Remember** is checked. The free Netlify plan covers this use.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y` | Redo |
| `Ctrl/Cmd + C` / `V` / `D` | Copy / paste / duplicate |
| `Ctrl/Cmd + A` | Select all |
| `Ctrl/Cmd + G` | Group selection |
| `Ctrl/Cmd + Alt + C` / `V` | Copy / paste style onto the selection |
| `Ctrl/Cmd + K` | Command palette |
| `Ctrl/Cmd + Shift + F` | Find text, names and pages in the project |
| `Ctrl/Cmd + Shift + K` | Local assistant |
| `Ctrl/Cmd + Alt + L` / `R` | Show or hide the elements panel / inspector |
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

## Project structure

```text
drawcode/
├── index.html                 App shell
├── package.json
├── Dockerfile                 nginx:alpine image serving the app
├── docker/
│   └── nginx.conf             gzip, cache and header rules for the image
├── src-tauri/                 Tauri 2 desktop shell for the same web app
│   ├── src/                   Rust entry point (no native APIs)
│   └── tauri.conf.json        Window, bundle and icon settings
├── docs/                      README banner and screenshots
├── tools/
│   ├── serve.js               Static-only local server
│   ├── desktop-stage.js       Copies the web app into desktop-dist for Tauri
│   └── desktop-version.js     Sets the desktop version from a release tag
├── vendor/
│   ├── blockly/               Blockly 11.2.2 UMD build + media
│   └── jszip/                 JSZip 3.10.2
├── src/
│   ├── main.js                Bootstrap, shortcuts, wiring
│   ├── ai/                    On-device model client, agent tools, model advice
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
- The local assistant is the only feature that talks to a server, and only to the address you enter — `127.0.0.1` by default. It stays idle until you connect a model.
- The desktop app loads the same files inside the system webview. It makes the same requests as the browser: none, unless you connect a local model.
- Projects live in the `drawcode` IndexedDB database in your browser profile.
- Clearing site data removes local projects; download a project backup for anything important.
- Assets stay as blobs in IndexedDB and are embedded as data URLs in single-file exports or copied into `assets/` in ZIP exports.
- Exported sites do not call back to DrawCode or any third party.
- Generated scripts are restricted at runtime. Blocks cannot access the network, cookies or arbitrary browser APIs.

## Testing

The browser smoke test boots the app, loads a template, adds and undoes an element, compiles a Blockly script, checks live preview, exports a single file, opens it from `file://`, follows in-page navigation, exports a ZIP and inspects its contents.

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

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the local workflow, code style and test expectations. Bug reports and feature ideas are best shared through [GitHub Issues](https://github.com/gggff123/drawcode/issues).

If DrawCode is useful to you, **star the repository** — it helps other people find a genuinely offline website builder.

## License

[MIT](LICENSE) © 2026 DrawCode contributors
