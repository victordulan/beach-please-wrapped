import { describe, expect, it } from "vitest";
import { plural } from "@/lib/crew";
import { capRo, dateAtRo, dateRo, deRo, durLong, durShort, fmtDec, fmtInt, unitRo, weekdayAtRo, weekdayRo } from "@/lib/ro";

describe("deRo: pluralul cu „de”", () => {
  it("cazurile din spec", () => {
    expect(deRo(1, "poză", "poze")).toBe("1 poză");
    expect(deRo(2, "poză", "poze")).toBe("2 poze");
    expect(deRo(19, "poză", "poze")).toBe("19 poze");
    expect(deRo(20, "poză", "poze")).toBe("20 de poze");
    expect(deRo(100, "poză", "poze")).toBe("100 de poze");
    expect(deRo(101, "poză", "poze")).toBe("101 poze");
    expect(deRo(120, "poză", "poze")).toBe("120 de poze");
    expect(deRo(287, "poză", "poze")).toBe("287 de poze");
    expect(deRo(14, "set", "seturi")).toBe("14 seturi");
    expect(deRo(128, "set", "seturi")).toBe("128 de seturi");
    expect(deRo(0, "poză", "poze")).toBe("0 poze");
    expect(deRo(1001, "poză", "poze")).toBe("1.001 poze");
    expect(deRo(155000, "om", "oameni")).toBe("155.000 de oameni");
  });

  it("forma cu un argument dă doar cuvântul (unitatea stă lângă cifra-erou)", () => {
    expect(deRo(287)).toBe("de ");
    expect(deRo(14)).toBe("");
    expect(deRo(0)).toBe("");
    expect(deRo(100)).toBe("de ");
    expect(deRo(155000)).toBe("de ");
  });

  it("aceeași regulă ca plural() din lib/crew, pentru 0..999", () => {
    for (let n = 0; n < 1000; n++) expect(deRo(n, "set", "seturi")).toBe(plural(n, "set", "seturi"));
  });

  it("unitRo: unitatea fără cifră", () => {
    expect(unitRo(1, "poză", "poze")).toBe("poză");
    expect(unitRo(14, "set", "seturi")).toBe("seturi");
    expect(unitRo(692, "minut", "minute")).toBe("de minute");
  });
});

describe("cifre", () => {
  it("fmtInt: punct la mii", () => {
    expect(fmtInt(7)).toBe("7");
    expect(fmtInt(287)).toBe("287");
    expect(fmtInt(1000)).toBe("1.000");
    expect(fmtInt(155000)).toBe("155.000");
    expect(fmtInt(1234567)).toBe("1.234.567");
    expect(fmtInt(691.6)).toBe("692");
  });

  it("fmtDec: virgulă zecimală", () => {
    expect(fmtDec(11.5)).toBe("11,5");
    expect(fmtDec(0)).toBe("0,0");
    expect(fmtDec(4.83, 1)).toBe("4,8");
    expect(fmtDec(1234.5)).toBe("1.234,5");
    expect(fmtDec(3, 0)).toBe("3");
  });
});

describe("durate", () => {
  it("durShort: formatul L1", () => {
    expect(durShort(70)).toBe("1h 10m");
    expect(durShort(65)).toBe("1h 05m");
    expect(durShort(216)).toBe("3h 36m");
    expect(durShort(60)).toBe("1h 00m");
    expect(durShort(55)).toBe("55 min");
    expect(durShort(0)).toBe("0 min");
  });

  it("durLong: ore și minute, cu „de” de la 20", () => {
    expect(durLong(692)).toBe("11 ore și 32 de minute");
    expect(durLong(60)).toBe("1 oră");
    expect(durLong(45)).toBe("45 de minute");
    expect(durLong(19)).toBe("19 minute");
    expect(durLong(1)).toBe("1 minut");
    expect(durLong(61)).toBe("1 oră și 1 minut");
    expect(durLong(125)).toBe("2 ore și 5 minute");
    expect(durLong(1200)).toBe("20 de ore");
    expect(durLong(1221)).toBe("20 de ore și 21 de minute");
  });
});

describe("zilele festivalului (din FESTIVAL.windowStart)", () => {
  it("weekdayRo: ziua 1 = miercuri, cu literă mică și diacritice corecte", () => {
    expect([1, 2, 3, 4, 5].map(weekdayRo)).toEqual(["miercuri", "joi", "vineri", "sâmbătă", "duminică"]);
  });

  it("dateRo: 8 – 12 iulie", () => {
    expect(dateRo(1)).toBe("8 iulie");
    expect(dateRo(3)).toBe("10 iulie");
    expect(dateRo(5)).toBe("12 iulie");
  });

  it("ș și ț cu virgulă dedesubt, nu cu sedilă", () => {
    const all = [weekdayRo(4), weekdayRo(5), "marți", durLong(692)].join(" ");
    expect(all).not.toMatch(/[şţŞŢ]/);
    expect(weekdayRo(4)).toBe("sâmbătă");
  });

  it("capRo: sentence case", () => {
    expect(capRo("vineri, 01:22")).toBe("Vineri, 01:22");
    expect(capRo("sâmbătă")).toBe("Sâmbătă");
    expect(capRo("")).toBe("");
  });
});

describe("data din calendar la București (Intl: iarna UTC+2, vara UTC+3), nu fusul fix al festivalului", () => {
  it("dateAtRo: „12 decembrie”; trece de miezul nopții la București, nu în UTC; anul la cerere", () => {
    expect(dateAtRo(new Date("2026-12-12T21:59:00Z"))).toBe("12 decembrie"); // 23:59 la București
    expect(dateAtRo(new Date("2026-12-12T22:30:00Z"))).toBe("13 decembrie"); // 00:30 la București
    expect(dateAtRo(new Date("2026-07-10T21:30:00Z"))).toBe("11 iulie"); // 00:30, ora de vară
    expect(dateAtRo(new Date("2025-12-12T12:00:00Z"), true)).toBe("12 decembrie 2025");
    expect(dateAtRo(new Date("nu e dată"))).toBe("");
  });

  it("weekdayAtRo: ziua săptămânii la București, cu literă mică", () => {
    expect(weekdayAtRo(new Date("2026-12-12T12:00:00Z"))).toBe("sâmbătă");
    expect(weekdayAtRo(new Date("2026-12-12T22:30:00Z"))).toBe("duminică");
    expect(weekdayAtRo(new Date("2026-07-11T07:00:00Z"))).toBe("sâmbătă");
    expect(weekdayAtRo(new Date("2026-12-15T10:00:00Z"))).toBe("marți");
    expect(weekdayAtRo(new Date("nu e dată"))).toBe("");
  });
});
