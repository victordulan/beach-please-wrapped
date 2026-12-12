import { describe, expect, it } from "vitest";
import { brandLineText } from "@/components/story/remotion/WrappedComposition";
import { DEMO_FESTIVAL_LABEL } from "@/lib/demo";
import { FESTIVAL_BRAND } from "@/lib/festival";

// Linia de brand de la y 1770 (Inter 600 36 pe 936 px): ediția stă lângă numele festivalului, iar în demo rămâne doar
// ultima notă („date simulate”), ca linia să încapă fără „…” (punctul 2: texte suprapuse/tăiate).
describe("brandLineText", () => {
  const name = FESTIVAL_BRAND.name;
  it("real: Wrapped · {festival} {ediție}", () => {
    expect(brandLineText({ festival: name, edition: "2026" })).toBe(`Wrapped · ${name} 2026`);
    expect(brandLineText({ festival: `${name} 2026`, edition: "2026" })).toBe(`Wrapped · ${name} 2026`);
    expect(brandLineText({ festival: "", edition: "2026" })).toBe("");
  });
  it("demo: ediția lângă nume, apoi „date simulate” (marcajul demo rămâne)", () => {
    const t = brandLineText({ festival: DEMO_FESTIVAL_LABEL, edition: "2026" });
    expect(t.startsWith(`Wrapped · ${DEMO_FESTIVAL_LABEL.split(" · ")[0]} 2026 · `)).toBe(true);
    expect(t.endsWith("date simulate")).toBe(true);
    expect(t.length).toBeLessThanOrEqual(48);
  });
});
