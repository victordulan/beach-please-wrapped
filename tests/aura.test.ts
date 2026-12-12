import { describe, expect, it } from "vitest";
import { PERSONA_IDS } from "@/lib/ai/personas";
import { aura, AURA_BLOOM, AURA_INK, AURA_STOPS, auraBloomCss, auraCss, auraEdges, SUNSET_RADIAL } from "@/lib/aura";
import { BRAND as B, MIX } from "@/lib/brand";

// Contrast WCAG între două culori hex (#RRGGBB).
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("design-v2 §2.1 Aurele pe persona (statice, fără lime)", () => {
  it("fiecare tip de festivalier are stop-uri, bloom și cerneală", () => {
    for (const id of PERSONA_IDS) {
      const a = aura(id);
      expect(a.stops.length).toBeGreaterThanOrEqual(3);
      expect(a.stops).toEqual(AURA_STOPS[id]);
      expect(a.bloom).toBe(AURA_BLOOM[id]);
      expect(a.ink).toBe(AURA_INK[id]);
    }
  });

  it("tabelul din spec: stop-uri, discul bloom și cerneala numelui", () => {
    expect(AURA_STOPS.mosh_pit_menace).toEqual([B.magenta, MIX.mp, B.pink]);
    expect(AURA_STOPS.night_shift).toEqual([B.night, MIX.np, B.plum, MIX.pd]);
    expect(AURA_BLOOM).toMatchObject({
      mosh_pit_menace: B.pink,
      front_row_warrior: B.mist,
      squad_captain: B.magenta,
      sunset_chaser: MIX.pm,
      beach_bum: MIX.pm,
      night_shift: B.plum,
      headliner_hunter: MIX.pd,
      main_character: B.deep,
    });
    for (const id of ["night_shift", "headliner_hunter", "main_character"]) expect(AURA_INK[id]).toBe(B.white);
    for (const id of ["mosh_pit_menace", "front_row_warrior", "squad_captain", "sunset_chaser", "beach_bum"]) expect(AURA_INK[id]).toBe(B.night);
  });

  it("lime nu apare în nicio aură (nici în gradient, nici în bloom)", () => {
    for (const id of PERSONA_IDS) {
      const css = `${auraCss(id)} ${auraBloomCss(id)}`.toLowerCase();
      expect(css).not.toContain(B.lime.toLowerCase());
      expect(css).not.toContain("115 249 76"); // lime ca rgb()
    }
  });

  it("cerneala numelui are contrast ≥ 4,5 pe stop-urile pe care stă textul (main_character: doar sub y 860)", () => {
    for (const id of PERSONA_IDS) {
      const { stops, ink } = aura(id);
      const behindText = id === "main_character" ? stops.slice(1) : stops;
      for (const s of behindText) expect(contrast(ink, s), `${id} pe ${s}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("CSS static și determinist: gradient vertical cu stop-urile în ordine", () => {
    expect(auraCss("night_shift")).toBe(auraCss("night_shift"));
    expect(auraCss("night_shift")).toBe(`linear-gradient(180deg, ${B.night}, ${MIX.np}, ${B.plum}, ${MIX.pd})`);
    expect(auraBloomCss("mosh_pit_menace")).toMatch(/^radial-gradient\(closest-side, /);
  });

  it("sunset_chaser are în plus discul radial deep de la 50% 108% (apusul de sub cadru); celelalte nu", () => {
    expect(auraCss("sunset_chaser").startsWith(SUNSET_RADIAL)).toBe(true);
    expect(SUNSET_RADIAL).toContain("at 50% 108%");
    for (const id of PERSONA_IDS.filter((p) => p !== "sunset_chaser")) expect(auraCss(id)).not.toContain("radial-gradient");
  });

  it("marginile ecranului (chrome) = primul și ultimul stop; un id necunoscut cade pe mosh_pit_menace", () => {
    expect(auraEdges("night_shift")).toEqual({ top: B.night, bottom: MIX.pd });
    expect(auraEdges("nimic")).toEqual(auraEdges("mosh_pit_menace"));
    expect(aura("constructor")).toEqual(aura("mosh_pit_menace"));
    expect(auraCss("toString")).toBe(auraCss("mosh_pit_menace"));
  });
});
