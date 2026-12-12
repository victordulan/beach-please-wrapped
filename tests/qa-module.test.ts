// fz2: pastila „Mod test” (QaBadge, montată în <Screen> pe fiecare ecran de telefon) nu mai trage supabase-js
// în primul load. Funcțiile QA stau în lib/qa.ts, fără niciun import; QaBadge le ia de acolo, nu din lib/events.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: null }));

const ROOT = join(__dirname, "..");

/** Tot ce importă un fișier, citit ca text: import, import type, export … from, import(), require(). */
function importsOf(rel: string): string[] {
  const src = readFileSync(join(ROOT, rel), "utf8");
  return ts.preProcessFile(src, true, true).importedFiles.map((f) => f.fileName);
}

describe("lib/qa.ts", () => {
  it("n-are niciun import (nu poate trage nimic în bundle-ul paginilor)", () => {
    expect(importsOf("lib/qa.ts")).toEqual([]);
  });
});

describe("components/QaBadge.tsx", () => {
  it("ia funcțiile QA din lib/qa, nu din lib/events sau lib/supabase", () => {
    const deps = importsOf("components/QaBadge.tsx");
    expect(deps).toContain("@/lib/qa");
    expect(deps).not.toContain("@/lib/events");
    expect(deps).not.toContain("@/lib/supabase");
    expect(deps).not.toContain("@supabase/supabase-js");
  });
});

describe("lib/events re-exportă funcțiile din lib/qa", () => {
  it("importurile vechi din @/lib/events primesc exact aceleași funcții", async () => {
    const events = await import("@/lib/events");
    const qa = await import("@/lib/qa");
    expect(events.isQA).toBe(qa.isQA);
    expect(events.readQA).toBe(qa.readQA);
    expect(events.qaExitHref).toBe(qa.qaExitHref);
  });
});
