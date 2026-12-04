# Presentation Guide — `pedit-cli` & `pedit-viewer` (Dec 4 Meeting)

> Short cheat sheet for Simin (private to `jutge-private`, not copied to `pedit-demo`).

## Table of Contents

- [1. What Are These Two Tools? (Important Points)](#1-what-are-these-two-tools-important-points)
- [2. Why `skills/` Are `.md` Files & How the AI Loop Uses Them](#2-why-skills-are-md-files--how-the-ai-loop-uses-them)
- [3. How to Present Them Tonight (3-Minute Script)](#3-how-to-present-them-tonight-3-minute-script)

---

## 1. What Are These Two Tools? (Important Points)

| Tool | Folder | Key Things to Highlight |
|---|---|---|
| **`pedit-cli`** | `pedit-cli/` | 1. Keeps **`jtk` unchanged** (`build`, `pdf`, `lint`).<br>2. Uses **OpenRouter SDK** (`openai/gpt-4o-mini` default, ready for Jutge proxy later).<br>3. **Closed-loop retries:** AI edits -> `jtk make` + `jtk lint` -> feeds errors back to AI.<br>4. **Strict safety:** Never writes `*.cor` or `problem.yml`; `show` blocks reading `problem.yml`. |
| **`pedit-viewer`** | `pedit-viewer/` | 1. **Zero heavy framework** (single-page HTML + tiny Bun server).<br>2. Works **locally** (`viewer-server.ts`) AND **statically** on GitHub Pages.<br>3. Teachers can **drag-and-drop local `.pbm` folders** (nothing uploaded), with **client-side PDF compilation** if no `.pdf` exists.<br>4. Saves list order in `localStorage` (newest on top) + **Clear** button. |

---

## 2. Why `skills/` Are `.md` Files & How the AI Loop Uses Them

- **Why Markdown (`.md`)?**
  1. LLMs read Markdown headings, lists, and code blocks natively.
  2. Professors and teachers can read and edit rules in plain English without touching TypeScript code (directly matching the last meeting request to move boilerplate out of prompts).
  3. Modular and easy to inspect (`pedit-cli/skills/`):
     - `system-prompt.md`: JSON output format + `.pbm` rules.
     - `authoring-skill.md`: `.pbm` folder layout, LaTeX macros, and `jtk` verification.
     - `pedagogy-and-cpp.md`: Statement clarity and clean C++17 standards.
- **How they work in the AI loop (`pedit-cli/src/ai.ts`):**
  1. `loadSystemPrompt()` reads `skills/system-prompt.md` + `skills/authoring-skill.md` + `skills/pedagogy-and-cpp.md` and sends them as the **`system` message**.
  2. Your short problem idea (plus current `.pbm` files on `edit`) goes in the **`user` message**.
  3. The model returns JSON file writes -> `applyFileWrites()` writes safe files -> `jtk make` + `jtk lint` run automatically.
  4. If `jtk` fails, the error output is sent back to the model for up to **2 automatic retries**.

---

## 3. How to Present Them Tonight (3-Minute Script)

1. **Start with the last meeting connection (30 sec):**
   - *"After our last meeting, we kept `jtk` untouched and built two separate, self-contained MVP tools: `pedit-cli` and `pedit-viewer`."*
2. **Show `pedit-cli` in terminal + `pedit-cli/skills/` (60 sec):**
   - Run `bun run src/index.ts --help`, `list --dir ../demo-problems`, `status ../demo-problems/sum-evens.pbm`, and `lint ../demo-problems/sum-evens.pbm --json`.
   - Open `pedit-cli/skills/authoring-skill.md` briefly to show how rules live in clean `.md` files outside user prompts.
3. **Show `pedit-viewer` live in browser (60 sec):**
   - Open [https://suissanem000.github.io/pedit-demo/](https://suissanem000.github.io/pedit-demo/) (or local `bun run src/viewer-server.ts --dir ../demo-problems --port 3456`).
   - Drag and drop a `.pbm` folder to show instant PDF rendering + **LaTeX** + **Solution** tabs.
4. **Close with the Dec 13 plan (30 sec):**
   - *"This is the working MVP. By **December 13**, I will finish the full version (`pedit chat`, teacher presets, extra viewer tabs, and Jutge API routing) for our next meeting."*
