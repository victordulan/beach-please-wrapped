// design-v2: câmpurile noi din StoryExtras (components/story/remotion/scenes/shared.tsx), calculate în lib/storyExtras.ts.
// Regula: câmpul există ⇔ poarta lui de date trece. Valorile demo sunt recalculate de mână din data/demo-wrapped.json.
import { describe, expect, it, vi } from "vitest";
import setlists from "@/data/setlists.json";
import blocklist from "@/data/title-blocklist.json";
import { PERSONAS, personaFromStats } from "@/lib/ai/personas";
import { DEMO, demoRun } from "@/lib/demo";
import { FESTIVAL, FESTIVAL_BRAND } from "@/lib/festival";
import { buildWrappedStats } from "@/lib/stats";
import { buildStoryExtras, isDemoStats, isTitleAllowed, moshMoreRows, setTimesOf } from "@/lib/storyExtras";
import { SETLISTS, slotById } from "@/lib/timetable";
import type { CapturedMedia, MoshPeak, PersonaId, SetMatch, SongGuess, WrappedStats } from "@/lib/types";

const MIN = 60_000;
const demo = () => buildStoryExtras(DEMO.stats, "night_shift", "Demo Fest");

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

/** Un set pozat: `firstAt` = ISO, `minutes` = durata [firstAt, lastAt). */
const shot = (slotId: string, artist: string, day: number, firstAt: string, minutes: number, photos = 3): SetMatch => ({
  slotId,
  artist,
  stageId: "main",
  day,
  mediaIds: Array.from({ length: photos }, (_, k) => `${slotId}-${k}`),
  firstAt: new Date(firstAt),
  lastAt: new Date(Date.parse(firstAt) + minutes * MIN),
  minutes,
});

/** Un set adăugat din lineup (ca matchFromSlot din lib/wrapped/flow.ts): fără poze, tot slotul. */
const fromLineup = (slotId: string): SetMatch => {
  const s = slotById(slotId);
  if (!s) throw new Error(`slot lipsă în program: ${slotId}`);
  const start = new Date(s.start);
  const end = new Date(s.end);
  return {
    slotId: s.id,
    artist: s.artist,
    stageId: s.stageId,
    day: s.day,
    mediaIds: [],
    firstAt: start,
    lastAt: end,
    minutes: Math.round((end.getTime() - start.getTime()) / MIN),
  };
};

const withSets = (sets: SetMatch[], more: Partial<WrappedStats> = {}): WrappedStats => ({
  ...empty,
  daysPresent: [...new Set(sets.filter((x) => x.mediaIds.length).map((x) => x.day))].sort((a, b) => a - b),
  inWindowCount: sets.reduce((n, x) => n + x.mediaIds.length, 0),
  sets,
  ...more,
});

const live = (at: string, score = 88): MoshPeak => ({ score, peakG: 3.2, at: new Date(at), song: null, source: "live" });

// ───────────────────────────── demo (date fictive) ─────────────────────────────

describe("v2 · demo: valorile recalculate de trei recenzori", () => {
  it("photos = poze și clipuri din fereastră (287)", () => {
    expect(demo().photos).toBe(287);
  });

  it("minutes: 692 = 11 h 32 m; pe zile 40/92/216/178/166; vineri cea mai plină (4 seturi, egal cu sâmbăta, câștigă la minute)", () => {
    const m = demo().minutes;
    expect(m).toBeDefined();
    expect(m!.total).toBe(692);
    expect(m!.h).toBe(11);
    expect(m!.m).toBe(32);
    expect(m!.perDay).toEqual([
      { day: 1, weekday: "miercuri", minutes: 40, sets: 1 },
      { day: 2, weekday: "joi", minutes: 92, sets: 2 },
      { day: 3, weekday: "vineri", minutes: 216, sets: 4 },
      { day: 4, weekday: "sâmbătă", minutes: 178, sets: 4 },
      { day: 5, weekday: "duminică", minutes: 166, sets: 3 },
    ]);
    expect(m!.fullest).toEqual({ weekday: "vineri", sets: 4 });
  });

  it("minutesByArtist: toți cei 14 artiști, suma = minutes.total", () => {
    const x = demo();
    expect(Object.keys(x.minutesByArtist ?? {})).toHaveLength(14);
    expect(x.minutesByArtist).toMatchObject({ Yeat: 70, Future: 67, "Don Toliver": 61, "Sheck Wes": 12, "Killa Fonic": 40 });
    expect(Object.values(x.minutesByArtist!).reduce((a, b) => a + b, 0)).toBe(x.minutes!.total);
  });

  it("top5: Yeat 70, Future 67, Don Toliver 61, Tyla 60, Puya 55, cu etichete „1h 10m” / „55 min”", () => {
    expect(demo().top5).toEqual([
      { name: "Yeat", minutes: 70, label: "1h 10m" },
      { name: "Future", minutes: 67, label: "1h 07m" },
      { name: "Don Toliver", minutes: 61, label: "1h 01m" },
      { name: "Tyla", minutes: 60, label: "1h 00m" },
      { name: "Puya", minutes: 55, label: "55 min" },
    ]);
  });

  it("ontime: 11 din 13 (Rich Amiri are slot „medium”, iese); cel mai punctual: Future, Δ 0, la 01:20; rows = Δ-urile, cronologic", () => {
    expect(demo().ontime).toEqual({
      hits: 11,
      eligible: 13,
      best: { artist: "Future", at: "01:20", delta: 0 },
      // Killa Fonic 5, prettifun 9, Nemzzz 3, Puya 1, Ski Mask 9, Yeat 2, B.U.G. 4, Quavo 8, Future 0, Sheck Wes 1, SoFaygo 14, Tyla 11, Don Toliver 4
      rows: [5, 9, 3, 1, 9, 2, 4, 8, 0, 1, 14, 11, 4].map((delta) => ({ delta })),
    });
  });

  it("firstLast: Killa Fonic „Miercuri, 22:25” → Don Toliver „Duminică noaptea, 01:09”, între ele 12", () => {
    const f = demo().firstLast;
    expect(f).toBeDefined();
    expect(f!.between).toBe(12);
    expect(f!.first).toMatchObject({ artist: "Killa Fonic", when: "Miercuri, 22:25", at: "22:25" });
    expect(f!.last).toMatchObject({ artist: "Don Toliver", when: "Duminică noaptea, 01:09", at: "01:09" });
    // seturi pozate: fără „ora din program”
    expect(f!.first.lineup).toBeUndefined();
    expect(f!.last.lineup).toBeUndefined();
    const span = Date.parse(FESTIVAL.windowEnd) - Date.parse(FESTIVAL.windowStart);
    expect(f!.first.x).toBeCloseTo((Date.parse("2026-07-08T22:25:00+03:00") - Date.parse(FESTIVAL.windowStart)) / span, 6);
    expect(f!.last.x).toBeCloseTo((Date.parse("2026-07-13T01:09:00+03:00") - Date.parse(FESTIVAL.windowStart)) / span, 6);
    expect(f!.first.x).toBeGreaterThan(0);
    expect(f!.last.x).toBeLessThan(1);
  });

  it("golden: 7 poze între 20:00 și 21:15", () => {
    expect(demo().golden).toEqual({ count: 7, from: "20:00", to: "21:15" });
  });

  it("clock: vârful la 23:00 cu 150 min; 290/692 = 42% după miezul nopții", () => {
    const c = demo().clock;
    expect(c).toBeDefined();
    expect(c!.peakHour).toBe("23:00");
    expect(c!.peakMinutes).toBe(150);
    expect(c!.afterMidnightPct).toBe(42);
    expect(c!.byHour).toHaveLength(24);
    expect(c!.byHour[23]).toBe(150);
    expect(c!.byHour.slice(0, 8).reduce((a, b) => a + b, 0)).toBe(290);
    expect(c!.byHour.reduce((a, b) => a + b, 0)).toBe(692);
  });

  it("ediția și următoarea ediție vin din data/festival.json", () => {
    const x = demo();
    expect(x.edition).toBe(FESTIVAL_BRAND.edition);
    expect(x.nextEdition).toBe(FESTIVAL_BRAND.nextEdition);
  });

  it("vârful demo e din festival (în fereastră): fără „Măsurat azi”", () => {
    expect(demo()).not.toHaveProperty("moshToday");
  });

  it("recap: „287 de poze”, „14 seturi”, mosh, tipul", () => {
    expect(demo().recap).toEqual(["287 de poze", "14 seturi", "mosh 94", PERSONAS.night_shift.name]);
  });
});

