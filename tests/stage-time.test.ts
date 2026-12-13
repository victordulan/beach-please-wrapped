import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAftrSession } from "@/lib/aftrSession";
import { stageTime, stageTimeOfSession, stageTimeOfTicket, type StageTimeResult, type StageTimeSummary } from "@/lib/stageTime";
import { buildTicketWrapped, type GateScan, scansToMatches } from "@/lib/ticketWrapped";
import { SLOTS } from "@/lib/timetable";

const fixture = (name: string) => {
  const r = parseAftrSession(readFileSync(path.join(__dirname, "fixtures/aftr", name), "utf8"));
  if (!r.ok) throw new Error(`${name}: ${r.error}`);
  return r.session;
};
const v = (stageId: string, a: string, b: string): GateScan => ({ stageId, in: a, out: b });
const T = (hhmm: string, day = "2026-07-10") => `${day}T${hhmm}:00+03:00`;
const ok = (r: StageTimeResult): StageTimeSummary => {
  if (r.omit) throw new Error(`omis: ${r.reason}`);
  return r;
};
const bp = (visits: GateScan[]) => ok(stageTime(visits, { festivalId: "bp2026", source: "gps" }));
const minutesOf = (s: StageTimeSummary) => Object.fromEntries(s.stages.map((x) => [x.stageId, x.minutes]));

describe("stageTime · traseul de referință (gps-demo)", () => {
  const demo = ok(stageTimeOfSession(fixture("visits-demo.json")));

  it("70 min în zone: Main 50 (două vizite), Essence 20, Nibiru 0", () => {
    expect(demo.totalMinutes).toBe(70);
    expect(demo.totalMs).toBe(70 * 60_000);
    expect(minutesOf(demo)).toEqual({ main: 50, essence: 20, nibiru: 0 });
    expect(demo.dominantStageId).toBe("main");
    expect(demo.tie).toBe(false);
    expect(demo.visitCount).toBe(3);
    expect(demo.returnCount).toBe(1);
    expect(demo.stageChanges).toBe(2);
    expect(demo.days).toBe(1); // ultima vizită trece de miezul nopții, dar e aceeași noapte de festival
  });

  it("50 min asociate seturilor eligibile, calculat din program", () => {
    // Main 22:40–23:00 (în d3-main-2225) și 23:40–00:10 (în d3-main-2335) trec pragul;
    // Essence 23:10–23:30 are câte 10 min în două seturi, fiecare sub prag.
    expect(demo.setMinutes).toBe(50);
    expect(demo.sets.map((s) => [s.slotId, s.minutes])).toEqual([
      ["d3-main-2225", 20],
      ["d3-main-2335", 30],
    ]);
    // același criteriu de eligibilitate ca scansToMatches
    expect(demo.sets.map((s) => s.slotId)).toEqual(scansToMatches(fixture("visits-demo.json").visits, SLOTS).map((m) => m.slotId));
  });

  it("intervalul scurt dintre două concerte contează integral în timpul pe scenă", () => {
    const essence = bp([v("essence", T("23:10"), T("23:30"))]);
    expect(essence.totalMinutes).toBe(20);
    expect(essence.setMinutes).toBe(0);
    expect(essence.sets).toEqual([]);
  });

  it("cea mai lungă vizită și ultima ieșire", () => {
    expect(demo.longestVisit.stageId).toBe("main");
    expect(demo.longestVisit.ms).toBe(30 * 60_000);
    expect(Date.parse(demo.longestVisit.in)).toBe(Date.parse(T("23:40")));
    expect(demo.lastExit.stageId).toBe("main");
    expect(Date.parse(demo.lastExit.at)).toBe(Date.parse(T("00:10", "2026-07-11")));
    expect(demo.returns.map((r) => [r.stageId, Date.parse(r.at)])).toEqual([["main", Date.parse(T("23:40"))]]);
  });

  it("exportul real din Swift (Z) dă exact același rezultat ca exemplul (+03:00)", () => {
    expect(stageTimeOfSession(fixture("swift-replay.json"))).toEqual(stageTimeOfSession(fixture("visits-demo.json")));
  });

  it("a doua rulare Swift (Main ↔ Essence) schimbă scena dominantă", () => {
    const swapped = ok(stageTimeOfSession(fixture("swift-replay-swapped.json")));
    expect(minutesOf(swapped)).toEqual({ essence: 50, main: 20, nibiru: 0 });
    expect(swapped.dominantStageId).toBe("essence");
    expect(swapped.totalMinutes).toBe(70);
    expect(swapped.lastExit.stageId).toBe("essence");
    expect(swapped.setMinutes).toBe(70); // aici toate trei porțiunile trec pragul unui set
  });

  it("proporțiile din dominanta pe scenă", () => {
    const by = Object.fromEntries(demo.stages.map((s) => [s.stageId, s.share]));
    expect(by).toEqual({ main: 71, essence: 29, nibiru: 0 });
    expect(demo.stages[0].stageId).toBe("main");
    expect(demo.stages[0].name).toBe("Main Stage"); // numele vin din data/
  });
});

