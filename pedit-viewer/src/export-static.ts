#!/usr/bin/env bun
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { discoverProblems, readProblemContext } from "./pbm.ts";

const outDir = resolve(process.argv[2] || join(import.meta.dir, "..", "dist-pages"));
const rootDir = resolve(process.env.PEDIT_PROBLEMS_DIR || join(import.meta.dir, "../.."));
const indexHtmlPath = join(import.meta.dir, "..", "public", "index.html");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, "problems"), { recursive: true });

cpSync(indexHtmlPath, join(outDir, "index.html"));

const problems = discoverProblems(rootDir, false);
const manifestProblems: Array<{
  id: string;
  name: string;
  relPath: string;
  title: string;
  languages: string[];
  pdfs: Record<string, string>;
  solutions: string[];
  sampleTests: string[];
  privateTests: string[];
  missingCor: string[];
  filesUrl: string;
}> = [];

for (const p of problems) {
  const destProbDir = join(outDir, "problems", p.id);
  mkdirSync(destProbDir, { recursive: true });

  const pdfLinks: Record<string, string> = {};
  for (const [lang, pdfAbs] of Object.entries(p.pdfs)) {
    if (existsSync(pdfAbs)) {
      const pdfFile = `problem.${lang}.pdf`;
      cpSync(pdfAbs, join(destProbDir, pdfFile));
      pdfLinks[lang] = `./problems/${p.id}/${pdfFile}`;
    }
  }

  const files = readProblemContext(p.path);
  const { path: _omitAbsPath, ...publicSummary } = p;
  writeFileSync(
    join(destProbDir, "files.json"),
    JSON.stringify({ summary: publicSummary, files }, null, 2),
    "utf8",
  );

  manifestProblems.push({
    id: p.id,
    name: p.name,
    relPath: p.relPath,
    title: p.title,
    languages: p.languages,
    pdfs: pdfLinks,
    solutions: p.solutions,
    sampleTests: p.sampleTests,
    privateTests: p.privateTests,
    missingCor: p.missingCor,
    filesUrl: `./problems/${p.id}/files.json`,
  });
}

writeFileSync(
  join(outDir, "manifest.json"),
  JSON.stringify(
    {
      mode: "static",
      sourceLabel: basename(rootDir) + "/",
      generatedAt: new Date().toISOString(),
      problems: manifestProblems,
    },
    null,
    2,
  ),
  "utf8",
);

console.log(
  `Exported unified static site to ${outDir} (${manifestProblems.length} problems).`,
);