// ───────────────────────────── porțile ─────────────────────────────

describe("v2 · porți: câmpul lipsește (nici măcar cheia) când poarta pică", () => {
  it("photos: 0 poze → lipsește", () => {
    expect(buildStoryExtras(empty, "night_shift", "Demo Fest")).not.toHaveProperty("photos");
  });

  it("minutes: sub 30 de minute lipsește; la 30 apare", () => {
    const one = (minutes: number) => withSets([shot("a", "A", 3, "2026-07-10T22:00:00+03:00", minutes)]);
    expect(buildStoryExtras(one(29), "night_shift", "Demo Fest")).not.toHaveProperty("minutes");
    expect(buildStoryExtras(one(30), "night_shift", "Demo Fest").minutes).toMatchObject({ total: 30, h: 0, m: 30 });
  });

  it("minutes.fullest: lipsește sub 2 zile", () => {
    const x = buildStoryExtras(
      withSets([shot("a", "A", 3, "2026-07-10T22:00:00+03:00", 40), shot("b", "B", 3, "2026-07-10T23:00:00+03:00", 40)]),
      "night_shift",
      "Demo Fest",
    );
    expect(x.minutes?.perDay).toEqual([{ day: 3, weekday: "vineri", minutes: 80, sets: 2 }]);
    expect(x.minutes).not.toHaveProperty("fullest");
  });

  it("minutes.perDay: o zi cu poze, dar fără seturi, apare cu 0", () => {
    const x = buildStoryExtras(
      withSets([shot("a", "A", 3, "2026-07-10T22:00:00+03:00", 40)], { daysPresent: [2, 3] }),
      "night_shift",
      "Demo Fest",
    );
    expect(x.minutes?.perDay.map((d) => [d.day, d.minutes, d.sets])).toEqual([
      [2, 0, 0],
      [3, 40, 1],
    ]);
    expect(x.minutes?.fullest).toEqual({ weekday: "vineri", sets: 1 });
  });

  it("top5: sub 3 artiști lipsește (același artist pe două sloturi = un singur artist)", () => {
    const sets = [
      shot("d2-main-1800", "Vanilla", 2, "2026-07-09T18:05:00+03:00", 30),
      shot("d2-essence-2215", "Vanilla", 2, "2026-07-09T22:20:00+03:00", 40),
      shot("x", "B", 3, "2026-07-10T22:00:00+03:00", 50),
    ];
    const x = buildStoryExtras(withSets(sets), "night_shift", "Demo Fest");
    expect(x).not.toHaveProperty("top5");
    expect(x.minutesByArtist).toEqual({ Vanilla: 70, B: 50 });
  });

  it("top5: artiștii cu mai multe sloturi se adună; la egalitate câștigă mai multe poze, apoi numele (ro)", () => {
    const sets = [
      shot("d2-main-1800", "Vanilla", 2, "2026-07-09T18:05:00+03:00", 30, 2),
      shot("d2-essence-2215", "Vanilla", 2, "2026-07-09T22:20:00+03:00", 40, 2), // 70 min, 4 poze
      shot("b", "Șerban", 3, "2026-07-10T20:00:00+03:00", 70, 4), // 70 min, 4 poze: egal cu Vanilla → numele (ro: Ș înainte de V)
      shot("c", "Zed", 3, "2026-07-10T22:00:00+03:00", 70, 9), // 70 min, 9 poze → primul
      shot("d", "Ana", 4, "2026-07-11T22:00:00+03:00", 45, 1),
      shot("e", "Bob", 4, "2026-07-11T23:00:00+03:00", 20, 1),
      shot("f", "Cip", 5, "2026-07-12T22:00:00+03:00", 15, 1),
    ];
    const top = buildStoryExtras(withSets(sets), "night_shift", "Demo Fest").top5;
    expect(top?.map((t) => t.name)).toEqual(["Zed", "Șerban", "Vanilla", "Ana", "Bob"]);
    expect(top?.map((t) => t.label)).toEqual(["1h 10m", "1h 10m", "1h 10m", "45 min", "20 min"]);
  });

  it("ontime: sub 4 seturi eligibile lipsește", () => {
    const three = DEMO.stats.sets.filter((s) => ["Killa Fonic", "Puya", "Yeat"].includes(s.artist));
    expect(buildStoryExtras(withSets(three), "night_shift", "Demo Fest")).not.toHaveProperty("ontime");
  });

  it("ontime: sub jumătate cu prima poză în ±10 min → lipsește", () => {
    // demo: primele 8 seturi primesc prima poză la +20 min de la start → 4 din 13 la timp (31%)
    const late = DEMO.stats.sets.map((s, k) =>
      k < 8 ? { ...s, firstAt: new Date(Date.parse(slotById(s.slotId)!.start) + 20 * MIN) } : s,
    );
    expect(buildStoryExtras(withSets(late), "night_shift", "Demo Fest")).not.toHaveProperty("ontime");
  });

  it("ontime: setul din lineup (fără poze) și slotul „medium” nu sunt eligibile; Δ negativ (înainte de start) e tot „la timp”", () => {
    const base = DEMO.stats.sets.filter((s) => ["Killa Fonic", "Puya", "Yeat", "Future"].includes(s.artist));
    const early = { ...base[0], firstAt: new Date(Date.parse(slotById(base[0].slotId)!.start) - 4 * MIN) }; // Killa Fonic, Δ −4
    const sets = [early, ...base.slice(1), fromLineup("d5-main-0105"), DEMO.stats.sets.find((s) => s.artist === "Rich Amiri")!];
    const o = buildStoryExtras(withSets(sets), "night_shift", "Demo Fest").ontime;
    expect(o).toEqual({ hits: 4, eligible: 4, best: { artist: "Future", at: "01:20", delta: 0 }, rows: [-4, 1, 2, 0].map((delta) => ({ delta })) });
  });

  it("ontime.rows: în ordine cronologică și când seturile vin amestecate", () => {
    const shuffled = [...DEMO.stats.sets].reverse();
    expect(buildStoryExtras(withSets(shuffled), "night_shift", "Demo Fest").ontime?.rows).toEqual(demo().ontime?.rows);
  });

  it("ontime: o poză cu câteva secunde înainte de start dă Δ 0, nu −0", () => {
    const base = DEMO.stats.sets.filter((s) => ["Killa Fonic", "Puya", "Yeat", "Nemzzz"].includes(s.artist));
    const sec = { ...base[0], firstAt: new Date(Date.parse(slotById(base[0].slotId)!.start) - 20_000) };
    const o = buildStoryExtras(withSets([sec, ...base.slice(1)]), "night_shift", "Demo Fest").ontime;
    expect(o?.best?.artist).toBe("Killa Fonic");
    expect(Object.is(o?.best?.delta, 0)).toBe(true);
  });

  it("firstLast: un singur set sau toate în aceeași zi → lipsește", () => {
    const a = shot("a", "A", 3, "2026-07-10T22:00:00+03:00", 40);
    const b = shot("b", "B", 3, "2026-07-11T01:00:00+03:00", 40); // tot ziua 3 (după miezul nopții)
    expect(buildStoryExtras(withSets([a]), "night_shift", "Demo Fest")).not.toHaveProperty("firstLast");
    expect(buildStoryExtras(withSets([a, b]), "night_shift", "Demo Fest")).not.toHaveProperty("firstLast");
  });

  it("firstLast: sortează după firstAt, nu după ordinea din listă; „noaptea” doar înainte de 08:00", () => {
    const sets = [
      shot("c", "C", 4, "2026-07-11T22:09:00+03:00", 40),
      shot("a", "A", 2, "2026-07-10T03:15:00+03:00", 30), // joi noaptea (ziua 2), 03:15
      shot("b", "B", 3, "2026-07-10T21:00:00+03:00", 40),
    ];
    const f = buildStoryExtras(withSets(sets), "night_shift", "Demo Fest").firstLast;
    expect(f?.first).toMatchObject({ artist: "A", when: "Joi noaptea, 03:15", at: "03:15" });
    expect(f?.last).toMatchObject({ artist: "C", when: "Sâmbătă, 22:09", at: "22:09" });
    expect(f?.between).toBe(1);
  });

  it("golden: sub 3 poze lipsește; la 3 apare", () => {
    expect(buildStoryExtras({ ...empty, inWindowCount: 10, goldenHourCount: 2 }, "night_shift", "Demo Fest")).not.toHaveProperty("golden");
    expect(buildStoryExtras({ ...empty, inWindowCount: 10, goldenHourCount: 3 }, "night_shift", "Demo Fest").golden).toEqual({
      count: 3,
      from: "20:00",
      to: "21:15",
    });
  });

  it("golden: fereastra 20:00–21:15 e exact cea din buildWrappedStats (capetele incluse)", () => {
    const photo = (id: string, at: string): CapturedMedia => ({
      id,
      file: new File([], `${id}.jpg`),
      kind: "photo",
      capturedAt: new Date(at),
      timeSource: "exif",
    });
    const media = [
      photo("a", "2026-07-10T19:59:00+03:00"),
      photo("b", "2026-07-10T20:00:00+03:00"),
      photo("c", "2026-07-10T20:40:00+03:00"),
      photo("d", "2026-07-10T21:15:00+03:00"),
      photo("e", "2026-07-10T21:16:00+03:00"),
    ];
    const st = buildWrappedStats(media, [], []);
    expect(st.goldenHourCount).toBe(3);
    expect(buildStoryExtras(st, "night_shift", "Demo Fest").golden).toEqual({ count: 3, from: "20:00", to: "21:15" });
  });

  it("golden: în modul bilet goldenHourCount numără zile, nu poze (0 poze) → fără „N poze la ora de aur”", () => {
    expect(buildStoryExtras({ ...empty, inWindowCount: 0, goldenHourCount: 4 }, "night_shift", "Demo Fest")).not.toHaveProperty("golden");
  });

  it("clock: sub 60 de minute sau sub 3 ore → lipsește", () => {
    const short = [
      shot("a", "A", 2, "2026-07-09T20:00:00+03:00", 15),
      shot("b", "B", 3, "2026-07-10T22:00:00+03:00", 15),
      shot("c", "C", 4, "2026-07-12T01:00:00+03:00", 15),
    ]; // 45 min, 3 ore
    const twoHours = [shot("a", "A", 3, "2026-07-10T22:00:00+03:00", 90)]; // 90 min, 2 ore
    expect(buildStoryExtras(withSets(short), "night_shift", "Demo Fest")).not.toHaveProperty("clock");
    expect(buildStoryExtras(withSets(twoHours), "night_shift", "Demo Fest")).not.toHaveProperty("clock");
  });

  it("clock: la egalitate câștigă ora mai devreme din ziua de festival (22:00 înaintea lui 01:00)", () => {
    const sets = [
      shot("a", "A", 2, "2026-07-10T01:00:00+03:00", 40), // ziua 2, 01:00–01:40
      shot("b", "B", 3, "2026-07-10T22:00:00+03:00", 40), // ziua 3, 22:00–22:40
      shot("c", "C", 4, "2026-07-11T18:00:00+03:00", 20), // ziua 4, 18:00–18:20
    ];
    const c = buildStoryExtras(withSets(sets), "night_shift", "Demo Fest").clock;
    expect(c).toMatchObject({ peakHour: "22:00", peakMinutes: 40, afterMidnightPct: 40 });
    expect(c!.byHour[1]).toBe(40);
    expect(c!.byHour[18]).toBe(20);
  });

  it("clock: seturile din lineup (fără poze) nu intră", () => {
    const sets = ["d1-essence-2220", "d3-main-0100", "d5-main-0105"].map(fromLineup);
    expect(buildStoryExtras(withSets(sets), "night_shift", "Demo Fest")).not.toHaveProperty("clock");
  });
});

