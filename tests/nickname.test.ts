import { describe, expect, it } from "vitest";
import { cleanNickname } from "@/lib/nickname";

describe("cleanNickname", () => {
  it("un nume normal rămâne neschimbat", () => expect(cleanNickname("Andrei M")).toBe("Andrei M"));
  it("un cuvânt interzis → Anonim", () => expect(cleanNickname("fuckboy")).toBe("Anonim"));
  it("prinde și variantele cu cifre, majuscule și diacritice", () => {
    expect(cleanNickname("P1zDa_mare")).toBe("Anonim");
    expect(cleanNickname("MUIE psd")).toBe("Anonim");
  });
  it("gol sau doar spații → Anonim; lung → tăiat la 16", () => {
    expect(cleanNickname("   ")).toBe("Anonim");
    expect(cleanNickname("a".repeat(40))).toHaveLength(16);
  });
});
