// Bătălia de crew pe /stage: energia unui crew = media celor mai buni min(3, n) scoruri live
// (cu 1–2 oameni în pit, numărul mare de pe proiector seamănă cu ce arată telefoanele, e2e M6).
import { describe, expect, it } from "vitest";
import { cleanCrewTag, crewStandings, headToHead } from "@/lib/crewBattle";

const NOW = 100_000;
const s = (deviceId: string, score: number, code?: string, ageMs = 0) => ({
  deviceId,
  score,
  receivedAt: NOW - ageMs,
  crew: code ? { code, name: `Crew ${code}` } : null,
});

describe("cleanCrewTag", () => {
  it("cod valid → majuscule, nume curățat", () => {
    expect(cleanCrewTag({ code: "ab3k7q", name: "  Gașca   de la masa 4 " })).toEqual({ code: "AB3K7Q", name: "Gașca de la masa 4" });
  });
  it("lipsă / cod prea scurt / tip greșit → null", () => {
    expect(cleanCrewTag(null)).toBeNull();
    expect(cleanCrewTag({ code: "AB", name: "x" })).toBeNull();
    expect(cleanCrewTag("AB3K7Q")).toBeNull();
    expect(cleanCrewTag({ code: 42, name: "x" })).toBeNull();
  });
  it("nume interzis sau gol → „Crew fără nume” (codul nu apare niciodată pe proiector, review)", () => {
    expect(cleanCrewTag({ code: "AB3K7Q", name: "pula" })?.name).toBe("Crew fără nume · ab3");
    expect(cleanCrewTag({ code: "AB3K7Q", name: "" })?.name).toBe("Crew fără nume · ab3");
    expect(cleanCrewTag({ code: "FUCKFUCK" })?.name).toBe("Crew fără nume · fuc");
  });
  it("două crew-uri fără nume nu arată la fel pe /battle: sufix din id-ul de grup (deja hash, public)", () => {
    const a = cleanCrewTag({ code: "A3F09B1C", name: "" });
    const b = cleanCrewTag({ code: "7D20E4AA", name: "" });
    expect(a?.name).toBe("Crew fără nume · a3f");
    expect(b?.name).toBe("Crew fără nume · 7d2");
    expect(a?.name).not.toBe(b?.name);
  });
  it("cod lung → tăiat la 8, fără simboluri", () => {
    expect(cleanCrewTag({ code: "ab-3k_7q-xyz99", name: "x" })?.code).toBe("AB3K7QXY");
  });
});

describe("crewStandings", () => {
  it("energia = media celor mai buni 3 (cu 3+ oameni live)", () => {
    const r = crewStandings([s("a", 90, "SOLO11"), s("b", 80, "TRIO22"), s("c", 70, "TRIO22"), s("d", 60, "TRIO22")], NOW);
    expect(r.find((x) => x.code === "TRIO22")).toMatchObject({ energy: 70, live: 3 });
  });

  it("sub 3 oameni live: media celor prezenți, min(3, n), nu împărțit la 3 (e2e M6: un jurat la 69 → 69, nu 23)", () => {
    const r = crewStandings([s("a", 69, "ALFA11"), s("b", 39, "BETA22"), s("c", 80, "DUO333"), s("d", 61, "DUO333")], NOW);
    expect(r.map((x) => [x.code, x.energy, x.live])).toEqual([
      ["DUO333", 71, 2],
      ["ALFA11", 69, 1],
      ["BETA22", 39, 1],
    ]);
  });

  it("doar cei mai buni 3 intră în energie; `top` = cel mai mare scor", () => {
    const r = crewStandings([s("a", 100, "BIG333"), s("b", 50, "BIG333"), s("c", 30, "BIG333"), s("d", 0, "BIG333")], NOW);
    expect(r[0]).toMatchObject({ energy: 60, live: 4, top: 100 });
  });

  it("ignoră telefoanele fără crew și pe cele ne-live", () => {
    const r = crewStandings([s("a", 90), s("b", 99, "OLD444", 4000), s("c", 40, "NEW555")], NOW);
    expect(r.map((x) => x.code)).toEqual(["NEW555"]);
  });

  it("egalitate → mai mulți oameni live, apoi codul", () => {
    const r = crewStandings([s("a", 60, "BBBBBB"), s("b", 60, "AAAAAA"), s("c", 60, "AAAAAA"), s("d", 60, "CCCCCC")], NOW);
    expect(r.map((x) => x.code)).toEqual(["AAAAAA", "BBBBBB", "CCCCCC"]);
  });

  it("numele vine din ultimul mesaj al crew-ului", () => {
    const r = crewStandings([{ ...s("a", 50, "AB3K7Q"), crew: { code: "AB3K7Q", name: "Masa 4" } }], NOW);
    expect(r[0].name).toBe("Masa 4");
  });

  it("gol → []", () => {
    expect(crewStandings([], NOW)).toEqual([]);
  });
});

describe("headToHead", () => {
  it("primii doi + cât din bară ține fiecare", () => {
    const st = crewStandings([s("a", 90, "AAAAAA"), s("b", 90, "AAAAAA"), s("c", 90, "AAAAAA"), s("d", 30, "BBBBBB")], NOW);
    const h = headToHead(st);
    expect(h?.a.code).toBe("AAAAAA");
    expect(h?.b?.code).toBe("BBBBBB");
    expect(h?.shareA).toBeCloseTo(90 / 120);
  });
  it("un singur crew → b = null, bara toată la el", () => {
    const h = headToHead(crewStandings([s("a", 40, "AAAAAA")], NOW));
    expect(h?.b).toBeNull();
    expect(h?.shareA).toBe(1);
  });
  it("amândoi la 0 → 50/50", () => {
    const h = headToHead(crewStandings([s("a", 0, "AAAAAA"), s("b", 0, "BBBBBB")], NOW));
    expect(h?.shareA).toBe(0.5);
  });
  it("niciun crew → null", () => {
    expect(headToHead([])).toBeNull();
  });
});
