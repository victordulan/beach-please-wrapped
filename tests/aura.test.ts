import { describe, expect, it } from "vitest";
import { aura, AURA_PALETTE, auraCss } from "@/lib/aura";

describe("#22.2 Aura pe slide-ul persona", () => {
  it("determinist: aceleași date → aceeași aură", () => {
    expect(aura("mosh_pit_menace", "04:12")).toEqual(aura("mosh_pit_menace", "04:12"));
    expect(auraCss(aura("sunset_chaser", "21:05"))).toBe(auraCss(aura("sunset_chaser", "21:05")));
  });
  it("altă persona sau altă oră → altă aură", () => {
    const a = auraCss(aura("mosh_pit_menace", "04:12"));
    expect(auraCss(aura("sunset_chaser", "04:12"))).not.toBe(a);
    expect(auraCss(aura("mosh_pit_menace", "23:40"))).not.toBe(a);
  });
  it("3 pete, culori distincte din paleta AFTR deschisă (textul de pe slide e închis)", () => {
    const { blobs } = aura("front_row_warrior", "01:30");
    expect(blobs).toHaveLength(3);
    expect(new Set(blobs.map((b) => b.color)).size).toBe(3);
    for (const b of blobs) {
      expect(AURA_PALETTE).toContain(b.color);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x).toBeLessThanOrEqual(100);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeLessThanOrEqual(100);
      expect(b.r).toBeGreaterThan(0);
    }
  });
  it("fără ora ultimei poze merge doar pe persona", () => {
    expect(aura("sunset_chaser")).toEqual(aura("sunset_chaser", undefined));
    expect(aura("sunset_chaser").blobs).toHaveLength(3);
  });
  it("noaptea (00–06) aura e mai rece: prima pată e magenta", () => {
    expect(aura("mosh_pit_menace", "03:10").blobs[0].color).toBe("#EE43DF");
  });
});