// ───────────────────────────── mosh „Măsurat azi” ─────────────────────────────

describe("v2 · moshToday", () => {
  const now = new Date("2026-12-12T14:00:00Z"); // 16:00 la București (decembrie = UTC+2)

  it("vârf live, în afara festivalului, azi → ora de la București (UTC+2 în decembrie, nu +03:00)", () => {
    const x = buildStoryExtras({ ...empty, topMosh: live("2026-12-12T12:30:00Z") }, "night_shift", "Demo Fest", now);
    expect(x.moshToday).toEqual({ at: "14:30" });
  });

  it("„azi” = aceeași zi calendaristică la București, chiar dacă în UTC e altă zi", () => {
    // 22:30Z pe 12 = 00:30 pe 13 la București; „acum” = 10:00 pe 13 la București
    const x = buildStoryExtras({ ...empty, topMosh: live("2026-12-12T22:30:00Z") }, "night_shift", "Demo Fest", new Date("2026-12-13T08:00:00Z"));
    expect(x.moshToday).toEqual({ at: "00:30" });
  });

  it("vârf de ieri → fără „Măsurat azi” (nu spunem „azi” pentru o probă veche)", () => {
    const x = buildStoryExtras({ ...empty, topMosh: live("2026-12-11T20:00:00Z") }, "night_shift", "Demo Fest", now);
    expect(x).not.toHaveProperty("moshToday");
  });

  it("vârf din festival, vârf din clip sau fără vârf → lipsește", () => {
    const inFest = buildStoryExtras({ ...empty, topMosh: live("2026-07-11T01:22:00+03:00") }, "night_shift", "Demo Fest", now);
    const clip: MoshPeak = { ...live("2026-12-12T12:30:00Z"), source: "video", peakG: 0, mediaId: "v1" };
    expect(inFest).not.toHaveProperty("moshToday");
    expect(buildStoryExtras({ ...empty, topMosh: clip }, "night_shift", "Demo Fest", now)).not.toHaveProperty("moshToday");
    expect(buildStoryExtras(empty, "night_shift", "Demo Fest", now)).not.toHaveProperty("moshToday");
  });

  it("fără `now` (semnătura veche cu 3 argumente) folosește ora curentă", () => {
    const x = buildStoryExtras({ ...empty, topMosh: live(new Date().toISOString()) }, "night_shift", "Demo Fest");
    expect(x.moshToday?.at).toMatch(/^\d{2}:\d{2}$/);
  });

  it("fără vârf live în afara festivalului nu citește ceasul (Next 16, cacheComponents: `new Date()` în prerender = eroare)", () => {
    const RealDate = Date;
    const read = () => {
      throw new Error("ceasul a fost citit");
    };
    const Guard = new Proxy(RealDate, {
      construct: (target, args) => (args.length ? Reflect.construct(target, args) : read()),
      get: (target, prop, recv) => (prop === "now" ? read : Reflect.get(target, prop, recv)),
    });
    vi.stubGlobal("Date", Guard);
    try {
      expect(() => buildStoryExtras(DEMO.stats, "night_shift", "Demo Fest")).not.toThrow(); // /qa/story, în render
      expect(() => buildStoryExtras(empty, "night_shift", "Demo Fest")).not.toThrow();
      // cu un vârf live de azi, ceasul se citește (și aici chiar trebuie)
      expect(() => buildStoryExtras({ ...empty, topMosh: live("2026-12-12T12:30:00Z") }, "night_shift", "Demo Fest")).toThrow(/ceasul/);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(Date).toBe(RealDate);
  });

  it("o dată invalidă nu aruncă", () => {
    const bad = { ...live("2026-12-12T12:30:00Z"), at: new Date("nu e dată") };
    expect(() => buildStoryExtras({ ...empty, topMosh: bad }, "night_shift", "Demo Fest", now)).not.toThrow();
  });
});

// ───────────────────────────── recap (#31 §5) ─────────────────────────────

describe("v2 · recap cu plural() din lib/crew (#31 §5)", () => {
  const sets = (n: number) => Array.from({ length: n }, (_, k) => shot(`s${k}`, `A${k}`, 3, "2026-07-10T22:00:00+03:00", 20, 1));

  it("1 set, 1 poză", () => {
    const x = buildStoryExtras(withSets(sets(1)), "night_shift", "Demo Fest");
    expect(x.recap).toEqual(["1 poză", "1 set", PERSONAS.night_shift.name]);
  });

  it("20 de seturi, 20 de poze; 14 seturi", () => {
    expect(buildStoryExtras(withSets(sets(20)), "night_shift", "Demo Fest").recap).toEqual(["20 de poze", "20 de seturi", PERSONAS.night_shift.name]);
    expect(buildStoryExtras(withSets(sets(14)), "night_shift", "Demo Fest").recap).toContain("14 seturi");
  });

  it("mosh în recap doar cu scorul ≥ 1", () => {
    const at = "2026-07-11T01:22:00+03:00";
    expect(buildStoryExtras({ ...empty, topMosh: live(at, 0) }, "night_shift", "Demo Fest").recap).not.toContain("mosh 0");
    expect(buildStoryExtras({ ...empty, topMosh: live(at, 1) }, "night_shift", "Demo Fest").recap).toContain("mosh 1");
  });
});

// ───────────────────────────── deck-uri limită ─────────────────────────────

describe("v2 · deck-uri limită", () => {
  it("doar din lineup (0 poze): nu crapă; fără poze, ontime, golden, clock; minutes, top5 și firstLast cu „ora din program”", () => {
    const sets = ["d1-essence-2220", "d3-main-0100", "d5-main-0105"].map(fromLineup);
    const x = buildStoryExtras({ ...empty, sets }, "headliner_hunter", "Demo Fest");
    expect(x).not.toHaveProperty("photos");
    expect(x).not.toHaveProperty("ontime");
    expect(x).not.toHaveProperty("golden");
    expect(x).not.toHaveProperty("clock");
    expect(x.minutes).toMatchObject({ total: 220, h: 3, m: 40 });
    expect(x.minutes?.perDay.map((d) => d.weekday)).toEqual(["miercuri", "vineri", "duminică"]);
    expect(x.top5?.map((t) => [t.name, t.minutes])).toEqual([
      ["Yeat", 90],
      ["Don Toliver", 75],
      ["Killa Fonic", 55],
    ]);
    expect(x.firstLast?.first).toMatchObject({ artist: "Killa Fonic", when: "Miercuri, 22:20", at: "22:20", lineup: true });
    expect(x.firstLast?.last).toMatchObject({ artist: "Don Toliver", when: "Duminică noaptea, 01:05", at: "01:05", lineup: true });
    expect(x.firstLast?.between).toBe(1);
    expect((x.recap ?? []).some((r) => /poz/.test(r))).toBe(false);
    expect(x.recap).toContain("3 seturi");
  });

  it("deck gol (fără seturi, fără poze): nu crapă și nu are niciun card nou în afară de ediție", () => {
    const x = buildStoryExtras(empty, "beach_bum", "Demo Fest");
    for (const k of ["photos", "minutes", "minutesByArtist", "top5", "ontime", "firstLast", "golden", "clock", "moshToday"]) {
      expect(x).not.toHaveProperty(k);
    }
    expect(x.edition).toBe(FESTIVAL_BRAND.edition);
    expect(x.recap).toEqual([PERSONAS.beach_bum.name]);
  });

  it("exporturile vechi merg la fel (setTimesOf, moshMoreRows, semnătura cu 3 argumente)", () => {
    expect(setTimesOf(DEMO.stats.sets).slice(0, 3)).toEqual(["22:25", "19:39", "23:23"]);
    expect(moshMoreRows({ minutesInPit: 14, longestSec: 38, waves: 6 })).toHaveLength(3);
    const x = buildStoryExtras(DEMO.stats, "night_shift", DEMO.festivalName);
    expect(x.festival).toBe(DEMO.festivalName);
    expect(x.persona).toBe("night_shift");
    expect(x.moshMeta).toBe("vârf 4,8 g · 01:22");
  });
});

// ═════════════════════════ design-v2, valul 2 (spec §10 „Demo values asserted by tests”) ═════════════════════════

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const T = (iso: string) => Date.parse(iso);
const shotAt = (iso: string) => ({ at: new Date(iso), label: iso.slice(11, 16) });

describe("v2 val 2 · demo (spec §10)", () => {
  it("atConcerts = Σ mediaIds: 178 din 287", () => {
    expect(demo().atConcerts).toBe(178);
  });

  it("mine: cele 14 sloturi, în ordinea primei poze", () => {
    expect(demo().mine).toEqual([
      "d1-essence-2220",
      "d2-main-1930",
      "d2-main-2320",
      "d3-main-2015",
      "d3-main-2225",
      "d3-main-2335",
      "d3-main-0100",
      "d4-main-2205",
      "d4-main-2325",
      "d4-main-0120",
      "d4-main-0350",
      "d5-main-2130",
      "d5-main-2305",
      "d5-main-0105",
    ]);
  });

  it("night: „Vineri, 10 iulie”, „11,5”, 16:42 → 04:12, ghicitoarea [02:12, 04:12, 00:30] cu răspunsul 1", () => {
    const n = demo().night;
    expect(n).toBeDefined();
    expect(n).toMatchObject({ dateLabel: "Vineri, 10 iulie", hours: "11,5", hoursNum: 11.5, from: "16:42", to: "04:12" });
    expect(n!.fromMs).toBe(T("2026-07-10T16:42:00+03:00"));
    expect(n!.toMs).toBe(T("2026-07-11T04:12:00+03:00"));
    expect(n!.guess).toEqual({ options: ["02:12", "04:12", "00:30"], answer: 1 });
    // seturile zilei 3 (Rich Amiri, Puya, Ski Mask, Yeat), în minute de la 16:42, pe 690 de minute
    const want = [
      [225, 270],
      [344, 399],
      [422, 468],
      [500, 570],
    ];
    expect(n!.blocks).toHaveLength(want.length);
    n!.blocks.forEach((b, k) => {
      expect(b.a).toBeCloseTo(want[k][0] / 690, 9);
      expect(b.b).toBeCloseTo(want[k][1] / 690, 9);
    });
  });

  it("mosh: festival, „Vineri noaptea · 01:22”, 94, „Breathe” (estimat), 4,8 g, simulat", () => {
    expect(demo().mosh).toEqual({
      variant: "festival",
      eyebrow: "Vineri noaptea · 01:22",
      score: 94,
      song: { title: "Breathe", artist: "Yeat", exact: false },
      peakG: "4,8",
      simulated: true,
    });
  });

  it("demo + vârf live de acum 2 h (demoRun): „today”, ora de la București (UTC+2), nesimulat", () => {
    const now = new Date("2026-12-12T14:00:00Z"); // 16:00 la București
    const run = demoRun(live("2026-12-12T12:00:00Z", 97)); // 14:00 la București (localHHMM ar da 15:00)
    expect(buildStoryExtras(run.stats, "mosh_pit_menace", "Demo Fest", now).mosh).toEqual({
      variant: "today",
      eyebrow: "Măsurat azi, la 14:00, în Mosh Mode",
      score: 97,
      peakG: "3,2",
      simulated: false,
    });
  });

  it("personaFacts (Mosh Pit Menace, persona demo): Mosh 94 (own), Ultima poză la 04:12, 7 poze la ora de aur", () => {
    expect(personaFromStats(DEMO.stats, NO_FACES)).toBe("mosh_pit_menace");
    expect(buildStoryExtras(DEMO.stats, "mosh_pit_menace", "Demo Fest").personaFacts).toEqual([
      { label: "Mosh 94", own: true },
      { label: "Ultima poză la 04:12", own: false },
      { label: "7 poze la ora de aur", own: false },
    ]); // „14 seturi” e adevărat, dar iese: maxim 3
  });

  it("personaFacts: regula persona-ului întâi (Night Shift, Headliner Hunter), restul în ordinea regulilor", () => {
    expect(demo().personaFacts).toEqual([
      { label: "Ultima poză la 04:12", own: true },
      { label: "Mosh 94", own: false },
      { label: "7 poze la ora de aur", own: false },
    ]);
    expect(buildStoryExtras(DEMO.stats, "headliner_hunter", "Demo Fest").personaFacts).toEqual([
      { label: "14 seturi", own: true },
      { label: "Mosh 94", own: false },
      { label: "Ultima poză la 04:12", own: false },
    ]);
    expect(buildStoryExtras(DEMO.stats, "sunset_chaser", "Demo Fest").personaFacts?.[0]).toEqual({ label: "7 poze la ora de aur", own: true });
  });
});

describe("v2 val 2 · atConcerts și mine", () => {
  it("doar din lineup (0 poze): fără atConcerts; mine = sloturile, cronologic", () => {
    const sets = ["d5-main-0105", "d1-essence-2220", "d3-main-0100"].map(fromLineup);
    const x = buildStoryExtras({ ...empty, sets }, "headliner_hunter", "Demo Fest");
    expect(x).not.toHaveProperty("atConcerts");
    expect(x.mine).toEqual(["d1-essence-2220", "d3-main-0100", "d5-main-0105"]);
  });

  it("mine: doar sloturi din program (un id necunoscut nu are pastilă), fără dubluri", () => {
    const sets = [shot("nu-exista", "A", 3, "2026-07-10T20:00:00+03:00", 30), fromLineup("d3-main-0100"), fromLineup("d3-main-0100")];
    expect(buildStoryExtras(withSets(sets), "night_shift", "Demo Fest").mine).toEqual(["d3-main-0100"]);
    expect(buildStoryExtras(withSets([sets[0]]), "night_shift", "Demo Fest")).not.toHaveProperty("mine");
  });

  it("deck gol: fără atConcerts, mine, night, personaFacts; mosh rămâne, cu varianta „empty”", () => {
    const x = buildStoryExtras(empty, "front_row_warrior", "Demo Fest");
    for (const k of ["atConcerts", "mine", "night", "personaFacts"]) expect(x).not.toHaveProperty(k);
    expect(x.mosh).toEqual({ variant: "empty", eyebrow: "", simulated: false });
  });
});

describe("v2 val 2 · night", () => {
  // ziua 4 (sâmbătă, 11 iulie), 20:00 → 02:00 (360 de minute), din longestDay.firstAt/lastAt
  const day4 = [
    shot("n-a", "A", 4, "2026-07-11T20:10:00+03:00", 40), // 20:10–20:50
    shot("n-b", "B", 4, "2026-07-11T22:00:00+03:00", 40), // 22:00–22:40
    shot("n-c", "C", 4, "2026-07-11T23:50:00+03:00", 40), // 23:50–00:30
    shot("n-e", "E", 4, "2026-07-12T00:40:00+03:00", 30, 0), // din lineup: bloc, dar nu variantă falsă
    shot("n-d", "D", 4, "2026-07-12T01:20:00+03:00", 35), // 01:20–01:55: la 5 min de răspuns, sărit
    shot("n-f", "F", 4, "2026-07-11T18:00:00+03:00", 60, 0), // din lineup, înainte de prima poză: fără bloc
    shot("n-h", "H", 4, "2026-07-12T01:50:00+03:00", 40, 0), // din lineup, trece de 02:00: tăiat la 1
    shot("n-g", "G", 3, "2026-07-10T22:00:00+03:00", 40), // altă zi
  ];
  const range = { firstAt: new Date("2026-07-11T20:00:00+03:00"), lastAt: new Date("2026-07-12T02:00:00+03:00") };
  // ultima poză din tot festivalul e din ziua 3: firstAt/lastAt au prioritate
  const shots = { earliestShot: shotAt("2026-07-10T16:42:00+03:00"), latestShot: shotAt("2026-07-11T04:12:00+03:00") };

  it("firstAt/lastAt au prioritate; blocurile = seturile zilei, fracții tăiate la 0..1, în ordine", () => {
    const n = buildStoryExtras(withSets(day4, { longestDay: { day: 4, hours: 6, ...range }, ...shots }), "night_shift", "Demo Fest").night;
    expect(n).toMatchObject({ dateLabel: "Sâmbătă, 11 iulie", hours: "6", hoursNum: 6, from: "20:00", to: "02:00" });
    expect(n!.fromMs).toBe(range.firstAt.getTime());
    expect(n!.toMs).toBe(range.lastAt.getTime());
    const want = [
      [10, 50],
      [120, 160],
      [230, 270],
      [280, 310],
      [320, 355],
      [350, 360],
    ];
    expect(n!.blocks).toHaveLength(want.length);
    n!.blocks.forEach((b, k) => {
      expect(b.a).toBeCloseTo(want[k][0] / 360, 9);
      expect(b.b).toBeCloseTo(want[k][1] / 360, 9);
    });
  });

  it("ghicitoarea: 2 seturi cu poze, la ≥ 20 min între ele și de răspuns; sortate, rotite cu (Σ cifre) mod 3", () => {
    // răspuns 02:00 (Σ = 2 → rotire cu 2); D (01:55) e prea aproape, E n-are poze → 00:30 și 22:40
    const n = buildStoryExtras(withSets(day4, { longestDay: { day: 4, hours: 6, ...range }, ...shots }), "night_shift", "Demo Fest").night;
    expect(n!.guess).toEqual({ options: ["02:00", "22:40", "00:30"], answer: 0 });
  });

  it("ghicitoarea: rotire 0 (03:00, Σ = 3) → răspunsul e ultimul; cu o singură variantă falsă nu există", () => {
    const r3 = { firstAt: new Date("2026-07-10T20:00:00+03:00"), lastAt: new Date("2026-07-11T03:00:00+03:00") };
    const x = shot("g-x", "X", 3, "2026-07-11T00:20:00+03:00", 40); // până la 01:00
    const y = shot("g-y", "Y", 3, "2026-07-10T22:20:00+03:00", 40); // până la 23:00
    const n = buildStoryExtras(withSets([x, y], { longestDay: { day: 3, hours: 7, ...r3 } }), "night_shift", "Demo Fest").night;
    expect(n!.guess).toEqual({ options: ["23:00", "01:00", "03:00"], answer: 2 });
    const close = shot("g-z", "Z", 3, "2026-07-11T00:10:00+03:00", 40); // până la 00:50: la 10 min de X
    const one = buildStoryExtras(withSets([x, close], { longestDay: { day: 3, hours: 7, ...r3 } }), "night_shift", "Demo Fest").night;
    expect(one).toMatchObject({ from: "20:00", to: "03:00" });
    expect(one).not.toHaveProperty("guess");
  });

  it("fără firstAt/lastAt: din earliestShot/latestShot doar când amândouă sunt din ziua lui longestDay; altfel fără axă", () => {
    const other = buildStoryExtras(withSets(day4, { longestDay: { day: 4, hours: 6 }, ...shots }), "night_shift", "Demo Fest").night;
    expect(other).toEqual({ dateLabel: "Sâmbătă, 11 iulie", hours: "6", hoursNum: 6, blocks: [] });
    const half = { earliestShot: shotAt("2026-07-11T19:00:00+03:00"), latestShot: shots.latestShot }; // a doua e din ziua 3
    expect(buildStoryExtras(withSets(day4, { longestDay: { day: 4, hours: 6 }, ...half }), "night_shift", "Demo Fest").night).toEqual({
      dateLabel: "Sâmbătă, 11 iulie",
      hours: "6",
      hoursNum: 6,
      blocks: [],
    });
  });

  it("o zi cu o singură poză (firstAt = lastAt) n-are axă; fără longestDay nu există night", () => {
    const t = new Date("2026-07-11T22:00:00+03:00");
    const n = buildStoryExtras(withSets(day4, { longestDay: { day: 4, hours: 0, firstAt: t, lastAt: t } }), "night_shift", "Demo Fest").night;
    expect(n).toEqual({ dateLabel: "Sâmbătă, 11 iulie", hours: "0", hoursNum: 0, blocks: [] });
    expect(buildStoryExtras(withSets(day4), "night_shift", "Demo Fest")).not.toHaveProperty("night");
  });
});

describe("v2 val 2 · mosh", () => {
  const now = new Date("2026-12-12T14:00:00Z"); // 16:00 la București
  const clip = (at: string, score = 80): MoshPeak => ({ score, peakG: 0, at: new Date(at), song: null, source: "video", mediaId: "v1" });
  const mosh = (p: MoshPeak | null, st: WrappedStats = empty) => buildStoryExtras({ ...st, topMosh: p }, "night_shift", "Demo Fest", now).mosh;

  it("clip: „Din clipul tău · vineri noaptea, 01:22”, fără g; ziua; în afara festivalului, data de la București", () => {
    expect(mosh(clip("2026-07-11T01:22:00+03:00"))).toEqual({ variant: "clip", eyebrow: "Din clipul tău · vineri noaptea, 01:22", score: 80, simulated: false });
    expect(mosh(clip("2026-07-10T22:30:00+03:00"))?.eyebrow).toBe("Din clipul tău · vineri, 22:30");
    expect(mosh(clip("2026-12-12T12:30:00Z"))?.eyebrow).toBe("Din clipul tău · 12 decembrie, 14:30");
  });

  it("festival: „Vineri · 22:30” seara; între două zile de festival (10:00), ziua din calendar", () => {
    expect(mosh(live("2026-07-10T22:30:00+03:00"))).toMatchObject({ variant: "festival", eyebrow: "Vineri · 22:30", peakG: "3,2" });
    expect(mosh(live("2026-07-11T10:00:00+03:00"))?.eyebrow).toBe("Sâmbătă · 10:00");
  });

  it("other: altă zi „Măsurat pe 11 decembrie, la 22:00, în Mosh Mode”; vara cu ora de vară; alt an cu anul", () => {
    expect(mosh(live("2026-12-11T20:00:00Z"))).toEqual({ variant: "other", eyebrow: "Măsurat pe 11 decembrie, la 22:00, în Mosh Mode", score: 88, peakG: "3,2", simulated: false });
    expect(mosh(live("2026-06-12T11:32:00Z"))?.eyebrow).toBe("Măsurat pe 12 iunie, la 14:32, în Mosh Mode");
    expect(mosh(live("2025-12-12T12:32:00Z"))?.eyebrow).toBe("Măsurat pe 12 decembrie 2025, la 14:32, în Mosh Mode");
  });

  it("empty: fără vârf, sau scor sub 1 (ca slide-ul L1): eyebrow gol, fără scor", () => {
    expect(mosh(null)).toEqual({ variant: "empty", eyebrow: "", simulated: false });
    expect(mosh(live("2026-07-11T01:22:00+03:00", 0))).toEqual({ variant: "empty", eyebrow: "", simulated: false });
  });

  it("scorul e rotunjit; peakG doar la vârful live; o dată stricată nu aruncă", () => {
    expect(mosh(live("2026-07-11T01:22:00+03:00", 93.6))?.score).toBe(94);
    expect(mosh({ ...live("2026-07-11T01:22:00+03:00"), peakG: 4.83 })?.peakG).toBe("4,8");
    expect(mosh(clip("2026-07-11T01:22:00+03:00"))).not.toHaveProperty("peakG");
    const bad = { ...live("2026-12-12T12:30:00Z"), at: new Date("nu e dată") };
    expect(() => mosh(bad)).not.toThrow();
    expect(mosh(bad)).toMatchObject({ variant: "other", eyebrow: "Măsurat în Mosh Mode", score: 88 });
    expect(mosh({ ...clip("2026-07-11T01:22:00+03:00"), at: new Date("nu e dată") })?.eyebrow).toBe("Din clipul tău");
  });

  it("melodia: titlul doar dacă trece de blocklist (altfel rămâne artistul); azi / altă zi doar melodia exactă", () => {
    const song = (title: string, estimated: boolean): SongGuess => ({ artist: "Future", title, estimated });
    const at = (iso: string, s: SongGuess) => mosh({ ...live(iso), song: s });
    const fest = "2026-07-12T01:30:00+03:00";
    expect(at(fest, song("Mask Off", true))?.song).toEqual({ title: "Mask Off", artist: "Future", exact: false });
    expect(at(fest, song(SETLISTS["d4-main-0120"][2], true))?.song).toEqual({ artist: "Future", exact: false }); // Future #3
    expect(at(fest, song("", true))?.song).toEqual({ artist: "Future", exact: false }); // setlist necunoscut
    expect(at(fest, song("Mask Off", false))?.song).toEqual({ title: "Mask Off", artist: "Future", exact: true });
    expect(at("2026-12-12T12:30:00Z", song("Mask Off", false))?.song).toEqual({ title: "Mask Off", artist: "Future", exact: true });
    expect(at("2026-12-12T12:30:00Z", song("Mask Off", true))).not.toHaveProperty("song");
    expect(at("2026-12-01T12:30:00Z", song("Mask Off", true))).not.toHaveProperty("song");
    expect(at("2026-12-01T12:30:00Z", song("Mask Off", false))?.song).toEqual({ title: "Mask Off", artist: "Future", exact: true });
  });

  it("simulated: doar vârful de festival pe statisticile demo (același obiect, aceleași seturi sau o copie a lor)", () => {
    expect(isDemoStats(DEMO.stats)).toBe(true);
    expect(isDemoStats(demoRun(undefined).stats)).toBe(true);
    expect(isDemoStats(structuredClone(DEMO.stats))).toBe(true);
    expect(isDemoStats(withSets(DEMO.stats.sets.slice(1)))).toBe(false);
    // demo-ul are minute aleatoare pe set (demoRun): orele se schimbă, sloturile și id-urile fictive rămân → tot demo
    expect(isDemoStats(withSets(DEMO.stats.sets.map((s, k) => (k === 3 ? { ...s, firstAt: new Date(T("2026-07-10T20:30:00+03:00")) } : s))))).toBe(true);
    // alte poze (id-uri reale) pe aceleași sloturi: nu e demo
    expect(isDemoStats(withSets(DEMO.stats.sets.map((s, k) => (k === 3 ? { ...s, mediaIds: ["x"] } : s))))).toBe(false);
    expect(isDemoStats(withSets(DEMO.stats.sets.map((s, k) => (k === 3 ? { ...s, slotId: DEMO.stats.sets[4].slotId } : s))))).toBe(false);
    expect(isDemoStats(empty)).toBe(false);
    expect(buildStoryExtras(structuredClone(DEMO.stats), "mosh_pit_menace", "Demo Fest").mosh?.simulated).toBe(true);
    // același vârf fictiv, dar pe alte statistici: nu e demo
    expect(mosh(DEMO.stats.topMosh)?.simulated).toBe(false);
  });

  it("moshToday rămâne la fel lângă mosh (câmpul vechi)", () => {
    const x = buildStoryExtras({ ...empty, topMosh: live("2026-12-12T12:30:00Z") }, "night_shift", "Demo Fest", now);
    expect(x.moshToday).toEqual({ at: "14:30" });
    expect(x.mosh).toMatchObject({ variant: "today", eyebrow: "Măsurat azi, la 14:30, în Mosh Mode" });
  });
});

describe("v2 val 2 · isTitleAllowed", () => {
  it("termeni injectați: cuvânt întreg; „x*” = începutul cuvântului; „*x*” = oriunde în cuvânt", () => {
    expect(isTitleAllowed("Hello Zzbad World", ["zzbad"])).toBe(false);
    expect(isTitleAllowed("Zzbadder", ["zzbad"])).toBe(true);
    expect(isTitleAllowed("Zzbadder", ["zzbad*"])).toBe(false);
    expect(isTitleAllowed("Mezzbadder", ["zzbad*"])).toBe(true);
    expect(isTitleAllowed("Mezzbadder", ["*zzbad*"])).toBe(false);
    expect(isTitleAllowed("Mezzbad", ["*zzbad"])).toBe(false);
    expect(isTitleAllowed("Zzbadder", ["*zzbad"])).toBe(true);
    expect(isTitleAllowed("Hello World", ["zzbad", "*zzbad*"])).toBe(true);
    expect(isTitleAllowed("Anything", [])).toBe(true);
  });

  it("normalizează: majuscule, diacritice, leet, punctuație, litere despărțite", () => {
    expect(isTitleAllowed("ZZBĂD", ["zzbad"])).toBe(false);
    expect(isTitleAllowed("Zzb4d!", ["zzbad"])).toBe(false);
    expect(isTitleAllowed("Z.Z.B.A.D", ["zzbad"])).toBe(false);
    expect(isTitleAllowed("zz-bad", ["zz bad"])).toBe(false);
    expect(isTitleAllowed("Zzb*d", [])).toBe(false); // cenzurat cu steluță = înjurătură
  });

  it("lista implicită (data/title-blocklist.json): termeni normalizați, cu litere mici", () => {
    expect(blocklist.terms.length).toBeGreaterThan(10);
    for (const t of blocklist.terms) {
      expect(t).toMatch(/^\*?[a-z0-9]+(?: [a-z0-9]+)*\*?$/);
    }
  });

  it("din data/setlists.json blochează exact titlurile cu înjurături și insulte", () => {
    const titles = [...new Set(Object.values(setlists).flat())];
    const blocked = titles.filter((t) => !isTitleAllowed(t)).sort();
    expect(blocked).toEqual(
      [
        "ARP my bitch",
        "Dat Shit Fr",
        "FUCK OUT THE WAY",
        "FWU",
        "Fuck Up Some Commas",
        SETLISTS["d4-main-0120"][2], // Future #3 (insulta din spec)
        "IDGAF (Drake)",
        "ILMB",
        "Type Shit",
        "Type Shit (Future & Metro Boomin)",
      ].sort(),
    );
  });

  it("lista implicită prinde și formele cenzurate sau „leet” ale acelorași cuvinte", () => {
    for (const t of ["B!TCH BETTER", "Bitch!", "5H1T Talk", "Type $hit", "F*ck It", "Motherfuckers", "F.U.C.K", "Pulă", "Țigani"]) {
      expect(isTitleAllowed(t), t).toBe(false);
    }
  });

  it("nu blochează cuvinte nevinovate (româna inclusă)", () => {
    for (const t of ["Breathe", "Mask Off", "SERVE DA BA$$", "Fight Night", "COUNT MY BANDZ", "Cum ar fi", "Curve", "Class", "Same Damn Time", "Hell Yeah", "Future"]) {
      expect(isTitleAllowed(t), t).toBe(true);
    }
  });
});

describe("v2 val 2 · personaFacts", () => {
  const sets = (n: number) => Array.from({ length: n }, (_, k) => shot(`p${k}`, `A${k}`, 3, "2026-07-10T22:00:00+03:00", 20, 1));
  const facts = (st: WrappedStats, p: PersonaId) => buildStoryExtras(st, p, "Demo Fest").personaFacts;

  it("fiecare regulă din personaFromStats îi dă persona-ului ei chip-ul „own”", () => {
    const cases: [WrappedStats, PersonaId, string][] = [
      [{ ...empty, topMosh: live("2026-07-11T01:22:00+03:00", 85) }, "mosh_pit_menace", "Mosh 85"],
      [{ ...empty, inWindowCount: 5, latestShot: shotAt("2026-07-11T03:00:00+03:00") }, "night_shift", "Ultima poză la 03:00"],
      [{ ...empty, inWindowCount: 10, goldenHourCount: 5 }, "sunset_chaser", "5 poze la ora de aur"],
      [withSets(sets(10)), "headliner_hunter", "10 seturi"],
    ];
    for (const [st, p, label] of cases) {
      expect(personaFromStats(st, NO_FACES)).toBe(p);
      expect(facts(st, p)).toEqual([{ label, own: true }]);
    }
  });

  it("praguri: mosh 84, ultima poză la 02:59 sau 08:00, 4 poze la ora de aur, 9 seturi → fără chip-uri", () => {
    const st: WrappedStats = {
      ...withSets(sets(9)),
      topMosh: live("2026-07-11T01:22:00+03:00", 84),
      goldenHourCount: 4,
      latestShot: shotAt("2026-07-11T02:59:00+03:00"),
    };
    expect(buildStoryExtras(st, "front_row_warrior", "Demo Fest")).not.toHaveProperty("personaFacts");
    const eight = { ...st, latestShot: shotAt("2026-07-11T08:00:00+03:00") };
    expect(buildStoryExtras(eight, "night_shift", "Demo Fest")).not.toHaveProperty("personaFacts");
  });

  it("squad_captain, main_character și beach_bum n-au chip-uri, chiar dacă regulile sunt adevărate", () => {
    for (const p of ["squad_captain", "main_character", "beach_bum"] as const) {
      expect(buildStoryExtras(DEMO.stats, p, "Demo Fest")).not.toHaveProperty("personaFacts");
    }
  });

  it("front_row_warrior (fără regulă): adevărurile în ordinea regulilor, niciunul „own”, maxim 3", () => {
    expect(facts(DEMO.stats, "front_row_warrior")).toEqual([
      { label: "Mosh 94", own: false },
      { label: "Ultima poză la 04:12", own: false },
      { label: "7 poze la ora de aur", own: false },
    ]);
  });

  it("pluralul cu „de”: 20 de seturi, 21 de poze la ora de aur", () => {
    const st = { ...withSets(sets(20)), inWindowCount: 40, goldenHourCount: 21 }; // golden ≤ poze (altfel e modul bilet)
    expect(facts(st, "headliner_hunter")).toEqual([
      { label: "20 de seturi", own: true },
      { label: "21 de poze la ora de aur", own: false },
    ]);
  });

  it("modul bilet (0 poze): fără „Ultima poză” și fără „poze la ora de aur” (acolo goldenHourCount numără zile)", () => {
    const ticket = { ...empty, inWindowCount: 0, goldenHourCount: 5, latestShot: shotAt("2026-07-11T04:00:00+03:00") };
    expect(buildStoryExtras(ticket, "night_shift", "Demo Fest")).not.toHaveProperty("personaFacts");
  });
});
