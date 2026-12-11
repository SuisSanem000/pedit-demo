# `pedit-cli` & `pedit-viewer` — Jutge Problem Authoring Tools

> Two separate, self-contained tools built on top of unmodified `jtk` (`4.4.50`): **`pedit-cli/`** (AI problem editor CLI) and **`pedit-viewer/`** (Problem PDF Viewer).  
> **Live Demo:** [pedit-viewer & pedit-cli](https://suissanem000.github.io/pedit-demo/) • **Demo Repo:** [SuisSanem000/pedit-demo](https://github.com/SuisSanem000/pedit-demo)

## Table of Contents

- [v2 — Presentation & Full-Feature Release (December 11, 2026)](#v2--presentation--full-feature-release-december-11-2026)
  - [1. Plain-English Overview (v2)](#1-plain-english-overview-v2)
  - [2. Technical Deep Dive (v2)](#2-technical-deep-dive-v2)
  - [3. How to Check & Run Both Tools (v2)](#3-how-to-check--run-both-tools-v2)
  - [4. Professor Demo Checklist (v1 + v2)](#4-professor-demo-checklist-v1--v2)
  - [5. Release Notes (v2)](#5-release-notes-v2)
- [v1 — Initial MVP (December 4, 2026)](#v1--initial-mvp-december-4-2026)
  - [1. Tools, Features & Behind the Scenes](#1-tools-features--behind-the-scenes)
  - [2. How to Check & Run Both Tools](#2-how-to-check--run-both-tools)
  - [3. Next Steps (Final Phase — Finishing Dec 13, 2026)](#3-next-steps-final-phase--finishing-dec-13-2026)

---

## v2 — Presentation & Full-Feature Release (December 11, 2026)

### 1. Plain-English Overview (v2)

#### 1.1 `pedit-cli` (v2)

- **Interactive Chat (`pedit chat`):** Multi-turn AI editing in the terminal.
- **Diff Preview (`--dry-run`):** Shows line changes and asks `[y/N]` before writing.
- **Teacher Presets (`pedit presets`, `--preset`):** Shortcuts for edge tests, slow solutions, translations, and lint fixes.
- **Helper Commands (`verify`, `clean`, `meta`, `handler`):** Non-AI commands to test, clean, or update problem metadata.
- **Terminal Colors:** Colorized diffs and status; plain JSON with `--json`.

#### 1.2 `pedit-viewer` (v2)

- **5-Tab Workspace:** **Statement**, **Samples**, **LaTeX**, **Solution**, and **Details** (metadata + logs).
- **Split View (`s`):** PDF statement on the left, any other tab on the right.
- **Light & Dark Themes (`t`):** Saved in the browser across refreshes.
- **Live `jtk` Buttons:** Run **Rebuild PDF**, **`jtk make`**, **`jtk lint`**, and **`jtk verify`** from the browser (local server mode).
- **Auto-Refresh (`Live Sync`):** Reloads automatically when `.pbm` files change on disk.
- **In-Browser PDF Preview:** Compiles `.tex` + math locally when no `.pdf` exists.
- **Shortcuts (`?`):** `/` search, `j`/`k` problems, `1`–`5` tabs, `s` split view, `t` theme.

---

### 2. Technical Deep Dive (v2)

#### 2.1 `pedit-cli` — Technical Deep Dive

| Command / Flag | What it does |
|---|---|
| `pedit chat <dir.pbm> [--model <id>]` | Multi-turn REPL (`readline/promises`) with `/status`, `/presets`, `/preset`, `/help`, `/exit`. |
| `pedit presets [--json]` | Lists the 6 built-in `EDIT_PRESETS` in `src/ai.ts`. |
| `pedit edit <dir.pbm> "<inst>" [--preset <name>] [--dry-run]` | Merges preset + prompt, generates edits in memory, previews diff if `--dry-run`. |
| `pedit create <dir.pbm> "<idea>" [--dry-run]` | Scaffolds a `.pbm` problem via OpenRouter; previews diff if `--dry-run`. |
| `pedit verify <problem.pbm> [sol...] [--json]` | Runs `jtk verify` (defaults to all detected `solution.*` files). |
| `pedit clean <problem.pbm> [--json]` | Runs `jtk clean`. |
| `pedit meta <problem.pbm> --lang <cc> [...]` | Updates `problem.<cc>.yml` directly (no AI). |
| `pedit handler <problem.pbm> [...]` | Updates `handler.yml` directly (no AI). |

- **Two-Phase AI Write (`src/ai.ts`):** `proposeAiEdits()` loads `skills/*.md`, calls `@openrouter/sdk` (`openai/gpt-4o-mini`), and returns proposed files in memory. `verifyAndFinalizeWrites()` writes approved files, runs `generate.ts` + `jtk make all` + `jtk make pdf` + `jtk lint`, and retries up to 2 times on failure.
- **Diff & Output (`src/diff.ts`):** `previewProposedWrites()` computes LCS unified diffs and prints `+`/`-`/`@@` hunks. `ansi` disables colors when `--json`, `NO_COLOR`, or non-TTY is detected.
- **Safety Guards (`src/pbm.ts`):** `assertSafeRelativePath()` blocks `problem.yml`, `*.cor`, `../` traversal, and absolute paths for all edits and presets.

#### 2.2 `pedit-viewer` — Technical Deep Dive

- **Single-File UI (`public/index.html`):** Zero-build HTML/CSS/JS app. Auto-detects **Live Bun Server** (`GET /api/problems`) vs. **Static Pages** (`./manifest.json`). Persists theme (`pedit_viewer_theme_v2`) and local problems (`pedit_saved_local_problems_v1`, skipping `private-*.inp/.cor` and files `>100 KB`) in `localStorage`.
- **In-Browser PDF Fallback:** For local `.pbm` folders without a `.pdf`, `compileLocalPdf()` loads KaTeX (`0.16.11`) and `html2pdf.js` (`0.10.1`) to render `problem.<lang>.tex` + samples as a Blob PDF.
- **Live Server (`src/viewer-server.ts`):**
  - `GET /api/problems` & `/api/problems/:id/files`: Lists `.pbm` metadata and safe text files (`readProblemContext()`).
  - `GET /api/problems/:id/pdf?lang=<cc>&rebuild=1`: Streams or rebuilds PDFs on demand.
  - `POST /api/problems/:id/action`: Runs `pdf`, `make`, `lint`, or `verify` via `jtk` and returns logs for **Details**.
  - `GET /api/events`: SSE stream backed by `fs.watch(rootDir, { recursive: true })` (300 ms debounce) to auto-refresh browsers.
- **Static Exporter (`src/export-static.ts`):** Exports `index.html`, PDFs, `files.json`, and `manifest.json` (with `privateTests` and `missingCor` counts) to `dist-pages/`.

---

### 3. How to Check & Run Both Tools (v2)

#### 3.1 Checking `pedit-cli` (v2)

```bash
cd pedit-cli && bun test   # 7 pass, 0 fail
bun run src/index.ts --help
bun run src/index.ts presets --json
bun run src/index.ts verify ../demo-problems/sum-evens.pbm --json
```

With an OpenRouter API key saved once in `~/.pedit.env` (`pedit login`):

```bash
bun run src/index.ts login "<your-openrouter-key>"
bun run src/index.ts edit ../demo-problems/sum-evens.pbm --preset add-edge-tests --dry-run
bun run src/index.ts chat ../demo-problems/sum-evens.pbm
```

#### 3.2 Checking `pedit-viewer` (v2)

```bash
cd pedit-viewer && bun run src/viewer-server.ts --dir ../demo-problems --port 3456
```

- Open `http://localhost:3456` (or the live GitHub Pages demo), toggle **Split View** (`s`) and **Dark/Light** (`t`), inspect all 5 tabs (`Statement`, `Samples`, `LaTeX`, `Solution`, `Details`), and in local server mode test **Rebuild PDF**, **`jtk make`**, **`jtk lint`**, and **`jtk verify`**.

### 4. Professor Demo Checklist (v1 + v2)

#### 4.1 Terminal Demo — `pedit-cli` (v1 + v2)

```bash
cd pedit-cli
bun test                                                              # 7 pass, 0 fail
bun run src/index.ts --help                                           # all v1 + v2 commands
bun run src/index.ts status ../demo-problems/sum-evens.pbm            # problem summary
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.yml  # proves problem.yml is blocked
bun run src/index.ts presets                                          # 6 teacher presets
bun run src/index.ts verify ../demo-problems/sum-evens.pbm --json     # jtk verify wrapper
```

Live AI + diff preview (with key saved once in `~/.pedit.env`):

```bash
bun run src/index.ts login "<your-openrouter-key>"
bun run src/index.ts edit ../demo-problems/sum-evens.pbm --preset add-edge-tests --dry-run
bun run src/index.ts chat ../demo-problems/sum-evens.pbm
```

#### 4.2 Local Viewer Demo — `pedit-viewer` + Live Sync

```bash
cd ../pedit-viewer
bun run src/viewer-server.ts --dir ../demo-problems --port 3456
```

1. Open `http://localhost:3456` (`Live Bun Server` + `Live Sync` badges).
2. Click through the **5 tabs**: **Statement**, **Samples**, **LaTeX**, **Solution**, **Details**.
3. Toggle **Split View** (`s`) and **Dark/Light** (`t`).
4. Click **`jtk verify`** or **`jtk lint`** in the toolbar and show the output under **Details**.

#### 4.3 Online Demo — GitHub Pages & Actions

1. Open [GitHub Actions](https://github.com/SuisSanem000/pedit-demo/actions) -> latest `Deploy GitHub Pages` run is green.
2. Open [Live Demo](https://suissanem000.github.io/pedit-demo/) -> `Static Pages` badge, `sum-evens.pbm` loads.
3. Click **Download CLI** -> downloads `pedit-cli.tar.gz`.
4. Drag and drop a local `.pbm` folder -> compiles PDF in-browser (no upload), appears at top, persists on refresh, resets with **Clear**.

### 5. Release Notes (v2)

- All v1 safety guards remain active (`*.cor` and `problem.yml` blocked).
- Ready for review on `SuisSanem000/pedit-demo` before syncing `pedit-cli/` and `pedit-viewer/` to `jutge-org/problem-editor`.

---

## v1 — Initial MVP (December 4, 2026)

### 1. Tools, Features & Behind the Scenes

### 1.1 `pedit-cli` (Tool 1)

- **What it is:** A standalone command-line tool to create, edit, inspect, build, and lint Jutge `.pbm` problems with AI, keeping `jtk` completely unchanged.
- **What I built (last meeting goals):**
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
