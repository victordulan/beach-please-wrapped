// fz2: pe „/” și „/wrapped” primul load nu trage supabase-js. Testul merge pe tot lanțul de importuri, nu doar pe
// QaBadge: pornește din fișierele rutei (layout, page, error, global-error…), urmează importurile statice de valori
// (nu `import type`, nu `import()`, care se încarcă lazy) și, din primul fișier „use client”, pică la orice lanț
// care ajunge la lib/supabase sau @supabase/*. Ai nevoie de Supabase pe aceste pagini? Încarcă modulul cu import(),
// ca loadEvents / loadCrewApi din app/wrapped/page.tsx.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const CODE = [".tsx", ".ts", ".jsx", ".js", ".mjs"];
const SUPABASE = "lib/supabase.ts";

/** Citește un fișier după calea relativă la proiect; null dacă nu există. */
type Read = (rel: string) => string | null;
const disk: Read = (rel) => {
  const p = join(ROOT, rel);
  return existsSync(p) && statSync(p).isFile() ? readFileSync(p, "utf8") : null;
};

function resolveLocal(read: Read, spec: string, from: string): string | null {
  const base = spec.startsWith("@/")
    ? posix.normalize(spec.slice(2))
    : spec.startsWith(".")
      ? posix.join(posix.dirname(from), spec)
      : null;
  if (base === null) return null; // pachet npm: nu coborâm în el
  for (const c of [base, ...CODE.map((e) => base + e), ...CODE.map((e) => `${base}/index${e}`)]) {
    if (read(c) !== null) return c;
  }
  return null;
}

/** „use client” în prolog + importurile statice de valori (cu linia), fără `import type` și fără `import()`. */
function scan(src: string, rel: string): { client: boolean; deps: { spec: string; line: number }[] } {
  const kind = /\.[jt]sx$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, kind);
  const line = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  let client = false;
  for (const st of sf.statements) {
    if (!ts.isExpressionStatement(st) || !ts.isStringLiteral(st.expression)) break;
    if (st.expression.text === "use client") client = true;
  }
  const deps: { spec: string; line: number }[] = [];
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      const c = st.importClause;
      const named = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : null;
      const typeOnly = !!c && (c.isTypeOnly || (!c.name && !!named && named.length > 0 && named.every((e) => e.isTypeOnly)));
      if (!typeOnly) deps.push({ spec: st.moduleSpecifier.text, line: line(st) });
    } else if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
      const named = st.exportClause && ts.isNamedExports(st.exportClause) ? st.exportClause.elements : null;
      const typeOnly = st.isTypeOnly || (!!named && named.length > 0 && named.every((e) => e.isTypeOnly));
      if (!typeOnly) deps.push({ spec: st.moduleSpecifier.text, line: line(st) });
    }
  }
  (function walk(n: ts.Node) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "require") {
      const a = n.arguments[0];
      if (a && ts.isStringLiteral(a)) deps.push({ spec: a.text, line: line(n) });
    }
    ts.forEachChild(n, walk);
  })(sf);
  return { client, deps };
}

/** Lanțurile din cod client („use client” și tot ce importă static) până la Supabase. */
function clientChainsToSupabase(read: Read, entries: string[]): string[] {
  const chains: string[] = [];
  const seen = new Set<string>();
  const visit = (rel: string, inClient: boolean, path: string[]) => {
    const src = read(rel);
    if (src === null) return;
    const { client, deps } = scan(src, rel);
    const mode = inClient || client;
    if (seen.has(`${rel}|${mode}`)) return;
    seen.add(`${rel}|${mode}`);
    for (const d of deps) {
      const hop = `${rel}:${d.line}`;
      const next = resolveLocal(read, d.spec, rel);
      if (d.spec.startsWith("@supabase/") || next === SUPABASE) {
        if (mode) chains.push([...path, hop, d.spec].join(" → "));
      } else if (next && CODE.some((e) => next.endsWith(e))) {
        visit(next, mode, [...path, hop]);
      }
    }
  };
  for (const e of entries) visit(e, false, []);
  return chains;
}

/** Fișierele pe care Next le pune pe ruta cu segmentele date (ex. ["app", "app/wrapped"]), cele care există. */
function routeEntries(read: Read, segments: string[]): string[] {
  const files = ["app/global-error.tsx"];
  segments.forEach((dir, i) => {
    const names = ["layout", "template", "error", "loading", "not-found"];
    if (i === segments.length - 1) names.push("page");
    for (const n of names) for (const e of CODE) files.push(`${dir}/${n}${e}`);
  });
  return files.filter((f) => read(f) !== null);
}

describe("primul load pe / și /wrapped, fără supabase-js", () => {
  it.each([
    ["/", ["app"]],
    ["/wrapped", ["app", "app/wrapped"]],
  ])("%s: niciun lanț static din cod client până la lib/supabase", (_route, segments) => {
    const entries = routeEntries(disk, segments);
    expect(entries).toContain(`${segments[segments.length - 1]}/page.tsx`);
    expect(clientChainsToSupabase(disk, entries)).toEqual([]);
  });

  it("detectorul prinde lanțul client → … → supabase și ignoră import type, import() și codul doar de server", () => {
    const files: Record<string, string> = {
      "app/page.tsx": 'import Pill from "./Pill";\nimport { n } from "@/lib/serverOnly";\nexport default () => n;',
      "app/Pill.tsx": [
        '"use client";',
        'import type { EventType } from "@/lib/events";',
        'import { isQA } from "@/lib/mid";',
        'const lazy = () => import("@/lib/events");',
      ].join("\n"),
      "lib/mid.ts": 'export { isQA } from "./events";',
      "lib/events.ts": 'import { supabase } from "@/lib/supabase";\nexport const isQA = () => !supabase;',
      "lib/serverOnly.ts": 'import { supabase } from "@/lib/supabase";\nexport const n = !!supabase;',
      "lib/supabase.ts": 'import { createClient } from "@supabase/supabase-js";\nexport const supabase = createClient;',
    };
    const read: Read = (rel) => files[rel] ?? null;
    expect(clientChainsToSupabase(read, ["app/page.tsx"])).toEqual([
      "app/page.tsx:1 → app/Pill.tsx:3 → lib/mid.ts:1 → lib/events.ts:1 → @/lib/supabase",
    ]);
  });
});
