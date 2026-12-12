import { describe, expect, it } from "vitest";
import { ARTISTS, artistById, FEATURED_ARTIST_ID } from "@/lib/artists";

describe("Pentru artiști (#14)", () => {
  it("are artiști și cel selectat implicit există", () => {
    expect(ARTISTS.length).toBeGreaterThan(0);
    expect(artistById(FEATURED_ARTIST_ID)).toBeDefined();
  });
  it("niciun câmp gol sau NaN pe card", () => {
    for (const a of ARTISTS) {
      expect(a.artist.trim()).not.toBe("");
      expect(a.topSong.trim()).not.toBe("");
      expect(a.peakTime).toMatch(/^\d{2}:\d{2}$/);
      for (const n of [a.topScore, a.photographers, a.fansInPit]) expect(Number.isFinite(n) && n > 0).toBe(true);
      expect(a.topScore).toBeLessThanOrEqual(100);
    }
  });
  it("id necunoscut → undefined", () => expect(artistById("nu-exista")).toBeUndefined());
});
