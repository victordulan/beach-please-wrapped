import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import timetable from "@/data/bp2026-timetable.json";
import { parseAftrSession } from "@/lib/aftrSession";
import { fmtStageDuration, stageProfile, stageSourceLabel, stageStoryLine, stageTimeNote, timeAtBucharest } from "@/lib/stageStory";
import { stageTime, stageTimeOfSession, stageTimeOfTicket, type StageTimeSummary } from "@/lib/stageTime";
import { buildTicketWrapped, type GateScan } from "@/lib/ticketWrapped";

const session = (name: string) => {
  const r = parseAftrSession(readFileSync(path.join(__dirname, "fixtures/aftr", name), "utf8"));
  if (!r.ok) throw new Error(r.error);
  return r.session;
};
const sum = (r: ReturnType<typeof stageTime>): StageTimeSummary => {
  if (r.omit) throw new Error("omis");
  return r;
};
const ticket = (code: string) => sum(stageTimeOfTicket(buildTicketWrapped(code)!));
const v = (stageId: string, a: string, b: string): GateScan => ({ stageId, in: a, out: b });
const artists = (timetable.slots as { artist: string }[]).map((s) => s.artist);
const noArtist = (line: string) => {
  for (const a of artists) expect(line.includes(a), `${a} în „${line}”`).toBe(false);
};

describe("stageStoryLine (propoziția locală, din date)", () => {
  it("J1: revenirea și ultima ieșire, ora de la București", () => {
    expect(stageStoryLine(ticket("J1"))).toBe("Te-ai întors la 02:20. Ultima ieșire de la Main Stage a fost la 05:35.");
  });

  it("J2: trei seri pe o singură scenă", () => {
    const line = stageStoryLine(ticket("J2"));
    expect(line).toMatch(/^Trei seri/);
    expect(line).toContain("Main Stage");
    expect(line).toContain("15h 45m");
  });

  it("J3: diferența de 30 de minute dintre primele două scene", () => {
    const line = stageStoryLine(ticket("J3"));
    expect(line).toContain("30 de minute");
    expect(line).toContain("Essence Stage");
    expect(line).toContain("Nibiru Arena");
  });

  it("T2: o scenă clar dominantă → proporția", () => {
    const line = stageStoryLine(ticket("T2"));
    expect(line).toContain("Nibiru Arena");
    expect(line).toContain("75%");
  });

  it("traseul de referință și exportul Swift: aceeași propoziție", () => {
    const a = stageStoryLine(sum(stageTimeOfSession(session("visits-demo.json"))));
    expect(a).toBe("Te-ai întors la 23:40. Ultima ieșire de la Main Stage a fost la 00:10.");
    expect(stageStoryLine(sum(stageTimeOfSession(session("swift-replay.json"))))).toBe(a);
  });

  it("a doua rulare (majoritar Essence) schimbă propoziția", () => {
    const b = stageStoryLine(sum(stageTimeOfSession(session("swift-replay-swapped.json"))));
    expect(b).toBe("Te-ai întors la 23:40. Ultima ieșire de la Essence Stage a fost la 00:10.");
  });

  it("revenirea la altă scenă decât ultima ieșire numește scena", () => {
    const s = sum(
      stageTime(
        [
          v("main", "2026-07-10T22:00:00+03:00", "2026-07-10T22:30:00+03:00"),
          v("nibiru", "2026-07-10T22:40:00+03:00", "2026-07-10T22:50:00+03:00"),
          v("main", "2026-07-10T23:00:00+03:00", "2026-07-10T23:20:00+03:00"),
          v("essence", "2026-07-10T23:30:00+03:00", "2026-07-10T23:45:00+03:00"),
        ],
        { festivalId: "bp2026", source: "gps" },
      ),
    );
    expect(stageStoryLine(s)).toBe("Te-ai întors la Main Stage la 23:00. Ultima ieșire de la Essence Stage a fost la 23:45.");
  });

  it("egalitatea e spusă sincer", () => {
    const s = sum(
      stageTime([v("main", "2026-07-10T22:00:00+03:00", "2026-07-10T22:30:00+03:00"), v("essence", "2026-07-10T22:40:00+03:00", "2026-07-10T23:10:00+03:00")], { festivalId: "bp2026", source: "gps" }),
    );
    const line = stageStoryLine(s);
    expect(line).toContain("egalitate");
    expect(line).toContain("Main Stage");
    expect(line).toContain("Essence Stage");
  });

  it("doar câteva secunde: arată secundele, fără concluzii", () => {
    const s = sum(stageTimeOfSession(session("test-zone.json")));
    expect(stageStoryLine(s)).toBe("Doar 42 de secunde în zona de test. Prea puțin pentru o concluzie.");
    expect(stageProfile(s).id).toBe("proba");
  });

  it("zona de test cu minute: minute și secunde, fără festival", () => {
    const s = sum(stageTime([v("test", "2026-12-13T09:00:00Z", "2026-12-13T09:04:12Z")], { festivalId: "test", source: "gps" }));
    expect(stageStoryLine(s)).toBe("Ai stat 4 min 12 s în zona de test.");
    expect(stageProfile(s).label).toBe("Probă de teren");
  });

  it("o singură scenă, o seară", () => {
    const s = sum(stageTime([v("nibiru", "2026-07-10T22:00:00+03:00", "2026-07-10T23:45:00+03:00")], { festivalId: "bp2026", source: "gps" }));
    expect(stageStoryLine(s)).toBe("Ai stat 1 oră și 45 de minute în zona Nibiru Arena.");
  });

  it("fără nume de artiști", () => {
    for (const code of ["J1", "J2", "J3", "T2"]) {
      noArtist(stageStoryLine(ticket(code)));
      noArtist(stageProfile(ticket(code)).line);
      noArtist(stageTimeNote(ticket(code)) ?? "");
    }
  });
});

