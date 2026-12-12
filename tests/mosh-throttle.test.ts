import { describe, expect, it } from "vitest";
import { shouldSend } from "@/lib/mosh/throttle";

describe("shouldSend", () => {
  it("trimite când scorul e ≥ 5", () => expect(shouldSend(40, 30, 1000)).toBe(true));
  it("trimite o dată când scade sub 5 (gauge-ul coboară)", () => expect(shouldSend(2, 40, 1000)).toBe(true));
  it("nu trimite zerouri repetate", () => expect(shouldSend(0, 2, 1000)).toBe(false));
  it("semn de viață la 5 s, chiar nemișcat", () => expect(shouldSend(0, 0, 5000)).toBe(true));
  it("primul mesaj pleacă mereu", () => expect(shouldSend(0, null, 0)).toBe(true));
});
