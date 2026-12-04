# `pedit-cli` & `pedit-viewer` — Jutge Problem Authoring Tools (MVP)

> Two separate, self-contained tools built on top of unmodified `jtk` (`4.4.50`): **`pedit-cli/`** (AI problem editor CLI) and **`pedit-viewer/`** (Problem PDF Viewer).  
> **Live Demo:** [pedit-viewer & pedit-cli](https://suissanem000.github.io/pedit-demo/) • **Demo Repo:** [SuisSanem000/pedit-demo](https://github.com/SuisSanem000/pedit-demo)

## Table of Contents

- [1. Tools, Features & Behind the Scenes](#1-tools-features--behind-the-scenes)
  - [1.1 `pedit-cli` (Tool 1)](#11-pedit-cli-tool-1)
  - [1.2 `pedit-viewer` (Tool 2)](#12-pedit-viewer-tool-2)
- [2. How to Check & Run Both Tools](#2-how-to-check--run-both-tools)
  - [2.1 Checking `pedit-cli`](#21-checking-pedit-cli)
  - [2.2 Checking `pedit-viewer`](#22-checking-pedit-viewer)
- [3. Next Steps (Final Phase — Finishing Dec 13, 2026)](#3-next-steps-final-phase--finishing-dec-13-2026)
  - [3.1 `pedit-cli` Next Steps](#31-pedit-cli-next-steps)
  - [3.2 `pedit-viewer` Next Steps](#32-pedit-viewer-next-steps)

---

## 1. Tools, Features & Behind the Scenes

### 1.1 `pedit-cli` (Tool 1)

- **What it is:** A standalone command-line tool to create, edit, inspect, build, and lint Jutge `.pbm` problems with AI, keeping `jtk` completely unchanged.
- **What I built (Nov 12 meeting goals):**
  - Wrapped `jtk` (`build`, `pdf`, `lint`) as the deterministic backend.
  - Integrated `@openrouter/sdk` (default `openai/gpt-4o-mini`, also Gemini Flash Lite and DeepSeek v3).
  - Moved long rules out of user prompts into self-contained `pedit-cli/skills/` Markdown files (`system-prompt.md`, `authoring-skill.md`, `pedagogy-and-cpp.md`).
  - Added strict safety guards so AI never writes `*.cor` or `problem.yml`, and `pedit show` blocks reading `problem.yml` or escaping the folder (`../`).

#### `jtk` vs. `pedit-cli`

| Feature | `jtk` (Unchanged) | `pedit-cli` (MVP) |
|---|---|---|
| **Main Job** | Build, test, compile PDF, lint, upload | AI authoring/editing + `.pbm` inspection |
| **AI & Model** | Fixed Jutge API (`openai/gpt-6-luna`) | OpenRouter SDK (`openai/gpt-4o-mini` default) |
| **Prompts & Skills** | Hardcoded inside `jtk` | Self-contained `pedit-cli/skills/*.md` |
| **Error Handling** | One-shot execution | Closed-loop retries: edits -> `jtk make` + `jtk lint` (up to 2 retries) |
| **Safety Guards** | Generates `.cor`, reads `problem.yml` | Never writes `*.cor` or `problem.yml`; blocks reading `problem.yml` |
| **PDF Fallback** | `jtk make pdf` only | `jtk make pdf` + automatic headless Chrome HTML-to-PDF fallback |

#### `pedit-cli` Commands (10 MVP Commands)

| Group | Command | What it does |
|---|---|---|
| **Inspect** | `pedit list [--dir <path>] [--json]` | Find `.pbm` folders |
| **Inspect** | `pedit status <problem.pbm> [--json]` | Show languages, PDFs, solutions, tests |
| **Inspect** | `pedit show <problem.pbm> [file] [--json]` | Print summary or file (blocks `problem.yml`) |
| **Wrap `jtk`** | `pedit build\|pdf\|lint <problem.pbm> [--json]` | Run `generate.ts` + unmodified `jtk` |
| **AI** | `pedit login [<api-key>]` | Save OpenRouter API key locally (`~/.pedit.env`) |
| **AI** | `pedit models [--json]` | List supported OpenRouter models |
| **AI** | `pedit create <dir.pbm> "<idea>" [--model <id>] [--json]` | Create, build, and lint a new `.pbm` |
| **AI** | `pedit edit <dir.pbm> "<instruction>" [--model <id>] [--json]` | Edit, rebuild, and lint an existing `.pbm` |

#### Behind the Scenes (`pedit-cli/`)

- `pedit-cli/src/index.ts`: CLI router and `show` read guard.
- `pedit-cli/src/ai.ts`: Loads `pedit-cli/skills/*.md`, calls OpenRouter, and runs the `jtk make` + `jtk lint` retry loop.
- `pedit-cli/src/jtk.ts`: Runs `bun run generate.ts` and `jtk` subprocesses.
- `pedit-cli/src/pbm.ts`: Scans `.pbm` folders and enforces `assertSafeRelativePath()` write rules.
- `pedit-cli/src/pdf.ts`: Runs `jtk make pdf` with a headless Chrome HTML-to-PDF fallback.
- `pedit-cli/skills/`: Self-contained `system-prompt.md`, `authoring-skill.md`, and `pedagogy-and-cpp.md`.

---

### 1.2 `pedit-viewer` (Tool 2)

- **What it is:** A separate, lightweight web app to browse `.pbm` folders and inspect their PDF statements, LaTeX source, and solutions.
- **What I built:**
  - **Local Server Mode (`src/viewer-server.ts`):** Serves local `.pbm` folders and builds missing PDFs on demand.
  - **Static GitHub Pages Mode (`src/export-static.ts`):** Exports a static demo site (`demo-problems/sum-evens.pbm`) with zero backend.
  - **Browser-Only Local Opening:** Lets teachers open or drag-and-drop any `.pbm` folder from their PC without uploading files.
  - **Client-Side PDF Fallback:** If a dropped `.pbm` folder has `.tex` but no `.pdf`, the browser compiles a readable PDF statement locally using KaTeX and `html2pdf.js`.
  - **List Persistence & Order:** Saves opened problems in `localStorage`, puts newly opened problems on top, keeps the same order after refresh, and includes a **Clear** button.

#### `pedit-viewer` Features (MVP)

- **3 Clean Tabs:** `PDF Statement`, `LaTeX`, and `Solution`.
- **Controls:** Search filter, language switcher (`EN`, `CA`, `ES`), **Open `.pbm` from PC**, drag-and-drop zone, **Clear** button, and **Open PDF** link.

#### Behind the Scenes (`pedit-viewer/`)

- `pedit-viewer/public/index.html`: Single-page UI (CLI download/quickstart at top, 3-tab PDF Viewer below).
- `pedit-viewer/src/viewer-server.ts`: Standalone Bun HTTP server (`/`, `/api/problems`, `/api/problems/:id/files`, `/api/problems/:id/pdf`).
- `pedit-viewer/src/export-static.ts`: Exports `index.html`, `manifest.json`, PDFs, and `files.json` for GitHub Pages.

---

## 2. How to Check & Run Both Tools

### 2.1 Checking `pedit-cli`

Install dependencies and run the automated unit tests (`4 pass`):

```bash
cd pedit-cli && bun install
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

Save your OpenRouter API key once, then run AI creation and editing:

```bash
bun run src/index.ts login "<your-openrouter-key>"
bun run src/index.ts create /tmp/test-sum.pbm "Read two integers a and b and print a+b." --json
bun run src/index.ts edit /tmp/test-sum.pbm "Add edge case samples for zero and negative numbers." --json
rm -rf /tmp/test-sum.pbm
```

### 2.2 Checking `pedit-viewer`

Start the local viewer server and open `http://localhost:3456` in your browser:

```bash
cd pedit-viewer && bun install
bun run src/viewer-server.ts --dir ../demo-problems --port 3456
```

To test the static build locally:

```bash
cd pedit-viewer
PEDIT_PROBLEMS_DIR=../demo-problems bun run export ./dist-pages
```

To check the live public demo:

- Open [https://suissanem000.github.io/pedit-demo/](https://suissanem000.github.io/pedit-demo/).
- Drag and drop a local `.pbm` folder onto the sidebar (or click **Open `.pbm` from PC**).
- Confirm the new problem appears at the top, refresh the page to confirm the order stays the same, and test **Clear**.

---

## 3. Next Steps (Final Phase — Finishing Dec 13, 2026)

> The full version of both tools will be completed by **December 13, 2026** and delivered in our next meeting (date and time TBD before Dec 13).

### 3.1 `pedit-cli` Next Steps

- Add interactive `pedit chat` (multi-turn editing with diff preview before writing).
- Add teacher presets (`pedit presets` and `--preset` for translations, edge tests, slow solutions, and `fix-lint`).
- Re-enable deterministic helpers (`pedit meta`, `pedit handler`, `pedit verify`, `pedit clean`).
- Add Jutge API proxy routing alongside OpenRouter.
- Add `no_main` function-problem and multi-language templates (Python, Haskell, Clojure).

### 3.2 `pedit-viewer` Next Steps

- Add **Samples**, **Handler & Meta**, and **Logs** tabs.
- Add live server toolbar buttons (**Rebuild PDF**, **`jtk make`**, **`jtk lint`**, **`jtk verify`**).
- Improve offline LaTeX-to-PDF rendering for tables, figures, and custom Jutge macros.
- Add live file watching so the viewer refreshes automatically after CLI edits.
- After final sign-off, push `pedit-cli/` and `pedit-viewer/` to `jutge-org/problem-editor` in one clean commit (without `.github/workflows/pages.yml`).
