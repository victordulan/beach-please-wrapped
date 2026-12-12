// fz1: PNG-urile story-ului și ale cardului de mosh nu mai pot rămâne agățate pe Wi-Fi-ul blocat din sală
// („Distribuie” / „Salvează” stăteau pe „Pregătesc…”): chunk-ul `qrcode`, fonturile și toBlob au fiecare un plafon.
// Totul cu timere false și un canvas fals: fără rețea, fără DOM.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoRetry, withTimeout } from "@/lib/async";
import type { CrewAwardsCard } from "@/lib/crewAwards";
import {
  BLOB_TIMEOUT_MS,
  buildCrewAwardsFile,
  buildStoryFiles,
  FONTS_TIMEOUT_MS,
  loadQrLib,
  QR_TIMEOUT_MS,
  type QrLib,
  qrBitmap,
  warmShareAssets,
} from "@/lib/share";
import type { SlideData } from "@/lib/types";

/** Un Promise care nu se mai termină (importul de chunk pe o rețea blocată). */
const never = <T,>() => new Promise<T>(() => {});

/** Starea unui Promise, citită fără să-l așteptăm (timerele sunt false). */
function watch<T>(p: Promise<T>) {
  const s: { done: boolean; value?: T; error?: unknown } = { done: false };
  p.then(
    (v) => Object.assign(s, { done: true, value: v }),
    (e: unknown) => Object.assign(s, { done: true, error: e }),
  );
  return s;
}

type FakeBitmap = ImageBitmap & { close: ReturnType<typeof vi.fn> };
const fakeBitmap = () => ({ width: 400, height: 400, close: vi.fn() }) as unknown as FakeBitmap;
const qrLib = (): QrLib => ({ toDataURL: vi.fn(async () => "data:image/png;base64,AAAA") });