describe("stageProfile (eticheta locală, fără AI)", () => {
  it("biletele primesc profiluri diferite", () => {
    expect(stageProfile(ticket("J1")).id).toBe("bumerang");
    expect(stageProfile(ticket("J2")).id).toBe("fidel");
    expect(stageProfile(ticket("J3")).id).toBe("explorator");
    expect(stageProfile(ticket("T2")).id).toBe("maratonist");
  });
  it("are etichetă și replică din date", () => {
    const p = stageProfile(ticket("J2"));
    expect(p.label).toBe("Fidel scenei");
    expect(p.line).toContain("100%");
    expect(stageProfile(ticket("J1")).line).toBe("Ai plecat și te-ai întors o dată.");
  });
});

describe("stageTimeNote, sursa și formatele", () => {
  it("explică diferența dintre timpul în zonă și seturi", () => {
    const s = sum(stageTimeOfSession(session("visits-demo.json")));
    expect(stageTimeNote(s)).toBe("1h 10m în zonele scenelor, din care 50 min în timpul seturilor din program.");
  });
  it("tot timpul în seturi: spus explicit", () => {
    const s = sum(stageTimeOfSession(session("swift-replay-swapped.json")));
    expect(stageTimeNote(s)).toBe("Tot timpul din zonele scenelor (1h 10m) a căzut în timpul seturilor din program.");
  });
  it("niciun set eligibil: timpul pe scenă rămâne", () => {
    const s = sum(stageTime([v("essence", "2026-07-10T23:10:00+03:00", "2026-07-10T23:30:00+03:00")], { festivalId: "bp2026", source: "replay" }));
    expect(stageTimeNote(s)).toBe("Niciun set nu a atins pragul, dar cele 20 min din zona Essence Stage rămân.");
  });
  it("semnalează porțiunea incertă", () => {
    const s = sum(stageTime([v("main", "2026-07-10T22:00:00+03:00", "2026-07-10T23:00:00+03:00"), v("essence", "2026-07-10T22:50:00+03:00", "2026-07-10T23:30:00+03:00")], { festivalId: "bp2026", source: "gps" }));
    expect(stageTimeNote(s)).toContain("10 min la limita a două scene nu intră în total");
  });
  it("zona de test: fără notă despre seturi", () => {
    expect(stageTimeNote(sum(stageTimeOfSession(session("test-zone.json"))))).toBeNull();
  });
  it("etichetele sursei", () => {
    expect(stageSourceLabel("gps")).toBe("Estimare GPS");
    expect(stageSourceLabel("replay")).toBe("Simulare GPS");
    expect(stageSourceLabel("tickets")).toBe("Scanări simulate");
  });
  it("durate", () => {
    expect(fmtStageDuration(42_000)).toBe("42 s");
    expect(fmtStageDuration(252_000)).toBe("4 min");
    expect(fmtStageDuration(252_000, { seconds: true })).toBe("4 min 12 s");
    expect(fmtStageDuration(537 * 60_000)).toBe("8h 57m");
    expect(fmtStageDuration(0)).toBe("0 s");
  });
  it("ora la București, iarnă și vară", () => {
    expect(timeAtBucharest("2026-07-10T21:10:00Z")).toBe("00:10");
    expect(timeAtBucharest("2026-12-13T09:15:00Z")).toBe("11:15");
  });
});
