# `pedit` — AI Problem Editor CLI & Problem PDF Viewer (MVP)

> Unified Jutge problem-authoring CLI and Problem PDF Viewer built on top of unmodified `jtk` (`4.4.50`).  
> **Live Demo:** [pedit CLI & PDF Problem Viewer](https://suissanem000.github.io/pedit-demo/) • **Demo Repo:** [SuisSanem000/pedit-demo](https://github.com/SuisSanem000/pedit-demo)

## Table of Contents

- [1. Tools, Features & Behind the Scenes](#1-tools-features--behind-the-scenes)
  - [1.1 `pedit` CLI](#11-pedit-cli)
  - [1.2 Problem PDF Viewer](#12-problem-pdf-viewer)
- [2. How to Check & Run Both Tools](#2-how-to-check--run-both-tools)
  - [2.1 Checking the `pedit` CLI](#21-checking-the-pedit-cli)
  - [2.2 Checking the Problem PDF Viewer](#22-checking-the-problem-pdf-viewer)
- [3. Next Steps (Final Phase — Finishing Dec 13, 2026)](#3-next-steps-final-phase--finishing-dec-13-2026)
  - [3.1 `pedit` CLI Next Steps](#31-pedit-cli-next-steps)
  - [3.2 Problem PDF Viewer Next Steps](#32-problem-pdf-viewer-next-steps)

---

## 1. Tools, Features & Behind the Scenes

### 1.1 `pedit` CLI

- **What it is:** A command-line tool to create, edit, inspect, build, and lint Jutge `.pbm` problems with AI, keeping `jtk` completely unchanged.
- **What I built (Nov 12 meeting goals):**
  - Wrapped `jtk` (`build`, `pdf`, `lint`) as the deterministic backend.
  - Integrated `@openrouter/sdk` (default `openai/gpt-4o-mini`, also Gemini Flash Lite and DeepSeek v3).
  - Moved long rules out of user prompts into self-contained `pedit/skills/` files (`system-prompt.md`, `authoring-skill.md`, `pedagogy-and-cpp.md`).
  - Added strict safety guards so AI never writes `*.cor` or `problem.yml`, and `pedit show` blocks reading `problem.yml` or escaping the folder (`../`).

#### `jtk` vs. `pedit`

| Feature | `jtk` (Unchanged) | `pedit` CLI (MVP) |
|---|---|---|
| **Main Job** | Build, test, compile PDF, lint, upload | AI authoring/editing + `.pbm` inspection + PDF viewer |
| **AI & Model** | Fixed Jutge API (`openai/gpt-6-luna`) | OpenRouter SDK (`openai/gpt-4o-mini` default) |
| **Prompts & Skills** | Hardcoded inside `jtk` | Self-contained `pedit/skills/` markdown files |
| **Error Handling** | One-shot execution | Closed-loop retries: edits -> `jtk make` + `jtk lint` (up to 2 retries) |
| **Safety Guards** | Generates `.cor`, reads `problem.yml` | Never writes `*.cor` or `problem.yml`; blocks reading `problem.yml` |
| **PDF Fallback** | `jtk make pdf` only | `jtk make pdf` + automatic headless Chrome HTML-to-PDF fallback |

#### CLI Features (10 MVP Commands)

| Group | Command | What it does |
|---|---|---|
| **Inspect** | `pedit list [--dir <path>] [--json]` | Find `.pbm` folders |
| **Inspect** | `pedit status <problem.pbm> [--json]` | Show languages, PDFs, solutions, tests |
| **Inspect** | `pedit show <problem.pbm> [file] [--json]` | Print summary or file (blocks `problem.yml`) |
| **Wrap `jtk`** | `pedit build\|pdf\|lint <problem.pbm> [--json]` | Run `generate.ts` + unmodified `jtk` |
| **AI** | `pedit models [--json]` | List supported OpenRouter models |
| **AI** | `pedit create <dir.pbm> "<idea>" [--model <id>] [--json]` | Create, build, and lint a new `.pbm` |
| **AI** | `pedit edit <dir.pbm> "<instruction>" [--model <id>] [--json]` | Edit, rebuild, and lint an existing `.pbm` |
| **Viewer** | `pedit viewer [--dir <path>] [--port 3456]` | Start the local PDF Viewer server |

#### Behind the Scenes (Code)

- `pedit/src/index.ts`: CLI router and `show` read guard.
- `pedit/src/ai.ts`: Loads `pedit/skills/`, calls OpenRouter, and runs the `jtk make` + `jtk lint` retry loop.
- `pedit/src/jtk.ts`: Runs `bun run generate.ts` and `jtk` subprocesses.
- `pedit/src/pbm.ts`: Scans `.pbm` folders and enforces `assertSafeRelativePath()` write rules.
- `pedit/src/pdf.ts`: Runs `jtk make pdf` with a headless Chrome HTML-to-PDF fallback.
- `pedit/skills/`: Self-contained `system-prompt.md`, `authoring-skill.md`, and `pedagogy-and-cpp.md`.

---

### 1.2 Problem PDF Viewer

- **What it is:** A lightweight, single-page web app to browse `.pbm` problems and read their PDF statements, LaTeX source, and solutions.
- **What I built:**
  - **Local Server Mode (`pedit viewer`):** Serves local `.pbm` folders and builds missing PDFs on demand.
  - **Static GitHub Pages Mode:** Exports a static demo site (`demo-problems/sum-evens.pbm`) with zero backend.
  - **Browser-Only Local Opening:** Lets teachers open or drag-and-drop any `.pbm` folder from their PC without uploading files.
  - **Client-Side PDF Fallback:** If a dropped `.pbm` folder has `.tex` but no `.pdf`, the browser compiles a readable PDF statement locally using KaTeX and `html2pdf.js`.
  - **List Persistence & Order:** Saves opened problems in `localStorage`, puts newly opened problems on top, keeps the same order after refresh, and includes a **Clear** button.

#### Viewer Features (MVP)

- **3 Clean Tabs:** `PDF Statement`, `LaTeX`, and `Solution`.
- **Controls:** Search filter, language switcher (`EN`, `CA`, `ES`), **Open `.pbm` from PC**, drag-and-drop zone, **Clear** button, and **Open PDF** link.

#### Behind the Scenes (Code)

- `pedit/public/index.html`: Single-page UI (CLI quickstart at top, 3-tab PDF Viewer below).
- `pedit/src/viewer-server.ts`: Local Bun HTTP server (`/`, `/api/problems`, `/api/problems/:id/files`, `/api/problems/:id/pdf`).
- `pedit/src/export-static.ts`: Exports `index.html`, `manifest.json`, PDFs, and `files.json` for GitHub Pages.

---

## 2. How to Check & Run Both Tools

### 2.1 Checking the `pedit` CLI

Install dependencies and run the automated unit tests (`4 pass`):

```bash
cd pedit && bun install
bun test
```

Check the non-AI commands (no API key needed):

```bash
bun run src/index.ts --help
bun run src/index.ts list --dir ../demo-problems
bun run src/index.ts status ../demo-problems/sum-evens.pbm
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.en.tex
bun run src/index.ts build ../demo-problems/sum-evens.pbm --json
bun run src/index.ts lint ../demo-problems/sum-evens.pbm --json
```

Verify that `pedit show` blocks reading `problem.yml`:

```bash
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.yml
```

Test AI creation and editing (requires a real `OPENROUTER_API_KEY`):

```bash
export OPENROUTER_API_KEY="<your-openrouter-key>"
bun run src/index.ts create /tmp/test-sum.pbm "Read two integers a and b and print a+b." --json
bun run src/index.ts edit /tmp/test-sum.pbm "Add edge case samples for zero and negative numbers." --json
rm -rf /tmp/test-sum.pbm
```

### 2.2 Checking the Problem PDF Viewer

Start the local viewer server and open `http://localhost:3456` in your browser:

```bash
cd pedit
bun run src/index.ts viewer --dir ../demo-problems --port 3456
```

To test the static build locally:

```bash
cd pedit
PEDIT_PROBLEMS_DIR=../demo-problems bun run export ./dist-pages
```

To check the live public demo:

- Open [https://suissanem000.github.io/pedit-demo/](https://suissanem000.github.io/pedit-demo/).
- Drag and drop a local `.pbm` folder onto the sidebar (or click **Open `.pbm` from PC**).
- Confirm the new problem appears at the top, refresh the page to confirm the order stays the same, and test **Clear**.

---

## 3. Next Steps (Final Phase — Finishing Dec 13, 2026)

> The full version of both tools will be completed by **December 13, 2026** and delivered in our next meeting (date and time TBD before Dec 13).

### 3.1 `pedit` CLI Next Steps

- Add interactive `pedit chat` (multi-turn editing with diff preview before writing).
- Add teacher presets (`pedit presets` and `--preset` for translations, edge tests, slow solutions, and `fix-lint`).
- Re-enable deterministic helpers (`pedit meta`, `pedit handler`, `pedit verify`, `pedit clean`).
- Add Jutge API proxy routing alongside OpenRouter.
- Add `no_main` function-problem and multi-language templates (Python, Haskell, Clojure).

### 3.2 Problem PDF Viewer Next Steps

- Add **Samples**, **Handler & Meta**, and **Logs** tabs.
- Add live server toolbar buttons (**Rebuild PDF**, **`jtk make`**, **`jtk lint`**, **`jtk verify`**).
- Improve offline LaTeX-to-PDF rendering for tables, figures, and custom Jutge macros.
- Add live file watching so the viewer refreshes automatically after CLI edits.
- After final sign-off, push `pedit/` to `jutge-org/problem-editor` in one clean commit (without `.github/workflows/pages.yml`).
