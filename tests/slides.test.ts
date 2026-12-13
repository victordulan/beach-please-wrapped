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
        topMosh: { score: 91, peakG: 4.2, at: new Date("2026-07-10T23:00:00+03:00"), song: { artist: "X", title: "Piesa", estimated: true }, source: "live" },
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

  it("vârf de azi (în afara festivalului) cu piesă estimată → fără piesă, ca pe ecran (doar melodia exactă)", () => {
    const peak = (estimated: boolean) =>
      buildSlides(
        { ...empty, topMosh: { score: 80, peakG: 4.2, at: new Date("2026-12-13T12:00:00Z"), song: { artist: "X", title: "Piesa", estimated }, source: "live" } },
        "mosh_pit_menace",
        null,
        opts,
      ).find((x) => x.key === "mosh")?.sub;
    expect(peak(true)).not.toContain("Piesa");
    expect(peak(false)).toContain("Piesa");
  });

  it("artistul de top (după minute, lib/rank): „Cel mai mult ai stat la X” doar cu poze; din lineup nu pretindem nimic", () => {
    const set = { slotId: "A", artist: "X", stageId: "main", day: 2, mediaIds: ["p"], firstAt: new Date(0), lastAt: new Date(0), minutes: 60 };
    const withPhotos = buildSlides({ ...empty, inWindowCount: 5, sets: [set], topArtist: "X" }, "front_row_warrior", null, opts);
    expect(withPhotos.find((x) => x.key === "sets")!.sub).toContain("Cel mai mult ai stat la X.");
    const lineup = buildSlides({ ...empty, sets: [{ ...set, mediaIds: [] }], topArtist: "X" }, "front_row_warrior", null, opts);
    expect(lineup.find((x) => x.key === "sets")!.sub ?? "").not.toContain("X");
  });
});

describe("QA: fapte înaintea textului AI", () => {
  const caps = { intro: "a", sets: "b", night: "Ultima poză la 05:00, legendă.", mosh: "Scor de mosh 94, wow.", moments: "e", outro: "f" };
  const day = (h1: string, h2: string) => ({
    day: 2,
    hours: 5,
    firstAt: new Date(`2026-07-09T${h1}:00+03:00`),
    lastAt: new Date(`2026-07-10T${h2}:00+03:00`),
  });

  it("slide-ul mosh păstrează melodia chiar dacă AI-ul a scris un text", () => {
    const s = buildSlides(
      { ...empty, topMosh: { score: 94, peakG: 4.1, at: new Date(), song: { artist: "Yeat", title: "Breathe", estimated: false }, source: "live" } },
      "mosh_pit_menace",
      { personaLine: null, captions: caps },
      opts,
    ).find((x) => x.key === "mosh");
    expect(s?.sub).toContain("Breathe");
  });

  it("cea mai lungă zi: textul AI cu o oră din afara zilei e înlocuit cu intervalul real", () => {
    const s = buildSlides({ ...empty, inWindowCount: 6, longestDay: day("20:40", "01:45") }, "night_shift", { personaLine: null, captions: caps }, opts).find(
      (x) => x.key === "night",
    );
    expect(s?.sub).toContain("20:40");
    expect(s?.sub).toContain("01:45");
    expect(s?.sub).not.toContain("05:00");
    expect(s?.aiNote).toBeFalsy();
  });

  it("cea mai lungă zi: textul AI care folosește orele zilei rămâne (cu eticheta AI)", () => {
    const ok = { ...caps, night: "Ai ținut-o de la 20:40 la 01:45." };
    const s = buildSlides({ ...empty, inWindowCount: 6, longestDay: day("20:40", "01:45") }, "night_shift", { personaLine: null, captions: ok }, opts).find(
      (x) => x.key === "night",
    );
    expect(s?.sub).toBe(ok.night);
    expect(s?.aiNote).toBe(true);
  });

  it("„l-ai pozat cel mai mult” nu apare când top artistul e adăugat din lineup, fără poze", () => {
    const set = { slotId: "x", artist: "INNA", stageId: "main", day: 1, firstAt: new Date(), lastAt: new Date(), minutes: 60, mediaIds: [] };
    const s = buildSlides({ ...empty, inWindowCount: 3, sets: [set], topArtist: "INNA" } as unknown as WrappedStats, "night_shift", null, opts).find(
      (x) => x.key === "sets",
    );
    expect(s?.sub ?? "").not.toContain("pozat");
  });
});

