import { describe, expect, it } from "vitest";
import { moshCardSlide } from "@/lib/moshCard";

const opts = { festivalName: "Demo Fest", nextEdition: "2027" };

describe("moshCardSlide", () => {
  it("scorul 94 cu melodie → big „94” și melodia în sub", () => {
    const s = moshCardSlide({ score: 94, peakG: 4.8, song: { artist: "Artist X", title: "Piesa Y" } }, opts);
    expect(s.key).toBe("mosh");
    expect(s.title).toBe("Cel mai mare mosh al meu");
    expect(s.big).toBe("94");
    expect(s.sub).toContain("Piesa Y");
    expect(s.sub).toContain("Artist X");
  });
  it("fără melodie → „vârf 4,8 g”", () => {
    expect(moshCardSlide({ score: 61, peakG: 4.8, song: null }, opts).sub).toBe("vârf 4,8 g");
  });
  it("fără date reale despre sală → fără rang (nu inventăm cifre)", () => {
    expect(moshCardSlide({ score: 94, peakG: 4.8, song: null }, opts).badge).toBeUndefined();
  });
  it("cu date reale despre sală → „Top N% din sală”", () => {
    const s = moshCardSlide({ score: 94, peakG: 4.8, song: null }, { ...opts, room: { above: 2, total: 60 } });
    expect(s.badge).toBe("Top 5% din sală"); // locul 3 din 60
  });
  it("sală prea mică → fără rang", () => {
    expect(moshCardSlide({ score: 94, peakG: 4.8, song: null }, { ...opts, room: { above: 0, total: 3 } }).badge).toBeUndefined();
  });
});

describe("moshCardSlide: melodia de la finalul sesiunii (D4)", () => {
  it("marcată „Pe final cânta”, ca să nu pretindă că era la vârf", () => {
    const s = moshCardSlide({ score: 68, peakG: 2.5, song: { artist: "Artist X", title: "Piesa Y", atEnd: true } }, opts);
    expect(s.sub).toBe("Pe final cânta „Piesa Y” – Artist X");
  });
  it("melodia de la vârf rămâne „La …”", () => {
    expect(moshCardSlide({ score: 68, peakG: 2.5, song: { artist: "Artist X", title: "Piesa Y" } }, opts).sub).toBe(
      "La „Piesa Y” – Artist X",
    );
  });
});
