// Juriu (13 dec, critic): „pe ecran primul artist era Nemzzz, în PNG era Yeat”. Ecranul (scenele Remotion) citește
// StoryExtras (lib/storyExtras) + SlideData; PNG-urile (lib/share) citesc doar SlideData (lib/slides). Testul ăsta ține
// cele două la fel pentru multe rulări ale demo-ului aleatoriu: nume, ordine, cifre, persona, mosh, etichete demo.
import { describe, expect, it } from "vitest";
import { PERSONAS, personaFromStats } from "@/lib/ai/personas";
import { toAnalyzeStats } from "@/lib/ai/client";
import { DEMO, DEMO_FESTIVAL_LABEL } from "@/lib/demo";
import { demoGalleryRun } from "@/lib/demoRandom";
import { drawSlide, drawSummary } from "@/lib/share";
import { buildSlides, type SummaryFlags } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import { rankArtists } from "@/lib/rank";
import type { PersonaId, SlideData, WrappedStats } from "@/lib/types";

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Call = { text: string };
function fakeCtx() {
  const calls: Call[] = [];
  let font = "10px x";
  const size = () => Number(/(\d+)px/.exec(font)?.[1] ?? 10);
  const noop = () => undefined;
  return {
    calls,
    fillStyle: "",
    globalAlpha: 1,
    textBaseline: "top",
    get font() {
      return font;
    },
    set font(f: string) {
      font = f;
    },
    createLinearGradient: () => ({ addColorStop: noop }),
    fillRect: noop,
    beginPath: noop,
    roundRect: noop,
    fill: noop,
    save: noop,
    restore: noop,
    clip: noop,
    drawImage: noop,
    measureText: (t: string) => ({ width: t.length * size() * 0.5 }),
    fillText: (text: string) => void calls.push({ text }),
  };
}
type Ctx = CanvasRenderingContext2D;

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min} min`);

/** Ca buildDemo din app/wrapped/page.tsx, fără AI. */
function demoCase(seed: number) {
  const run = demoGalleryRun(seeded(seed));
  const st = run.stats;
  const persona: PersonaId = personaFromStats(st, NO_FACES);
  const x = buildStoryExtras(st, persona, DEMO_FESTIVAL_LABEL);
  const slides = buildSlides(st, persona, null, {
    festivalName: DEMO.festivalName,
    nextEdition: DEMO.nextEdition,
    badges: run.badges.night,
    otherBadges: run.badges.other,
    wristband: run.wristband,
  });
  return { st, persona, x, slides };
}

const SEEDS = Array.from({ length: 150 }, (_, k) => k + 1);
const CASES = SEEDS.map((s) => ({ seed: s, ...demoCase(s) }));
const slideOf = (slides: SlideData[], key: string) => slides.find((s) => s.key === key);

describe("ecran == PNG pe demo-ul aleatoriu (150 de rulări)", () => {
  it("top artiștii: rezumatul (PNG), Top 5 (ecran), stats.topArtist și payload-ul AI au aceeași ordine", () => {
    for (const { seed, st, persona, x, slides } of CASES) {
      const top5 = x.top5!.map((r) => r.name);
      const sum = slides.find((s) => s.summary)!.summary!;
      expect(sum.topSets, `seed ${seed}`).toEqual(top5);
      expect(st.topArtist, `seed ${seed}`).toBe(top5[0]);
      expect(toAnalyzeStats(st, persona, NO_FACES).topArtist, `seed ${seed}`).toBe(top5[0]);
      expect(rankArtists(st.sets).slice(0, 5).map((a) => a.artist)).toEqual(top5);
      // minutele de pe Top 5 = minutele clasamentului
      expect(x.top5!.map((r) => r.minutes)).toEqual(rankArtists(st.sets).slice(0, 5).map((a) => a.minutes));
    }
  });

  it("quiz-ul: răspunsul e #1 din Top 5, variantele sunt primii 3", () => {
    for (const { seed, x, slides } of CASES) {
      const q = slideOf(slides, "sets")!.quiz!;
      expect(q, `seed ${seed}`).toBeDefined();
      expect(q.options[q.answer], `seed ${seed}`).toBe(x.top5![0].name);
      expect([...q.options].sort()).toEqual(x.top5!.slice(0, 3).map((r) => r.name).sort());
    }
  });

  it("textul seturilor din PNG numește același artist ca Top 5", () => {
    for (const { seed, x, slides } of CASES) {
      const sub = slideOf(slides, "sets")!.sub ?? "";
      expect(sub, `seed ${seed}`).toContain(x.top5![0].name);
      expect(sub).not.toContain("pozat cel mai mult");
    }
  });

  it("cifrele rezumatului (PNG) = cifrele de pe ecran", () => {
    for (const { seed, st, x, slides } of CASES) {
      const sum = slides.find((s) => s.summary)!.summary!;
      const by = new Map(sum.stats.map((s) => [s.label, s.value]));
      expect(by.get("La concerte"), `seed ${seed}`).toBe(hm(x.minutes!.total));
      expect(by.get("Ultima poză")).toBe(x.lastShot);
      expect(Number(by.get("Mosh"))).toBe(x.mosh!.score);
      expect(Number(by.get("Seturi"))).toBe(x.mine!.length);
      expect(Number(by.get("Zile"))).toBe(st.daysPresent.length);
      expect(sum.persona).toContain(PERSONAS[x.persona as PersonaId].name);
      expect((sum as SummaryFlags).moshSimulated === true).toBe(x.mosh!.simulated);
    }
  });

  it("slide-urile cu PNG: intro, seturi, noaptea, mosh, persona", () => {
    for (const { seed, st, x, slides } of CASES) {
      const intro = slideOf(slides, "intro")!;
      expect(intro.big, `seed ${seed}`).toContain(`${x.photos} `);
      // rândul de sub cifră: ca leadOf din scena Intro (fără AI)
      const lead = x.atConcerts! >= x.photos! ? "Toate, la concerte." : `${x.atConcerts!.toLocaleString("ro-RO")} dintre ele, la concerte.`;
      expect(intro.sub).toBe(lead);
      expect(slideOf(slides, "sets")!.big).toMatch(new RegExp(`^${x.mine!.length} `));
      const night = slideOf(slides, "night");
      if (night && x.night) {
        expect(night.big.startsWith(`${x.night.hours} `), `seed ${seed}: ${night.big} vs ${x.night.hours}`).toBe(true);
        if (x.night.from && x.night.to) expect(night.sub).toBe(`De la ${x.night.from} la ${x.night.to}, în picioare.`);
      }
      const mosh = slideOf(slides, "mosh")!;
      expect(mosh.big).toBe(String(x.mosh!.score));
      const song = x.mosh!.song;
      if (song?.title) expect(mosh.sub).toContain(`„${song.title}”`); // ghilimelele românești, ca pe ecran
      else if (song?.artist) expect(mosh.sub).toContain(song.artist);
      expect(mosh.badge === "Simulat").toBe(x.mosh!.simulated);
      expect(slideOf(slides, "persona")!.big).toContain(PERSONAS[x.persona as PersonaId].name);
      expect(st.topMosh).toBeTruthy();
    }
  });

  it("PNG-ul rezumatului desenează artiștii în ordinea de pe ecran și marchează mosh-ul simulat", () => {
    for (const { seed, x, slides } of CASES.slice(0, 40)) {
      const sum = slides.find((s) => s.summary)!.summary!;
      const ctx = fakeCtx();
      drawSummary(ctx as unknown as Ctx, sum, `Wrapped · ${DEMO_FESTIVAL_LABEL}`);
      const texts = ctx.calls.map((c) => c.text);
      // un nume lung se poate tăia cu „…” (fit), dar rămâne începutul lui
      const same = (t: string, name: string) => t === name || (t.endsWith("…") && t.length > 4 && name.startsWith(t.slice(0, -1)));
      const drawn = x.top5!.map((r) => texts.findIndex((t) => same(t, r.name.toUpperCase())));
      expect(drawn.every((k) => k >= 0), `seed ${seed}`).toBe(true);
      expect([...drawn].sort((a, b) => a - b)).toEqual(drawn); // aceeași ordine
      expect(texts.includes("MOSH · SIMULAT")).toBe(x.mosh!.simulated);
      expect(texts.includes("LA CONCERTE · ESTIMAT")).toBe(true); // ca eticheta „Minute estimate…” de pe ecran
    }
  });

  it("PNG-ul slide-ului mosh poartă „Simulat” ca ecranul", async () => {
    for (const { x, slides } of CASES.slice(0, 20)) {
      const ctx = fakeCtx();
      await drawSlide(ctx as unknown as Ctx, slideOf(slides, "mosh")!, "");
      expect(ctx.calls.some((c) => c.text === "Simulat")).toBe(x.mosh!.simulated);
    }
  });
});

describe("ecran == PNG: cazuri-limită", () => {
  const base: WrappedStats = {
    photoCount: 0,
    videoCount: 0,
    undatedCount: 0,
    inWindowCount: 30,
    daysPresent: [2],
    sets: [],
    topArtist: null,
    mainStageMinutes: 0,
    latestShot: null,
    earliestShot: null,
    goldenHourCount: 0,
    longestDay: null,
    topMosh: null,
  };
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

  it("cazul din juriu: mai multe poze la Yeat, mai multe minute la Nemzzz → Nemzzz peste tot", () => {
    const st = { ...base, sets: [set("Yeat", 50, 20, 1), set("Nemzzz", 67, 5, 2), set("Tyla", 30, 3, 3)] };
    const x = buildStoryExtras(st, "front_row_warrior", "Demo Fest");
    const slides = buildSlides(st, "front_row_warrior", null, { festivalName: "Demo Fest", nextEdition: "2027" });
    expect(x.top5![0].name).toBe("Nemzzz");
    expect(slides.find((s) => s.summary)!.summary!.topSets).toEqual(["Nemzzz", "Yeat", "Tyla"]);
    const q = slideOf(slides, "sets")!.quiz!;
    expect(q.options[q.answer]).toBe("Nemzzz");
  });

  it("scorul de mosh zecimal: aceeași cifră rotunjită pe ecran, pe slide și în rezumat", () => {
    const st = { ...base, topMosh: { score: 87.6, peakG: 3.1, at: new Date("2026-07-10T23:00:00+03:00"), song: null, source: "live" as const } };
    const x = buildStoryExtras(st, "front_row_warrior", "Demo Fest");
    const slides = buildSlides(st, "front_row_warrior", null, { festivalName: "Demo Fest", nextEdition: "2027" });
    expect(x.mosh!.score).toBe(88);
    expect(slideOf(slides, "mosh")!.big).toBe("88");
    expect(slides.find((s) => s.summary)!.summary!.stats.find((s) => s.label === "Mosh")?.value).toBe("88");
  });

  it("titlul de piesă blocat (blocklist) nu apare nici pe ecran, nici în PNG: rămâne artistul", () => {
    const song = { title: "F*ck It", artist: "Artist X", estimated: true };
    const st = { ...base, topMosh: { score: 70, peakG: 3, at: new Date("2026-07-10T23:00:00+03:00"), song, source: "live" as const } };
    const x = buildStoryExtras(st, "front_row_warrior", "Demo Fest");
    const sub = slideOf(buildSlides(st, "front_row_warrior", null, { festivalName: "Demo Fest", nextEdition: "2027" }), "mosh")!.sub ?? "";
    expect(x.mosh!.song).toEqual({ artist: "Artist X", exact: false });
    expect(sub).not.toContain("F*ck");
    expect(sub).toContain("Artist X");
  });
});