describe("stageTime · biletele simulate (TicketWrapped.scans)", () => {
  const cases: [string, Record<string, number>, number][] = [
    ["J1", { main: 310, nibiru: 160, essence: 67 }, 537],
    ["J2", { main: 945, nibiru: 0, essence: 0 }, 945],
    ["J3", { main: 120, nibiru: 245, essence: 275 }, 640],
    ["T2", { main: 0, nibiru: 420, essence: 140 }, 560],
  ];
  for (const [code, perStage, total] of cases) {
    it(`${code}: ${JSON.stringify(perStage)} → ${total} min`, () => {
      const t = buildTicketWrapped(code);
      if (!t) throw new Error(code);
      const s = ok(stageTimeOfTicket(t));
      expect(s.source).toBe("tickets");
      expect(minutesOf(s)).toEqual(perStage);
      expect(s.totalMinutes).toBe(total);
      expect(s.ambiguousMs).toBe(0);
    });
  }

  it("J1: o revenire la Main la 02:20 după Essence, ultima ieșire 05:35, două nopți", () => {
    const s = ok(stageTimeOfTicket(buildTicketWrapped("J1")!));
    expect(s.dominantStageId).toBe("main");
    expect(s.returnCount).toBe(1);
    expect(s.returns[0].stageId).toBe("main");
    expect(Date.parse(s.returns[0].at)).toBe(Date.parse("2026-07-11T02:20:00+03:00"));
    expect(s.lastExit.stageId).toBe("main");
    expect(Date.parse(s.lastExit.at)).toBe(Date.parse("2026-07-11T05:35:00+03:00"));
    expect(s.days).toBe(2);
    expect(s.visitCount).toBe(4);
    expect(s.stageChanges).toBe(2); // main → essence → main în aceeași noapte; nibiru e în altă noapte
  });

  it("J2: trei nopți, o singură scenă, fără reveniri", () => {
    const s = ok(stageTimeOfTicket(buildTicketWrapped("J2")!));
    expect(s.days).toBe(3);
    expect(s.returnCount).toBe(0);
    expect(s.stageChanges).toBe(0);
    expect(s.stages.filter((x) => x.ms > 0).map((x) => x.stageId)).toEqual(["main"]);
  });

  it("J3: Essence înaintea Nibiru la 30 de minute, cinci nopți, nicio revenire în aceeași noapte", () => {
    const s = ok(stageTimeOfTicket(buildTicketWrapped("J3")!));
    expect(s.stages.slice(0, 2).map((x) => [x.stageId, x.minutes])).toEqual([
      ["essence", 275],
      ["nibiru", 245],
    ]);
    expect(s.days).toBe(5);
    expect(s.returnCount).toBe(0);
  });

  it("minutele asociate seturilor nu folosesc reducerea demonstrativă dwellMinutes", () => {
    const t = buildTicketWrapped("J1")!;
    const s = ok(stageTimeOfTicket(t));
    const overlap = scansToMatches(t.scans, SLOTS);
    expect(s.sets.map((m) => m.slotId)).toEqual(overlap.map((m) => m.slotId));
    expect(s.setMinutes).toBeLessThanOrEqual(s.totalMinutes);
    expect(s.setMinutes).toBeGreaterThan(0);
  });
});

