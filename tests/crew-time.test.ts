// Cardul „Crew: cu cine ai stat cel mai mult” (crewtop): logica pură din lib/crewTime.ts, pe ping-uri fictive.
import { describe, expect, it } from "vitest";
import { haversineM, loadCrewPings, minutesTogether, topCompanions, type LocationPing } from "@/lib/crewTime";

const T0 = Date.parse("2026-07-10T19:00:00+03:00");
const at = (min: number) => new Date(T0 + min * 60_000).toISOString();
const ping = (memberId: string, min: number, extra: Partial<LocationPing> = {}): LocationPing => ({ memberId, at: at(min), ...extra });
// ~0,0001° latitudine ≈ 11 m
const LAT = 43.9;
const LON = 28.65;

describe("haversineM", () => {
  it("măsoară distanța în metri", () => {
    expect(haversineM(LAT, LON, LAT, LON)).toBe(0);
    const d = haversineM(LAT, LON, LAT + 0.001, LON); // ~111 m
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(117);
  });
});

describe("minutesTogether", () => {
  it("aceeași zonă în aceeași fereastră de 5 minute = 5 minute", () => {
    expect(minutesTogether([ping("a", 1, { zone: "main" })], [ping("b", 3, { zone: "main" })])).toBe(5);
  });
  it("zone diferite, fără coordonate = 0", () => {
    expect(minutesTogether([ping("a", 1, { zone: "main" })], [ping("b", 2, { zone: "beach" })])).toBe(0);
  });
  it("ferestre diferite nu se adună, chiar în aceeași zonă", () => {
    expect(minutesTogether([ping("a", 1, { zone: "main" })], [ping("b", 7, { zone: "main" })])).toBe(0);
  });
  it("la ≤ 40 m = împreună; la 100 m, nu", () => {
    const a = [ping("a", 0, { lat: LAT, lon: LON })];
    expect(minutesTogether(a, [ping("b", 1, { lat: LAT + 0.0003, lon: LON })])).toBe(5); // ~33 m
    expect(minutesTogether(a, [ping("b", 1, { lat: LAT + 0.0009, lon: LON })])).toBe(0); // ~100 m
  });
  it("precizia GPS lărgește pragul, plafonat la +60 m", () => {
    const a = [ping("a", 0, { lat: LAT, lon: LON, accuracyM: 30 })];
    // ~67 m: 40 + 30 + 20 = 90 → împreună
    expect(minutesTogether(a, [ping("b", 1, { lat: LAT + 0.0006, lon: LON, accuracyM: 20 })])).toBe(5);
    // ~111 m: 40 + min(500, 60) = 100 → nu
    expect(minutesTogether(a, [ping("b", 1, { lat: LAT + 0.001, lon: LON, accuracyM: 470 })])).toBe(0);
  });
  it("numără fiecare fereastră o singură dată", () => {
    const a = [0, 1, 2, 5, 6, 10].map((m) => ping("a", m, { zone: "z" }));
    const b = [0, 4, 6, 9, 20].map((m) => ping("b", m, { zone: "z" }));
    expect(minutesTogether(a, b)).toBe(10 + 0); // ferestrele [0,5) și [5,10); 10 vs 9 sunt în ferestre diferite
  });
  it("ignoră datele stricate", () => {
    expect(minutesTogether([{ memberId: "a", at: "nu e dată", zone: "z" }], [ping("b", 0, { zone: "z" })])).toBe(0);
    expect(minutesTogether([], [])).toBe(0);
  });
});

describe("topCompanions", () => {
  const me = "me";
  const series = (id: string, n: number) => Array.from({ length: n }, (_, k) => ping(id, k * 5, { zone: "main" }));
  const pings = {
    me: series("me", 20),
    ana: series("ana", 12),
    bogdan: series("bogdan", 3),
    cristi: series("cristi", 18),
    dana: series("dana", 7),
    eli: series("eli", 1),
    flo: series("flo", 9),
    ghost: [ping("ghost", 2, { zone: "beach" })],
  };
  const names = { ana: "Ana", bogdan: "Bogdan", cristi: "Cristi", dana: "Dana", eli: "Eli", flo: "Flo", ghost: "Ghost" };

  it("descrescător, cel mult 5, fără cei cu 0 minute și fără mine", () => {
    const top = topCompanions(me, pings, names);
    expect(top.map((t) => t.name)).toEqual(["Cristi", "Ana", "Flo", "Dana", "Bogdan"]);
    expect(top[0]).toEqual({ memberId: "cristi", name: "Cristi", minutes: 90 });
    expect(top.some((t) => t.memberId === "me" || t.memberId === "ghost")).toBe(false);
  });
  it("sub 5 prieteni îi arată pe câți sunt", () => {
    const top = topCompanions(me, { me: pings.me, ana: pings.ana, ghost: pings.ghost }, names);
    expect(top).toHaveLength(1);
  });
  it("fără ping-urile mele = listă goală; nume lipsă = „Prieten”", () => {
    expect(topCompanions("x", pings, names)).toEqual([]);
    expect(topCompanions(me, { me: pings.me, z: series("z", 2) }, {})[0].name).toBe("Prieten");
  });
});

describe("loadCrewPings", () => {
  it("fără backend GPS încă: null (cardul arată invitația)", async () => {
    expect(await loadCrewPings("ABC123")).toBeNull();
  });
});
