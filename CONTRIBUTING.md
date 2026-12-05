# Contributing to DrawCode

Thanks for taking the time to improve DrawCode. This project is a local-first, dependency-free visual editor, and contributions of every size are welcome — bug reports, template ideas, documentation fixes and code.

## Before you start

- Search [existing issues](https://github.com/gggff123/drawcode/issues) before opening a new one.
- For a large change, open an issue first so the approach can be discussed.
- Keep the core promises intact:
  - **Offline first:** no CDN, telemetry, accounts, backend or network calls at runtime.
  - **No build step:** the app is plain ES modules served as files.
  - **Local data:** projects and assets stay in IndexedDB.
  - **Export equals preview:** preview builds the real export.

## Local setup

Requirements: Node.js 18 or newer.

```bash
git clone https://github.com/gggff123/drawcode.git
cd drawcode
npm start
```

Open <http://127.0.0.1:5173>. The app has no install step; `npm install` is only needed for the browser test.

## Project map

| Path | Purpose |
| --- | --- |
| `src/core/` | Store, model, history, utilities |
| `src/elements/` | Element catalog, HTML renderer, SVG drawings |
| `src/canvas/` | Selection, drag, resize, rotate and drawing tools |
| `src/blocks/` | Block definitions, generator and headless compile |
| `src/runtime/` | Runtime injected into generated sites |
| `src/exporter/` | Validation, single-file/ZIP builders, downloads |
| `src/templates/` | Template data and layout builder |
| `src/ui/` | Panels, dialogs, Logic editor, preview |
| `src/styles/` | Dark/light theme, layout, canvas, panels |
| `tests/` | Browser smoke test |

## Testing

```bash
npm install
npm test
```

The smoke test launches Chrome/Edge, loads a template, edits and undoes an element, compiles a Blockly script, checks the live preview, exports both formats, opens the single-file export from `file://` and validates in-page navigation.

For UI changes, also check manually:

1. Load at least one template and switch desktop / tablet / mobile.
2. Add, move, resize, rotate and delete an element; undo and redo.
3. Add a drawing, then preview and export it.
4. Open the Logic editor and run a script in preview.
5. Export a single HTML file and open it directly from disk.
6. Export a ZIP, unzip it and open `index.html`.

## Code style

- Vanilla JavaScript, ES modules, no framework and no bundler.
- Match the existing file structure and naming.
- Keep functions small and side effects explicit.
- Escape all user-provided strings when building HTML (`escapeHtml`, `escapeAttr`).
- Never add a runtime dependency that requires a network request.
- Test keyboard and pointer interactions after changing the canvas.

## Commit and pull request guidance

- Use clear, imperative commit messages (for example `Fix nested button markup`).
- Keep unrelated changes out of the same commit when practical.
- Describe the user-visible change, how you tested it, and any trade-offs in the PR.
- Include screenshots or a short recording for visual changes.

## Reporting a bug

Please include:

- Browser and version, operating system.
- Steps to reproduce.
- What you expected and what happened.
- Console errors, a screenshot, or a project backup (`.json`) when relevant.
- Whether it happens in preview, in an exported file, or only in the editor.

## Code of conduct

Be respectful, constructive and patient. Harassment, discrimination or hostile behaviour is not welcome. Maintainers may edit or remove contributions that violate these expectations.
