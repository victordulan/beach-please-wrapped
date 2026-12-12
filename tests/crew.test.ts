import { afterEach, describe, expect, it, vi } from "vitest";
import demoCrew from "@/data/crew-demo.json";
import {
  crewHighlights,
  crewPayloadFromStats,
  CREWS_KEY,
  type CrewMember,
  type CrewPayload,
  DEMO_CREW_CODE,
  expiryLabel,
  fmtDuration,
  isCrewCode,
  membersLabel,
  myCrews,
  normalizeCrewCode,
  parseCrewPayload,
  rankCompanions,
  setsTogether,
  sharedWith,
  topCompanion,
  topSetLine,
} from "@/lib/crew";
import { DEMO } from "@/lib/demo";
import { SLOTS } from "@/lib/timetable";
import type { SetMatch, WrappedStats } from "@/lib/types";

const at = (iso: string) => new Date(iso);

function set(slotId: string, minutes: number): SetMatch {
  return {
    slotId,
    artist: "X",
    stageId: "main",
    day: 3,
    mediaIds: ["IMG_0001.HEIC", "IMG_0002.HEIC"],
    firstAt: at("2026-07-10T22:30:00+03:00"),
    lastAt: at("2026-07-10T23:10:00+03:00"),
    minutes,
  };
}

const baseStats: WrappedStats = {
  photoCount: 40,
  videoCount: 3,
  undatedCount: 1,
  inWindowCount: 38,
  daysPresent: [2, 3, 3],
  sets: [set("d3-main-2225", 55), set("d3-main-0100", 70)],
  topArtist: "X",
  mainStageMinutes: 125,
  latestShot: { at: at("2026-07-11T04:12:00+03:00"), label: "04:12" },
  earliestShot: { at: at("2026-07-10T16:42:00+03:00"), label: "16:42" },
  goldenHourCount: 2,
  longestDay: { day: 3, hours: 11 },
  topMosh: { score: 93.6, peakG: 4.1, at: at("2026-07-11T01:22:00+03:00"), song: null, source: "live" },
};

const payload = (sets: [string, number][], extra: Partial<CrewPayload> = {}): CrewPayload => ({
  v: 1,
  sets: sets.map(([slotId, minutes]) => ({ slotId, minutes })),
  topMosh: null,
  daysPresent: 1,
  latestShot: null,
  persona: null,
  ...extra,
});

const member = (nickname: string, p: CrewPayload | null, isMe = false): CrewMember => ({
  nickname,
  payload: p,
  updatedAt: null,
  isMe,
});

describe("crewPayloadFromStats (Art. 9.5: doar ce e pe listă)", () => {
  it("păstrează doar seturile ca {slotId, minutes}, scorul, zilele, ora ultimei poze și persona", () => {
    const p = crewPayloadFromStats(baseStats, "night_shift");
    expect(p).toEqual({
      v: 1,
      sets: [
        { slotId: "d3-main-2225", minutes: 55 },
        { slotId: "d3-main-0100", minutes: 70 },
      ],
      topMosh: 94,
      daysPresent: 2,
      latestShot: "04:12",
      persona: "night_shift",
    });
  });

  it("nu scapă nimic din poze: fără id-uri de media, fără date ISO, fără artist sau număr de poze", () => {
    const json = JSON.stringify(crewPayloadFromStats(baseStats, "night_shift"));
    expect(json).not.toContain("IMG_");
    expect(json).not.toContain("2026-");
    expect(json).not.toContain("artist");
    expect(json).not.toContain("photoCount");
    expect(Object.keys(crewPayloadFromStats(baseStats, null)).sort()).toEqual(
      ["daysPresent", "latestShot", "persona", "sets", "topMosh", "v"].sort(),
    );
  });

  it("fără mosh și fără poze datate → null, nu 0 și nu text gol", () => {
    const p = crewPayloadFromStats({ ...baseStats, topMosh: null, latestShot: null, sets: [], daysPresent: [] }, null);
    expect(p.topMosh).toBeNull();
    expect(p.latestShot).toBeNull();
    expect(p.sets).toEqual([]);
    expect(p.daysPresent).toBe(0);
    expect(p.persona).toBeNull();
  });

  it("același set de două ori (editat pe „Am ghicit bine?”) → o dată, cu minutele cele mai mari", () => {
    const p = crewPayloadFromStats({ ...baseStats, sets: [set("d3-main-0100", 30), set("d3-main-0100", 70)] }, null);
    expect(p.sets).toEqual([{ slotId: "d3-main-0100", minutes: 70 }]);
  });

  it("eticheta orei stricată → ora calculată în fusul festivalului", () => {
    const p = crewPayloadFromStats({ ...baseStats, latestShot: { at: at("2026-07-11T01:05:00Z"), label: "ceva" } }, null);
    expect(p.latestShot).toBe("04:05");
  });

  it("toate cele 128 de seturi încap în 8 KB (limita din SQL)", () => {
    const all = { ...baseStats, sets: SLOTS.map((s) => set(s.id, 999)) };
    const p = crewPayloadFromStats(all, "headliner_hunter");
    expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThan(8192);
    expect(p.sets.every((s) => s.minutes <= 600)).toBe(true);
  });
});

