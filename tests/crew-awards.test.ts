// F14 „Premiile găștii”: logica pură. Date fictive (data/crew-demo.json + Wrapped-ul demo), fără nume de artiști în test.
import { afterEach, describe, expect, it, vi } from "vitest";
import demoCrew from "@/data/crew-demo.json";
import { type CrewMember, crewHighlights, sharedWith } from "@/lib/crew";
import {
  type Award,
  type AwardStats,
  allowedNumbers,
  applyNames,
  AWARDS_CACHE_KEY,
  awardsKey,
  deterministicAwards,
  MAX_AWARDS,
  MAX_PER_MEMBER,
  mergeAwards,
  nominees,
  numberTokens,
  readAwardsCache,
  REASON_MAX,
  TITLE_MAX,
  toAwardStats,
  validateAwards,
  withDemoNominee,
  writeAwardsCache,
} from "@/lib/crewAwards";
import { DEMO_NOMINEE, demoCrewData } from "@/lib/crewDemo";
import { slotById } from "@/lib/timetable";

const S: AwardStats = {
  crewSize: 3,
  distinctSets: 8,
  crewSet: { count: 3, of: 3 },
  members: [
    { id: "M1", sets: 6, minutes: 200, days: 3, latestShot: "05:12", topMosh: 88, persona: "night_shift", lateSets: 3, crewSet: 45, companion: { id: "M2", minutes: 150, sets: 3 } },
    { id: "M2", sets: 4, minutes: 150, days: 2, latestShot: "01:30", topMosh: null, persona: null, lateSets: 1, crewSet: 40, companion: { id: "M1", minutes: 150, sets: 3 } },
    { id: "M3", sets: 3, minutes: 130, days: 3, latestShot: null, topMosh: 61, persona: "headliner_hunter", lateSets: 0, crewSet: 30, companion: { id: "M1", minutes: 70, sets: 2 } },
  ],
};

const aw = (member: string, statKey: string, title = "Un premiu frumos", reason = "Pentru că a meritat."): unknown => ({ title, member, statKey, reason });
const keys = (a: Award[]) => a.map((x) => `${x.statKey}:${x.member}`);

const demoNicks = demoCrew.members.map((m) => m.nickname);
const demoMembers = () => withDemoNominee("DEMO42", demoCrewData().members);
const demo = () => toAwardStats(demoMembers())!;
const idOf = (byId: Map<string, CrewMember>, nick: string) => [...byId].find(([, m]) => m.nickname === nick)![0];

describe("toAwardStats", () => {
  it("DEMO42: 5 membri cu Wrapped, M1..M5, fără nominalizat", () => {
    const { stats, byId } = demo();
    expect(stats.members.map((m) => m.id)).toEqual(["M1", "M2", "M3", "M4", "M5"]);
    expect(stats.crewSize).toBe(5);
    expect(stats.crewSet).toEqual({ count: 5, of: 5 });
    expect([...byId.values()].map((m) => m.nickname)).not.toContain(DEMO_NOMINEE);
  });

  it("Art. 9.5: nicio poreclă, niciun slotId, niciun artist, niciun nume de crew în ce pleacă", () => {
    const members = demoMembers();
    const { stats } = toAwardStats(members)!;
    const s = JSON.stringify(stats);
    for (const n of [...demoNicks, "Tu", DEMO_NOMINEE, "nickname", "isMe", "slotId", demoCrew.name]) expect(s).not.toContain(n);
    expect(s).not.toMatch(/d\d-/);
    const h = crewHighlights(members);
    expect(s).not.toContain(slotById(h.topSet!.slotId)!.artist);
  });

  it("valorile, căutate după poreclă", () => {
    const { stats, byId } = demo();
    const m = (nick: string) => stats.members.find((x) => x.id === idOf(byId, nick))!;
    expect(m("Ioana").latestShot).toBe("05:20");
    expect(m("Ioana").topMosh).toBeNull();
    expect(m("Ioana").lateSets).toBe(4);
    expect(m("Ioana").crewSet).toBe(50);
    expect(m("Vlad").topMosh).toBe(97);
    const tu = byId.get(idOf(byId, "Tu"))!;
    const ana = byId.get(idOf(byId, "Ana"))!;
    expect(m("Tu").companion!.id).toBe(idOf(byId, "Ana"));
    expect(m("Tu").companion!.minutes).toBe(sharedWith(tu.payload!, ana.payload!).minutes);
    expect(m("Tu").companion!.minutes).toBe(467);
    expect(m("Tu").companion!.sets).toBe(9);
  });

  it("determinist: ordinea membrilor nu contează", () => {
    const a = toAwardStats(demoMembers())!;
    const b = toAwardStats([...demoMembers()].reverse())!;
    expect(b.stats).toEqual(a.stats);
    expect([...b.byId].map(([id, m]) => [id, m.nickname])).toEqual([...a.byId].map(([id, m]) => [id, m.nickname]));
  });

  it("null sub 2 membri cu Wrapped; nu aruncă pe date ciudate", () => {
    const one = demoCrewData().members.slice(0, 1);
    expect(toAwardStats(one)).toBeNull();
    expect(toAwardStats([])).toBeNull();
    expect(toAwardStats(null as unknown as CrewMember[])).toBeNull();
  });
});

