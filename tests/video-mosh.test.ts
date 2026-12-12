import { afterEach, describe, expect, it, vi } from "vitest";
import { seekFrames, viaVideoElement } from "@/lib/media/videoMosh";
import { loudnessFromSamples, motionFromFrames, videoMoshScore, motionOnlyScore } from "@/lib/media/videoMoshPure";

const W = 64 * 36;
const frame = (v: number) => new Uint8ClampedArray(W).fill(v);

describe("motionFromFrames", () => {
  it("cadre identice → 0", () => expect(motionFromFrames([frame(100), frame(100), frame(100)])).toBe(0));
  it("cadre alternând alb/negru → 1", () => expect(motionFromFrames([frame(0), frame(255), frame(0), frame(255)])).toBe(1));
  it("sub 2 cadre → 0", () => expect(motionFromFrames([frame(0)])).toBe(0));
});

describe("videoMoshScore", () => {
  it("(0.25, −6) → 100", () => expect(videoMoshScore(0.25, -6)).toBe(100));
  it("(0.02, −40) → 0", () => expect(videoMoshScore(0.02, -40)).toBe(0));
  it("doar mișcare: 0.25 → 100, 0.02 → 0", () => {
    expect(motionOnlyScore(0.25)).toBe(100);
    expect(motionOnlyScore(0.02)).toBe(0);
  });
});

describe("loudnessFromSamples", () => {
  it("semnal constant 0.5 → ≈ −6.02 dBFS", () =>
    expect(loudnessFromSamples(new Float32Array(1000).fill(0.5))).toBeCloseTo(-6.02, 1));
  it("liniște → −Infinity nu, ci un minim finit", () =>
    expect(Number.isFinite(loudnessFromSamples(new Float32Array(100)))).toBe(true));
});

describe("seekFrames (review: un salt eșuat ținea <video>-ul ocupat minute întregi)", () => {
  const times = Array.from({ length: 200 }, (_, k) => k * 0.3);
  const grab = () => new Uint8ClampedArray(4);

  it("și salturile eșuate consumă din buget: se oprește după ~6 s, nu după 200 × 1,5 s", async () => {
    let t = 0;
    const seek = vi.fn(async () => {
      t += 1500; // fiecare salt eșuat așteaptă 1,5 s
      return false;
    });
    const r = await seekFrames(times, seek, grab, { budgetMs: 6000, now: () => t });
    expect(seek.mock.calls.length).toBeLessThanOrEqual(5);
    expect(r.partial).toBe(true);
    expect(r.frames).toHaveLength(0);
  });

  it("se oprește imediat la abort", async () => {
    const ac = new AbortController();
    let n = 0;
    const seek = vi.fn(async () => {
      if (++n === 3) ac.abort();
      return true;
    });
    const r = await seekFrames(times, seek, grab, { signal: ac.signal, now: () => 0 });
    expect(seek).toHaveBeenCalledTimes(3);
    expect(r.frames).toHaveLength(3);
    expect(r.partial).toBe(true);
  });

  it("în buget și fără abort, citește toate cadrele", async () => {
    const r = await seekFrames(times.slice(0, 5), async () => true, grab, { now: () => 0 });
    expect(r.frames).toHaveLength(5);
    expect(r.partial).toBe(false);
  });
});

describe("viaVideoElement: eliberează <video>-ul și URL-ul la abort", () => {
  class FakeVideo extends EventTarget {
    muted = false;
    playsInline = false;
    preload = "";
    duration = 60;
    released = false;
    private s = "";
    set src(v: string) {
      this.s = v;
      setTimeout(() => this.dispatchEvent(new Event("loadedmetadata")), 0);
    }
    get src() {
      return this.s;
    }
    set currentTime(_t: number) {
      // niciun „seeked”: ca un iPhone care nu mai răspunde la salturi
    }
    removeAttribute(name: string) {
      if (name === "src") this.released = true;
    }
    load() {}
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("abort în timpul salturilor → iese repede, scoate src-ul și revocă URL-ul", async () => {
    const video = new FakeVideo();
    vi.stubGlobal("document", { createElement: () => video });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:clip");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const ac = new AbortController();
    const t0 = Date.now();
    const p = viaVideoElement(new File([""], "c.mov"), ac.signal);
    setTimeout(() => ac.abort(), 30);
    const r = await p;
    expect(Date.now() - t0).toBeLessThan(1000); // nu așteaptă cele 1,5 s ale saltului
    expect(r.partial).toBe(true);
    expect(video.released).toBe(true);
    expect(revoke).toHaveBeenCalledWith("blob:clip");
  });
});
