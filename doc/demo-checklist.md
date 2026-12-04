# Professor Demo Checklist (Local + Online)

> Live demo runbook for `pedit-demo`. Uses **Bun** (fast TypeScript runtime + package manager + test runner, same runtime used by `jtk`).

## Table of Contents

- [1. Local Check — `pedit-cli` (Terminal)](#1-local-check--pedit-cli-terminal)
- [2. Local Check — `pedit-viewer` (Browser)](#2-local-check--pedit-viewer-browser)
- [3. Online Check — GitHub Pages & Actions](#3-online-check--github-pages--actions)

---

## 1. Local Check — `pedit-cli` (Terminal)

1. **Install dependencies & run tests:**

```bash
cd pedit-cli
bun install
bun test
```

- **Expected:** `5 pass, 0 fail` (38 assertions covering write/read guards, `.pbm` inspection, `--help`, `skills/`, and `login`).

2. **Show CLI commands & inspect a problem (no API key needed):**

```bash
bun run src/index.ts --help
bun run src/index.ts list --dir ../demo-problems
bun run src/index.ts status ../demo-problems/sum-evens.pbm
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.en.tex
bun run src/index.ts lint ../demo-problems/sum-evens.pbm --json
```

- **Expected:**
  - `--help`: lists the 10 MVP commands (`login`, `list`, `status`, `show`, `build`, `pdf`, `lint`, `models`, `create`, `edit`).
  - `list`: prints `sum-evens.pbm | title="Sum of Even Numbers" | langs=[en] | pdfs=[en]`.
  - `status`: prints languages (`en`), PDFs (`en`), `solution.cc`, `Samples: 3, Missing .cor: 0`.
  - `show ... problem.en.tex`: prints the LaTeX problem statement.
  - `lint`: returns `"ok": true` (`No issues found` from unmodified `jtk lint`).

3. **Show security guard:**

```bash
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.yml
```

- **Expected:** Fails (exit code `1`) with `Refusing unsafe or protected file: problem.yml` (blocks credential leaks).

4. **Save your OpenRouter key once & run live AI authoring:**

```bash
bun run src/index.ts login "<your-openrouter-key>"
bun run src/index.ts create /tmp/test-sum.pbm "Read two integers a and b and print a+b." --json
bun run src/index.ts edit /tmp/test-sum.pbm "Add edge case samples for zero and negative numbers." --json
rm -rf /tmp/test-sum.pbm
```

- **Expected:**
  - `login`: prints `Saved OpenRouter API key (sk-or-...xxxx) to ~/.pedit.env` (masked key, `0600` permissions).
  - `create`: returns `"ok": true`, creates `.pbm` files + `solution.cc`, runs `jtk make` (generates `.cor`) + `jtk lint`.
  - `edit`: returns `"ok": true`, updates statement/samples without touching `*.cor`, then rebuilds and lints via `jtk`.

---

## 2. Local Check — `pedit-viewer` (Browser)

1. **Start the local viewer server:**

```bash
cd ../pedit-viewer
bun install
bun run src/viewer-server.ts --dir ../demo-problems --port 3456
```

- **Expected:** Prints `pedit PDF Viewer running at http://localhost:3456 (root: .../demo-problems)`.

2. **Open `http://localhost:3456` in your browser:**
   - **Expected:** Shows **`Live Bun Server`** badge, `sum-evens.pbm` in the sidebar, and working **PDF Statement**, **LaTeX**, and **Solution** tabs.

---

## 3. Online Check — GitHub Pages & Actions

1. **Check GitHub Actions:** Open [https://github.com/SuisSanem000/pedit-demo/actions](https://github.com/SuisSanem000/pedit-demo/actions).
   - **Expected:** Latest `Deploy GitHub Pages` workflow run is green (`success`).
2. **Open Live Demo:** Open [https://suissanem000.github.io/pedit-demo/](https://suissanem000.github.io/pedit-demo/).
   - **Expected:** Shows **`Static Pages`** badge and renders `sum-evens.pbm` PDF immediately.
3. **Click `Download CLI (pedit-cli.tar.gz)`:**
   - **Expected:** Downloads the standalone CLI archive directly.
4. **Drag and drop a local `.pbm` folder onto the sidebar:**
   - **Expected:** Appears **on top** of the list, compiles PDF locally in the browser if missing (nothing uploaded).
5. **Refresh the page, then click `Clear`:**
   - **Expected:** Opened problems stay in the **same order** after refresh (`localStorage`), and **Clear** resets back to the demo problem.
