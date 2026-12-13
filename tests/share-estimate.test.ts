// Juriul: concertele sunt estimări din ora pozelor (la multe ore cântau mai multe scene). PNG-urile de share spun
// același lucru ca ecranul: „Estimat după ora pozelor.” pe slide-ul seturilor și pe rezumat, doar când seturile vin
// din poze (fără intro = Wrapped doar din lineup sau din bilet: fără notă despre poze).
import { describe, expect, it } from "vitest";
import { ESTIMATE_NOTE as SCREEN_NOTE } from "@/components/story/remotion/scenes/shared";
import { drawSlide, drawSummary, ESTIMATE_NOTE, estimateNoteOf } from "@/lib/share";
import type { SlideData, WrappedSummary } from "@/lib/types";

type Call = { text: string; y: number };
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
    fillText: (text: string, _x: number, y: number) => void calls.push({ text, y }),
  };
}
type Ctx = CanvasRenderingContext2D;

const intro: SlideData = { key: "intro", title: "Wrapped-ul tău", big: "3 zile. 40 de poze." };
const sets: SlideData = { key: "sets", title: "Seturile tale", big: "4 seturi", sub: "Cel mai mult ai stat la X." };
const night: SlideData = { key: "night", title: "Cea mai lungă zi", big: "9 ore" };
const sum: WrappedSummary = {
  festival: "Fest",
  persona: "Night Shift",
  topSets: ["A", "B", "C"],
  stats: [
    { label: "Seturi", value: "4" },
    { label: "La concerte", value: "2h 10m" },
    { label: "Ultima poză", value: "04:12" },
    { label: "Zile", value: "3" },
  ],
};

describe("estimateNoteOf", () => {
  it("același text ca pe ecran", () => expect(ESTIMATE_NOTE).toBe(SCREEN_NOTE));
  it("cu intro (poze de la festival) → nota; fără intro (lineup, bilet) → nimic", () => {
    expect(estimateNoteOf([intro, sets, night])).toBe(ESTIMATE_NOTE);
    expect(estimateNoteOf([sets, night])).toBeUndefined();
  });
});

describe("PNG-urile", () => {
  it("slide-ul seturilor poartă nota, sub text; celelalte slide-uri nu", async () => {
    const ctx = fakeCtx();
    await drawSlide(ctx as unknown as Ctx, sets, "", { estimate: ESTIMATE_NOTE });
    const note = ctx.calls.find((c) => c.text === ESTIMATE_NOTE);
    const sub = ctx.calls.find((c) => c.text.startsWith("Cel mai mult"));
    expect(note).toBeDefined();
    expect(note!.y).toBeGreaterThan(sub!.y);
    for (const s of [intro, night]) {
      const c2 = fakeCtx();
      await drawSlide(c2 as unknown as Ctx, s, "", { estimate: ESTIMATE_NOTE });
      expect(c2.calls.some((c) => c.text === ESTIMATE_NOTE)).toBe(false);
    }
  });
  it("fără estimate (lineup, bilet, cardul de mosh) → fără notă", async () => {
    const ctx = fakeCtx();
    await drawSlide(ctx as unknown as Ctx, sets, "");
    expect(ctx.calls.some((c) => c.text === ESTIMATE_NOTE)).toBe(false);
  });
  it("rezumatul: nota sub cifre, deasupra footer-ului; „La concerte · estimat” rămâne", () => {
    const ctx = fakeCtx();
    drawSummary(ctx as unknown as Ctx, sum, "Wrapped · Fest", { estimate: ESTIMATE_NOTE, link: "x.ro/wrapped" });
    const texts = ctx.calls.map((c) => c.text);
    expect(texts).toContain("LA CONCERTE · ESTIMAT");
    const note = ctx.calls.find((c) => c.text === ESTIMATE_NOTE)!;
    const value = ctx.calls.find((c) => c.text === "3")!; // ultima cifră
    const footer = ctx.calls.find((c) => c.text === "Wrapped · Fest")!;
    expect(note.y).toBeGreaterThan(value.y);
    expect(note.y).toBeLessThan(footer.y);
    // 5 cifre (cu mosh): nota stă în celula liberă din dreapta, nu ajunge peste footer
    const five = fakeCtx();
    drawSummary(five as unknown as Ctx, { ...sum, topSets: ["A", "B", "C", "D", "E"], stats: [...sum.stats, { label: "Mosh", value: "94" }] }, "Wrapped · Fest", {
      estimate: ESTIMATE_NOTE,
      link: "x.ro/wrapped",
    });
    const i0 = five.calls.findIndex((c) => ESTIMATE_NOTE.startsWith(c.text) && c.text.length > 3);
    const lines = five.calls.slice(i0).filter((c) => ESTIMATE_NOTE.includes(c.text)).map((c) => c.text);
    expect(lines.join(" ")).toBe(ESTIMATE_NOTE);
    const last = five.calls.filter((c) => ESTIMATE_NOTE.includes(c.text)).at(-1)!;
    expect(last.y + 40).toBeLessThan(five.calls.find((c) => c.text === "Wrapped · Fest")!.y);
    const plain = fakeCtx();
    drawSummary(plain as unknown as Ctx, sum, "");
    expect(plain.calls.some((c) => c.text === ESTIMATE_NOTE)).toBe(false);
  });
});

// Review M1 (03:10): pe ecran nota e după sursă (shared.tsx estimateNote), iar PNG-ul o scotea de tot în fluxurile fără
// poze (bilet / GPS / simulare GPS n-au intro). Aceeași sursă de text pentru ecran și PNG.
describe("estimateNoteOf după sursă (paritate ecran ↔ PNG)", () => {
  const sets = { key: "sets" } as unknown as import("@/lib/types").SlideData;
  it("fluxurile fără poze primesc nota sursei, chiar fără intro", async () => {
    const { SOURCE_NOTE } = await import("@/lib/estimateNote");
    expect(estimateNoteOf([sets], "ticket")).toBe(SOURCE_NOTE.ticket);
    expect(estimateNoteOf([sets], "gps")).toBe(SOURCE_NOTE.gps);
    expect(estimateNoteOf([sets], "replay")).toBe("Minute estimate din simularea GPS.");
  });
  it("pozele rămân ca înainte: notă doar cu intro", () => {
    expect(estimateNoteOf([sets], "photos")).toBeUndefined();
    expect(estimateNoteOf([sets])).toBeUndefined();
    expect(estimateNoteOf([{ key: "intro" } as never, sets], "photos")).toBe(ESTIMATE_NOTE);
  });
  it("ecranul și PNG-ul folosesc același text", async () => {
    const screen = await import("@/components/story/remotion/scenes/shared");
    for (const source of ["ticket", "gps", "replay"] as const)
      expect(screen.estimateNote({ source, atConcerts: 0 })).toBe(estimateNoteOf([sets], source));
    expect(screen.ESTIMATE_NOTE).toBe(ESTIMATE_NOTE);
  });
});
