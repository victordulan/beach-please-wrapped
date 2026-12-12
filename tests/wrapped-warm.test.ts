// D7 + CR3: ce încălzim pe /wrapped și când.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { faceWarmer, saveDataOn, warmShare, whenIdle } from "@/lib/wrapped/warm";

// fz1: chunk-ul `qrcode` (QR-ul din PNG-urile de share), numărat aici în loc să-l descărcăm
const qr = vi.hoisted(() => ({ imports: 0 }));
vi.mock("qrcode", () => {
  qr.imports++;
  return { default: { toDataURL: async () => "data:," } };
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("whenIdle (D7: chunk-urile demo-ului, fără să încurce primul paint)", () => {
  it("folosește requestIdleCallback când există, cu timeout, și nu rulează sincron", () => {
    const fn = vi.fn();
    let cb: (() => void) | undefined;
    const ric = vi.fn((c: () => void, _o?: { timeout: number }) => ((cb = c), 7));
    const cic = vi.fn();
    whenIdle(fn, { requestIdleCallback: ric, cancelIdleCallback: cic });
    expect(fn).not.toHaveBeenCalled();
    expect(ric.mock.calls[0][1]).toEqual({ timeout: expect.any(Number) });
    cb!();
    expect(fn).toHaveBeenCalledOnce();
  });
  it("fără requestIdleCallback (Safari iOS) → setTimeout, după primul paint", async () => {
    const fn = vi.fn();
    whenIdle(fn, {});
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fn).toHaveBeenCalledOnce();
  });
  it("cancel înainte de idle → nu mai rulează (unmount)", async () => {
    const fn = vi.fn();
    const cic = vi.fn();
    whenIdle(fn, { requestIdleCallback: () => 3, cancelIdleCallback: cic })();
    expect(cic).toHaveBeenCalledWith(3);
    const fn2 = vi.fn();
    whenIdle(fn2, {})();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fn2).not.toHaveBeenCalled();
  });
  it("o eroare din funcție nu scapă", async () => {
    whenIdle(() => {
      throw new Error("x");
    }, {});
    await expect(vi.advanceTimersByTimeAsync(2000)).resolves.not.toThrow();
  });
});

describe("faceWarmer (CR3: wasm-ul de 3,9 MB doar la intenție)", () => {
  it("nu pornește nimic la creare; pornește o singură dată la prima intenție", () => {
    const load = vi.fn();
    const warm = faceWarmer(load, () => ({}));
    expect(load).not.toHaveBeenCalled();
    expect(warm()).toBe(true);
    warm();
    warm();
    expect(load).toHaveBeenCalledOnce();
  });
  it("Economizor de date (saveData) → nu descarcă în avans", () => {
    const load = vi.fn();
    const warm = faceWarmer(load, () => ({ connection: { saveData: true } }));
    expect(warm()).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });
  it("un loader care aruncă nu strică click-ul", () => {
    const warm = faceWarmer(() => {
      throw new Error("wasm");
    }, () => ({}));
    expect(() => warm()).not.toThrow();
  });
});

describe("warmShare (fz1: QR-ul PNG-urilor de share, gata înainte de story)", () => {
  it("aduce lib/share și pornește importul `qrcode`; nu respinge", async () => {
    await expect(warmShare()).resolves.toBeUndefined();
    expect(qr.imports).toBe(1);
  });
});

describe("saveDataOn", () => {
  it("citește navigator.connection.saveData, tolerant la lipsă", () => {
    expect(saveDataOn(undefined)).toBe(false);
    expect(saveDataOn({})).toBe(false);
    expect(saveDataOn({ connection: { saveData: false } })).toBe(false);
    expect(saveDataOn({ connection: { saveData: true } })).toBe(true);
  });
});
