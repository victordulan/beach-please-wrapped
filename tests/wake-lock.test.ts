// W4: ecranul nu se stinge în timpul procesării/generării. Fără suport sau cu eroare: nu aruncă niciodată.
import { describe, expect, it, vi } from "vitest";
import { keepScreenOn } from "@/lib/wakeLock";

const flush = () => new Promise((r) => setTimeout(r, 0));

function env(request?: () => Promise<{ release: () => Promise<void> }>) {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" as string });
  const nav = request ? { wakeLock: { request: vi.fn(request) } } : {};
  return { doc, nav };
}

describe("keepScreenOn", () => {
  it("requests a screen lock and releases it when stopped", async () => {
    const release = vi.fn(() => Promise.resolve());
    const { doc, nav } = env(() => Promise.resolve({ release }));
    const stop = keepScreenOn(nav as never, doc as never);
    await flush();
    expect((nav as { wakeLock: { request: ReturnType<typeof vi.fn> } }).wakeLock.request).toHaveBeenCalledWith("screen");
    stop();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("re-requests when the page becomes visible again (the system drops the lock when hidden)", async () => {
    const { doc, nav } = env(() => Promise.resolve({ release: () => Promise.resolve() }));
    const stop = keepScreenOn(nav as never, doc as never);
    await flush();
    doc.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect((nav as { wakeLock: { request: ReturnType<typeof vi.fn> } }).wakeLock.request).toHaveBeenCalledTimes(2);
    stop();
    doc.dispatchEvent(new Event("visibilitychange"));
    expect((nav as { wakeLock: { request: ReturnType<typeof vi.fn> } }).wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it("a lock that arrives after stop is released right away", async () => {
    const release = vi.fn(() => Promise.resolve());
    const { doc, nav } = env(() => Promise.resolve({ release }));
    const stop = keepScreenOn(nav as never, doc as never);
    stop();
    await flush();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("never throws: no API, rejected request, request that throws synchronously", async () => {
    const none = env();
    expect(() => keepScreenOn(none.nav as never, none.doc as never)()).not.toThrow();
    const rej = env(() => Promise.reject(new Error("NotAllowedError")));
    const s1 = keepScreenOn(rej.nav as never, rej.doc as never);
    await flush();
    expect(() => s1()).not.toThrow();
    const sync = env(() => {
      throw new Error("boom");
    });
    expect(() => keepScreenOn(sync.nav as never, sync.doc as never)()).not.toThrow();
  });
});