describe("quiz pe slide-ul seturilor (Wrapped la nivel Spotify, #22)", () => {
  const set = (artist: string, minutes: number, k: number) => ({
    slotId: `s${k}`,
    artist,
    stageId: "main",
    day: 1,
    mediaIds: ["m"],
    firstAt: new Date(2026, 6, 9, 20 + k),
    lastAt: new Date(2026, 6, 9, 20 + k, minutes),
    minutes,
  });
  const quizOf = (sets: ReturnType<typeof set>[]) =>
    buildSlides({ ...empty, sets, photoCount: 5 }, "front_row_warrior", null, opts).find((s) => s.key === "sets")?.quiz;

  it("3 variante din seturile tale; răspunsul = setul cu cele mai multe minute", () => {
    const q = quizOf([set("Zeta", 20, 1), set("Alfa", 75, 2), set("Mid", 40, 3), set("Mic", 5, 4)]);
    expect(q?.options).toHaveLength(3);
    expect(q?.options).not.toContain("Mic"); // doar primele 3 după minute
    expect(q?.options[q.answer]).toBe("Alfa");
    expect(q?.question).toMatch(/cel mai mult/);
  });

  it("același artist în două zile → minutele se adună, apare o singură dată", () => {
    const q = quizOf([set("Alfa", 30, 1), set("Beta", 50, 2), { ...set("Alfa", 30, 3), slotId: "s9", day: 2 }]);
    expect(q?.options.filter((o) => o === "Alfa")).toHaveLength(1);
    expect(q?.options[q.answer]).toBe("Alfa");
  });

  it("ordinea variantelor nu dă răspunsul (nu e mereu prima)", () => {
    const answers = [
      quizOf([set("Alfa", 90, 1), set("Beta", 50, 2), set("Gama", 40, 3)]),
      quizOf([set("Gama", 90, 1), set("Alfa", 50, 2), set("Beta", 40, 3)]),
    ].map((q) => q?.answer);
    expect(new Set(answers).size).toBe(2);
  });

  it("un singur artist → fără quiz", () => {
    expect(quizOf([set("Alfa", 30, 1)])).toBeUndefined();
  });

  it("egalitate la minute → fără quiz (nu există un răspuns corect clar)", () => {
    expect(quizOf([set("Alfa", 30, 1), set("Beta", 30, 2)])).toBeUndefined();
  });

  it("egalitate pe locul 3 → aceeași variantă ca top 5 din story (poze, apoi numele), nu ordinea seturilor", () => {
    // storyExtras.byArtist: minute desc, poze desc, nume (ro). Altfel chip-ul „La quiz ai zis X” din Top5 numea alt artist.
    const q = quizOf([set("Alfa", 90, 1), set("Beta", 60, 2), set("Zulu", 52, 3), set("Delta", 52, 4)]);
    expect(q?.options).toContain("Delta");
    expect(q?.options).not.toContain("Zulu");
  });
});

describe("rezumatul de pe outro (cardul final de share, #22)", () => {
  const set = (artist: string, minutes: number, k: number) => ({
    slotId: `s${k}`,
    artist,
    stageId: "main",
    day: 1 + (k % 2),
    mediaIds: ["m"],
    firstAt: new Date(2026, 6, 9, 18 + k),
    lastAt: new Date(2026, 6, 9, 18 + k, minutes),
    minutes,
  });
  const full: WrappedStats = {
    ...empty,
    photoCount: 120,
    daysPresent: [1, 2, 3],
    sets: [set("Alfa", 70, 1), set("Beta", 30, 2), set("Gama", 45, 3), set("Delta", 10, 4), set("Eta", 20, 5), set("Zeta", 5, 6)],
    latestShot: { at: new Date("2026-07-11T04:12:00+03:00"), label: "04:12" },
    topMosh: { score: 87, peakG: 3.1, at: new Date(), song: null, source: "live" },
  };
  const summaryOf = (st: WrappedStats) => buildSlides(st, "night_shift", null, opts).find((s) => s.key === "outro")?.summary;

  it("tipul, top 5 seturi după minute și cifrele cheie", () => {
    const sum = summaryOf(full);
    expect(sum?.persona).toMatch(/Night Shift/);
    expect(sum?.topSets).toEqual(["Alfa", "Gama", "Beta", "Eta", "Delta"]);
    expect(sum?.stats).toEqual([
      { label: "Seturi", value: "6" },
      { label: "La concerte", value: "3h 00m" },
      { label: "Zile", value: "3" },
      { label: "Ultima poză", value: "04:12" },
      { label: "Mosh", value: "87" },
    ]);
    expect(sum?.festival).toBe("Demo Fest");
  });

  it("fără date → fără cifre goale (nu „0 seturi”, nu „Mosh —”)", () => {
    const sum = summaryOf(empty);
    expect(sum?.topSets).toEqual([]);
    expect(sum?.stats).toEqual([]);
  });

  it("Wrapped doar din lineup → fără „Ultima poză”", () => {
    const sum = summaryOf({ ...full, photoCount: 0, latestShot: null, topMosh: null });
    expect(sum?.stats.map((x) => x.label)).toEqual(["Seturi", "La concerte", "Zile"]);
  });
});

