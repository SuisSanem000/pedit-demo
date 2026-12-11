import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSkillsPrompt, loadSystemPrompt, saveApiKey, EDIT_PRESETS } from "../src/ai.ts";
import { previewProposedWrites } from "../src/diff.ts";
import {
  applyFileWrites,
  assertSafeRelativePath,
  discoverProblems,
  inspectProblem,
  updateProblemHandler,
  updateProblemMeta,
} from "../src/pbm.ts";

const tempDirs: string[] = [];

afterAll(() => {
  for (const d of tempDirs) {
    rmSync(d, { recursive: true, force: true });
  }
});

describe("pedit pbm helpers", () => {
  test("refuses writing *.cor, problem.yml, or path traversal", () => {
    const dir = mkdtempSync(join(tmpdir(), "pedit-test-"));
    tempDirs.push(dir);

    expect(() => assertSafeRelativePath(dir, "sample-1.cor")).toThrow();
    expect(() => assertSafeRelativePath(dir, "problem.yml")).toThrow();
    expect(() => assertSafeRelativePath(dir, "../escape.txt")).toThrow();
    expect(() => assertSafeRelativePath(dir, "solution.cc")).not.toThrow();
  });

  test("applies writes, updates metadata/handler, and inspects problem", () => {
    const base = mkdtempSync(join(tmpdir(), "pedit-ws-"));
    tempDirs.push(base);
    const pbm = join(base, "demo-prob.pbm");

    const written = applyFileWrites(pbm, {
      "solution.cc": "#include <iostream>\nint main(){return 0;}\n",
      "sample-1.inp": "1\n",
      "problem.en.tex": "\\Problem{Demo}\n\\Statement\nHi\n\\Input\nx\n\\Output\ny\n\\SampleTwoCol\n",
    });
    expect(written).toEqual(["solution.cc", "sample-1.inp", "problem.en.tex"]);

    updateProblemMeta(pbm, "en", { title: "Demo Title", author: "Tester" });
    updateProblemHandler(pbm, { handler: "std", compilers: "G++17", source_modifier: "none" });
    writeFileSync(join(pbm, "sample-1.cor"), "1\n", "utf8");

    const info = inspectProblem(pbm, base);
    expect(info.title).toBe("Demo Title");
    expect(info.languages).toEqual(["en"]);
    expect(info.hasHandler).toBe(true);
    expect(info.solutions).toEqual(["solution.cc"]);
    expect(info.sampleTests).toEqual(["sample-1.inp"]);
    expect(info.missingCor).toEqual([]);

    const found = discoverProblems(base);
    expect(found.length).toBe(1);
    expect(found[0].name).toBe("demo-prob.pbm");
  });

  test("CLI v2 --help exposes v2 commands", () => {
    const proc = Bun.spawnSync(["bun", "run", "src/index.ts", "--help"], {
      cwd: join(import.meta.dir, ".."),
    });
    expect(proc.exitCode).toBe(0);
    const out = proc.stdout.toString();
    for (const cmd of [
      "login",
      "list",
      "status",
      "show",
      "build",
      "pdf",
      "lint",
      "verify",
      "clean",
      "meta",
      "handler",
      "models",
      "presets",
      "create",
      "edit",
      "chat",
    ]) {
      expect(out).toContain(`pedit ${cmd}`);
    }
    expect(out).toContain("--dry-run");
    expect(out).toContain("--preset");
  });

  test("previewProposedWrites generates unified diff and blocks protected files", () => {
    const base = mkdtempSync(join(tmpdir(), "pedit-diff-"));
    tempDirs.push(base);
    applyFileWrites(base, {
      "solution.cc": "#include <iostream>\nint main(){return 0;}\n",
    });

    const diff = previewProposedWrites(
      base,
      {
        "solution.cc": "#include <iostream>\nint main(){\n  std::cout << 1;\n  return 0;\n}\n",
        "sample-1.inp": "42\n",
      },
      true,
    );
    expect(diff.summaries.length).toBe(2);
    expect(diff.summaries[0].added).toBeGreaterThan(0);
    expect(diff.summaries[1].isNew).toBe(true);
    expect(diff.text).toContain("+++ sample-1.inp");
    expect(() => previewProposedWrites(base, { "sample-1.cor": "bad" }, true)).toThrow();
  });

  test("presets command outputs built-in teacher presets as JSON", () => {
    const proc = Bun.spawnSync(["bun", "run", "src/index.ts", "presets", "--json"], {
      cwd: join(import.meta.dir, ".."),
    });
    expect(proc.exitCode).toBe(0);
    const parsed = JSON.parse(proc.stdout.toString());
    expect(Array.isArray(parsed.presets)).toBe(true);
    expect(parsed.presets.length).toBe(Object.keys(EDIT_PRESETS).length);
  });

  test("loads self-contained skills and system prompt from pedit/skills/", () => {
    const skills = loadSkillsPrompt();
    expect(skills).toContain("Standard `.pbm` Directory Layout");
    expect(skills).toContain("Pedagogical Statement Quality");
    const sys = loadSystemPrompt();
    expect(sys).toContain("Output Contract");
    expect(sys).toContain("*.cor");
  });

  test("saveApiKey writes OPENROUTER_API_KEY and rejects placeholders", () => {
    const dir = mkdtempSync(join(tmpdir(), "pedit-env-"));
    tempDirs.push(dir);
    const envPath = join(dir, ".pedit.env");

    expect(() => saveApiKey("your-key", envPath)).toThrow();
    const res = saveApiKey("sk-or-v1-test1234567890", envPath);
    expect(res.masked).toBe("sk-or-...7890");
    expect(readFileSync(envPath, "utf8")).toBe("OPENROUTER_API_KEY=sk-or-v1-test1234567890\n");
  });
});
