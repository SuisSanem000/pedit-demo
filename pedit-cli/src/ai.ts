import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { OpenRouter } from "@openrouter/sdk";
import { jtkLint, jtkMake, runGenerator, type CmdResult } from "./jtk.ts";
import { applyFileWrites, readProblemContext } from "./pbm.ts";
import { buildProblemPdfs, type PdfBuildResult } from "./pdf.ts";

export interface ModelInfo {
  id: string;
  note: string;
}

export const CHEAP_MODELS: ModelInfo[] = [
  { id: "openai/gpt-4o-mini", note: "Default ultra-low-cost reliable JSON model" },
  { id: "google/gemini-2.5-flash-lite", note: "Ultra-low-cost fast Gemini model" },
  { id: "deepseek/deepseek-chat-v3-0324", note: "DeepSeek model (per last meeting)" },
];

export const DEFAULT_MODEL = process.env.PEDIT_MODEL || CHEAP_MODELS[0].id;

export const EDIT_PRESETS: Record<string, string> = {
  "add-edge-tests":
    "Add meaningful edge-case tests (minimum N, maximum/boundary values, negatives/zeros if valid, ties) to sample-2.inp or private-correctness-*.inp / generate.ts without modifying *.cor files.",
  "add-slow-solution":
    "Add a plausible O(n^2) solution-slow.cc and a large efficiency test (e.g. private-efficiency-1.inp or via generate.ts plus a .ops time limit) so slow solutions exceed the limit.",
  "tighten-constraints":
    "Tighten input bounds in problem.<lang>.tex and generate.ts so naive brute-force solutions time out, keeping the golden solution valid.",
  "translate-es":
    "Translate the existing English statement (problem.en.tex and problem.en.yml) accurately into Spanish (problem.es.tex and problem.es.yml), preserving math and \\Sample macros.",
  "translate-ca":
    "Translate the existing statement accurately into Catalan (problem.ca.tex and problem.ca.yml), preserving math and \\Sample macros.",
  "fix-lint":
    "Fix all structure, LaTeX, handler.yml, or testcase issues reported by jtk lint and jtk make.",
};

export interface AiEditResponse {
  summary: string;
  runGenerator?: boolean;
  files: Record<string, string>;
}

export interface ClosedLoopResult {
  ok: boolean;
  model: string;
  attempts: number;
  summary: string;
  writtenFiles: string[];
  steps: Array<{
    attempt: number;
    summary: string;
    writtenFiles: string[];
    skippedProtectedFiles?: string[];
    generator?: CmdResult | null;
    make?: CmdResult;
    pdf?: PdfBuildResult;
    lint?: CmdResult;
  }>;
  error?: string;
}

function parseEnvKeyFromFile(filePath: string): string | undefined {
  if (!existsSync(filePath)) return undefined;
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?OPENROUTER_API_KEY\s*=\s*["']?([^"'\s#]+)["']?/.exec(line);
    if (m) return m[1];
  }
  return undefined;
}

export function getGlobalEnvPath(): string {
  return join(homedir(), ".pedit.env");
}

