import { describe, expect, it } from "vitest";
import { buildSlides } from "@/lib/slides";
import type { WrappedStats } from "@/lib/types";

// D3: textul AI al outro-ului nu mai înlocuiește linia de presale; ultimul slide spune mereu presale-ul.
const empty: WrappedStats = {
  photoCount: 0,
  videoCount: 0,
  undatedCount: 0,
  inWindowCount: 0,
  daysPresent: [],
  sets: [],
  topArtist: null,
  mainStageMinutes: 0,
  latestShot: null,
  earliestShot: null,
  goldenHourCount: 0,
  longestDay: null,
  topMosh: null,
};
const opts = { festivalName: "Demo Fest", nextEdition: "2031" };
const caps = (outro: string) => ({ intro: "a", sets: "b", night: "c", mosh: "d", moments: "e", outro });
const outro = (ai: Parameters<typeof buildSlides>[2]) => buildSlides(empty, "night_shift", ai, opts).at(-1)!;

describe("D3: presale-ul rămâne pe outro", () => {
  it("fără AI → linia fixă, cu ediția din opțiuni", () => {
    const o = outro(null);
    expect(o.key).toBe("outro");
    expect(o.sub).toBe("Presale-ul pentru 2031 e deschis.");
    expect(o.aiNote).toBeUndefined();
  });
  it("cu AI → caption-ul AI și, după el, linia fixă de presale; slide-ul e marcat AI", () => {
    const o = outro({ personaLine: "p", captions: caps("Ne vedem la anul, în mijlocul cercului.") });
    expect(o.sub).toBe("Ne vedem la anul, în mijlocul cercului. Presale-ul pentru 2031 e deschis.");
    expect(o.aiNote).toBe(true);
  });
  it("caption AI fără punct final → tot propoziții separate", () => {
    expect(outro({ personaLine: null, captions: caps("Ne vedem la anul") }).sub).toBe(
      "Ne vedem la anul. Presale-ul pentru 2031 e deschis.",
    );
  });
  it("caption AI care pomenește el presale-ul (poate greși data) → doar linia fixă, fără marcaj AI", () => {
    const o = outro({ personaLine: null, captions: caps("Presale-ul se deschide mâine!") });
    expect(o.sub).toBe("Presale-ul pentru 2031 e deschis.");
    expect(o.aiNote).toBeUndefined();
  });
  it("caption AI gol → linia fixă", () => {
    expect(outro({ personaLine: null, captions: caps("  ") }).sub).toBe("Presale-ul pentru 2031 e deschis.");
  });
});
