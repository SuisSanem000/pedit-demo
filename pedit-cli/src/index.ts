#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { CHEAP_MODELS, DEFAULT_MODEL, runClosedLoopAi, saveApiKey } from "./ai.ts";
import { jtkLint, jtkMake, runGenerator } from "./jtk.ts";
import { buildProblemPdfs } from "./pdf.ts";
import { discoverProblems, inspectProblem } from "./pbm.ts";

interface ParsedArgs {
  flags: Record<string, string | boolean>;
  positional: string[];
}

function parseArgs(argv: string[]): ParsedArgs {
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (
          next !== undefined &&
          !next.startsWith("-") &&
          !["json", "help", "h"].includes(key)
        ) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (a === "-h") {
      flags.help = true;
    } else {
      positional.push(a);
    }
  }
  return { flags, positional };
}

function printResult(asJson: boolean, data: unknown, humanText?: string) {
  if (asJson) {
    console.log(JSON.stringify(data, null, 2));
  } else if (humanText !== undefined) {
    console.log(humanText);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

function helpText(): string {
  return `pedit-cli (MVP) — AI-assisted Jutge problem editor CLI (wraps unmodified jtk)

Usage:
  pedit list [--dir <path>] [--json]             Discover .pbm problem folders
  pedit status <problem.pbm> [--json]            Summarize languages, PDFs, solutions, tests
  pedit show <problem.pbm> [file] [--json]       Print summary or file (blocks problem.yml)

Deterministic jtk wrappers:
  pedit build <problem.pbm> [--json]             Run generate.ts (if present) + jtk make all
  pedit pdf <problem.pbm> [--json]               Run jtk make pdf (+ Chrome fallback)
  pedit lint <problem.pbm> [--json]              Run jtk lint

AI commands (OpenRouter SDK, closed-loop with jtk):
  pedit login [<api-key>]                        Save OpenRouter API key locally (~/.pedit.env)
  pedit models [--json]                          List recommended models (default: ${DEFAULT_MODEL})
  pedit create <dir.pbm> "<idea>" [--model <id>] [--json]
  pedit edit <dir.pbm> "<instruction>" [--model <id>] [--json]`;
}

async function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2));
  const asJson = Boolean(flags.json);
  const cmd = positional[0];

  if (!cmd || flags.help || cmd === "help") {
    console.log(helpText());
    return;
  }

  if (cmd === "login") {
    let key = typeof flags.key === "string" ? flags.key : positional[1];
    if (!key) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      key = await rl.question("Enter OpenRouter API key: ");
      rl.close();
    }
    const saved = saveApiKey(key);
    printResult(asJson, { ok: true, ...saved }, `Saved OpenRouter API key (${saved.masked}) to ${saved.path}`);
    return;
  }

  if (cmd === "models") {
    printResult(
      asJson,
      { default: DEFAULT_MODEL, models: CHEAP_MODELS },
      CHEAP_MODELS.map((m) => `- ${m.id}${m.id === DEFAULT_MODEL ? " (default)" : ""}: ${m.note}`).join("\n"),
    );
    return;
  }

  if (cmd === "list") {
    const dir = typeof flags.dir === "string" ? flags.dir : ".";
    const problems = discoverProblems(dir, false);
    printResult(
      asJson,
      problems,
      problems.length
        ? problems
            .map(
              (p) =>
                `${p.relPath} | title="${p.title}" | langs=[${p.languages.join(",")}] | pdfs=[${Object.keys(p.pdfs).join(",")}]`,
            )
            .join("\n")
        : "No .pbm problem folders found.",
    );
    return;
  }

  const target = positional[1];
  if (!target) {
    console.error(`Missing <problem.pbm> path for command '${cmd}'.`);
    process.exit(1);
  }
  const pbmDir = resolve(target);

  if (cmd === "status") {
    const info = inspectProblem(pbmDir);
    printResult(
      asJson,
      info,
      [
        `Problem: ${info.name} (${info.title})`,
        `Languages: ${info.languages.join(", ") || "none"}`,
        `PDFs: ${Object.keys(info.pdfs).join(", ") || "none"}`,
        `Solutions: ${info.solutions.join(", ") || "none"}`,
        `Samples: ${info.sampleTests.length}, Private: ${info.privateTests.length}, Missing .cor: ${info.missingCor.length}`,
      ].join("\n"),
    );
    return;
  }

  if (cmd === "show") {
    const file = positional[2];
    if (!file) {
      const info = inspectProblem(pbmDir);
      printResult(asJson, info);
      return;
    }
    const normalized = file.replace(/\\/g, "/").replace(/^\/+/, "");
    const full = resolve(pbmDir, normalized);
    if (
      !normalized ||
      normalized.includes("..") ||
      normalized.startsWith(".") ||
      normalized === "problem.yml" ||
      normalized.endsWith("/problem.yml") ||
      !full.startsWith(resolve(pbmDir) + "/")
    ) {
      console.error(`Refusing unsafe or protected file: ${file}`);
      process.exit(1);
    }
    if (!existsSync(full)) {
      console.error(`File not found: ${full}`);
      process.exit(1);
    }
    const content = readFileSync(full, "utf8");
    printResult(asJson, { file: normalized, content }, content);
    return;
  }

  if (cmd === "build") {
    const gen = await runGenerator(pbmDir);
    const make = await jtkMake(pbmDir, ["all"]);
    const ok = (gen === null || gen.ok) && make.ok;
    printResult(asJson, { ok, generator: gen, make }, `${make.stdout}\n${make.stderr}`.trim());
    if (!ok) process.exit(1);
    return;
  }

  if (cmd === "pdf") {
    const res = await buildProblemPdfs(pbmDir);
    printResult(
      asJson,
      res,
      `PDFs: ${Object.keys(res.pdfs).join(", ") || "none"}${res.usedFallback ? " (via Chrome fallback)" : ""}\n${res.warnings.join("\n")}`.trim(),
    );
    if (!res.ok) process.exit(1);
    return;
  }

  if (cmd === "lint") {
    const res = await jtkLint(pbmDir);
    printResult(asJson, res, `${res.stdout}\n${res.stderr}`.trim());
    if (!res.ok) process.exit(1);
    return;
  }

  if (cmd === "create" || cmd === "edit") {
    const model = typeof flags.model === "string" ? flags.model : DEFAULT_MODEL;
    const prompt = positional.slice(2).join(" ").trim();
    if (!prompt) {
      console.error(`Provide an instruction for '${cmd}'.`);
      process.exit(1);
    }
    const res = await runClosedLoopAi({
      mode: cmd,
      pbmDir,
      prompt,
      model,
    });
    printResult(
      asJson,
      res,
      res.ok
        ? `OK (${res.model}, ${res.attempts} attempt(s)): ${res.summary}\nFiles: ${res.writtenFiles.join(", ")}`
        : `FAILED (${res.model}): ${res.error}`,
    );
    if (!res.ok) process.exit(1);
    return;
  }

  console.error(`Unknown command '${cmd}'. Run 'pedit --help'.`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