describe("numberTokens", () => {
  it("ore normalizate, M-id-uri ignorate", () => {
    expect(numberTokens("Pleca la 05:12, după 3h 20m, cu M2")).toEqual(["t:5:12", "3", "20"]);
    expect(numberTokens("5.12")).toEqual(["t:5:12"]);
  });
  it("allowedNumbers conține ora și minutele derivate", () => {
    const a = allowedNumbers(S);
    for (const t of ["t:5:12", "t:1:30", "3", "20", "200", "88", "1"]) expect(a.has(t)).toBe(true);
    expect(a.has("12")).toBe(false);
  });
});

describe("validateAwards", () => {
  it("un premiu bun rămâne, cu source ai și titlul curățat", () => {
    const r = validateAwards({ awards: [aw("M1", "latestShot", "   Închide    festivalul  ")] }, S);
    expect(r.awards).toHaveLength(1);
    expect(r.awards[0]).toMatchObject({ title: "Închide festivalul", member: "M1", statKey: "latestShot", source: "ai" });
    expect(r.dropped).toBe(0);
  });

  it("membru sau statKey necunoscut → aruncat", () => {
    expect(validateAwards({ awards: [aw("M9", "sets")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("Ana", "sets")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "foo")] }, S).awards).toHaveLength(0);
  });

  it("valoare și lider", () => {
    expect(validateAwards({ awards: [aw("M2", "topMosh")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M2", "sets")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "sets")] }, S).awards).toHaveLength(1);
    expect(validateAwards({ awards: [aw("M2", "latestShot")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M3", "days")] }, S).awards).toHaveLength(1);
  });

  it("cifre inventate → aruncat; cifre din date → păstrat", () => {
    expect(validateAwards({ awards: [aw("M1", "latestShot", "Închide", "Pleca la 04:00")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "minutes", "Locuiește", "a stat 12 ore")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "minutes", "Locuiește", "5h la concerte")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "latestShot", "Închide", "La 5:12, după 3h 20m")] }, S).awards).toHaveLength(1);
  });

  it("pomeniri: doar id-uri trimise", () => {
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "A dansat cu M7")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "A dansat cu M2")] }, S).awards).toHaveLength(1);
  });

  it("pomeniri: doar câștigătorul și perechea lui (fără relații inventate)", () => {
    // M3 n-are nicio legătură cu M2 în date: textul ar pune o relație falsă lângă porecle adevărate
    expect(validateAwards({ awards: [aw("M3", "days", "Bifat", "Mereu lângă M2")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M3", "days", "Bifat", "Mereu lângă M1")] }, S).awards).toHaveLength(1);
    expect(validateAwards({ awards: [aw("M3", "days", "Bifat", "M3 n-a lipsit")] }, S).awards).toHaveLength(1);
  });

  it("companion: doar perechea care a stat cel mai mult, o singură dată", () => {
    expect(validateAwards({ awards: [aw("M3", "companion")] }, S).awards).toHaveLength(0);
    const r = validateAwards({ awards: [aw("M1", "companion"), aw("M2", "companion")] }, S);
    expect(keys(r.awards)).toEqual(["companion:M1"]);
    expect(r.dropped).toBe(1);
  });

  it("cuvinte interzise și linkuri → aruncat", () => {
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "A băut o bere")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "A doua zi, mahmur")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "Vezi http://x")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "Fără țigări")] }, S).awards).toHaveLength(0);
    expect(validateAwards({ awards: [aw("M1", "sets", "Bifat", "Scrie-i @cineva")] }, S).awards).toHaveLength(0);
  });

  it("lungimi tăiate cu „…”", () => {
    const r = validateAwards({ awards: [aw("M1", "sets", "A".repeat(60), "b".repeat(120))] }, S).awards[0];
    expect(r.title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(r.title.endsWith("…")).toBe(true);
    expect(r.reason.length).toBeLessThanOrEqual(REASON_MAX);
  });

  it("limite: dubluri, max pe membru, max total; dropped numără tot", () => {
    const r = validateAwards({ awards: [aw("M1", "sets"), aw("M1", "sets"), aw("M1", "topMosh"), aw("M1", "latestShot")] }, S);
    expect(keys(r.awards)).toEqual(["sets:M1", "topMosh:M1"]);
    expect(r.dropped).toBe(2);

    // 4 membri identici: toți sunt lideri peste tot
    const same = { ...S.members[0], companion: null };
    const T: AwardStats = { crewSize: 4, distinctSets: 8, crewSet: null, members: ["M1", "M2", "M3", "M4"].map((id) => ({ ...same, id })) };
    const seven = ["M1", "M1", "M2", "M2", "M3", "M3", "M4"].map((m, i) => aw(m, i % 2 ? "sets" : "days"));
    const t = validateAwards({ awards: seven }, T);
    expect(t.awards).toHaveLength(MAX_AWARDS);
    expect(t.dropped).toBe(1);
  });

  it("forme greșite → nimic", () => {
    for (const raw of [null, {}, { awards: "x" }, "x", 3]) expect(validateAwards(raw, S)).toEqual({ awards: [], dropped: 0 });
    expect(validateAwards({ awards: [null, 3, { title: 1 }] }, S)).toEqual({ awards: [], dropped: 3 });
  });
});

