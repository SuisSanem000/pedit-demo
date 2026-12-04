# `pedit` (MVP) — CLI & Problem PDF Viewer

## Table of Contents

- [What This Achieves](#what-this-achieves)
- [1. `pedit` CLI (MVP Commands)](#1-pedit-cli-mvp-commands)
- [2. Problem PDF Viewer (MVP)](#2-problem-pdf-viewer-mvp)
- [How to Verify & Test (For Professors)](#how-to-verify--test-for-professors)
- [Phase 03 Roadmap (Next Week)](#phase-03-roadmap-next-week)
- [Technical Details](#technical-details)

---

## What This Achieves

- **Unified MVP toolset:** Combines the AI problem-editor CLI and Problem PDF Viewer in `pedit/`, wrapping unmodified `jtk` (`4.4.50`).
- **Low-cost OpenRouter AI:** Uses `@openrouter/sdk` (default `openai/gpt-4o-mini`), self-contained `pedit/skills/` prompts, closed-loop `jtk` verification, and strict write guards (never writes `*.cor` or `problem.yml`).
- **Visual PDF review:** Inspect `.pbm` PDF statements, LaTeX source, and solutions locally (`pedit viewer`) or in the browser on GitHub Pages (**Open `.pbm` from PC** / drag-and-drop).

---

## 1. `pedit` CLI (MVP Commands)

| Category | Command | Purpose |
|---|---|---|
| **Inspect** | `pedit list [--dir <path>] [--json]` | Discover `.pbm` folders |
| **Inspect** | `pedit status <problem.pbm> [--json]` | Summarize languages, PDFs, solutions, tests |
| **Inspect** | `pedit show <problem.pbm> [file] [--json]` | Print problem summary or file (blocks `problem.yml`) |
| **Deterministic `jtk`** | `pedit build\|pdf\|lint <problem.pbm> [--json]` | Run `generate.ts` + unmodified `jtk` |
| **AI authoring** | `pedit models [--json]` | List recommended OpenRouter models |
| **AI authoring** | `pedit create <dir.pbm> "<idea>" [--model <id>] [--json]` | Create + build + lint new `.pbm` |
| **AI authoring** | `pedit edit <dir.pbm> "<instruction>" [--model <id>] [--json]` | Edit + rebuild + lint existing `.pbm` |
| **Web Viewer** | `pedit viewer [--dir <path>] [--port 3456]` | Start local PDF Problem Viewer server |

### Usage & Use Cases

**1. Setup & non-AI commands (work immediately, no API key needed):**

```bash
cd ~/Downloads/pedit && bun install
bun run src/index.ts --help
bun run src/index.ts list --dir .. --json
bun run src/index.ts viewer --dir .. --port 3456
```

**2. AI problem authoring & editing (requires a real `OPENROUTER_API_KEY`):**

```bash
export OPENROUTER_API_KEY="<your-openrouter-key>"
bun run src/index.ts create ./sum-evens.pbm "Read N and N integers, print sum of evens"
bun run src/index.ts edit ./sum-evens.pbm "Add an empty array edge case to the statement and samples"
```

### Differences from `jtk`

| Dimension | `jtk` (Unchanged) | `pedit` (MVP) |
|---|---|---|
| **Role** | Deterministic build, test, PDF, lint, upload | AI authoring, editing & PDF viewer |
| **Model** | Fixed Jutge API (`openai/gpt-6-luna`) | OpenRouter SDK (default `openai/gpt-4o-mini`) |
| **Prompts** | Hardcoded | Self-contained `pedit/skills/` |
| **Loop** | One-shot | Closed-loop `jtk` retries (blocks `*.cor`/`problem.yml` writes) |

---

## 2. Problem PDF Viewer (MVP)

```bash
bun run src/index.ts viewer --dir .. --port 3456
# Or export static GitHub Pages bundle:
bun run export ./dist-pages
```

- **Live mode (`src/viewer-server.ts`):** Scans folder, auto-builds missing PDFs (`jtk make pdf` + Chrome fallback), and shows **PDF Statement**, **LaTeX**, and **Solution** tabs.
- **Static mode (`src/export-static.ts`):** Exports `index.html`, `manifest.json`, PDFs, and `files.json`, plus browser-only **Open `.pbm` from PC** / drag-and-drop (with browser PDF compilation, `localStorage` persistence, and **Clear** button).

---

## How to Verify & Test (For Professors)

```bash
cd ~/Downloads/pedit && bun install
bun test
bun run src/index.ts --help
bun run src/index.ts list --dir .. --json
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.en.tex
bun run src/index.ts build ../demo-problems/sum-evens.pbm --json
bun run src/index.ts lint ../demo-problems/sum-evens.pbm --json
bun run src/index.ts viewer --dir .. --port 3456
```

With `OPENROUTER_API_KEY` set, you can also test live AI closed-loop creation & editing:

```bash
bun run src/index.ts create /tmp/test-sum.pbm "Read two integers a and b and print a+b." --json
bun run src/index.ts edit /tmp/test-sum.pbm "Add edge case samples for zero and negative numbers." --json
rm -rf /tmp/test-sum.pbm
```

- Note: In `pedit-demo` (public demo mirror), replace `../generated-demo/sum-evens.pbm` with `../demo-problems/sum-evens.pbm`.

---

## Phase 03 Roadmap (Finishing Dec 13, 2026)

- **CLI completions:** Multi-turn `pedit chat`, teacher presets (`pedit presets` / `--preset`), deterministic helpers (`meta`, `handler`, `verify`, `clean`), Jutge API routing, and `no_main` multi-language templates.
- **PDF Viewer completions:** **Samples**, **Handler & Meta**, and **Logs** tabs; live `Rebuild PDF` / `jtk make` / `jtk lint` toolbar actions; improved offline LaTeX-to-PDF rendering; and live file watching.

---

## Technical Details

- `src/index.ts` — 10-command MVP CLI router (`list`, `status`, `show`, `build`, `pdf`, `lint`, `models`, `create`, `edit`, `viewer`) + path-traversal/`problem.yml` guard on `show`.
- `src/jtk.ts` — Subprocess wrapper for unmodified `jtk` and `bun run generate.ts`.
- `src/pbm.ts` — `.pbm` scanner and write guard (`assertSafeRelativePath`).
- `src/pdf.ts` — `jtk make pdf` runner + headless Chrome HTML-to-PDF fallback.
- `src/ai.ts` — `@openrouter/sdk` client, self-contained `pedit/skills/` prompt loader, and closed-loop retry engine.
- `src/viewer-server.ts` & `src/export-static.ts` — Local Bun server and static Pages exporter.
- `public/index.html` — Unified MVP single-page UI (CLI at top, 3-tab PDF Viewer below).
- `tests/pedit.test.ts` — Unit and CLI MVP smoke tests (`bun test`).