export function saveApiKey(rawKey: string, envPath = getGlobalEnvPath()): { path: string; masked: string } {
  const key = rawKey.trim().replace(/^["']|["']$/g, "");
  if (!key || /^your[-_]?key/i.test(key)) {
    throw new Error("Provide a valid OpenRouter API key (not empty or placeholder).");
  }
  writeFileSync(envPath, `OPENROUTER_API_KEY=${key}\n`, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(envPath, 0o600);
  } catch { }
  const masked = key.length > 10 ? `${key.slice(0, 6)}...${key.slice(-4)}` : "***";
  return { path: envPath, masked };
}

function findEnvKey(): string | undefined {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  if (
    process.env.ANTHROPIC_AUTH_TOKEN &&
    (process.env.ANTHROPIC_BASE_URL || "").toLowerCase().includes("openrouter")
  ) {
    return process.env.ANTHROPIC_AUTH_TOKEN;
  }
  let cur = resolve(process.cwd());
  for (let i = 0; i < 6; i++) {
    const found = parseEnvKeyFromFile(join(cur, ".env"));
    if (found) return found;
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return parseEnvKeyFromFile(getGlobalEnvPath());
}

export function loadSkillsPrompt(skillsDir?: string): string {
  const dir = skillsDir || join(import.meta.dir, "..", "skills");
  const files = ["authoring-skill.md", "pedagogy-and-cpp.md"];
  const snippets: string[] = [];
  for (const name of files) {
    const p = join(dir, name);
    if (existsSync(p)) {
      snippets.push(readFileSync(p, "utf8").trim());
    }
  }
  return snippets.join("\n\n");
}

export function loadSystemPrompt(skillsDir?: string): string {
  const dir = skillsDir || join(import.meta.dir, "..", "skills");
  const sysPath = join(dir, "system-prompt.md");
  const basePrompt = existsSync(sysPath)
    ? readFileSync(sysPath, "utf8").trim()
    : [
        "You are pedit, an expert Jutge.org programming problem authoring agent.",
        "Return ONLY valid JSON with this exact schema:",
        '{"summary":"short description","runGenerator":false,"files":{"relative/path":"full file content"}}',
        "NEVER output any `*.cor` file or `problem.yml`.",
      ].join("\n");
  const skills = loadSkillsPrompt(dir);
  return skills ? `${basePrompt}\n\n${skills}` : basePrompt;
}

function extractJsonObject(raw: string): AiEditResponse {
  const cleaned = raw.trim();
  let jsonText = cleaned;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(cleaned);
  if (fenced) {
    jsonText = fenced[1].trim();
  } else {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      jsonText = cleaned.slice(first, last + 1);
    }
  }
  const parsed = JSON.parse(jsonText) as Partial<AiEditResponse>;
  if (!parsed || typeof parsed.files !== "object" || parsed.files === null) {
    throw new Error("Model response JSON must contain a 'files' object.");
  }
  return {
    summary: typeof parsed.summary === "string" ? parsed.summary : "Updated problem files",
    runGenerator: Boolean(parsed.runGenerator),
    files: parsed.files as Record<string, string>,
  };
}

async function callOpenRouter(
  model: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<AiEditResponse> {
  const apiKey = findEnvKey();
  if (!apiKey || /^your[-_]?key/i.test(apiKey.trim())) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. Run `pedit login "<your-openrouter-key>"` (or export OPENROUTER_API_KEY). Non-AI commands (list, status, show, build, pdf, lint) work without a key.',
    );
  }
  const client = new OpenRouter({ apiKey });
  const response = await client.chat.send({
    chatRequest: {
      model,
      temperature: 0.2,
      stream: false,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    },
  });

  const msgContent = response.choices?.[0]?.message?.content;
  const text =
    typeof msgContent === "string"
      ? msgContent
      : Array.isArray(msgContent)
        ? msgContent
            .map((part) => ("text" in part && typeof part.text === "string" ? part.text : ""))
            .join("")
        : "";

  if (!text.trim()) {
    throw new Error("OpenRouter returned an empty response.");
  }
  return extractJsonObject(text);
}

export async function proposeAiEdits(opts: {
  mode: "create" | "edit";
  pbmDir: string;
  prompt: string;
  model?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<{
  ok: boolean;
  model: string;
  summary: string;
  runGenerator: boolean;
  writableFiles: Record<string, string>;
  skippedProtectedFiles: string[];
  error?: string;
}> {
  const model = opts.model || DEFAULT_MODEL;
  const pbmDir = resolve(opts.pbmDir);
  const systemPrompt = loadSystemPrompt();
  const existingFiles = existsSync(pbmDir) ? readProblemContext(pbmDir) : {};
  const historyBlock = opts.history?.length
    ? `\nRecent conversation:\n${opts.history
        .slice(-6)
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join("\n")}\n`
    : "";

  const userPrompt = [
    `Mode: ${opts.mode}`,
    `Target folder: ${pbmDir}`,
    historyBlock,
    `User request: ${opts.prompt}`,
    Object.keys(existingFiles).length
      ? `\nExisting files:\n${JSON.stringify(existingFiles, null, 2)}`
      : "\nFolder is new/empty. Create all required files for a valid `.pbm` problem.",
  ].join("\n");

  try {
    const aiResp = await callOpenRouter(model, systemPrompt, userPrompt);
    const skippedProtectedFiles: string[] = [];
    const writableFiles: Record<string, string> = {};
    for (const [k, v] of Object.entries(aiResp.files)) {
      if (k.endsWith(".cor") || k === "problem.yml") {
        skippedProtectedFiles.push(k);
      } else {
        writableFiles[k] = v;
      }
    }
    return {
      ok: true,
      model,
      summary: aiResp.summary,
      runGenerator: Boolean(aiResp.runGenerator),
      writableFiles,
      skippedProtectedFiles,
    };
  } catch (err) {
    return {
      ok: false,
      model,
      summary: "OpenRouter call failed",
      runGenerator: false,
      writableFiles: {},
      skippedProtectedFiles: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function verifyAndFinalizeWrites(opts: {
  pbmDir: string;
  model: string;
  summary: string;
  runGenerator: boolean;
  writableFiles: Record<string, string>;
  skippedProtectedFiles?: string[];
  maxRetries?: number;
}): Promise<ClosedLoopResult> {
  const pbmDir = resolve(opts.pbmDir);
  const writtenFiles = applyFileWrites(pbmDir, opts.writableFiles);
  const generator =
    opts.runGenerator || writtenFiles.includes("generate.ts") ? await runGenerator(pbmDir) : null;
  const make = await jtkMake(pbmDir, ["all"]);
  const pdf = make.ok ? await buildProblemPdfs(pbmDir) : undefined;
  const lint = make.ok ? await jtkLint(pbmDir) : undefined;

  const step1 = {
    attempt: 1,
    summary: opts.summary,
    writtenFiles,
    skippedProtectedFiles: opts.skippedProtectedFiles?.length ? opts.skippedProtectedFiles : undefined,
    generator,
    make,
    pdf,
    lint,
  };

  const allOk =
    (generator === null || generator.ok) &&
    make.ok &&
    Boolean(pdf?.ok) &&
    Boolean(lint?.ok);

  if (allOk) {
    return {
      ok: true,
      model: opts.model,
      attempts: 1,
      summary: opts.summary,
      writtenFiles,
      steps: [step1],
    };
  }

  const errs: string[] = [];
  if (generator && !generator.ok) errs.push(`generator error:\n${generator.stdout}\n${generator.stderr}`);
  if (!make.ok) errs.push(`jtk make error:\n${make.stdout}\n${make.stderr}`);
  if (pdf && !pdf.ok) errs.push(`pdf error:\n${pdf.warnings.join("\n")}\n${pdf.jtkResult.stdout}`);
  if (lint && !lint.ok) errs.push(`jtk lint error:\n${lint.stdout}\n${lint.stderr}`);
  const feedback = errs.join("\n---\n").slice(0, 4000);

  if ((opts.maxRetries ?? 2) <= 0) {
    return {
      ok: false,
      model: opts.model,
      attempts: 1,
      summary: opts.summary,
      writtenFiles,
      steps: [step1],
      error: feedback || "Closed-loop verification failed.",
    };
  }

  const retry = await runClosedLoopAi({
    mode: "edit",
    pbmDir,
    prompt: `Fix these exact build/lint errors from the previous edit (${opts.summary}):\n${feedback}`,
    model: opts.model,
    maxRetries: (opts.maxRetries ?? 2) - 1,
  });

  return {
    ...retry,
    attempts: 1 + retry.attempts,
    steps: [step1, ...retry.steps],
  };
}

export async function runClosedLoopAi(opts: {
  mode: "create" | "edit";
  pbmDir: string;
  prompt: string;
  model?: string;
  maxRetries?: number;
}): Promise<ClosedLoopResult> {
  const model = opts.model || DEFAULT_MODEL;
  const maxRetries = opts.maxRetries ?? 2;
  const pbmDir = resolve(opts.pbmDir);
  const systemPrompt = loadSystemPrompt();

  const steps: ClosedLoopResult["steps"] = [];
  let feedback = "";

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const existingFiles = existsSync(pbmDir) ? readProblemContext(pbmDir) : {};
    const userPrompt = [
      `Mode: ${opts.mode}`,
      `Target folder: ${pbmDir}`,
      `User request: ${opts.prompt}`,
      Object.keys(existingFiles).length
        ? `\nExisting files:\n${JSON.stringify(existingFiles, null, 2)}`
        : "\nFolder is new/empty. Create all required files for a valid `.pbm` problem.",
      feedback ? `\nPrevious build/lint failed. Fix these exact errors:\n${feedback}` : "",
    ].join("\n");

    let aiResp: AiEditResponse;
    try {
      aiResp = await callOpenRouter(model, systemPrompt, userPrompt);
    } catch (err) {
      return {
        ok: false,
        model,
        attempts: attempt,
        summary: "OpenRouter call failed",
        writtenFiles: [],
        steps,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    // Never write *.cor or problem.yml returned by the model; jtk generates *.cor.
    const skippedProtectedFiles: string[] = [];
    const writableFiles: Record<string, string> = {};
    for (const [k, v] of Object.entries(aiResp.files)) {
      if (k.endsWith(".cor") || k === "problem.yml") {
        skippedProtectedFiles.push(k);
      } else {
        writableFiles[k] = v;
      }
    }

    const writtenFiles = applyFileWrites(pbmDir, writableFiles);
    const generator =
      aiResp.runGenerator || writtenFiles.includes("generate.ts") ? await runGenerator(pbmDir) : null;
    const make = await jtkMake(pbmDir, ["all"]);
    const pdf = make.ok ? await buildProblemPdfs(pbmDir) : undefined;
    const lint = make.ok ? await jtkLint(pbmDir) : undefined;

    steps.push({
      attempt,
      summary: aiResp.summary,
      writtenFiles,
      skippedProtectedFiles: skippedProtectedFiles.length ? skippedProtectedFiles : undefined,
      generator,
      make,
      pdf,
      lint,
    });

    const allOk =
      (generator === null || generator.ok) &&
      make.ok &&
      Boolean(pdf?.ok) &&
      Boolean(lint?.ok);

    if (allOk) {
      return {
        ok: true,
        model,
        attempts: attempt,
        summary: aiResp.summary,
        writtenFiles,
        steps,
      };
    }

    const errs: string[] = [];
    if (generator && !generator.ok) errs.push(`generator error:\n${generator.stdout}\n${generator.stderr}`);
    if (!make.ok) errs.push(`jtk make error:\n${make.stdout}\n${make.stderr}`);
    if (pdf && !pdf.ok) errs.push(`pdf error:\n${pdf.warnings.join("\n")}\n${pdf.jtkResult.stdout}`);
    if (lint && !lint.ok) errs.push(`jtk lint error:\n${lint.stdout}\n${lint.stderr}`);
    feedback = errs.join("\n---\n").slice(0, 4000);
  }

  return {
    ok: false,
    model,
    attempts: steps.length,
    summary: steps[steps.length - 1]?.summary || "Failed after retries",
    writtenFiles: steps.flatMap((s) => s.writtenFiles),
    steps,
    error: feedback || "Closed-loop verification failed after maximum retries.",
  };
}