describe("deterministicAwards", () => {
  it("pe S: exact lista așteptată", () => {
    const r = deterministicAwards(S);
    expect(keys(r)).toEqual(["latestShot:M1", "topMosh:M1", "companion:M2", "days:M3"]);
    expect(r.every((a) => a.source === "rule")).toBe(true);
  });

  it("pe DEMO42: Ioana închide festivalul, Vlad are mosh-ul; trec de propriul validator; fără cifre", () => {
    const { stats, byId } = demo();
    const r = deterministicAwards(stats);
    expect(keys(r)).toContain(`latestShot:${idOf(byId, "Ioana")}`);
    expect(keys(r)).toContain(`topMosh:${idOf(byId, "Vlad")}`);
    expect(r.length).toBeGreaterThanOrEqual(4);
    expect(r.length).toBeLessThanOrEqual(6);
    expect(validateAwards({ awards: r }, stats).awards).toHaveLength(r.length);
    for (const a of r) expect(`${a.title} ${a.reason}`).not.toMatch(/\d/);
  });
});

describe("mergeAwards", () => {
  const ai = (raw: unknown[]) => validateAwards({ awards: raw }, S).awards;

  it("AI fără latestShot → regula fixată intră, AI-ul rămâne în față", () => {
    const { stats, byId } = demo();
    // 5 premii valide de la AI, fără latestShot: regulile DEMO42 (6) fără cea fixată
    const raw = deterministicAwards(stats).filter((a) => a.statKey !== "latestShot");
    const aiAwards = validateAwards({ awards: raw }, stats).awards;
    expect(aiAwards).toHaveLength(5);
    expect(keys(aiAwards)).not.toContain(`latestShot:${idOf(byId, "Ioana")}`);
    const r = mergeAwards(aiAwards, deterministicAwards(stats));
    expect(keys(r)).toContain(`latestShot:${idOf(byId, "Ioana")}`);
    expect(r.length).toBeLessThanOrEqual(MAX_AWARDS);
    expect(r[0]).toEqual(aiAwards[0]);
  });

  it("ai [] → regulile", () => {
    const rules = deterministicAwards(S);
    expect(mergeAwards([], rules)).toEqual(rules);
  });

  it("2 premii AI → minim 4, fără dubluri", () => {
    const r = mergeAwards(ai([aw("M1", "sets"), aw("M3", "days")]), deterministicAwards(S));
    expect(r.length).toBeGreaterThanOrEqual(4);
    expect(new Set(keys(r)).size).toBe(r.length);
  });

  it("regula fixată respectă MAX_PER_MEMBER: pleacă ultimul premiu AI nefixat al membrului", () => {
    const r = mergeAwards(ai([aw("M1", "sets"), aw("M1", "minutes")]), deterministicAwards(S));
    const m1 = r.filter((a) => a.member === "M1");
    expect(m1.length).toBeLessThanOrEqual(MAX_PER_MEMBER);
    expect(keys(r)).toContain("latestShot:M1");
    expect(keys(r)).toContain("topMosh:M1");
    expect(keys(r)).not.toContain("minutes:M1");
  });
});

