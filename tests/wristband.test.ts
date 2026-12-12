import { describe, expect, it } from "vitest";
import { lookupWristband } from "@/lib/wristband";
import { buildSlides } from "@/lib/slides";
import type { WrappedStats } from "@/lib/types";

describe("lookupWristband (Task 9 Step 2)", () => {
  it("codul demo, scris oricum (litere mici, spații, fără cratimă), găsește brățara", () => {
    for (const c of ["BP26-DEMO", "bp26-demo", " bp26 demo ", "BP26DEMO"]) {
      const w = lookupWristband(c);
      expect(w).not.toBeNull();
      expect(w!.entries).toBe(4);
      expect(w!.topUps).toBe(4);
    }
  });
  it("categoria cu cele mai mari cheltuieli, în română", () => {
    expect(lookupWristband("BP26-DEMO")!.topSpend).toBe("mâncare");
  });
  it("alt cod → null (ecranul arată „Cod negăsit”)", () => {
    expect(lookupWristband("BP26-XXXX")).toBeNull();
    expect(lookupWristband("")).toBeNull();
  });
});

describe("slide-ul brățării", () => {
  const empty = { inWindowCount: 0, photoCount: 0, sets: [], topArtist: null, mainStageMinutes: 0, latestShot: null, earliestShot: null, goldenHourCount: 0, daysPresent: [], longestDay: null, topMosh: null } as unknown as WrappedStats;
  const opts = { festivalName: "F", nextEdition: "2027" };
  it("apare doar cu brățara conectată și e marcat ca date demo", () => {
    expect(buildSlides(empty, "front_row_warrior", null, opts).some((x) => x.key === "wristband")).toBe(false);
    const s = buildSlides(empty, "front_row_warrior", null, { ...opts, wristband: lookupWristband("BP26-DEMO") }).find((x) => x.key === "wristband")!;
    expect(s.big).toBe("4 intrări");
    expect(s.sub).toContain("4 reîncărcări");
    expect(s.sub).toContain("mâncare");
    expect(s.badge).toBe("date demo");
  });
});
