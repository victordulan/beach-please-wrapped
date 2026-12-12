import { describe, expect, it } from "vitest";
import { ACTIVE_HEARTBEAT_MS, MIN_DELTA, shouldSend } from "@/lib/mosh/throttle";

describe("shouldSend", () => {
  it("trimite când scorul e ≥ 5", () => expect(shouldSend(40, 30, 1000)).toBe(true));
  it("trimite o dată când scade sub 5 (gauge-ul coboară)", () => expect(shouldSend(2, 40, 1000)).toBe(true));
  it("nu trimite zerouri repetate", () => expect(shouldSend(0, 2, 1000)).toBe(false));
  it("semn de viață la 5 s, chiar nemișcat", () => expect(shouldSend(0, 0, 5000)).toBe(true));
  it("primul mesaj pleacă mereu", () => expect(shouldSend(0, null, 0)).toBe(true));
});

describe("shouldSend: doar schimbări ≥ 3 (review #4, limita Supabase cu toată sala)", () => {
  it("nu retrimite un scor aproape neschimbat", () => {
    expect(MIN_DELTA).toBe(3);
    expect(shouldSend(41, 40, 1000)).toBe(false);
    expect(shouldSend(38, 40, 1000)).toBe(false);
  });
  it("trimite la o schimbare ≥ 3, în sus sau în jos", () => {
    expect(shouldSend(43, 40, 1000)).toBe(true);
    expect(shouldSend(37, 40, 1000)).toBe(true);
  });
  it("cine sare constant trimite totuși la 2 s, ca /stage să-l țină live (LIVE_MS 2,5 s)", () => {
    expect(ACTIVE_HEARTBEAT_MS).toBeLessThan(2500);
    expect(shouldSend(41, 40, ACTIVE_HEARTBEAT_MS)).toBe(true);
  });
  it("de la 6 la 4 (sub pragul de nemișcare) trimite o dată, deși diferența e 2", () => {
    expect(shouldSend(4, 6, 1000)).toBe(true);
  });
});

describe("shouldSend: review coordonator (jitter de interval + vârful nou)", () => {
  it("un tick întârziat cu câțiva ms (1995 ms) tot trimite semnul de viață activ", () => {
    expect(shouldSend(100, 100, 1995)).toBe(true);
  });
  it("nu trimite mai des de o dată pe secundă ca semn de viață", () => {
    expect(shouldSend(100, 100, 1000)).toBe(false);
  });
  it("un nemișcat cu tick întârziat (4995 ms) trimite semnul de viață", () => {
    expect(shouldSend(0, 0, 4995)).toBe(true);
  });
  it("o creștere de 1 peste maximul trimis pleacă imediat (vârful ajunge în clasament)", () => {
    expect(shouldSend(97, 96, 1000, 96)).toBe(true);
  });
  it("sub maximul trimis, o variație mică nu pleacă", () => {
    expect(shouldSend(95, 96, 1000, 98)).toBe(false);
  });
});
