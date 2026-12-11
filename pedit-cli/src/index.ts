#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import {
  CHEAP_MODELS,
  DEFAULT_MODEL,
  EDIT_PRESETS,
  proposeAiEdits,
  runClosedLoopAi,
  saveApiKey,
  verifyAndFinalizeWrites,
} from "./ai.ts";
import { ansi, previewProposedWrites } from "./diff.ts";
import { jtkClean, jtkLint, jtkMake, jtkVerify, runGenerator } from "./jtk.ts";
import { buildProblemPdfs } from "./pdf.ts";
import {
  discoverProblems,
  inspectProblem,
  updateProblemHandler,
  updateProblemMeta,
} from "./pbm.ts";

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
          !["json", "help", "h", "dry-run"].includes(key)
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
  return `pedit-cli (v2) — AI-assisted Jutge problem editor CLI (wraps unmodified jtk)

Usage:
  pedit list [--dir <path>] [--json]             Discover .pbm problem folders
  pedit status <problem.pbm> [--json]            Summarize languages, PDFs, solutions, tests
  pedit show <problem.pbm> [file] [--json]       Print summary or file (blocks problem.yml)

Deterministic jtk & metadata helpers:
  pedit build <problem.pbm> [--json]             Run generate.ts (if present) + jtk make all
  pedit pdf <problem.pbm> [--json]               Run jtk make pdf (+ Chrome fallback)
  pedit lint <problem.pbm> [--json]              Run jtk lint
  pedit verify <problem.pbm> [sol...] [--json]   Run jtk verify against solutions
  pedit clean <problem.pbm> [--json]             Run jtk clean
  pedit meta <problem.pbm> --lang <cc> [--title ...] [--author ...] [--email ...] [--json]
  pedit handler <problem.pbm> [--handler ...] [--compilers ...] [--source-modifier ...] [--json]

AI commands (OpenRouter SDK, closed-loop with jtk):
  pedit login [<api-key>]                        Save OpenRouter API key locally (~/.pedit.env)
  pedit models [--json]                          List recommended models (default: ${DEFAULT_MODEL})
  pedit presets [--json]                         List built-in teacher edit presets
  pedit create <dir.pbm> "<idea>" [--model <id>] [--dry-run] [--json]
  pedit edit <dir.pbm> "<instruction>" [--preset <name>] [--model <id>] [--dry-run] [--json]
  pedit chat <dir.pbm> [--model <id>]            Interactive multi-turn editor with diff preview`;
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
    const c = ansi(asJson);
    printResult(
      asJson,
      { default: DEFAULT_MODEL, models: CHEAP_MODELS },
      CHEAP_MODELS.map((m) => `- ${c.cyan(m.id)}${m.id === DEFAULT_MODEL ? c.green(" (default)") : ""}: ${m.note}`).join("\n"),
    );
    return;
  }

  if (cmd === "presets") {
    const c = ansi(asJson);
    const presets = Object.entries(EDIT_PRESETS).map(([name, description]) => ({ name, description }));
    printResult(
      asJson,
      { presets },
      presets.map((p) => `${c.bold(c.cyan(p.name))}: ${p.description}`).join("\n"),
    );
    return;
  }

  if (cmd === "list") {
    const dir = typeof flags.dir === "string" ? flags.dir : ".";
    const problems = discoverProblems(dir, false);
    const c = ansi(asJson);
    printResult(
      asJson,
      problems,
      problems.length
        ? problems
            .map(
              (p) =>
                `${c.bold(p.relPath)} | ${c.cyan(p.title)} | langs=[${p.languages.join(",")}] | pdfs=[${Object.keys(p.pdfs).join(",")}]`,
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

  if (cmd === "verify") {
    let programs = positional.slice(2);
    if (!programs.length) {
      programs = inspectProblem(pbmDir).solutions;
    }
    if (!programs.length) {
      console.error("No solution files found to verify.");
      process.exit(1);
    }
    const res = await jtkVerify(pbmDir, programs);
    printResult(asJson, res, `${res.stdout}\n${res.stderr}`.trim() || (res.ok ? "Verification passed." : "Verification failed."));
    if (!res.ok) process.exit(1);
    return;
  }

  if (cmd === "clean") {
    const res = await jtkClean(pbmDir);
    printResult(asJson, res, `${res.stdout}\n${res.stderr}`.trim() || (res.ok ? "Cleaned generated artifacts." : "Clean failed."));
    if (!res.ok) process.exit(1);
    return;
  }

  if (cmd === "meta") {
    const lang = typeof flags.lang === "string" ? flags.lang : "en";
    const title = typeof flags.title === "string" ? flags.title : undefined;
    const author = typeof flags.author === "string" ? flags.author : undefined;
    const email = typeof flags.email === "string" ? flags.email : undefined;
    const res = updateProblemMeta(pbmDir, lang, { title, author, email });
    printResult(asJson, res, `Updated ${res.path}\n${JSON.stringify(res.data, null, 2)}`);
    return;
  }

  if (cmd === "handler") {
    const patch: Record<string, unknown> = {};
    if (typeof flags.handler === "string") patch.handler = flags.handler;
    if (typeof flags.compilers === "string") patch.compilers = flags.compilers;
    if (typeof flags["source-modifier"] === "string") patch.source_modifier = flags["source-modifier"];
    const res = updateProblemHandler(pbmDir, patch);
    printResult(asJson, res, `Updated ${res.path}\n${JSON.stringify(res.data, null, 2)}`);
    return;
  }

  if (cmd === "chat") {
    const model = typeof flags.model === "string" ? flags.model : DEFAULT_MODEL;
    const c = ansi(false);
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const history: Array<{ role: "user" | "assistant"; content: string }> = [];
    console.log(c.bold(c.cyan(`pedit chat (${model}) — ${pbmDir}`)));
    console.log(c.dim("Commands: /status, /presets, /preset <name> [extra], /help, /exit"));

    try {
      while (true) {
        const line = (await rl.question(c.bold("\npedit> "))).trim();
        if (!line) continue;
        if (line === "/exit" || line === "/quit") break;
        if (line === "/help") {
          console.log("/status — inspect problem\n/presets — list teacher presets\n/preset <name> [extra] — apply preset\n/exit — quit chat");
          continue;
        }
        if (line === "/status") {
          const info = inspectProblem(pbmDir);
          console.log(`${info.name} (${info.title}) | langs=[${info.languages.join(",")}] | samples=${info.sampleTests.length} | private=${info.privateTests.length}`);
          continue;
        }
        if (line === "/presets") {
          for (const [k, v] of Object.entries(EDIT_PRESETS)) {
            console.log(`- ${c.cyan(k)}: ${v}`);
          }
          continue;
        }

        let prompt = line;
        if (line.startsWith("/preset ")) {
          const rest = line.slice(8).trim();
          const [presetName, ...extra] = rest.split(/\s+/);
          const base = EDIT_PRESETS[presetName];
          if (!base) {
            console.log(c.red(`Unknown preset '${presetName}'. Type /presets to list.`));
            continue;
          }
          prompt = extra.length ? `${base}\nAdditional instructions: ${extra.join(" ")}` : base;
        }

        console.log(c.dim("Generating proposed edits..."));
        const proposal = await proposeAiEdits({
          mode: existsSync(pbmDir) ? "edit" : "create",
          pbmDir,
          prompt,
          model,
          history,
        });
        if (!proposal.ok) {
          console.log(c.red(`Error: ${proposal.error}`));
          continue;
        }
        console.log(`\n${c.bold("Summary:")} ${proposal.summary}`);
        const diff = previewProposedWrites(pbmDir, proposal.writableFiles, false);
        console.log("\n" + diff.text);
        if (proposal.skippedProtectedFiles.length) {
          console.log(c.yellow(`Skipped protected files: ${proposal.skippedProtectedFiles.join(", ")}`));
        }

        const ans = (await rl.question(c.bold("\nApply changes & run jtk make + lint? [y/N] "))).trim().toLowerCase();
        if (ans !== "y" && ans !== "yes") {
          console.log(c.yellow("Discarded proposed changes."));
          continue;
        }

        const verified = await verifyAndFinalizeWrites({
          pbmDir,
          model: proposal.model,
          summary: proposal.summary,
          runGenerator: proposal.runGenerator,
          writableFiles: proposal.writableFiles,
          skippedProtectedFiles: proposal.skippedProtectedFiles,
        });
        history.push({ role: "user", content: prompt });
        history.push({ role: "assistant", content: verified.summary });
        if (verified.ok) {
          console.log(c.green(`OK (${verified.attempts} attempt(s)): ${verified.summary}`));
        } else {
          console.log(c.red(`FAILED: ${verified.error}`));
        }
      }
    } finally {
      rl.close();
    }
    return;
  }

  if (cmd === "create" || cmd === "edit") {
    const model = typeof flags.model === "string" ? flags.model : DEFAULT_MODEL;
    const dryRun = Boolean(flags["dry-run"]);
    const presetName = typeof flags.preset === "string" ? flags.preset : undefined;
    const extraPrompt = positional.slice(2).join(" ").trim();
    let prompt = extraPrompt;

    if (presetName) {
      const presetPrompt = EDIT_PRESETS[presetName];
      if (!presetPrompt) {
        console.error(`Unknown preset '${presetName}'. Run 'pedit presets' to list available presets.`);
        process.exit(1);
      }
      prompt = extraPrompt ? `${presetPrompt}\nAdditional instructions: ${extraPrompt}` : presetPrompt;
    }

    if (!prompt) {
      console.error(`Provide an instruction or --preset for '${cmd}'.`);
      process.exit(1);
    }

    if (dryRun) {
      const proposal = await proposeAiEdits({ mode: cmd, pbmDir, prompt, model });
      if (!proposal.ok) {
        printResult(asJson, proposal, `FAILED (${proposal.model}): ${proposal.error}`);
        process.exit(1);
      }
      const diff = previewProposedWrites(pbmDir, proposal.writableFiles, asJson);
      printResult(
        asJson,
        { ok: true, dryRun: true, ...proposal, diff: diff.summaries },
        `DRY RUN (${proposal.model}): ${proposal.summary}\n\n${diff.text}`,
      );
      return;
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
