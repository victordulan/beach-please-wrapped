import { describe, expect, it } from "vitest";
import { buildSlides } from "@/lib/slides";
import type { WrappedStats } from "@/lib/types";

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
const opts = { festivalName: "Demo Fest", nextEdition: "2027" };

describe("buildSlides", () => {
  it("statistici goale → fără excepții, are intro, persona și outro", () => {
    const keys = buildSlides(empty, "front_row_warrior", null, opts).map((s) => s.key);
    expect(keys[0]).toBe("intro");
    expect(keys).toContain("persona");
    expect(keys.at(-1)).toBe("outro");
  });
  it("fără zi lungă → fără slide-ul night", () => {
    expect(buildSlides(empty, "front_row_warrior", null, opts).map((s) => s.key)).not.toContain("night");
  });
  it("fără mosh → slide-ul mosh invită în Mosh Mode", () => {
    const mosh = buildSlides(empty, "front_row_warrior", null, opts).find((s) => s.key === "mosh");
    expect(mosh?.big).toMatch(/Mosh Mode/);
  });
  it("cu mosh 91 la o melodie → scorul și melodia", () => {
    const s = buildSlides(
      {
        ...empty,
        topMosh: { score: 91, peakG: 4.2, at: new Date(), song: { artist: "X", title: "Piesa", estimated: true }, source: "live" },
      },
      "mosh_pit_menace",
      null,
      opts,
    ).find((x) => x.key === "mosh");
    expect(s?.big).toBe("91");
    expect(s?.sub).toContain("Piesa");
    expect(s?.sub).toContain("estimat");
  });
  it("outro folosește numele festivalului din opțiuni", () => {
    const o = buildSlides(empty, "front_row_warrior", null, opts).at(-1);
    expect(o?.big).toContain("Demo Fest");
  });
  it("persona cu text AI primește eticheta de AI", () => {
    const p = buildSlides(empty, "night_shift", { personaLine: "Text AI", captions: null }, opts).find((s) => s.key === "persona");
    expect(p?.sub).toBe("Text AI");
    expect(p?.badge).toMatch(/AI/);
  });
  it("fiecare slide cu caption AI e etichetat (Art. 9.2); fără AI, niciunul", () => {
    const captions = { intro: "a", sets: "b", night: "c", mosh: "d", moments: "e", outro: "f" };
    const withAi = buildSlides(empty, "night_shift", { personaLine: "p", captions }, opts);
    for (const k of ["intro", "outro"]) expect(withAi.find((s) => s.key === k)?.aiNote).toBe(true);
    const none = buildSlides(empty, "night_shift", null, opts);
    expect(none.some((s) => s.aiNote)).toBe(false);
  });
  it("Wrapped doar din lineup (0 poze) → fără intro cu „0 poze”, începe direct cu seturile", () => {
    const set = { slotId: "A", artist: "X", stageId: "main", day: 2, mediaIds: [], firstAt: new Date(0), lastAt: new Date(0), minutes: 60 };
    const slides = buildSlides({ ...empty, sets: [set, { ...set, slotId: "B" }] }, "front_row_warrior", null, opts);
    expect(slides[0].key).toBe("sets");
    expect(slides.some((x) => x.key === "intro")).toBe(false);
    expect(slides.map((x) => x.big).join(" ")).not.toContain("0 poze");
  });
  it("mosh din clip fără melodie: „din clipul tău de la HH:MM”, nu „Vârf de 0.0 g” (review #3, #12)", () => {
    const at = new Date("2026-07-10T01:12:00+03:00");
    const slides = buildSlides({ ...empty, topMosh: { score: 77, peakG: 0, at, song: null, source: "video", mediaId: "v" } }, "front_row_warrior", null, opts);
    const mosh = slides.find((x) => x.key === "mosh")!;
    expect(mosh.sub).toBe("Din clipul tău de la 01:12.");
    expect(mosh.sub).not.toContain(" g");
  });
  it("„cea mai lungă zi” sub o oră nu apare (decât dacă are un badge de arătat)", () => {
    const short = { ...empty, inWindowCount: 3, longestDay: { day: 2, hours: 0.4 } };
    expect(buildSlides(short, "front_row_warrior", null, opts).some((x) => x.key === "night")).toBe(false);
    const withBadge = buildSlides(short, "front_row_warrior", null, { ...opts, badges: ["B"] });
    expect(withBadge.some((x) => x.key === "night")).toBe(true);
  });

  it("artistul de top: „l-ai pozat cel mai mult” doar cu poze; din lineup nu pretindem nimic", () => {
    const set = { slotId: "A", artist: "X", stageId: "main", day: 2, mediaIds: ["p"], firstAt: new Date(0), lastAt: new Date(0), minutes: 60 };
    const withPhotos = buildSlides({ ...empty, inWindowCount: 5, sets: [set], topArtist: "X" }, "front_row_warrior", null, opts);
    expect(withPhotos.find((x) => x.key === "sets")!.sub).toContain("Pe X l-ai pozat cel mai mult.");
    const lineup = buildSlides({ ...empty, sets: [{ ...set, mediaIds: [] }], topArtist: "X" }, "front_row_warrior", null, opts);
    expect(lineup.find((x) => x.key === "sets")!.sub ?? "").not.toContain("X");
  });
});
