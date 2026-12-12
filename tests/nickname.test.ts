import { describe, expect, it } from "vitest";
import { cleanNickname } from "@/lib/nickname";

describe("cleanNickname", () => {
  it("un nume normal rămâne neschimbat", () => expect(cleanNickname("Andrei M")).toBe("Andrei M"));
  it("un cuvânt interzis → Anonim", () => expect(cleanNickname("fuckboy")).toBe("Anonim"));
  it("prinde și variantele cu cifre, majuscule și diacritice", () => {
    expect(cleanNickname("P1zDa_mare")).toBe("Anonim");
    expect(cleanNickname("MUIE psd")).toBe("Anonim");
  });
  it("nu prinde cuvinte nevinovate care conțin o bucată interzisă (review #6)", () => {
    for (const ok of ["grape", "cocktail", "Dickens", "future", "Hancock", "therapist", "scunthorpe"]) expect(cleanNickname(ok)).toBe(ok);
  });
  it("prinde cuvintele scurte doar ca întregi (cu plural), și pe cele separate cu spații", () => {
    expect(cleanNickname("big dick")).toBe("Anonim");
    expect(cleanNickname("cocks")).toBe("Anonim");
    expect(cleanNickname("f u c k")).toBe("Anonim");
    expect(cleanNickname("xXfuckXx")).toBe("Anonim");
  });
  it("gol sau doar spații → Anonim; lung → tăiat la 16", () => {
    expect(cleanNickname("   ")).toBe("Anonim");
    expect(cleanNickname("a".repeat(40))).toHaveLength(16);
  });
  it("prinde compusele lipite și variantele decorate (QR public → proiector)", () => {
    for (const bad of ["dickhead", "cocksucker", "pornhub", "rapist", "nazi4life", "muiepsd", "xXpulaXx", "d i c k", "p u l a", "pulamea"])
      expect(cleanNickname(bad), bad).toBe("Anonim");
  });
  it("prinde și cu spații, cifre sau simboluri între litere", () => {
    for (const bad of ["d.i.c.k", "p_u_l_a", "d1ck head", "Dick-Head", "c0ck sucker", "porn hub", "r@pist", "XxRapistxX"])
      expect(cleanNickname(bad), bad).toBe("Anonim");
  });
  it("cuvintele nevinovate trec în continuare (inclusiv therapist ≠ rapist)", () => {
    for (const ok of ["grape", "cocktail", "Dickens", "Scunthorpe", "future", "Hancock", "therapist", "Therapists", "xXtherapistXx"])
      expect(cleanNickname(ok), ok).toBe(ok);
  });
  it("„the rapist” (cu spațiu) e tot blocat, chiar dacă lipit dă „therapist”", () =>
    expect(cleanNickname("the rapist")).toBe("Anonim"));
});
