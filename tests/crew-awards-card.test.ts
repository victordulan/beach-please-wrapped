// Cardul PNG „Premiile găștii” (lib/share.ts drawCrewAwards): pe un canvas fals verificăm că totul încape în
// 1080×1920, că premiile nu intră peste rândurile de jos și QR, și că etichetele AI / demo apar. Date fictive.
import { describe, expect, it } from "vitest";
import type { AwardView, CrewAwardsCard } from "@/lib/crewAwards";
import { drawCrewAwards, STORY_H, STORY_W } from "@/lib/share";

type Call = { text: string; x: number; y: number; size: number; maxW?: number };

function fakeCtx() {
  const calls: Call[] = [];
  let font = "10px x";
  const size = () => Number(/(\d+)px/.exec(font)?.[1] ?? 10);
  const ctx = {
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
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    fillRect: () => undefined,
    beginPath: () => undefined,
    roundRect: () => undefined,
    fill: () => undefined,
    drawImage: () => undefined,
    measureText: (t: string) => ({ width: t.length * size() * 0.55 }),
    fillText: (text: string, x: number, y: number, maxW?: number) => calls.push({ text, x, y, size: size(), maxW }),
  };
  return ctx;
}

const view = (i: number, reason = "Un motiv destul de lung ca să treacă pe două rânduri în card, cu încă ceva text la final."): AwardView => ({
  title: `Premiul numărul ${i} din seară`,
  who: `Prietenul ${i} și Prietena ${i}`,
  isMe: false,
  value: "11h 20m",
  valueLabel: "la concerte",
  reason,
  source: "ai",
});

const card = (over: Partial<CrewAwardsCard> = {}): CrewAwardsCard => ({
  festival: "Fest",
  crewName: "Gașca de test cu un nume foarte lung care trece pe două rânduri",
  crewSetLine: "Toți 5 ați fost la același set, până la ultima piesă din seară",
  awards: [1, 2, 3, 4, 5, 6].map((i) => view(i)),
  nominees: ["Dan", "Sara"],
  ai: true,
  demo: true,
  nextEdition: "2027",
  code: "DEMO42",
  ...over,
});

const QR_TOP = STORY_H - 96 - 200 - 12;

describe("drawCrewAwards", () => {
  it("cazul cel mai plin: totul în cadru, premiile deasupra rândurilor de jos, minim 4 premii", () => {
    const ctx = fakeCtx();
    drawCrewAwards(ctx as unknown as CanvasRenderingContext2D, card(), "x.app/crew/DEMO42", null);
    for (const c of ctx.calls) {
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y + c.size).toBeLessThanOrEqual(STORY_H);
      expect(c.x).toBeGreaterThanOrEqual(0);
      const w = Math.min(c.text.length * c.size * 0.55, c.maxW ?? Infinity);
      expect(c.x + w).toBeLessThanOrEqual(STORY_W - 96 + 1);
    }
    const texts = ctx.calls.map((c) => c.text);
    const tailY = ctx.calls.find((c) => c.text.startsWith("PREMII ÎN AȘTEPTARE"))!.y;
    const titles = ctx.calls.filter((c) => c.text.startsWith("PREMIUL NUMĂRUL"));
    expect(titles.length).toBeGreaterThanOrEqual(4);
    const lastAwardBottom = Math.max(...ctx.calls.filter((c) => c.y < tailY).map((c) => c.y + c.size));
    expect(lastAwardBottom).toBeLessThanOrEqual(tailY);
    // rândurile de jos nu intră în QR
    const presale = ctx.calls.find((c) => c.text.startsWith("Premiul cel mare"))!;
    expect(presale.y + presale.size).toBeLessThanOrEqual(QR_TOP);
    expect(texts).toContain("✦ TEXT GENERAT CU AI DIN CIFRE ANONIME");
    expect(texts).toContain("EXEMPLU · DATE SIMULATE");
    expect(texts).toContain("Intră în gașcă:");
    expect(texts).toContain("x.app/crew/DEMO42");
    expect(presale.text).toBe("Premiul cel mare: toată gașca la Fest 2027");
  });

  it("fără AI și fără demo: fără etichete; 4 premii scurte încap toate", () => {
    const ctx = fakeCtx();
    const c = card({ ai: false, demo: false, nominees: [], awards: [1, 2, 3, 4].map((i) => ({ ...view(i, "Scurt."), source: "rule" as const })) });
    drawCrewAwards(ctx as unknown as CanvasRenderingContext2D, c, "x.app/crew/ABCDEF", null);
    const texts = ctx.calls.map((x) => x.text);
    expect(texts.filter((t) => t.startsWith("PREMIUL NUMĂRUL"))).toHaveLength(4);
    expect(texts.some((t) => t.includes("GENERAT CU AI"))).toBe(false);
    expect(texts.some((t) => t.includes("DATE SIMULATE"))).toBe(false);
    expect(texts.some((t) => t.startsWith("PREMII ÎN AȘTEPTARE"))).toBe(false);
  });
});