describe("moshMore pe slide-ul mosh (din sesiunea salvată, #22)", () => {
  const peak = { score: 91, peakG: 3.2, at: new Date(), song: null, source: "live" as const };
  const moshOf = (topMosh: WrappedStats["topMosh"]) =>
    buildSlides({ ...empty, topMosh }, "front_row_warrior", null, opts).find((s) => s.key === "mosh");

  it("cu sesiune → minute în pit, cel mai lung mosh în secunde, valuri", () => {
    const session = { measuredMs: 754_000, longestMoshMs: 41_600, waves: 6, peak: 91, gaps: [], gapCount: 0 };
    expect(moshOf({ ...peak, session } as WrappedStats["topMosh"])?.moshMore).toEqual({ minutesInPit: 13, longestSec: 42, waves: 6 });
  });

  it("fără sesiune (vârf vechi, clip) → fără moshMore", () => {
    expect(moshOf(peak)?.moshMore).toBeUndefined();
  });

  it("sub un minut în pit sau fără niciun val → fără moshMore (nu „1 min · 0 s · 0 valuri”, review)", () => {
    const short = { measuredMs: 10_000, longestMoshMs: 4_000, waves: 1, peak: 50, gaps: [], gapCount: 0 };
    const calm = { measuredMs: 300_000, longestMoshMs: 0, waves: 0, peak: 20, gaps: [], gapCount: 0 };
    expect(moshOf({ ...peak, session: short } as WrappedStats["topMosh"])?.moshMore).toBeUndefined();
    expect(moshOf({ ...peak, session: calm } as WrappedStats["topMosh"])?.moshMore).toBeUndefined();
  });

  it("sesiune nemăsurată (0 ms) → fără moshMore", () => {
    const session = { measuredMs: 0, longestMoshMs: 0, waves: 0, peak: 0, gaps: [], gapCount: 0 };
    expect(moshOf({ ...peak, session } as WrappedStats["topMosh"])?.moshMore).toBeUndefined();
  });
});

