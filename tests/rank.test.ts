// Juriu (13 dec): pe ecran primul artist era unul, în PNG altul. Un singur clasament pentru tot Wrapped-ul:
// seturile cu poze primele, apoi cele din lineup (0 poze); în fiecare grup: minute (același artist în mai multe zile
// se adună), la egalitate mai multe poze, apoi numele (colațiune ro).
import { describe, expect, it } from "vitest";
import { rankArtists, topArtistOf } from "@/lib/rank";

const set = (artist: string, minutes: number, photos: number, k = 0) => ({
  artist,
  minutes,
  mediaIds: Array.from({ length: photos }, (_, j) => `${artist}-${k}-${j}`),
});

describe("rankArtists", () => {
  it("după minute, nu după poze", () => {
    const r = rankArtists([set("Yeat", 50, 20), set("Nemzzz", 67, 5)]);
    expect(r.map((a) => a.artist)).toEqual(["Nemzzz", "Yeat"]);
    expect(topArtistOf([set("Yeat", 50, 20), set("Nemzzz", 67, 5)])).toBe("Nemzzz");
  });

  it("același artist în mai multe zile se adună (minute și poze)", () => {
    const r = rankArtists([set("Alfa", 30, 1, 1), set("Beta", 50, 2), set("Alfa", 30, 3, 2)]);
    expect(r).toEqual([
      { artist: "Alfa", minutes: 60, photos: 4 },
      { artist: "Beta", minutes: 50, photos: 2 },
    ]);
  });

  it("egalitate la minute → mai multe poze, apoi numele (ro)", () => {
    expect(rankArtists([set("Zulu", 40, 2), set("Delta", 40, 5)]).map((a) => a.artist)).toEqual(["Delta", "Zulu"]);
    expect(rankArtists([set("Șase", 40, 2), set("Tango", 40, 2), set("Sara", 40, 2)]).map((a) => a.artist)).toEqual(["Sara", "Șase", "Tango"]);
  });

  it("minutele se rotunjesc după adunare (cifra de pe card), iar egalitatea se judecă pe ele", () => {
    const r = rankArtists([set("A", 40.4, 1), set("B", 40.2, 3)]);
    expect(r.map((a) => [a.artist, a.minutes])).toEqual([
      ["B", 40],
      ["A", 40],
    ]);
  });

  it("minute stricate (NaN) contează 0; fără seturi → listă goală, topArtist null", () => {
    expect(rankArtists([set("A", Number.NaN, 1), set("B", 5, 1)]).map((a) => a.artist)).toEqual(["B", "A"]);
    expect(rankArtists([])).toEqual([]);
    expect(topArtistOf([])).toBeNull();
  });

  it("Victor, 13 dec: seturile cu poze primele; cele adăugate din lineup (0 poze) după ele, chiar cu mai multe minute", () => {
    expect(topArtistOf([set("Yeat", 55, 20), set("Puya", 70, 0)])).toBe("Yeat");
    const r = rankArtists([set("Lineup1", 90, 0), set("Poze1", 20, 1), set("Lineup2", 60, 0), set("Poze2", 45, 3)]);
    expect(r.map((a) => a.artist)).toEqual(["Poze2", "Poze1", "Lineup1", "Lineup2"]);
  });

  it("în grupul fără poze: tot după minute, apoi numele (ro)", () => {
    expect(rankArtists([set("Zulu", 30, 0), set("Alfa", 30, 0), set("Beta", 50, 0)]).map((a) => a.artist)).toEqual(["Beta", "Alfa", "Zulu"]);
  });

  it("un artist cu poze într-o zi și din lineup în alta are poze → în grupul cu poze", () => {
    const r = rankArtists([set("Mix", 10, 0, 1), set("Mix", 10, 2, 2), set("Solo", 80, 0)]);
    expect(r.map((a) => a.artist)).toEqual(["Mix", "Solo"]);
  });
});
