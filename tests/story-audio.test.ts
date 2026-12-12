// Muzica de fundal a poveștii (lib/storyAudio.ts): ce carduri au muzică, ce variație, ce se cântă pe fiecare pas,
// rampele la schimbarea cardului și preferința de sunet. Muzica e originală, procedurală (Web Audio), fără sample-uri.
import { describe, expect, it } from "vitest";
import {
  BPM,
  barChord,
  dbToGain,
  FADE_MS,
  MASTER_DB,
  MASTER_GAIN,
  MUSIC_CARDS,
  MUTE_KEY,
  midiToHz,
  musicFor,
  readMuted,
  shouldSound,
  STEP_SEC,
  stepEvents,
  STEPS_PER_BAR,
  transition,
  VARIATIONS,
  writeMuted,
} from "@/lib/storyAudio";

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
};

describe("ce carduri au muzică", () => {
  it("cardurile cu artiști și seturi au muzică", () => {
    for (const k of ["quiz", "sets", "top5", "ontime", "firstlast", "mosh", "summary"]) expect(musicFor(k), k).not.toBeNull();
  });
  it("restul cardurilor stau în liniște", () => {
    for (const k of ["intro", "minutes", "golden", "night", "clock", "wristband", "moments", "persona", "outro", "", "nimic"])
      expect(musicFor(k), k).toBeNull();
  });
  it("doar chei proprii (nu constructor / __proto__)", () => {
    expect(musicFor("constructor")).toBeNull();
    expect(musicFor("__proto__")).toBeNull();
    expect(musicFor("toString")).toBeNull();
  });
  it("fiecare card cu muzică are o variație existentă", () => {
    for (const [k, v] of Object.entries(MUSIC_CARDS)) expect(VARIATIONS[v], k).toBeDefined();
  });
  it("cel puțin 3 variații diferite, iar cardurile vecine diferă (top5 ≠ sets, mosh ≠ top5)", () => {
    expect(new Set(Object.values(MUSIC_CARDS)).size).toBeGreaterThanOrEqual(3);
    expect(musicFor("top5")).not.toBe(musicFor("sets"));
    expect(musicFor("mosh")).not.toBe(musicFor("top5"));
    expect(musicFor("quiz")).not.toBe(musicFor("sets"));
  });
});

describe("tempo și volum", () => {
  it("120 BPM, 16 pași pe măsură (șaisprezecimi de 125 ms)", () => {
    expect(BPM).toBe(120);
    expect(STEPS_PER_BAR).toBe(16);
    expect(STEP_SEC).toBeCloseTo(0.125, 6);
  });
  it("-14 dB → câștig ≈ 0,2", () => {
    expect(MASTER_DB).toBe(-14);
    expect(MASTER_GAIN).toBeCloseTo(0.1995, 3);
    expect(dbToGain(0)).toBe(1);
    expect(dbToGain(-6)).toBeCloseTo(0.501, 2);
  });
  it("fade-ul între 400 și 600 ms", () => {
    expect(FADE_MS).toBeGreaterThanOrEqual(400);
    expect(FADE_MS).toBeLessThanOrEqual(600);
  });
  it("midiToHz: A4 = 440, A3 = 220", () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(midiToHz(57)).toBeCloseTo(220, 6);
  });
});