describe("stageTime · reguli", () => {
  it("ordinea inversă dă același rezultat", () => {
    const a = [v("main", T("22:40"), T("23:00")), v("essence", T("23:10"), T("23:30")), v("main", T("23:40"), T("00:10", "2026-07-11"))];
    expect(bp([...a].reverse())).toEqual(bp(a));
  });

  it("duplicatele și suprapunerile pe aceeași scenă se unesc", () => {
    const s = bp([v("main", T("22:00"), T("23:00")), v("main", T("22:00"), T("23:00")), v("main", T("22:30"), T("23:30"))]);
    expect(s.totalMinutes).toBe(90);
    expect(s.visitCount).toBe(1);
  });

  it("intervalele lipite pe aceeași scenă devin o vizită", () => {
    const s = bp([v("main", T("22:00"), T("22:30")), v("main", T("22:30"), T("23:00"))]);
    expect(s.visitCount).toBe(1);
    expect(s.totalMinutes).toBe(60);
  });

  it("un gol pe aceeași scenă (semnal pierdut) nu e revenire și nu adaugă minute", () => {
    const s = bp([v("main", T("22:00"), T("22:30")), v("main", T("22:40"), T("23:00"))]);
    expect(s.totalMinutes).toBe(50);
    expect(s.visitCount).toBe(2);
    expect(s.returnCount).toBe(0);
    expect(s.stageChanges).toBe(0);
  });

  it("revenirea cere o vizită intermediară la altă scenă", () => {
    const s = bp([v("main", T("22:00"), T("22:30")), v("nibiru", T("22:40"), T("22:50")), v("main", T("23:00"), T("23:20"))]);
    expect(s.returnCount).toBe(1);
    expect(s.stageChanges).toBe(2);
  });

  it("timpul conflictual între scene nu se dublează: porțiunea incertă iese din total și e semnalată", () => {
    const s = bp([v("main", T("22:00"), T("23:00")), v("essence", T("22:50"), T("23:30"))]);
    expect(s.ambiguous).toBe(true);
    expect(s.ambiguousMs).toBe(10 * 60_000);
    expect(minutesOf(s)).toEqual({ main: 50, essence: 30, nibiru: 0 });
    expect(s.totalMinutes).toBe(80);
    expect(Date.parse(s.visits[0].out)).toBe(Date.parse(T("22:50")));
  });

  it("o vizită complet incertă nu contează ca vizită", () => {
    const s = bp([v("main", T("22:00"), T("23:00")), v("essence", T("22:10"), T("22:20"))]);
    expect(s.visitCount).toBe(1);
    expect(minutesOf(s)).toEqual({ main: 50, essence: 0, nibiru: 0 });
    expect(s.returnCount).toBe(0);
  });

  it("egalitate: fără scenă dominantă, ambele scene sus", () => {
    const s = bp([v("main", T("22:00"), T("22:30")), v("essence", T("22:40"), T("23:10"))]);
    expect(s.tie).toBe(true);
    expect(s.dominantStageId).toBeNull();
    expect(s.topStageIds.sort()).toEqual(["essence", "main"]);
  });

  it("calculează în milisecunde și rotunjește doar la final", () => {
    // 3 × 20 s = 60 s → 1 min (nu 0 + 0 + 0)
    const s = bp([v("main", "2026-07-10T22:00:00+03:00", "2026-07-10T22:00:20+03:00"), v("main", "2026-07-10T22:01:00+03:00", "2026-07-10T22:01:20+03:00"), v("main", "2026-07-10T22:02:00+03:00", "2026-07-10T22:02:20+03:00")]);
    expect(s.totalMs).toBe(60_000);
    expect(s.totalMinutes).toBe(1);
  });

  it("bp2026: se limitează la fereastra festivalului", () => {
    const s = bp([v("main", "2026-07-08T10:00:00+03:00", "2026-07-08T13:00:00+03:00"), v("main", "2026-07-13T07:00:00+03:00", "2026-07-13T09:00:00+03:00")]);
    expect(s.totalMinutes).toBe(120); // 12:00–13:00 + 07:00–08:00
  });

  it("intervalele invalide, fără ieșire sau pe scene necunoscute nu adaugă nimic", () => {
    const s = bp([
      v("main", T("22:00"), T("22:30")),
      v("main", T("23:00"), ""),
      v("main", T("23:30"), T("23:10")),
      v("main", "2026-07-10T22:40:00", "2026-07-10T23:00:00"),
      v("vip", T("22:00"), T("23:00")),
      { stageId: "main", in: T("21:00") } as unknown as GateScan,
    ]);
    expect(s.totalMinutes).toBe(30);
    expect(s.ignoredCount).toBe(5);
  });

  it("fără date valide → cardul se omite", () => {
    expect(stageTime([], { festivalId: "bp2026", source: "gps" })).toMatchObject({ omit: true });
    expect(stageTime([v("main", "2025-07-10T22:00:00+03:00", "2025-07-10T23:00:00+03:00")], { festivalId: "bp2026", source: "gps" })).toMatchObject({ omit: true, ignoredCount: 1 });
    expect(stageTime([v("main", T("22:00"), T("22:00"))], { festivalId: "bp2026", source: "gps" })).toMatchObject({ omit: true });
  });

  it("zona de test: fără fereastra festivalului, fără seturi, secundele păstrate", () => {
    const s = ok(stageTimeOfSession(fixture("test-zone.json")));
    expect(s.festivalId).toBe("test");
    expect(s.totalMs).toBe(42_000);
    expect(s.totalMinutes).toBe(1);
    expect(s.stages.map((x) => x.stageId)).toEqual(["test"]);
    expect(s.stages[0].name).toBe("Zonă de test");
    expect(s.setMinutes).toBe(0);
    expect(s.sets).toEqual([]);
    expect(stageTime([v("main", T("22:00"), T("23:00"))], { festivalId: "test", source: "gps" })).toMatchObject({ omit: true, ignoredCount: 1 });
  });

  it("nu modifică intrarea", () => {
    const input = [v("main", T("23:40"), T("00:10", "2026-07-11")), v("main", T("22:40"), T("23:00"))];
    const copy = JSON.parse(JSON.stringify(input));
    bp(input);
    expect(input).toEqual(copy);
  });
});