describe("parseCrewPayload (ce vine de la ceilalți nu e de încredere)", () => {
  it("un payload bun trece neschimbat", () => {
    const p = crewPayloadFromStats(baseStats, "night_shift");
    expect(parseCrewPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it("gol, null, text sau fără seturi → null (membru fără Wrapped încă)", () => {
    for (const x of [{}, null, undefined, "x", 3, { v: 1 }, { sets: "nu" }]) expect(parseCrewPayload(x)).toBeNull();
  });

  it("curăță valorile ciudate și aruncă cheile în plus", () => {
    const p = parseCrewPayload({
      v: 1,
      sets: [{ slotId: "d3-main-0100", minutes: -5 }, { slotId: "<script>", minutes: 10 }, { slotId: "d4-main-0120", minutes: "x" }, null],
      topMosh: 250,
      daysPresent: 99,
      latestShot: "25:99",
      persona: "hacker",
      email: "a@b.c",
    });
    expect(p).toEqual({
      v: 1,
      sets: [{ slotId: "d3-main-0100", minutes: 0 }],
      topMosh: 100,
      daysPresent: 5,
      latestShot: null,
      persona: null,
    });
  });
});

describe("sharedWith", () => {
  it("seturile comune (același slotId) și minutele împreună = suma minimelor", () => {
    const me = payload([["a", 40], ["b", 60], ["c", 30]]);
    const ana = payload([["b", 45], ["c", 50], ["d", 90]]);
    expect(sharedWith(me, ana)).toEqual({ slotIds: ["b", "c"], minutes: 45 + 30 });
  });

  it("nimic în comun → listă goală și 0 minute", () => {
    expect(sharedWith(payload([["a", 40]]), payload([["z", 40]]))).toEqual({ slotIds: [], minutes: 0 });
    expect(sharedWith(payload([]), payload([]))).toEqual({ slotIds: [], minutes: 0 });
  });
});

describe("rankCompanions", () => {
  const me = payload([["a", 60], ["b", 60], ["c", 60], ["d", 60]]);

  it("sortează după minutele împreună, apoi după numărul de seturi", () => {
    const ana = member("Ana", payload([["a", 60], ["b", 60]])); // 120 min, 2 seturi
    const mihai = member("Mihai", payload([["a", 20], ["b", 20], ["c", 20], ["d", 60]])); // 120 min, 4 seturi
    const vlad = member("Vlad", payload([["a", 30]])); // 30 min
    const ranked = rankCompanions(me, [vlad, ana, mihai]);
    expect(ranked.map((r) => r.member.nickname)).toEqual(["Mihai", "Ana", "Vlad"]);
    expect(ranked[0]).toMatchObject({ minutes: 120, slotIds: ["a", "b", "c", "d"] });
  });

  it("lasă pe dinafară propriul rând și membrii fără Wrapped", () => {
    const ranked = rankCompanions(me, [member("Tu", me, true), member("Ioana", null), member("Ana", payload([["a", 10]]))]);
    expect(ranked.map((r) => r.member.nickname)).toEqual(["Ana"]);
  });

  it("fără Wrapped-ul meu sau fără alții → listă goală", () => {
    expect(rankCompanions(null, [member("Ana", payload([["a", 10]]))])).toEqual([]);
    expect(rankCompanions(me, [])).toEqual([]);
  });
});

describe("topCompanion (eroul „Cu cine ai stat cel mai mult”)", () => {
  const me = payload([["a", 60], ["b", 60]]);

  it("primul din clasament, dacă are minute împreună", () => {
    const ranked = rankCompanions(me, [member("Ana", payload([["a", 40]])), member("Vlad", payload([["b", 10]]))]);
    expect(topCompanion(ranked)?.member.nickname).toBe("Ana");
  });

  it("0 minute împreună cu toată lumea → null (nu „0m cu X”)", () => {
    const ranked = rankCompanions(me, [member("Ana", payload([["z", 40]])), member("Vlad", payload([]))]);
    expect(ranked.length).toBe(2); // lista membrilor rămâne clasată
    expect(topCompanion(ranked)).toBeNull();
  });

  it("listă goală → null", () => {
    expect(topCompanion([])).toBeNull();
  });
});

describe("crewHighlights", () => {
  const yeat = SLOTS.find((s) => s.id === "d3-main-0100")!;

  it("setul la care a fost cea mai mare parte din crew, cu artistul din program", () => {
    const h = crewHighlights([
      member("Tu", payload([["d3-main-0100", 60], ["d3-main-2225", 50]]), true),
      member("Ana", payload([["d3-main-0100", 30]])),
      member("Vlad", payload([["d3-main-0100", 20], ["d3-main-2225", 50]])),
    ]);
    expect(h.topSet).toMatchObject({ slotId: "d3-main-0100", artist: yeat.artist, count: 3, of: 3 });
    expect(topSetLine(h.topSet!)).toBe(`Toți 3 ați fost la ${yeat.artist}`);
    expect(h.distinctSets).toBe(2);
  });

  it("nu toți → „2 din 3”; doi din doi → „Amândoi”", () => {
    const h = crewHighlights([
      member("Tu", payload([["d3-main-0100", 60]]), true),
      member("Ana", payload([["d3-main-0100", 30]])),
      member("Vlad", payload([["d4-main-0120", 20]])),
    ]);
    expect(topSetLine(h.topSet!)).toBe(`2 din 3 ați fost la ${yeat.artist}`);
    const two = crewHighlights([member("Tu", payload([["d3-main-0100", 60]]), true), member("Ana", payload([["d3-main-0100", 30]]))]);
    expect(topSetLine(two.topSet!)).toBe(`Amândoi ați fost la ${yeat.artist}`);
  });

  it("niciun set comun → fără „setul crew-ului”", () => {
    const h = crewHighlights([member("Tu", payload([["a", 60]]), true), member("Ana", payload([["b", 30]]))]);
    expect(h.topSet).toBeNull();
    expect(h.distinctSets).toBe(2);
  });

  it("cel mai tare mosher și bufnița (04:30 e mai târziu decât 23:50)", () => {
    const h = crewHighlights([
      member("Tu", payload([], { topMosh: 88, latestShot: "23:50" }), true),
      member("Ana", payload([], { topMosh: 97, latestShot: "04:30" })),
      member("Vlad", payload([], { topMosh: null, latestShot: "02:10" })),
      member("Ioana", null),
    ]);
    expect(h.topMosher).toMatchObject({ member: { nickname: "Ana" }, score: 97 });
    expect(h.nightOwl).toMatchObject({ member: { nickname: "Ana" }, time: "04:30" });
  });

  it("crew gol sau fără Wrapped-uri → totul gol, fără să crape", () => {
    expect(crewHighlights([])).toEqual({ topSet: null, topMosher: null, nightOwl: null, distinctSets: 0, compared: 0 });
    expect(crewHighlights([member("Ioana", null)])).toEqual({ topSet: null, topMosher: null, nightOwl: null, distinctSets: 0, compared: 0 });
  });

  it("slotId necunoscut în program → artist null și text fără nume", () => {
    const h = crewHighlights([member("Tu", payload([["x-1", 10]]), true), member("Ana", payload([["x-1", 10]]))]);
    expect(h.topSet?.artist).toBeNull();
    expect(topSetLine(h.topSet!)).toBe("Amândoi ați fost la același set");
  });
});

describe("texte și coduri", () => {
  it("durate", () => {
    expect(fmtDuration(0)).toBe("0m");
    expect(fmtDuration(45)).toBe("45m");
    expect(fmtDuration(60)).toBe("1h");
    expect(fmtDuration(260)).toBe("4h 20m");
  });

  it("plurale românești, cu „de” de la 20", () => {
    expect(setsTogether(1)).toBe("1 set împreună");
    expect(setsTogether(6)).toBe("6 seturi împreună");
    expect(setsTogether(20)).toBe("20 de seturi împreună");
    expect(setsTogether(101)).toBe("101 seturi împreună");
    expect(membersLabel(1)).toBe("1 membru");
    expect(membersLabel(5)).toBe("5 membri");
    expect(membersLabel(30)).toBe("30 de membri");
  });

  it("codul: majuscule, fără spații și liniuțe; alfabetul fără 0/O/1/I", () => {
    expect(normalizeCrewCode(" ab-c 2d9 ")).toBe("ABC2D9");
    expect(isCrewCode("ABC2D9")).toBe(true);
    expect(isCrewCode("ABC0D9")).toBe(false);
    expect(isCrewCode("ABCID9")).toBe(false);
    expect(isCrewCode("ABC2D")).toBe(false);
    expect(isCrewCode(DEMO_CREW_CODE)).toBe(true);
  });
});

describe("crew-ul demo (data/crew-demo.json)", () => {
  const known = new Set(SLOTS.map((s) => s.id));
  const members = demoCrew.members.map((m) => member(m.nickname, parseCrewPayload(m.payload)));

  it("are codul demo, 4 membri și doar seturi care există în program", () => {
    expect(demoCrew.code).toBe(DEMO_CREW_CODE);
    expect(members).toHaveLength(4);
    for (const m of members) {
      expect(m.payload).not.toBeNull();
      for (const s of m.payload!.sets) expect(known.has(s.slotId)).toBe(true);
    }
  });

  it("comparat cu Wrapped-ul demo: un nr. 1 clar și setul comun al tuturor", () => {
    const me = crewPayloadFromStats(DEMO.stats, "mosh_pit_menace");
    const ranked = rankCompanions(me, members);
    expect(ranked).toHaveLength(4);
    expect(ranked[0].minutes).toBeGreaterThan(ranked[1].minutes);
    expect(ranked.every((r) => r.slotIds.length > 0)).toBe(true);
    const h = crewHighlights([member("Tu", me, true), ...members]);
    expect(h.topSet).toMatchObject({ count: 5, of: 5 });
  });
});

describe("myCrews (citit de /mosh din localStorage bpw.crews)", () => {
  const withStorage = (raw: string | null | (() => never)) => {
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => {
        if (typeof raw === "function") return raw();
        return k === CREWS_KEY ? raw : null;
      },
      setItem: () => undefined,
    });
  };
  afterEach(() => vi.unstubAllGlobals());

  it("pe server (fără localStorage) → listă goală", () => {
    expect(myCrews()).toEqual([]);
  });

  it("gol, JSON stricat, nu e listă sau getItem aruncă → listă goală", () => {
    for (const raw of [null, "", "{nu", "{}", "42"]) {
      withStorage(raw);
      expect(myCrews()).toEqual([]);
    }
    withStorage(() => {
      throw new Error("SecurityError");
    });
    expect(myCrews()).toEqual([]);
  });

  it("curăță: cod valid și unic, fără crew-ul demo, nume curățat, fără nume → codul", () => {
    withStorage(
      JSON.stringify([
        { code: "abc234", name: "  Gașca   de la gard " },
        { code: "ABC234", name: "dublură" },
        { code: "OOPS00", name: "cod invalid" },
        { code: "DEMO42", name: "demo" },
        { code: "XYZ789", name: "fuckboys" },
        { code: "QRS456" },
        null,
        "ABC999",
      ]),
    );
    expect(myCrews()).toEqual([
      { code: "ABC234", name: "Gașca de la gard" },
      { code: "XYZ789", name: "XYZ789" },
      { code: "QRS456", name: "QRS456" },
    ]);
  });
});

describe("expiryLabel (crew-urile se șterg după 7 zile)", () => {
  const now = new Date("2026-07-13T10:00:00Z");
  it("zile rămase, rotunjite în sus", () => {
    expect(expiryLabel("2026-07-20T10:00:00Z", now)).toBe("Dispare în 7 zile");
    expect(expiryLabel("2026-07-14T11:00:00Z", now)).toBe("Dispare în 2 zile");
    expect(expiryLabel("2026-07-14T09:00:00Z", now)).toBe("Dispare în mai puțin de o zi");
    expect(expiryLabel("2026-07-13T09:00:00Z", now)).toBe("Dispare în mai puțin de o zi");
  });
  it("fără dată sau dată stricată → null", () => {
    expect(expiryLabel(null, now)).toBeNull();
    expect(expiryLabel("x", now)).toBeNull();
  });
});
