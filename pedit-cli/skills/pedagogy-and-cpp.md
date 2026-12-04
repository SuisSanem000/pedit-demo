# Skill: Pedagogy & C++17 Reference Solution Standards

> Self-contained pedagogical and coding guidelines loaded by `pedit` so AI-generated problems are clear for students and clean for `jtk`.

## Table of Contents

- [1. Pedagogical Statement Quality](#1-pedagogical-statement-quality)
- [2. C++17 Golden Solution Standards](#2-c17-golden-solution-standards)

---

## 1. Pedagogical Statement Quality

- **Clear & self-contained:** Explain the task without hidden assumptions or algorithmic spoilers.
- **Consistent terminology:** Match variable names ($N$, $x_i$, $M$) between `\Statement`, `\Input`, and `\Output`.
- **Edge-case clarity:** Explicitly specify behavior for boundary inputs (e.g., empty sequences, $0$, negative values, ties).
- **Language purity:** Keep each `problem.<lang>.tex` strictly in its target language (`en`, `ca`, or `es`).

## 2. C++17 Golden Solution Standards

- Use standard C++17 (`#include <iostream>`, `<vector>`, `<algorithm>`, `<string>`, etc.) — avoid non-standard `<bits/stdc++.h>`.
- Prefer `using namespace std;` or explicit `std::`, clean `int main()`, and fast I/O (`ios::sync_with_stdio(false); cin.tie(nullptr);`) when $N$ is large.
- Write readable, idiomatic code without competitive-programming `#define` macros or undefined behavior.
- Match the problem's time/space constraints cleanly so `jtk make` and `jtk verify` pass without warnings or timeouts.
