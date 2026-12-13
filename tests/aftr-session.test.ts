import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AFTR_MAX_BYTES, AFTR_MAX_VISITS, AFTR_STAGE_IDS, isoToMs, parseAftrSession } from "@/lib/aftrSession";

const fixture = (name: string) => readFileSync(path.join(__dirname, "fixtures/aftr", name), "utf8");
const visit = (stageId: string, a: string, b: string) => ({ stageId, in: a, out: b });
const doc = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    version: 1,
    source: "gps",
    festivalId: "bp2026",
    visits: [visit("main", "2026-07-10T22:40:00+03:00", "2026-07-10T23:00:00+03:00")],
    ...over,
  });
const error = (text: string) => {
  const r = parseAftrSession(text);
  expect(r.ok).toBe(false);
  return r.ok ? "" : r.error;
};

describe("parseAftrSession (contractul v1 din gps-demo/visits-demo.json)", () => {
  it("acceptă exemplul web (+03:00) și exportul real din Swift (Z)", () => {
    for (const name of ["visits-demo.json", "swift-replay.json", "swift-replay-swapped.json"]) {
      const r = parseAftrSession(fixture(name));
      expect(r.ok, name).toBe(true);
      if (!r.ok) continue;
      expect(r.session.version).toBe(1);
      expect(r.session.source).toBe("replay");
      expect(r.session.festivalId).toBe("bp2026");
      expect(r.session.visits).toHaveLength(3);
    }
  });

  it("exemplul și exportul Swift descriu aceleași momente", () => {
    const a = parseAftrSession(fixture("visits-demo.json"));
    const b = parseAftrSession(fixture("swift-replay.json"));
    if (!a.ok || !b.ok) throw new Error("fixture invalid");
    const moments = (v: { stageId: string; in: string; out: string }[]) => v.map((x) => [x.stageId, isoToMs(x.in), isoToMs(x.out)]);
    expect(moments(a.session.visits)).toEqual(moments(b.session.visits));
  });

  it("păstrează vizitele ca GateScan (stageId, in, out), fără alte câmpuri", () => {
    const r = parseAftrSession(fixture("visits-demo.json"));
    if (!r.ok) throw new Error(r.error);
    expect(Object.keys(r.session).sort()).toEqual(["festivalId", "source", "version", "visits"]);
    for (const v of r.session.visits) expect(Object.keys(v).sort()).toEqual(["in", "out", "stageId"]);
  });

  it("zona de test: festivalId „test” cu stageId „test”", () => {
    const r = parseAftrSession(fixture("test-zone.json"));
    expect(r.ok).toBe(true);
    expect(error(doc({ festivalId: "test" }))).toMatch(/scen/i); // „main” nu e permis în zona de test
  });

  it("bp2026 acceptă doar scenele din program", () => {
    expect([...AFTR_STAGE_IDS.bp2026].sort()).toEqual(["essence", "main", "nibiru"]);
    expect(AFTR_STAGE_IDS.test).toEqual(["test"]);
    expect(error(fixture("invalid-stage.json"))).toMatch(/Vizita 1/);
    expect(error(doc({ visits: [visit("MAIN", "2026-07-10T22:40:00+03:00", "2026-07-10T23:00:00+03:00")] }))).toMatch(/scen/i);
  });

  it("respinge versiunea necunoscută", () => {
    expect(error(fixture("invalid-version.json"))).toMatch(/versiun/i);
    expect(error(doc({ version: "1" }))).toMatch(/versiun/i);
  });

  it("respinge câmpurile nepermise, sus și în vizite", () => {
    expect(error(fixture("invalid-extra-field.json"))).toContain("device");
    expect(error(fixture("invalid-visit-field.json"))).toContain("lat");
    expect(error('{"version":1,"source":"gps","festivalId":"bp2026","visits":[],"__proto__":{}}')).toBeTruthy();
  });

  it("respinge câmpurile lipsă și tipurile greșite", () => {
    const base = JSON.parse(doc());
    delete base.visits;
    expect(error(JSON.stringify(base))).toContain("visits");
    expect(error(doc({ source: "manual" }))).toMatch(/surs/i);
    expect(error(doc({ festivalId: "untold" }))).toMatch(/festival/i);
    expect(error(doc({ visits: {} }))).toBeTruthy();
    expect(error(doc({ visits: [] }))).toMatch(/vizit/i);
    expect(error(doc({ visits: [null] }))).toMatch(/Vizita 1/);
    expect(error(doc({ visits: [{ stageId: "main", in: 1, out: 2 }] }))).toMatch(/Vizita 1/);
    expect(error("[]")).toBeTruthy();
    expect(error("null")).toBeTruthy();
    expect(error('"text"')).toBeTruthy();
  });

  it("respinge orele fără fus orar și datele imposibile", () => {
    expect(error(fixture("invalid-naive-time.json"))).toMatch(/fus/i);
    expect(error(doc({ visits: [visit("main", "2026-02-30T22:40:00Z", "2026-02-30T23:00:00Z")] }))).toMatch(/Vizita 1/);
    expect(error(doc({ visits: [visit("main", "2026-07-10 22:40:00+03:00", "2026-07-10T23:00:00+03:00")] }))).toMatch(/Vizita 1/);
    expect(error(doc({ visits: [visit("main", "2026-07-10T24:40:00+03:00", "2026-07-10T23:00:00+03:00")] }))).toMatch(/Vizita 1/);
  });

  it("respinge ieșirea înaintea intrării și intervalele goale", () => {
    expect(error(fixture("invalid-order.json"))).toMatch(/ieșir/i);
    expect(error(doc({ visits: [visit("main", "2026-07-10T22:40:00+03:00", "2026-07-10T19:40:00Z")] }))).toMatch(/ieșir/i);
  });

  it("respinge textul care nu e JSON", () => {
    expect(error(fixture("invalid-not-json.txt"))).toMatch(/JSON/);
    expect(error("")).toBeTruthy();
    expect(parseAftrSession(undefined as unknown as string).ok).toBe(false);
  });

  it("respinge fișierele prea mari și prea multe vizite", () => {
    const many = Array.from({ length: AFTR_MAX_VISITS + 1 }, (_, k) => {
      const a = Date.parse("2026-07-09T12:00:00Z") + k * 120_000;
      return visit("main", new Date(a).toISOString(), new Date(a + 60_000).toISOString());
    });
    const big = doc({ visits: many });
    expect(new TextEncoder().encode(big).length).toBeGreaterThan(AFTR_MAX_BYTES);
    expect(error(big)).toMatch(/mare/i);
    const tooMany = JSON.stringify(JSON.parse(doc({ visits: many })));
    expect(error(tooMany.replace(/\s/g, ""))).toBeTruthy();
    // sub limita de octeți, dar peste limita de vizite
    const compact = Array.from({ length: AFTR_MAX_VISITS + 1 }, () => ({ stageId: "main", in: "2026-07-10T22:40Z", out: "2026-07-10T23:00Z" }));
    const small = JSON.stringify({ version: 1, source: "gps", festivalId: "bp2026", visits: compact });
    if (new TextEncoder().encode(small).length <= AFTR_MAX_BYTES) expect(error(small)).toMatch(/vizite/i);
    expect(error(" ".repeat(AFTR_MAX_BYTES + 1))).toMatch(/mare/i);
  });

  it("acceptă exact limita de vizite", () => {
    const ok = Array.from({ length: 50 }, (_, k) => {
      const a = Date.parse("2026-07-09T12:00:00Z") + k * 120_000;
      return visit("main", new Date(a).toISOString(), new Date(a + 60_000).toISOString());
    });
    expect(parseAftrSession(doc({ visits: ok })).ok).toBe(true);
  });
});

describe("isoToMs (ISO 8601 cu fus orar explicit)", () => {
  it("Z și +03:00 dau același moment", () => {
    expect(isoToMs("2026-07-10T19:40:00Z")).toBe(isoToMs("2026-07-10T22:40:00+03:00"));
    expect(isoToMs("2026-07-10T19:40:00.500Z")).toBe(Date.parse("2026-07-10T19:40:00.500Z"));
    expect(isoToMs("2026-07-10T22:40+03:00")).toBe(Date.parse("2026-07-10T19:40:00Z"));
  });
  it("ora fără fus, datele imposibile și alte formate → null", () => {
    for (const s of ["2026-07-10T22:40:00", "2026-07-10", "2026-13-01T00:00:00Z", "2026-02-29T00:00:00Z", "2026-07-10T22:60:00Z", "2026-07-10T22:40:00+24:00", "yesterday", ""]) {
      expect(isoToMs(s), s).toBeNull();
    }
    expect(isoToMs("2028-02-29T00:00:00Z")).toBe(Date.parse("2028-02-29T00:00:00Z"));
  });
});