describe("pașii (stepEvents)", () => {
  const ids = Object.keys(VARIATIONS) as (keyof typeof VARIATIONS)[];
  it("toba mare pe fiecare pătrime, în toate variațiile", () => {
    for (const id of ids)
      for (const s of [0, 4, 8, 12, 16, 20]) expect(stepEvents(id, s).some((e) => e.kind === "kick"), `${id}@${s}`).toBe(true);
  });
  it("hi-hat pe contratimp (pasul 2 din fiecare pătrime)", () => {
    for (const id of ids) for (const s of [2, 6, 10, 14]) expect(stepEvents(id, s).some((e) => e.kind === "hat"), `${id}@${s}`).toBe(true);
  });
  it("pad-ul pornește la începutul fiecărei măsuri, cu acordul măsurii (3–4 note, o măsură lungime)", () => {
    for (const id of ids) {
      for (const bar of [0, 1, 2, 3, 4]) {
        const pad = stepEvents(id, bar * STEPS_PER_BAR).filter((e) => e.kind === "pad");
        expect(pad.length, `${id} bar ${bar}`).toBeGreaterThanOrEqual(3);
        expect(pad.length).toBeLessThanOrEqual(4);
        expect(pad.map((e) => e.midi)).toEqual(barChord(id, bar));
        for (const e of pad) expect(e.steps).toBe(STEPS_PER_BAR);
      }
      expect(stepEvents(id, 1).some((e) => e.kind === "pad")).toBe(false);
    }
  });
  it("progresia se repetă la 4 măsuri", () => {
    for (const id of ids) expect(barChord(id, 4)).toEqual(barChord(id, 0));
  });
  it("arpegiul și basul cântă note din acordul măsurii (nicio notă falsă)", () => {
    for (const id of ids)
      for (let s = 0; s < 4 * STEPS_PER_BAR; s++) {
        const pcs = new Set(barChord(id, Math.floor(s / STEPS_PER_BAR)).map((n) => n % 12));
        for (const e of stepEvents(id, s))
          if (e.kind === "arp" || e.kind === "bass") expect(pcs.has((e.midi ?? -1) % 12), `${id}@${s} ${e.kind} ${e.midi}`).toBe(true);
      }
  });
  it("determinist și fără valori invalide", () => {
    for (const id of ids)
      for (let s = 0; s < 64; s++) {
        expect(stepEvents(id, s)).toEqual(stepEvents(id, s));
        for (const e of stepEvents(id, s)) {
          expect(e.vel).toBeGreaterThan(0);
          expect(e.vel).toBeLessThanOrEqual(1);
          if (e.midi != null) expect(Number.isFinite(midiToHz(e.midi))).toBe(true);
        }
      }
  });
  it("variațiile sună diferit (alt acord la început)", () => {
    const firsts = new Set(ids.map((id) => barChord(id, 0).join(",")));
    expect(firsts.size).toBe(ids.length);
  });
  it("pas negativ sau fracționar = nimic, fără excepții", () => {
    expect(stepEvents("warm", -1)).toEqual([]);
    expect(stepEvents("warm", 1.5)).toEqual([]);
  });
});

describe("schimbarea cardului (transition)", () => {
  it("aceeași variație = muzica merge mai departe, fără fade", () => {
    expect(transition("warm", "warm")).toEqual({ out: null, in: null });
    expect(transition(null, null)).toEqual({ out: null, in: null });
  });
  it("din liniște → fade in", () => {
    expect(transition(null, "drive")).toEqual({ out: null, in: "drive" });
  });
  it("spre liniște → fade out", () => {
    expect(transition("drive", null)).toEqual({ out: "drive", in: null });
  });
  it("altă variație → crossfade", () => {
    expect(transition("warm", "peak")).toEqual({ out: "warm", in: "peak" });
  });
});

describe("când se aude (shouldSound)", () => {
  const base = { unlocked: true, muted: false, hidden: false, held: false, busy: false, paused: false };
  it("se aude doar cu totul liber", () => {
    expect(shouldSound(base)).toBe(true);
  });
  it("tace: mut, tab ascuns, ținut apăsat, foaie de share, pauză, neactivat de un gest", () => {
    for (const k of ["muted", "hidden", "held", "busy", "paused"] as const) expect(shouldSound({ ...base, [k]: true }), k).toBe(false);
    expect(shouldSound({ ...base, unlocked: false })).toBe(false);
  });
});

describe("preferința de sunet (localStorage)", () => {
  it("implicit pornit", () => {
    expect(readMuted(memory())).toBe(false);
    expect(readMuted(null)).toBe(false);
  });
  it("se ține minte", () => {
    const s = memory();
    writeMuted(s, true);
    expect(s.m.get(MUTE_KEY)).toBe("off");
    expect(readMuted(s)).toBe(true);
    writeMuted(s, false);
    expect(readMuted(s)).toBe(false);
  });
  it("un storage care aruncă (Safari privat) nu strică nimic", () => {
    const bad = {
      getItem: () => {
        throw new Error("x");
      },
      setItem: () => {
        throw new Error("x");
      },
    };
    expect(readMuted(bad)).toBe(false);
    expect(() => writeMuted(bad, true)).not.toThrow();
  });
});
