// FIX c1 (Art. 9.2): Wrapped-ul demo (date fictive, /wrapped?demo și „Vezi un demo”) poartă „exemplu · date simulate”
// ca fluxul din bilet (F3): în pastila din footer-ul fiecărui slide (extras.festival), în footer-ul fiecărui PNG
// și în textul de share (festivalName dat lui StoryScreen). Fluxul real (poze, „Fără poze”) rămâne cu numele simplu.
import { describe, expect, it } from "vitest";
import { DEMO, DEMO_FESTIVAL_LABEL, demoRun } from "@/lib/demo";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { drawSlide, drawSummary } from "@/lib/share";
import { SIMULATED_LABEL } from "@/lib/simulated";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import { buildTicketStory } from "@/lib/ticketStory";
import { SIMULATED_LABEL as TICKET_SIMULATED_LABEL } from "@/lib/ticketWrapped";
import type { MoshPeak, SlideData } from "@/lib/types";
import { META } from "@/lib/wrapped/story";
import { DEMO_WRISTBAND_CODE, lookupWristband } from "@/lib/wristband";

const peak = (score: number): MoshPeak => ({ score, peakG: 3.1, at: new Date("2026-12-12T12:00:00Z"), source: "live", song: null });
const RUNS = { "fără vârf live": demoRun(undefined), "cu vârf live din Mosh Mode": demoRun(peak(40)) };

/** Slide-urile ca în buildDemo (app/wrapped/page.tsx): numele scurt pentru buildSlides, ca la bilet. */
const demoSlides = (run: ReturnType<typeof demoRun>): SlideData[] =>
  buildSlides(run.stats, "mosh_pit_menace", null, {
    festivalName: DEMO.festivalName,
    nextEdition: DEMO.nextEdition,
    badges: DEMO.badges,
    wristband: lookupWristband(DEMO_WRISTBAND_CODE),
  });

type Call = { text: string; maxW?: number };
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
    measureText: (t: string) => ({ width: t.length * size() * 0.55 }),
    fillText: (text: string, _x: number, _y: number, maxW?: number) => void calls.push({ text, maxW }),
  };
}
type Ctx = CanvasRenderingContext2D;

describe("eticheta demo-ului", () => {
  it("numele festivalului + „exemplu · date simulate”, aceleași cuvinte ca la bilet", () => {
    expect(SIMULATED_LABEL).toBe("exemplu · date simulate");
    expect(DEMO_FESTIVAL_LABEL).toBe(`${FESTIVAL_BRAND.name} · ${SIMULATED_LABEL}`);
    expect(DEMO_FESTIVAL_LABEL).toContain(DEMO.festivalName);
    expect(DEMO_FESTIVAL_LABEL).toContain("date simulate");
  });

  it("o singură sursă: lib/ticketWrapped re-exportă eticheta, iar biletul și demo-ul arată același text", () => {
    expect(TICKET_SIMULATED_LABEL).toBe(SIMULATED_LABEL);
    expect(buildTicketStory("J1", null)!.festivalLabel).toBe(DEMO_FESTIVAL_LABEL);
  });

  it("fluxul real (poze, „Fără poze”) rămâne cu numele simplu", () => {
    expect(META.festivalName).toBe(FESTIVAL_BRAND.name);
    expect(META.festivalName).not.toContain("date simulate");
    expect(DEMO.festivalName).toBe(FESTIVAL_BRAND.name); // buildSlides primește tot numele scurt
  });
});

describe.each(Object.entries(RUNS))("story-ul demo, %s", (_, run) => {
  it("extras.festival (pastila din footer-ul fiecărui slide) poartă eticheta întreagă", () => {
    const x = buildStoryExtras(run.stats, "mosh_pit_menace", DEMO_FESTIVAL_LABEL);
    expect(x.festival).toBe(DEMO_FESTIVAL_LABEL);
    expect(x.festival).toContain("date simulate");
  });

  it("rezumatul își păstrează titlul scurt, brățara își păstrează badge-ul", () => {
    const slides = demoSlides(run);
    expect(slides.find((s) => s.summary)!.summary!.festival).toBe(FESTIVAL_BRAND.name);
    expect(slides.find((s) => s.key === "wristband")!.badge).toBe("date demo");
  });

  it("fiecare PNG (slide-urile și cardul-rezumat) are eticheta întreagă în footer, fără „…”", async () => {
    const footer = `Wrapped · ${DEMO_FESTIVAL_LABEL}`; // ce construiește StoryScreen din festivalName
    const qr = {} as ImageBitmap; // cu QR, rândul are 656 px: canvas-ul îngustează textul, nu-l taie
    for (const s of demoSlides(run)) {
      const ctx = fakeCtx();
      await drawSlide(ctx as unknown as Ctx, s, footer, { link: "x.ro/wrapped", qr });
      const hit = ctx.calls.find((c) => c.text === footer);
      expect(hit, s.key).toBeTruthy();
      expect(hit!.maxW).toBe(656);
    }
    const sum = demoSlides(run).find((s) => s.summary)!.summary!;
    const ctx = fakeCtx();
    drawSummary(ctx as unknown as Ctx, sum, footer, { link: "x.ro/wrapped", qr });
    expect(ctx.calls.some((c) => c.text === footer)).toBe(true);
    expect(ctx.calls[0].text).toBe(`Wrapped · ${FESTIVAL_BRAND.name}`.toUpperCase()); // titlul cardului: scurt
    expect(ctx.calls.some((c) => c.text.includes("…") && c.text.includes("SIMUL"))).toBe(false);
  });
});
