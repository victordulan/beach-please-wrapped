// 13 dec: cardurile „Vârsta ta muzicală” (musicage) și „Crew: cu cine ai stat cel mai mult” (crewtop) în poveste.
import { describe, expect, it } from "vitest";
import { cardAria, expandStory } from "@/lib/quizFlow";
import { crewTopOf } from "@/lib/storyExtras";
import { musicFor } from "@/lib/storyAudio";
import { deckTheme } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";

const base: SlideData[] = [
  { key: "intro", title: "", big: "" },
  { key: "sets", title: "", big: "" },
  { key: "persona", title: "", big: "" },
  { key: "outro", title: "", big: "" },
];
const age = { age: 25, year: 2017, era: "Finalul anilor 2010", sets: [1, 2, 3].map((k) => ({ artist: `A${k}`, year: 2015 + k, minutes: 30 })), oldest: { artist: "A1", year: 2016 }, newest: { artist: "A3", year: 2018 } };
const crew = crewTopOf([{ name: "Andrei", minutes: 580 }, { name: "Ioana", minutes: 0 }, { name: " Vlad ", minutes: 300 }]);
const keys = (x: object) => expandStory(base, x as never, Infinity).slides.map((s) => s.key);

describe("porțile și ordinea", () => {
  it("fără date: niciun card nou", () => {
    expect(keys({})).toEqual(["intro", "sets", "persona", "outro"]);
  });
  it("musicage după seturi; crewtop înaintea persona (listă sau invitație)", () => {
    expect(keys({ musicAge: age, crewTop: crew })).toEqual(["intro", "sets", "musicage", "crewtop", "persona", "outro"]);
    expect(keys({ crewInvite: true })).toEqual(["intro", "sets", "crewtop", "persona", "outro"]);
    expect(keys({ musicAge: { ...age, sets: age.sets.slice(0, 2) } })).not.toContain("musicage");
  });
  it("crewtop stă înaintea cardului AI", () => {
    const k = keys({ crewTop: crew, aiMoments: ["a.", "b."] });
    expect(k.indexOf("crewtop")).toBeLessThan(k.indexOf("aimoments"));
  });
});

describe("crewTopOf", () => {
  it("fără 0 minute, desc, nume curățate, eticheta durShort", () => {
    expect(crew).toEqual([
      { name: "Andrei", minutes: 580, label: "9h 40m" },
      { name: "Vlad", minutes: 300, label: "5h 00m" },
    ]);
    expect(crewTopOf([])).toBeUndefined();
    expect(crewTopOf(null)).toBeUndefined();
  });
});

describe("aria, muzica, tema", () => {
  it("cardAria spune vârsta și crew-ul (sau invitația)", () => {
    expect(cardAria({ key: "musicage", title: "", big: "" }, { musicAge: age }, 2, 10)).toContain("25 de ani");
    expect(cardAria({ key: "musicage", title: "", big: "" }, { musicAge: { ...age, age: 17 } }, 2, 10)).toContain("muzicală: 17 ani,");
    expect(cardAria({ key: "crewtop", title: "", big: "" }, { crewTop: crew, demo: true }, 8, 10)).toContain("Cel mai mult ai stat cu Andrei, 9h 40m.");
    expect(cardAria({ key: "crewtop", title: "", big: "" }, { crewInvite: true }, 8, 10)).toContain("Fă-ți crew-ul");
  });
  it("musicage are muzică; crewtop, nu", () => {
    expect(musicFor("musicage")).not.toBeNull();
    expect(musicFor("crewtop")).toBeNull();
  });
  it("au teme proprii (nu cad pe rezervă)", () => {
    const [m, c] = deckTheme(["musicage", "crewtop"], {} as never);
    expect(m.c.css).toBe("#001030");
    expect(c.c.css).not.toBe(m.c.css);
  });
});