describe("fix-uri fx1 (review wrapped)", () => {
  const set = (artist: string, minutes: number, photos: number, k: number) => ({
    slotId: `s${k}`,
    artist,
    stageId: "main",
    day: 2,
    mediaIds: Array.from({ length: photos }, (_, j) => `m${k}-${j}`),
    firstAt: new Date(2026, 6, 9, 18 + k),
    lastAt: new Date(2026, 6, 9, 18 + k, minutes),
    minutes,
  });

  it("juriu 13 dec: un singur clasament → rezumatul, quiz-ul și Top 5 de pe ecran au același #1, și cu un set din lineup", () => {
    // Victor, 13 dec: „seturile cu poze primele”: setul din lineup (0 poze) vine după cele cu poze, chiar cu mai multe minute
    const st = { ...empty, inWindowCount: 30, topArtist: "Yeat", sets: [set("Yeat", 55, 20, 1), set("Puya", 70, 0, 2), set("Tyla", 40, 6, 3)] };
    const slides = buildSlides(st, "front_row_warrior", null, opts);
    const sum = slides.find((s) => s.key === "outro")?.summary;
    expect(sum?.topSets).toEqual(["Yeat", "Tyla", "Puya"]);
    const q = slides.find((s) => s.key === "sets")?.quiz;
    expect(q && q.options[q.answer]).toBe("Yeat");
    // setul fără poze: textul seturilor nu pretinde nimic despre el
    expect(slides.find((s) => s.key === "sets")?.sub ?? "").not.toContain("Puya");
  });

  it("juriu 13 dec: rezumatul pune pe primul loc artistul cu cele mai multe minute, nu cu cele mai multe poze", () => {
    const st = { ...empty, inWindowCount: 30, topArtist: "Yeat", sets: [set("Yeat", 50, 20, 1), set("Future", 67, 5, 2)] };
    const sum = buildSlides(st, "front_row_warrior", null, opts).find((s) => s.key === "outro")?.summary;
    expect(sum?.topSets).toEqual(["Future", "Yeat"]);
  });

  it("W8: un vârf cu scor 0 → slide-ul cu invitația în Mosh Mode, nu „0”", () => {
    const at = new Date("2026-07-10T23:00:00+03:00");
    const mosh = buildSlides({ ...empty, topMosh: { score: 0, peakG: 0, at, song: null, source: "video", mediaId: "v" } }, "front_row_warrior", null, opts).find(
      (s) => s.key === "mosh",
    );
    expect(mosh?.big).toMatch(/Mosh Mode/);
  });

  it("W5: acordul numeralului: 1 set / 20 de seturi; 1 oră; 20 de intrări", () => {
    const one = buildSlides({ ...empty, inWindowCount: 3, sets: [set("A", 30, 1, 1)], longestDay: { day: 2, hours: 1 } }, "front_row_warrior", null, opts);
    expect(one.find((s) => s.key === "sets")?.big).toBe("1 set");
    expect(one.find((s) => s.key === "night")?.big).toBe("1 oră");
    const many = Array.from({ length: 20 }, (_, k) => set(`A${k}`, 30, 1, k));
    const twenty = buildSlides({ ...empty, inWindowCount: 30, sets: many, longestDay: { day: 2, hours: 15.5 } }, "front_row_warrior", null, {
      ...opts,
      wristband: { entries: 21, topUps: 1 },
    });
    expect(twenty.find((s) => s.key === "sets")?.big).toBe("20 de seturi");
    expect(twenty.find((s) => s.key === "night")?.big).toBe("15,5 ore");
    expect(twenty.find((s) => s.key === "wristband")?.big).toBe("21 de intrări");
    expect(twenty.find((s) => s.key === "wristband")?.sub).toBe("1 reîncărcare.");
  });

  it("W5/W4: intro-ul rămâne „N poze” (scena IntroScene îl parsează cu /(\\d+)\\s+poze/ până o actualizează L2)", () => {
    const intro = buildSlides({ ...empty, inWindowCount: 287, daysPresent: [1, 2, 3, 4, 5] }, "front_row_warrior", null, opts).find((s) => s.key === "intro");
    expect(intro?.big).toBe("5 zile. 287 poze.");
    expect(intro?.big.match(/(\d+)\s+poze/i)?.[1]).toBe("287");
  });

  it("W2: un badge câștigat în afara celei mai lungi zile nu se pierde: apare pe slide-ul zilei (NightScene îl desenează)", () => {
    const st = { ...empty, inWindowCount: 5, sets: [set("Carti", 50, 2, 1)], longestDay: { day: 2, hours: 15.5 } };
    const slides = buildSlides(st, "front_row_warrior", null, { ...opts, badges: [], otherBadges: ["Ai rezistat până la Carti"] });
    expect(slides.find((s) => s.key === "night")?.badge).toBe("Ai rezistat până la Carti");
    expect(slides.find((s) => s.key === "sets")?.badge).toBeUndefined();
  });

  it("W2: cu slide-ul zilei ocupat de badge-ul propriu, badge-ul din altă zi merge pe slide-ul seturilor", () => {
    const st = { ...empty, inWindowCount: 5, sets: [set("Carti", 50, 2, 1)], longestDay: { day: 2, hours: 15.5 } };
    const slides = buildSlides(st, "front_row_warrior", null, { ...opts, badges: ["N"], otherBadges: ["O"] });
    expect(slides.find((s) => s.key === "night")?.badge).toBe("N");
    expect(slides.find((s) => s.key === "sets")?.badge).toBe("O");
  });

  it("W2: fără slide de seturi, badge-ul din altă zi ajunge pe slide-ul zilei (mai bine decât pierdut)", () => {
    const st = { ...empty, inWindowCount: 5, longestDay: { day: 2, hours: 15.5 } };
    const slides = buildSlides(st, "front_row_warrior", null, { ...opts, otherBadges: ["B"] });
    expect(slides.find((s) => s.key === "night")?.badge).toBe("B");
  });
});
