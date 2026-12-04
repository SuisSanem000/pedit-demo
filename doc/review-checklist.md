# Simin's Review Checklist — What Was Implemented (2026-12-04)

> Private checklist for reviewing the MVP before tonight's meeting (kept only in `projects/02-pedit-cli-and-viewer/doc/`, **never** copied to `pedit-demo`).

## Table of Contents

- [1. Repository Structure & Privacy Checks](#1-repository-structure--privacy-checks)
- [2. `pedit-cli` Checks (Local Terminal)](#2-pedit-cli-checks-local-terminal)
- [3. `pedit-viewer` Checks (Local + GitHub Pages)](#3-pedit-viewer-checks-local--github-pages)
- [4. Documentation & Next-Phase Checks](#4-documentation--next-phase-checks)

---

## 1. Repository Structure & Privacy Checks

- [ ] Confirm `projects/02-pedit-cli-and-viewer/` contains `README.md`, `pedit-cli/`, `pedit-viewer/`, `demo-problems/`, and `doc/` (no `problem-editor/` upstream files).
- [ ] Confirm `SuisSanem000/pedit-demo` mirrors `README.md`, `pedit-cli/`, `pedit-viewer/`, and `demo-problems/` identically (without `doc/`).
- [ ] Confirm `jutge-org/problem-editor` was **not** pushed yet.

## 2. `pedit-cli` Checks (Local Terminal)

Run inside `projects/02-pedit-cli-and-viewer/pedit-cli/`:

- [ ] `bun test` -> verify all 5 tests pass (`0 fail`).
- [ ] `bun run src/index.ts --help` -> verify the 10 CLI commands are listed (`login`, `list`, `status`, `show`, `build`, `pdf`, `lint`, `models`, `create`, `edit`) and `viewer` is NOT in `pedit-cli`.
- [ ] `bun run src/index.ts login "<your-openrouter-key>"` -> saves key to `~/.pedit.env` (`0600`).
- [ ] `bun run src/index.ts list --dir ../demo-problems --json` -> discovers `sum-evens.pbm`.
- [ ] `bun run src/index.ts status ../demo-problems/sum-evens.pbm --json` -> shows languages, PDFs, solution, and 3 samples.
- [ ] `bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.en.tex` -> prints LaTeX statement.
- [ ] `bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.yml` -> fails with `Refusing unsafe or protected file: problem.yml`.
- [ ] `bun run src/index.ts lint ../demo-problems/sum-evens.pbm --json` -> exits `0` with no lint issues.

## 3. `pedit-viewer` Checks (Local + GitHub Pages)

- [ ] **Local server:** Inside `projects/02-pedit-cli-and-viewer/pedit-viewer/`, run `bun run src/viewer-server.ts --dir ../demo-problems --port 3456` and open `http://localhost:3456`:
  - Confirm `Live Bun Server` badge, `sum-evens.pbm` in sidebar, and PDF rendering in **PDF Statement** tab.
  - Confirm **LaTeX** and **Solution** tabs work cleanly.
- [ ] **Live GitHub Pages:** Open [https://suissanem000.github.io/pedit-demo/](https://suissanem000.github.io/pedit-demo/):
  - Confirm `Static Pages` badge and `sum-evens.pbm` loads.
  - Drag and drop a local `.pbm` folder (including an unbuilt `.pbm` without a `.pdf` to verify client-side PDF compilation).
  - Confirm the newly opened problem appears **at the top**, refresh the page to confirm the order stays the same, and test **Clear**.
  - Confirm **Download CLI (pedit-cli.tar.gz)** downloads cleanly.

## 4. Documentation & Next-Phase Checks

- [ ] Review [projects/02-pedit-cli-and-viewer/README.md](../README.md) and [Presentation Guide](./presentation-guide.md) before tonight's meeting.
