// Topul artiștilor (noaptea de 13 dec): același clasament pe cardul Top 5, pe rezumat, în descrierea accesibilă
// și în PNG-ul rezumatului. Minute totale pe artist, apoi numărul de fișiere, apoi numele în română.
// „Cel mai pozat” (topArtist, merge la AI) rămâne o noțiune separată. Nume fictive (Art. 9.1, 9.5).
import { describe, expect, it } from "vitest";
import { rankArtistsByTime } from "@/lib/artistRank";
import { cardAria } from "@/lib/quizFlow";
import { drawSummary } from "@/lib/share";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import { buildWrappedStats } from "@/lib/stats";
import type { SetMatch, WrappedStats } from "@/lib/types";

let k = 0;
function set(artist: string, minutes: number, files: number): SetMatch {
  k++;
  const firstAt = new Date(Date.UTC(2026, 6, 9, 16, k * 70));
  return {
    slotId: `fx-${k}`,
    artist,
    stageId: "main",
    day: 2,
    mediaIds: Array.from({ length: files }, (_, j) => `m${k}-${j}`),
    firstAt,
    lastAt: new Date(firstAt.getTime() + minutes * 60_000),
    minutes,
  };
}

// după poze: Puls (30) > Val (12) > Sorin = Șerban (4) > Ecou (2) > Nor (1)
// după minute: Ecou (95, în două seturi) > Val (60) > Puls (40) > Sorin = Șerban (35, 4 fișiere) > Nor (35, 1 fișier)
const sets = [set("Puls", 40, 30), set("Val", 60, 12), set("Ecou", 50, 1), set("Ecou", 45, 1), set("Șerban", 35, 4), set("Sorin", 35, 4), set("Nor", 35, 1)];
const EXPECTED = ["Ecou", "Val", "Puls", "Sorin", "Șerban"];

const stats: WrappedStats = {
  ...buildWrappedStats([], sets, []),
  photoCount: 60,
  inWindowCount: 60,
  daysPresent: [2],
};

describe("rankArtistsByTime", () => {
  it("minute totale pe artist, apoi fișiere, apoi numele cu colațiune română (S înainte de Ș)", () => {
    const r = rankArtistsByTime(sets);
    expect(r.map((a) => a.artist)).toEqual([...EXPECTED, "Nor"]);
    expect(r[0]).toEqual({ artist: "Ecou", minutes: 95, files: 2 });
  });

  it("ordinea după poze e alta: topArtist rămâne „cel mai pozat” (Puls), separat de top", () => {
    expect(stats.topArtist).toBe("Puls");
    expect(rankArtistsByTime(sets)[0].artist).toBe("Ecou");
  });
});

describe("același top pe card, rezumat, aria și PNG", () => {
  const x = buildStoryExtras(stats, "front_row_warrior", "Demo Fest");
  const slides = buildSlides(stats, "front_row_warrior", null, { festivalName: "Demo Fest", nextEdition: "2027" });
  const outro = slides.find((s) => s.key === "outro")!;
  const sum = outro.summary!;

  it("cardul Top 5", () => {
    expect(x.top5?.map((a) => a.name)).toEqual(EXPECTED);
  });

  it("rezumatul", () => {
    expect(sum.topSets).toEqual(EXPECTED);
  });

  it("descrierea accesibilă a rezumatului", () => {
    const aria = cardAria({ ...outro, key: "summary" }, x, 0, 1);
    expect(aria).toContain(`Seturile tale de top: ${EXPECTED.join(", ")}.`);
  });

  it("PNG-ul rezumatului desenează aceeași ordine", () => {
    const texts: string[] = [];
    const ctx = new Proxy(
      {},
      {
        get: (_t, p) => {
          if (p === "fillText") return (s: string) => void texts.push(s);
          if (p === "measureText") return (s: string) => ({ width: s.length * 10 });
          if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop: () => {} });
          return () => {};
        },
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    drawSummary(ctx, sum);
    const drawn = texts.filter((t) => EXPECTED.map((n) => n.toUpperCase()).includes(t));
    expect(drawn).toEqual(EXPECTED.map((n) => n.toUpperCase()));
  });
});
