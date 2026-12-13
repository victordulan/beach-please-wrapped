// Coordonator, 04:00: un jurat care iese din pit cu „Vezi scorul în Wrapped” ajunge pe /bilet?sesiune=…, la „Ai un
// cartonaș?”. N-are cartonaș și n-a folosit Mod festival, deci n-avea de unde ști că „Simulare GPS (exemplu)” e drumul.
// Cu sesiune din pit (și fără cod), formularul spune că scorul e gata și pune simularea ca buton principal.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TicketCodeForm from "@/components/ticket/TicketCodeForm";

const base = { festivalName: "Fest", error: "", onSubmit: () => {}, onImport: () => {}, onSimulation: () => {} };
const html = (fromPit: boolean) => renderToStaticMarkup(createElement(TicketCodeForm, { ...base, fromPit }));
/** Butoanele și linkurile, în ordinea din pagină, cu clasa (btn-primary = principal). */
const actions = (h: string) =>
  [...h.matchAll(/<(button|a|label)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({
    text: m[3].replace(/<[^>]+>/g, "").trim(),
    primary: /data-primary|btn-primary|\bprimary\b/.test(m[2]),
  }));

describe("/bilet venit din pit (sesiune fără cod)", () => {
  it("spune că scorul e gata și pune „Simulare GPS (exemplu)” ca prim buton, cel principal", () => {
    const h = html(true);
    expect(h).toContain("Scorul din pit e gata");
    const a = actions(h).filter((x) => x.text && x.text !== "");
    const sim = a.findIndex((x) => x.text.startsWith("Simulare GPS"));
    const code = a.findIndex((x) => x.text === "Vezi Wrapped-ul");
    expect(sim).toBeGreaterThanOrEqual(0);
    expect(a[sim].primary).toBe(true);
    expect(code).toBeGreaterThan(sim);
    expect(a[code].primary).toBe(false);
    // simularea rămâne marcată ca exemplu, nu ca seara lui
    expect(h).toMatch(/Simulare GPS \(exemplu\)/);
  });

  it("fără pit (ruta prezentatorului / bilet): formularul rămâne cum era", () => {
    const h = html(false);
    expect(h).not.toContain("Scorul din pit e gata");
    expect(h).toContain("Ai un cartonaș?");
    const a = actions(h);
    expect(a.find((x) => x.text === "Vezi Wrapped-ul")?.primary).toBe(true);
    expect(a.find((x) => x.text.startsWith("Simulare GPS"))?.primary).toBe(false);
  });

  it("/bilet pasează fromPit doar cu o sesiune validă din pit", () => {
    const src = readFileSync("app/bilet/page.tsx", "utf8");
    expect(src).toMatch(/fromPit=\{!!ref\}/);
  });
});
