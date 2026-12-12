// CR3 + W2: detectorul nu mai pornește la deschiderea paginii. Dacă n-a fost încălzit (ex. Economizor de date),
// realDeps.prepareSignals îl pornește abia la poze, iar bugetul PREPARE_SIGNALS_MS tot îl plafonează.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const faceDetectorWithin = vi.fn((): Promise<null> => new Promise(() => {})); // wifi mort: nu vine niciodată
vi.mock("@/lib/media/signals", () => ({ faceDetectorWithin, computeSignals: vi.fn(), preloadFaceDetector: vi.fn() }));

const { realDeps } = await import("@/lib/wrapped/deps");
const { PREPARE_SIGNALS_MS, runPipeline } = await import("@/lib/wrapped/flow");

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("realDeps.prepareSignals", () => {
  it("cere detectorul prin faceDetectorWithin (plafonul lui de 8 s)", async () => {
    void realDeps.prepareSignals!();
    expect(faceDetectorWithin).toHaveBeenCalled();
  });

  it("un detector care nu vine deloc nu blochează fluxul: după PREPARE_SIGNALS_MS semnalele merg fără el", async () => {
    const at = new Date("2026-07-10T22:00:00+03:00");
    const computeSignals = vi.fn(async (m: { id: string }) => ({ mediaId: m.id, faces: null, largestFaceRatio: null, brightness: 0.5, sharpness: 5 }));
    const p = runPipeline(
      [new File([""], "a.jpg")],
      {
        readCapturedAt: async (f) => ({ id: f.name, file: f, kind: "photo", capturedAt: at, timeSource: "exif" }),
        inWindow: () => true,
        matchMedia: () => [],
        buildWrappedStats: () => ({}) as never,
        computeSignals,
        prepareSignals: realDeps.prepareSignals,
      },
      [],
      () => {},
    );
    await vi.advanceTimersByTimeAsync(PREPARE_SIGNALS_MS + 10);
    const r = await p;
    expect(r.signals).toHaveLength(1);
    expect(computeSignals).toHaveBeenCalledOnce();
  });
});
