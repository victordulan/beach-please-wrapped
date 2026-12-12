import { describe, expect, it } from "vitest";
import { emailFigures, emailSubject } from "@/lib/emailPreview";

describe("emailul „Wrapped-ul tău e gata” (#19)", () => {
  it("subiectul folosește numele festivalului primit, nu unul scris în cod", () => {
    expect(emailSubject({ name: "Demo Fest", edition: "2026" })).toBe("Wrapped-ul tău de la Demo Fest 2026 e gata 🎉");
  });
  it("3 cifre: concerte, poze, ultima poză", () => {
    const f = emailFigures({ sets: new Array(14), inWindowCount: 287, latestShot: { label: "04:12" } });
    expect(f).toEqual([
      { value: "14", label: "concerte" },
      { value: "287", label: "poze" },
      { value: "04:12", label: "ultima poză" },
    ]);
  });
  it("singular și fără ultima poză", () => {
    const f = emailFigures({ sets: [1], inWindowCount: 1, latestShot: null });
    expect(f).toEqual([
      { value: "1", label: "concert" },
      { value: "1", label: "poză" },
    ]);
  });
  it("mii cu separator românesc", () => {
    expect(emailFigures({ sets: [], inWindowCount: 1234, latestShot: null })[1].value).toBe("1.234");
  });
});
