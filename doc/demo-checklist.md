# Professor Demo Checklist (Local + Online)

> Private runbook inside `projects/02-pedit-cli-and-viewer/doc/` (excluded from `pedit-demo`).

## Table of Contents

- [1. Local Check — `pedit-cli` (Terminal)](#1-local-check--pedit-cli-terminal)
- [2. Local Check — `pedit-viewer` (Browser)](#2-local-check--pedit-viewer-browser)
- [3. Online Check — GitHub Pages & Actions](#3-online-check--github-pages--actions)

---

## 1. Local Check — `pedit-cli` (Terminal)

1. **Enter `pedit-cli/` and run unit tests** (proves safety guards, skills loading, and MVP commands pass):

```bash
cd projects/02-pedit-cli-and-viewer/pedit-cli
bun test
```

2. **Show CLI commands & inspect a problem** (proves `pedit-cli` wraps unmodified `jtk` without needing an API key):

```bash
bun run src/index.ts --help
bun run src/index.ts list --dir ../demo-problems
bun run src/index.ts status ../demo-problems/sum-evens.pbm
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.en.tex
bun run src/index.ts lint ../demo-problems/sum-evens.pbm --json
```

3. **Show security guard** (proves `pedit show` blocks reading `problem.yml` credentials):

```bash
bun run src/index.ts show ../demo-problems/sum-evens.pbm problem.yml
```

4. **Save your OpenRouter key once and run live AI authoring** (proves closed-loop AI creation + `jtk` verification):

```bash
bun run src/index.ts login "<your-openrouter-key>"
bun run src/index.ts create /tmp/test-sum.pbm "Read two integers a and b and print a+b." --json
bun run src/index.ts edit /tmp/test-sum.pbm "Add edge case samples for zero and negative numbers." --json
rm -rf /tmp/test-sum.pbm
```

---

## 2. Local Check — `pedit-viewer` (Browser)

1. **Start the local viewer server** (shows `pedit-viewer` running separately from `pedit-cli`):

```bash
cd ../pedit-viewer
bun run src/viewer-server.ts --dir ../demo-problems --port 3456
```

2. **Open `http://localhost:3456` in your browser:**
   - Check the **`Live Bun Server`** badge and `sum-evens.pbm` in the left list.
   - Click through the 3 tabs (**PDF Statement**, **LaTeX**, **Solution**) to show clean inspection.

---

## 3. Online Check — GitHub Pages & Actions

1. **Check the latest GitHub Actions build** (proves automatic static export & CLI packaging):
   - Open [https://github.com/SuisSanem000/pedit-demo/actions](https://github.com/SuisSanem000/pedit-demo/actions) and confirm the latest `Deploy GitHub Pages` run is green.
2. **Open the live public demo** (proves zero-backend teacher review in the browser):
   - Open [https://suissanem000.github.io/pedit-demo/](https://suissanem000.github.io/pedit-demo/).
3. **Test CLI download:**
   - Click **Download CLI (`pedit-cli.tar.gz`)** to show teachers can grab the CLI directly.
4. **Test drag-and-drop & browser PDF compilation:**
   - Drag and drop a local `.pbm` folder onto the sidebar (nothing is uploaded).
   - Confirm the new problem appears **on top** and renders its PDF statement.
5. **Test refresh persistence & Clear:**
   - Refresh the browser page and confirm the list order stays the same, then click **Clear** to reset.
