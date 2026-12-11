#!/usr/bin/env bun
import { existsSync, watch } from "node:fs";
import { join, resolve } from "node:path";
import indexHtml from "../public/index.html" with { type: "text" };
import { jtkLint, jtkMake, jtkVerify, runGenerator } from "./jtk.ts";
import { discoverProblems, inspectProblem, readProblemContext } from "./pbm.ts";
import { buildProblemPdfs } from "./pdf.ts";

export function startViewerServer(opts?: { port?: number; rootDir?: string }) {
  const port = opts?.port ?? Number(process.env.PORT || 3456);
  const rootDir = resolve(opts?.rootDir || process.env.PEDIT_PROBLEMS_DIR || join(import.meta.dir, "../.."));
  const sseClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const encoder = new TextEncoder();

  function broadcastEvent(event: string, payload: Record<string, unknown>) {
    const chunk = encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    for (const controller of sseClients) {
      try {
        controller.enqueue(chunk);
      } catch {
        sseClients.delete(controller);
      }
    }
  }

  let watchTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    watch(rootDir, { recursive: true }, (_eventType, filename) => {
      if (!filename) return;
      const name = String(filename);
      if (name.includes("node_modules") || name.includes(".git") || name.includes("jtk-")) return;
      if (watchTimer) clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        broadcastEvent("problem-changed", { file: name, ts: Date.now() });
      }, 300);
    });
  } catch {
    // Recursive watch may not be supported on some filesystems
  }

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

      if (pathname === "/api/events" && req.method === "GET") {
        let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            ctrl = controller;
            sseClients.add(controller);
            controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`));
          },
          cancel() {
            if (ctrl) sseClients.delete(ctrl);
          },
        });
        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          },
        });
      }

      const actionMatch = /^\/api\/problems\/([^/]+)\/action$/.exec(pathname);
      if (actionMatch && req.method === "POST") {
        const id = decodeURIComponent(actionMatch[1]);
        const p = findById(id);
        if (!p) return json({ error: "Problem not found" }, 404);

        let body: { action?: string } = {};
        try {
          body = (await req.json()) as { action?: string };
        } catch { }
        const action = body.action || "make";

        if (action === "pdf") {
          const pdfRes = await buildProblemPdfs(p.path);
          broadcastEvent("problem-changed", { id: p.id, action, ts: Date.now() });
          return json({ action, ...pdfRes }, pdfRes.ok ? 200 : 500);
        }
        if (action === "make") {
          const gen = await runGenerator(p.path);
          const make = await jtkMake(p.path, ["all"]);
          const ok = (gen === null || gen.ok) && make.ok;
          broadcastEvent("problem-changed", { id: p.id, action, ts: Date.now() });
          return json({ ok, action, generator: gen, make }, ok ? 200 : 500);
        }
        if (action === "lint") {
          const lint = await jtkLint(p.path);
          return json({ ok: lint.ok, action, lint }, lint.ok ? 200 : 500);
        }
        if (action === "verify") {
          const sols = p.solutions.length ? p.solutions : ["solution.cc"];
          const verify = await jtkVerify(p.path, sols);
          return json({ ok: verify.ok, action, verify }, verify.ok ? 200 : 500);
        }
        return json({ error: `Unknown action '${action}'` }, 400);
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