describe("applyNames, nominees, awardsKey, cache", () => {
  const nickMember = (nickname: string, isMe = false): CrewMember => ({ nickname, payload: null, updatedAt: null, isMe });
  const byId = new Map<string, CrewMember>([
    ["M1", nickMember("Luca", true)],
    ["M2", nickMember("Sara")],
    ["M3", nickMember("Dan")],
  ]);

  it("companion, pomeniri, (tu)", () => {
    const awards: Award[] = [{ title: "Duo", member: "M2", statKey: "companion", reason: "Mereu cu M1", source: "ai" }];
    const [v] = applyNames(awards, S, byId);
    expect(v.who).toBe("Sara și Luca");
    expect(v.reason).toBe("Mereu cu Luca");
    const screen = (m: CrewMember) => (m.isMe && m.nickname !== "Tu" ? `${m.nickname} (tu)` : m.nickname);
    expect(applyNames(awards, S, byId, screen)[0].who).toBe("Sara și Luca (tu)");
    const tu = new Map(byId);
    tu.set("M1", nickMember("Tu", true));
    expect(applyNames(awards, S, tu, screen)[0].who).toBe("Sara și Tu");
    expect(applyNames(awards, S, byId)[0].isMe).toBe(true);
  });

  it("formatele valorilor", () => {
    const v = (member: string, statKey: Award["statKey"]) => applyNames([{ title: "x", member, statKey, reason: "y", source: "rule" }], S, byId)[0];
    expect([v("M1", "latestShot").value, v("M1", "latestShot").valueLabel]).toEqual(["05:12", "ultima poză"]);
    expect([v("M2", "companion").value, v("M2", "companion").valueLabel]).toEqual(["2h 30m", "împreună"]);
    expect([v("M1", "topMosh").value, v("M1", "topMosh").valueLabel]).toEqual(["88", "din 100"]);
    expect(v("M3", "days").valueLabel).toBe("zile");
    const one: AwardStats = { ...S, members: S.members.map((m) => (m.id === "M2" ? { ...m, days: 1 } : m)) };
    expect(applyNames([{ title: "x", member: "M2", statKey: "days", reason: "y", source: "rule" }], one, byId)[0].valueLabel).toBe("zi");
  });

  it("un premiu pentru un membru necunoscut dispare (cache vechi)", () => {
    expect(applyNames([{ title: "x", member: "M9", statKey: "sets", reason: "y", source: "rule" }], S, byId)).toEqual([]);
  });

  it("nominees: doar ceilalți, fără Wrapped", () => {
    expect(nominees(demoMembers())).toEqual([DEMO_NOMINEE]);
    const meNoPayload = [...demoMembers(), nickMember("Eu", true)];
    expect(nominees(meNoPayload)).toEqual([DEMO_NOMINEE]);
  });

  it("withDemoNominee: doar pe DEMO42, o singură dată", () => {
    expect(withDemoNominee("ABCDEF", demoCrewData().members)).toHaveLength(demoCrewData().members.length);
    expect(withDemoNominee("DEMO42", demoMembers()).filter((m) => m.nickname === DEMO_NOMINEE)).toHaveLength(1);
  });

  it("awardsKey stabil, se schimbă cu datele", () => {
    expect(awardsKey(S)).toBe(awardsKey(structuredClone(S)));
    const S2 = structuredClone(S);
    S2.members[0].topMosh = 89;
    expect(awardsKey(S2)).not.toBe(awardsKey(S));
  });

  describe("cache", () => {
    afterEach(() => vi.unstubAllGlobals());
    const fakeStorage = () => {
      const m = new Map<string, string>();
      return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
    };

    it("scrie, citește, cheie greșită → null; fără localStorage → null, fără excepție", () => {
      expect(readAwardsCache("DEMO42", "k")).toBeNull();
      expect(() => writeAwardsCache("DEMO42", "k", [])).not.toThrow();
      const ls = fakeStorage();
      vi.stubGlobal("localStorage", ls);
      const rules = deterministicAwards(S);
      writeAwardsCache("DEMO42", awardsKey(S), rules);
      expect(readAwardsCache("DEMO42", awardsKey(S))).toEqual(rules);
      expect(readAwardsCache("DEMO42", "altă-cheie")).toBeNull();
      expect(ls.m.get(AWARDS_CACHE_KEY)).not.toContain("Luca");
      ls.setItem(AWARDS_CACHE_KEY, "{stricat");
      expect(readAwardsCache("DEMO42", awardsKey(S))).toBeNull();
    });

    it("maxim 10 crew-uri", () => {
      const ls = fakeStorage();
      vi.stubGlobal("localStorage", ls);
      for (let i = 0; i < 12; i++) writeAwardsCache(`CODE${i}`, "k", []);
      expect(Object.keys(JSON.parse(ls.m.get(AWARDS_CACHE_KEY)!))).toHaveLength(10);
      expect(readAwardsCache("CODE11", "k")).toEqual([]);
      expect(readAwardsCache("CODE0", "k")).toBeNull();
    });
  });
});
