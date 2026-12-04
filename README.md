# `pedit` — AI Problem Editor CLI & Problem PDF Viewer (MVP)

> Unified Jutge problem-authoring CLI and Problem PDF Viewer built on top of unmodified `jtk` (`4.4.50`).  
> **Live Public Demo:** [pedit CLI & PDF Problem Viewer](https://suissanem000.github.io/pedit-demo/) • **Demo Repo:** [SuisSanem000/pedit-demo](https://github.com/SuisSanem000/pedit-demo)

## Table of Contents

- [What This Achieves](#what-this-achieves)
- [Connections to Our Nov 12 Meeting](#connections-to-our-nov-12-meeting)
- [`jtk` vs. `pedit` Comparison](#jtk-vs-pedit-comparison)
- [Features of Each Tool](#features-of-each-tool)
  - [1. `pedit` CLI Features (MVP)](#1-pedit-cli-features-mvp)
  - [2. Problem PDF Viewer Features (MVP)](#2-problem-pdf-viewer-features-mvp)
- [Quickstart & Verification](#quickstart--verification)
- [Next 9–10 Days Roadmap (Finishing Dec 13, 2026 — Final Phase)](#next-910-days-roadmap-finishing-dec-13-2026--final-phase)
- [Technical Details](#technical-details)

---

## What This Achieves

- **Two working MVP tools in one clean package (`pedit/`):**
  - **`pedit` CLI:** AI-assisted Jutge problem authoring & editing wrapping unmodified `jtk` with OpenRouter and closed-loop verification.
  - **Problem PDF Viewer:** Minimal web interface to browse `.pbm` folders, view compiled PDF statements, inspect LaTeX & solutions, and open local `.pbm` folders directly in the browser.
- **Ready for tonight's meeting (Dec 4, 2026):** Focused, reliable MVP scope; full feature completion is scheduled for **December 13, 2026** (to be delivered in our next meeting before Dec 13).

---

## Connections to Our Nov 12 Meeting

| What We Discussed (Nov 12) | What Is Implemented in This MVP (Dec 4) |
|---|---|
| Keep `jtk` unmodified as the deterministic backend | `pedit` wraps `jtk` (`build`, `pdf`, `lint`) via `pedit/src/jtk.ts` without modifying `jtk` |
| Catalog problem operations & helper commands | Added inspect & deterministic wrappers (`list`, `status`, `show`, `build`, `pdf`, `lint`) with read/write guards |
| Integrate OpenRouter SDK (cheap models, easy to route via Jutge later) | Built `pedit/src/ai.ts` using `@openrouter/sdk` (`openai/gpt-4o-mini` default, `gemini-2.5-flash-lite`, `deepseek-chat-v3-0324`) |
| Move long boilerplate out of prompts into skills | `loadSystemPrompt()` & `loadSkillsPrompt()` load self-contained `pedit/skills/` (`system-prompt.md`, `authoring-skill.md`, `pedagogy-and-cpp.md`) so user prompts stay short |
| Build a simple web PDF/problem viewer (no heavy architecture) | Single-page HTML viewer (`pedit/public/index.html`) served locally by `pedit viewer` or static GitHub Pages |

---

## `jtk` vs. `pedit` Comparison

> Quick skim sheet for tonight's meeting.

| Dimension | `jtk` (`@jutge.org/toolkit` — Unmodified) | `pedit` (New Unified CLI & Viewer — MVP) |
|---|---|---|
| **Primary Role** | Deterministic build, test execution, PDF compilation, lint, Jutge upload | AI problem authoring/editing + local/web Problem PDF Viewer |
| **Execution Model** | Single-shot CLI commands | Closed-loop AI workflow: generate edits -> run `generate.ts` + `jtk make` + `jtk lint` -> auto-retry on failure (up to 2 retries) |
| **LLM Provider & Model** | Fixed Jutge API (`openai/gpt-6-luna`) | `@openrouter/sdk` (default `openai/gpt-4o-mini`, also Gemini Flash Lite & DeepSeek v3; ready to route via Jutge API in Phase 03) |
| **Prompt Architecture** | Hardcoded internal prompts | Self-contained `pedit/skills/` (`system-prompt.md`, `authoring-skill.md`, `pedagogy-and-cpp.md`) — zero external repo dependencies |
| **`.cor` & `problem.yml` Safety** | Generates `.cor` via golden solution; reads `problem.yml` | **Never writes `*.cor` or `problem.yml`**; `pedit show` blocks reading `problem.yml` & `../` traversal |
| **PDF Generation** | `jtk make pdf` (requires full LaTeX packages) | `jtk make pdf` + automatic headless Chrome HTML-to-PDF fallback (plus browser client-side KaTeX + `html2pdf.js` fallback in static viewer) |
| **Web UI** | None | Built-in single-page Problem PDF Viewer (`pedit viewer` + static GitHub Pages export) |

---

## Features of Each Tool

### 1. `pedit` CLI Features (MVP)

- **10 focused MVP commands:**
  - **Inspect:** `list [--dir <path>] [--json]`, `status <problem.pbm> [--json]`, `show <problem.pbm> [file] [--json]`
  - **Deterministic `jtk` wrappers:** `build <problem.pbm> [--json]`, `pdf <problem.pbm> [--json]`, `lint <problem.pbm> [--json]`
  - **AI authoring (OpenRouter + closed-loop `jtk`):** `models [--json]`, `create <dir.pbm> "<idea>" [--model <id>] [--json]`, `edit <dir.pbm> "<instruction>" [--model <id>] [--json]`
  - **Web UI launcher:** `viewer [--dir <path>] [--port 3456]`
- **Safety guards:**
  - `assertSafeRelativePath()` blocks any AI or helper write to `*.cor`, `problem.yml`, `.git/`, or `../`.
  - `pedit show` blocks reading `problem.yml` (credentials) or escaping the `.pbm` folder.
- **No-API-key deterministic mode:** `list`, `status`, `show`, `build`, `pdf`, `lint`, `models`, and `viewer` work immediately without an OpenRouter key.

### 2. Problem PDF Viewer Features (MVP)

- **Dual deployment modes from one HTML file (`pedit/public/index.html`):**
  - **Local Live Server (`pedit viewer --dir .. --port 3456`):** Scans local `.pbm` folders and auto-builds missing PDFs on demand via `jtk make pdf` + Chrome fallback.
  - **Static GitHub Pages ([Live Demo](https://suissanem000.github.io/pedit-demo/)):** Serves pre-exported demo problems (`demo-problems/sum-evens.pbm`) with zero backend required.
- **Browser-only local `.pbm` inspection (nothing uploaded):**
  - **Open `.pbm` from PC** button and **drag-and-drop** folder support (supports multi-language subfolders like `en/`, `ca/`, `es/`).
  - **Client-side PDF compilation:** If a dropped/opened `.pbm` folder has `.tex` without a prebuilt `.pdf`, the browser compiles a readable PDF statement locally using KaTeX + `html2pdf.js`.
  - **`localStorage` persistence & Clear button:** Opened local problems stay in the sidebar across page refreshes (skipping large `private-*.inp`/`.cor` files to avoid quota limits) and can be reset with **Clear**.
- **3 clean MVP tabs + controls:**
  - **PDF Statement**, **LaTeX**, and **Solution** tabs.
  - Live search filter, language switcher (`EN`, `CA`, `ES`, ...), and **Open PDF** link.

---

## Quickstart & Verification

**1. Setup & non-AI commands (no API key required):**

```bash
cd pedit && bun install
bun test
bun run src/index.ts --help
bun run src/index.ts list --dir ../demo-problems --json
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.en.tex
bun run src/index.ts build ../demo-problems/sum-evens.pbm --json
bun run src/index.ts lint ../demo-problems/sum-evens.pbm --json
bun run src/index.ts viewer --dir ../demo-problems --port 3456
```

**2. AI authoring & editing (requires `OPENROUTER_API_KEY`):**

```bash
export OPENROUTER_API_KEY="<your-openrouter-key>"
bun run src/index.ts create /tmp/test-sum.pbm "Read two integers a and b and print a+b." --json
bun run src/index.ts edit /tmp/test-sum.pbm "Add edge case samples for zero and negative numbers." --json
rm -rf /tmp/test-sum.pbm
```

**3. Export static GitHub Pages bundle:**

```bash
PEDIT_PROBLEMS_DIR=../demo-problems bun run export ./dist-pages
```

---

## Next 9–10 Days Roadmap (Finishing Dec 13, 2026 — Final Phase)

> Target completion: **December 13, 2026** (to be delivered as the complete final version at our next meeting, date/time TBD before Dec 13).

### `pedit` CLI (Phase 03 Completion)

- [ ] **Interactive `pedit chat`:** Multi-turn conversation loop with diff preview before applying file edits.
- [ ] **Teacher Edit Presets (`pedit presets` & `--preset`):** One-command presets for `translate-ca`, `translate-es`, `translate-en`, `add-edge-tests`, `add-python`, `add-haskell`, `add-clojure`, `fix-lint`, and `convert-no-main`.
- [ ] **Deterministic Helpers:** Re-enable and polish `pedit meta`, `pedit handler`, `pedit verify`, `pedit clean`, and `--include-private`.
- [ ] **Jutge API Proxy Routing:** Add configuration support to route LLM calls through Jutge's API alongside OpenRouter.
- [ ] **Multi-Language & `no_main` Templates:** Full support and E2E tests for C++, Python, Haskell, and Clojure (I/O and function problems).

### Problem PDF Viewer (Phase 03 Completion)

- [ ] **Inspector Tabs:** Re-add and polish **Samples** (side-by-side `.inp`/`.cor`), **Handler & Meta**, and **Logs** tabs.
- [ ] **Live Server Actions Toolbar:** Re-add **Rebuild PDF**, **`jtk make`**, **`jtk lint`**, and **`jtk verify`** buttons with streaming output.
- [ ] **Higher-Fidelity Offline LaTeX-to-PDF:** Improve client-side rendering for tables, figures, and custom Jutge LaTeX macros.
- [ ] **Live File Watcher & Exam Bundles:** Auto-reload open problems when CLI edits files on disk, plus multi-problem exam PDF preview/export.

### Final Upstream Delivery (Phase 03)

- [ ] **Single-Commit Upstream Sync (`jutge-org/problem-editor`):** After supervisor sign-off, push the complete self-authored `pedit/` + demo problems in one clean commit without `.github/workflows/pages.yml` and keeping all private/upstream files out of public repos.

---

## Technical Details

- **Modules (`pedit/src/`):**
  - `index.ts` — 10-command MVP CLI router + read guard on `show`.
  - `jtk.ts` — Subprocess wrapper for unmodified `jtk` and `bun run generate.ts`.
  - `pbm.ts` — `.pbm` scanner, YAML metadata/handler helpers, and write guard (`assertSafeRelativePath`).
  - `pdf.ts` — `jtk make pdf` runner + headless Chrome HTML-to-PDF fallback (handles missing LaTeX packages like `moreverb.sty`).
  - `ai.ts` — `@openrouter/sdk` client, self-contained `pedit/skills/` prompt loader, and closed-loop retry engine.
  - `viewer-server.ts` — Local Bun server (`/`, `/api/problems`, `/api/problems/:id/files`, `/api/problems/:id/pdf`).
  - `export-static.ts` — Static GitHub Pages exporter (`index.html`, `manifest.json`, `problems/<id>/`).
- **Frontend (`pedit/public/index.html`):** Single-page UI with no external build step.
- **Tests (`pedit/tests/pedit.test.ts`):** `bun test` (unit tests for safety guards, `.pbm` inspection, and CLI MVP `--help` contract).
