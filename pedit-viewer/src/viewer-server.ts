#!/usr/bin/env bun
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import indexHtml from "../public/index.html" with { type: "text" };
import { discoverProblems, inspectProblem, readProblemContext } from "./pbm.ts";
import { buildProblemPdfs } from "./pdf.ts";

export function startViewerServer(opts?: { port?: number; rootDir?: string }) {
  const port = opts?.port ?? Number(process.env.PORT || 3456);
  const rootDir = resolve(opts?.rootDir || process.env.PEDIT_PROBLEMS_DIR || join(import.meta.dir, "../.."));

  function json(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data, null, 2), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  function findById(id: string) {
    return discoverProblems(rootDir, false).find((p) => p.id === id);
  }

  const server = Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      const pathname = url.pathname;

      if (pathname === "/" || pathname === "/index.html") {
        return new Response(indexHtml, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }

      if (pathname === "/api/problems" && req.method === "GET") {
        const problems = discoverProblems(rootDir, false);
        return json({ mode: "server", root: rootDir, sourceLabel: rootDir, problems });
      }

      const pdfMatch = /^\/api\/problems\/([^/]+)\/pdf$/.exec(pathname);
      if (pdfMatch && req.method === "GET") {
        const id = decodeURIComponent(pdfMatch[1]);
        const p = findById(id);
        if (!p) return json({ error: "Problem not found" }, 404);

        const reqLang = url.searchParams.get("lang") || p.languages[0] || "en";
        const rebuild = url.searchParams.get("rebuild") === "1";

        let info = inspectProblem(p.path, rootDir);
        let pdfPath = info.pdfs[reqLang] || Object.values(info.pdfs)[0];

        if (!pdfPath || rebuild) {
          const res = await buildProblemPdfs(p.path);
          info = inspectProblem(p.path, rootDir);
          pdfPath = info.pdfs[reqLang] || Object.values(info.pdfs)[0];
          if (!res.ok && !pdfPath) {
            return json({ error: "PDF build failed", details: res }, 500);
          }
        }

        if (!pdfPath || !existsSync(pdfPath)) {
          return json({ error: `PDF not available for language '${reqLang}'` }, 404);
        }

        return new Response(Bun.file(pdfPath), {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `inline; filename="${p.name}.${reqLang}.pdf"`,
          },
        });
      }

      const filesMatch = /^\/api\/problems\/([^/]+)\/files$/.exec(pathname);
      if (filesMatch && req.method === "GET") {
        const id = decodeURIComponent(filesMatch[1]);
        const p = findById(id);
        if (!p) return json({ error: "Problem not found" }, 404);
        return json({ summary: p, files: readProblemContext(p.path) });
      }

      return json({ error: "Not found" }, 404);
    },
  });

  console.log(`pedit PDF Viewer running at http://localhost:${server.port} (root: ${rootDir})`);
  return server;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  let rootDir: string | undefined;
  let port: number | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dir" && args[i + 1]) rootDir = resolve(args[++i]);
    else if (args[i] === "--port" && args[i + 1]) port = Number(args[++i]);
  }
  startViewerServer({ port, rootDir });
}