/** fetch(dataURL) și createImageBitmap, ce face qrBitmap după toDataURL. */
function stubQrPipeline(bmp: FakeBitmap = fakeBitmap()): FakeBitmap {
  vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob(["qr"]) })));
  vi.stubGlobal("createImageBitmap", vi.fn(async () => bmp));
  return bmp;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("withTimeout", () => {
  it("un Promise care nu se mai termină → fallback exact la termen, fără timer rămas", async () => {
    const s = watch(withTimeout(never<number>(), 1000, -1));
    await vi.advanceTimersByTimeAsync(999);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s).toEqual({ done: true, value: -1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("valoarea venită la timp câștigă și oprește timer-ul", async () => {
    await expect(withTimeout(Promise.resolve(5), 1000, -1)).resolves.toBe(5);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("o respingere venită la timp trece mai departe și oprește timer-ul", async () => {
    await expect(withTimeout(Promise.reject(new Error("ChunkLoadError")), 1000, -1)).rejects.toThrow("ChunkLoadError");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("o respingere târzie e înghițită: nu apare ca unhandled rejection", async () => {
    const seen: unknown[] = [];
    const onUnhandled = (e: unknown) => void seen.push(e);
    process.on("unhandledRejection", onUnhandled);
    try {
      let fail!: (e: Error) => void;
      const out = withTimeout(new Promise<number>((_, reject) => (fail = reject)), 1000, -1);
      await vi.advanceTimersByTimeAsync(1000);
      await expect(out).resolves.toBe(-1);
      fail(new Error("chunk venit prea târziu"));
      vi.useRealTimers();
      await new Promise((r) => setTimeout(r, 20)); // Node anunță respingerile neprinse după ce se golesc microtask-urile
      expect(seen).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("o valoare târzie ajunge la onLate (ex. un ImageBitmap de închis), nu la apelant", async () => {
    let ok!: (v: string) => void;
    const onLate = vi.fn();
    const out = withTimeout(new Promise<string>((r) => (ok = r)), 1000, "fallback", onLate);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(out).resolves.toBe("fallback");
    expect(onLate).not.toHaveBeenCalled();
    ok("târziu");
    await vi.advanceTimersByTimeAsync(0);
    expect(onLate).toHaveBeenCalledExactlyOnceWith("târziu");
  });

  it("un onLate care aruncă nu iese ca unhandled rejection", async () => {
    const seen: unknown[] = [];
    const onUnhandled = (e: unknown) => void seen.push(e);
    process.on("unhandledRejection", onUnhandled);
    try {
      let ok!: (v: number) => void;
      const out = withTimeout(new Promise<number>((r) => (ok = r)), 1000, -1, () => {
        throw new Error("close a aruncat");
      });
      await vi.advanceTimersByTimeAsync(1000);
      await out;
      ok(1);
      vi.useRealTimers();
      await new Promise((r) => setTimeout(r, 20));
      expect(seen).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

describe("memoRetry (chunk-ul qrcode, cerut o singură dată)", () => {
  it("apelurile primesc același Promise, iar încărcarea pornește o dată (și cât e în curs)", async () => {
    let done!: (v: string) => void;
    const load = vi.fn(() => new Promise<string>((r) => (done = r)));
    const get = memoRetry(load);
    const a = get();
    expect(get()).toBe(a);
    done("qrcode");
    await expect(a).resolves.toBe("qrcode");
    await expect(get()).resolves.toBe("qrcode");
    expect(load).toHaveBeenCalledOnce();
  });

  it("după un eșec (rețea picată), următorul apel reîncearcă", async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("ChunkLoadError")).mockResolvedValue("qrcode");
    const get = memoRetry(load);
    await expect(get()).rejects.toThrow("ChunkLoadError");
    await expect(get()).resolves.toBe("qrcode");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("un load care aruncă sincron → Promise respins, nu ținut minte", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => {
        throw new Error("sync");
      })
      .mockResolvedValue("qrcode");
    const get = memoRetry(load);
    await expect(get()).rejects.toThrow("sync");
    await expect(get()).resolves.toBe("qrcode");
  });
});

describe("qrBitmap (QR-ul din colțul PNG-ului)", () => {
  const URL_ = "https://x.test/wrapped";

  it("loader care nu se mai termină (Wi-Fi blocat) → null după QR_TIMEOUT_MS, fără timer rămas", async () => {
    const s = watch(qrBitmap(URL_, () => never<QrLib>()));
    await vi.advanceTimersByTimeAsync(QR_TIMEOUT_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s).toEqual({ done: true, value: null });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("toDataURL care nu se mai termină → tot null după QR_TIMEOUT_MS (plafonul acoperă tot pasul QR)", async () => {
    const s = watch(qrBitmap(URL_, async () => ({ toDataURL: () => never<string>() })));
    await vi.advanceTimersByTimeAsync(QR_TIMEOUT_MS);
    expect(s).toEqual({ done: true, value: null });
  });

  it("chunk-ul picat (ChunkLoadError) → null imediat, nu după termen", async () => {
    await expect(qrBitmap(URL_, () => Promise.reject(new Error("ChunkLoadError")))).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("la timp → bitmap-ul QR-ului, desenat ca înainte (400 px, fără margine)", async () => {
    const bmp = stubQrPipeline();
    const lib = qrLib();
    await expect(qrBitmap(URL_, async () => lib)).resolves.toBe(bmp);
    expect(lib.toDataURL).toHaveBeenCalledWith(URL_, { width: 400, margin: 0 });
    expect(bmp.close).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("un QR venit după termen se închide (memoria pe iPhone), nu rămâne agățat", async () => {
    const bmp = stubQrPipeline();
    let release!: (l: QrLib) => void;
    const out = qrBitmap(URL_, () => new Promise<QrLib>((r) => (release = r)));
    await vi.advanceTimersByTimeAsync(QR_TIMEOUT_MS);
    await expect(out).resolves.toBeNull();
    release(qrLib());
    await vi.advanceTimersByTimeAsync(0);
    expect(bmp.close).toHaveBeenCalledOnce();
  });
});

describe("warmShareAssets (fz1: chunk-ul qrcode în cache înainte de story)", () => {
  it("pornește loader-ul o dată; un eșec de rețea e înghițit", async () => {
    const load = vi.fn(() => Promise.reject(new Error("offline")));
    await expect(warmShareAssets(load)).resolves.toBeUndefined();
    expect(load).toHaveBeenCalledOnce();
  });

  it("un loader care aruncă sincron nu strică idle-ul", async () => {
    const boom = () => {
      throw new Error("x");
    };
    await expect(warmShareAssets(boom)).resolves.toBeUndefined();
  });

  it("loader-ul implicit e memorat: încălzirea și desenul împart același import", async () => {
    const a = loadQrLib();
    expect(loadQrLib()).toBe(a);
    await expect(a).resolves.toHaveProperty("toDataURL");
  });
});

// ── buildStoryFiles, pe un canvas fals (doar ce citește share.ts) ─────────────────────────────────────────────────
type Call = { name: string; args: unknown[] };

function stubCanvasDom(o: { fonts?: Promise<unknown>; toBlob?: (cb: (b: Blob | null) => void) => void } = {}) {
  const calls: Call[] = [];
  // contextul 2D: proprietățile se țin minte (font, fillStyle…), metodele se înregistrează
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, k) {
      if (k in target) return target[k];
      return (...args: unknown[]) => {
        calls.push({ name: String(k), args });
        if (k === "measureText") return { width: 20 * String(args[0] ?? "").length };
        if (k === "createLinearGradient") return { addColorStop: () => undefined };
        return undefined;
      };
    },
  });
  const png = () => new Blob(["png"], { type: "image/png" });
  const toBlob = vi.fn(o.toBlob ?? ((cb: (b: Blob | null) => void) => cb(png())));
  const canvas = { width: 0, height: 0, getContext: () => ctx, toBlob };
  vi.stubGlobal("document", { fonts: { ready: o.fonts ?? Promise.resolve() }, createElement: () => canvas, documentElement: {} });
  vi.stubGlobal("location", { host: "x.test", origin: "https://x.test" });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  return {
    toBlob,
    texts: () => calls.filter((c) => c.name === "fillText").map((c) => c.args[0]),
    drawn: (img: unknown) => calls.filter((c) => c.name === "drawImage" && c.args[0] === img).length,
    images: () => calls.filter((c) => c.name === "drawImage").length,
  };
}

const SLIDES: SlideData[] = [
  { key: "intro", title: "Wrapped", big: "Salut" },
  { key: "mosh", title: "Cel mai mare mosh al meu", big: "87", sub: "vârf 3,1 g" },
];
const offline = () => Promise.reject(new Error("offline"));

describe("buildStoryFiles: nu mai rămâne pe „Pregătesc…”", () => {
  it("fonturi + chunk qrcode agățate → PNG-urile ies în QR_TIMEOUT_MS (în paralel, nu adunat), fără QR, cu linkul scris", async () => {
    const dom = stubCanvasDom({ fonts: never() });
    const s = watch(buildStoryFiles(SLIDES, "Wrapped · Test", { loadQr: () => never<QrLib>() }));
    await vi.advanceTimersByTimeAsync(QR_TIMEOUT_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.done).toBe(true);
    expect(s.value?.map((f) => f.name)).toEqual(["wrapped-intro.png", "wrapped-mosh.png"]);
    expect(dom.texts().filter((t) => t === "x.test/wrapped")).toHaveLength(2); // linkul, scris pe fiecare PNG
    expect(dom.images()).toBe(0); // fără QR
    expect(vi.getTimerCount()).toBe(0);
  });

  it("doar fonturile agățate → după FONTS_TIMEOUT_MS desenează cu QR, apoi îl închide", async () => {
    const bmp = stubQrPipeline();
    const dom = stubCanvasDom({ fonts: never() });
    const s = watch(buildStoryFiles(SLIDES, "", { loadQr: async () => qrLib() }));
    await vi.advanceTimersByTimeAsync(FONTS_TIMEOUT_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.value).toHaveLength(2);
    expect(dom.drawn(bmp)).toBe(2); // QR-ul în colț, pe ambele PNG-uri
    await vi.advanceTimersByTimeAsync(0);
    expect(bmp.close).toHaveBeenCalledOnce();
  });

  it("toBlob care nu mai răspunde → se oprește după BLOB_TIMEOUT_MS cu ce are, fără să-l mai încerce pe restul", async () => {
    const dom = stubCanvasDom({ toBlob: () => undefined });
    const s = watch(buildStoryFiles(SLIDES, "", { loadQr: offline }));
    await vi.advanceTimersByTimeAsync(BLOB_TIMEOUT_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s).toEqual({ done: true, value: [] });
    expect(dom.toBlob).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("toBlob blocat cu QR gata → ieșirea mai devreme închide și QR-ul (finally), nu-l lasă în memorie", async () => {
    const bmp = stubQrPipeline();
    const dom = stubCanvasDom({ toBlob: () => undefined });
    const s = watch(buildStoryFiles(SLIDES, "", { loadQr: async () => qrLib() }));
    await vi.advanceTimersByTimeAsync(BLOB_TIMEOUT_MS);
    expect(s).toEqual({ done: true, value: [] });
    expect(dom.drawn(bmp)).toBe(1); // primul slide a apucat să fie desenat cu QR
    await vi.advanceTimersByTimeAsync(0);
    expect(bmp.close).toHaveBeenCalledOnce();
  });

  it("toBlob lent, dar viu (Chrome pe Android: până la 4 s + 9 s în idle, apoi forțat) → nu e tăiat, ies toate PNG-urile", async () => {
    // canvas_async_blob_creator.cc: PNG-ul se encodează în idle pe firul principal (cu story-ul animat alături);
    // pe Android, Chrome îl forțează abia după 4 s (start) + 9 s (complete), apoi encodează restul pe loc
    const SLOW_MS = 4000 + 9000 + 1500;
    const dom = stubCanvasDom({ toBlob: (cb) => void setTimeout(() => cb(new Blob(["png"])), SLOW_MS) });
    const s = watch(buildStoryFiles(SLIDES, "", { loadQr: offline }));
    await vi.advanceTimersByTimeAsync(SLIDES.length * SLOW_MS + 1);
    expect(s.value?.map((f) => f.name)).toEqual(["wrapped-intro.png", "wrapped-mosh.png"]);
    expect(dom.toBlob).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("toBlob → null (eșec de encodare) sare doar slide-ul ăla, ca înainte", async () => {
    let n = 0;
    stubCanvasDom({ toBlob: (cb) => cb(n++ === 0 ? null : new Blob(["png"])) });
    const files = await buildStoryFiles(SLIDES, "", { loadQr: offline });
    expect(files.map((f) => f.name)).toEqual(["wrapped-mosh.png"]);
  });

  it("cardul-rezumat iese și el fără QR, cu linkul scris (drawSummary)", async () => {
    const dom = stubCanvasDom();
    const outro: SlideData = {
      key: "outro",
      title: "Pe anul viitor",
      big: "Pa!",
      summary: { festival: "Test", persona: "Raver", topSets: ["Artist A"], stats: [{ label: "Ore", value: "11h 20m" }] },
    };
    const files = await buildStoryFiles([outro], "", { loadQr: offline });
    expect(files.map((f) => f.name)).toEqual(["wrapped-outro.png", "wrapped-rezumat.png"]);
    expect(dom.texts().filter((t) => t === "x.test/wrapped")).toHaveLength(2);
    expect(dom.images()).toBe(0);
  });
});

describe("buildCrewAwardsFile (F14): aceleași plafoane", () => {
  const crewCard: CrewAwardsCard = {
    festival: "Test",
    crewName: "Gașca de test",
    crewSetLine: null,
    awards: [{ title: "Premiul serii", who: "Ana", isMe: false, value: "3", valueLabel: "seturi", reason: "", source: "rule" }],
    nominees: [],
    ai: false,
    demo: true,
    nextEdition: "2027",
    code: "DEMO42",
  };

  it("fonturi + chunk qrcode agățate → PNG-ul iese în QR_TIMEOUT_MS, fără QR", async () => {
    const dom = stubCanvasDom({ fonts: never() });
    const s = watch(buildCrewAwardsFile(crewCard, { loadQr: () => never<QrLib>() }));
    await vi.advanceTimersByTimeAsync(QR_TIMEOUT_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.value?.name).toBe("premiile-gastii-DEMO42.png");
    expect(dom.images()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("toBlob care nu mai răspunde → null după BLOB_TIMEOUT_MS (butonul nu mai așteaptă la nesfârșit)", async () => {
    stubCanvasDom({ toBlob: () => undefined });
    const s = watch(buildCrewAwardsFile(crewCard, { loadQr: offline }));
    await vi.advanceTimersByTimeAsync(BLOB_TIMEOUT_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s).toEqual({ done: true, value: null });
  });
});
