import { existsSync, readFileSync } from "node:fs";
import { assertSafeRelativePath } from "./pbm.ts";

function useColor(forceNoColor = false): boolean {
  if (forceNoColor) return false;
  if (process.env.NO_COLOR !== undefined) return false;
  return Boolean(process.stdout.isTTY);
}

export function ansi(forceNoColor = false) {
  const on = useColor(forceNoColor);
  const wrap = (code: string, s: string) => (on ? `\x1b[${code}m${s}\x1b[0m` : s);
  return {
    bold: (s: string) => wrap("1", s),
    dim: (s: string) => wrap("2", s),
    red: (s: string) => wrap("31", s),
    green: (s: string) => wrap("32", s),
    yellow: (s: string) => wrap("33", s),
    cyan: (s: string) => wrap("36", s),
  };
}

export interface FileDiffSummary {
  file: string;
  isNew: boolean;
  added: number;
  removed: number;
  diffText: string;
}

export function buildFileDiff(
  file: string,
  oldContent: string | undefined,
  newContent: string,
  forceNoColor = false,
): FileDiffSummary {
  const c = ansi(forceNoColor);
  const isNew = oldContent === undefined;
  const oldLines = isNew ? [] : oldContent.split(/\r?\n/);
  const newLines = newContent.split(/\r?\n/);

  const header = isNew
    ? c.cyan(`+++ ${file} (new file, ${newLines.length} lines)`)
    : c.cyan(`--- a/${file}\n+++ b/${file}`);

  if (isNew) {
    const previewLines = newLines.slice(0, 60).map((l) => c.green(`+ ${l}`));
    if (newLines.length > 60) {
      previewLines.push(c.dim(`... (+${newLines.length - 60} more lines)`));
    }
    return {
      file,
      isNew: true,
      added: newLines.length,
      removed: 0,
      diffText: [header, ...previewLines].join("\n"),
    };
  }

  // Simple line-level LCS diff for clear, dependency-free preview
  const m = oldLines.length;
  const n = newLines.length;
  if (m * n > 250_000) {
    return {
      file,
      isNew: false,
      added: newLines.length,
      removed: oldLines.length,
      diffText: `${header}\n${c.dim(`(large file: ${m} -> ${n} lines)`)}`,
    };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        oldLines[i] === newLines[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops: Array<{ type: " " | "+" | "-"; line: string }> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      ops.push({ type: " ", line: oldLines[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "-", line: oldLines[i] });
      i++;
    } else {
      ops.push({ type: "+", line: newLines[j] });
      j++;
    }
  }
  while (i < m) ops.push({ type: "-", line: oldLines[i++] });
  while (j < n) ops.push({ type: "+", line: newLines[j++] });

  let added = 0;
  let removed = 0;
  const changedIdx = new Set<number>();
  ops.forEach((op, idx) => {
    if (op.type === "+") added++;
    if (op.type === "-") removed++;
    if (op.type !== " ") {
      for (let k = Math.max(0, idx - 2); k <= Math.min(ops.length - 1, idx + 2); k++) {
        changedIdx.add(k);
      }
    }
  });

  if (added === 0 && removed === 0) {
    return {
      file,
      isNew: false,
      added: 0,
      removed: 0,
      diffText: `${header}\n${c.dim("(no changes)")}`,
    };
  }

  const rendered: string[] = [header];
  let prevShown = -1;
  const maxLines = 80;
  let shown = 0;
  for (let idx = 0; idx < ops.length; idx++) {
    if (!changedIdx.has(idx)) continue;
    if (prevShown !== -1 && idx > prevShown + 1) {
      rendered.push(c.dim("@@ ... @@"));
    }
    const op = ops[idx];
    if (op.type === "+") rendered.push(c.green(`+ ${op.line}`));
    else if (op.type === "-") rendered.push(c.red(`- ${op.line}`));
    else rendered.push(c.dim(`  ${op.line}`));
    prevShown = idx;
    shown++;
    if (shown >= maxLines) {
      rendered.push(c.dim("... (diff truncated)"));
      break;
    }
  }

  return { file, isNew: false, added, removed, diffText: rendered.join("\n") };
}

export function previewProposedWrites(
  pbmDir: string,
  files: Record<string, string>,
  forceNoColor = false,
): { summaries: FileDiffSummary[]; text: string } {
  const summaries: FileDiffSummary[] = [];
  for (const [relFile, newContent] of Object.entries(files)) {
    const absTarget = assertSafeRelativePath(pbmDir, relFile);
    const oldContent = existsSync(absTarget) ? readFileSync(absTarget, "utf8") : undefined;
    summaries.push(buildFileDiff(relFile, oldContent, newContent, forceNoColor));
  }
  return {
    summaries,
    text: summaries.map((s) => s.diffText).join("\n\n"),
  };
}
