// Rezultate oneste din lib/share: UI-ul nu mai spune „Salvat.” când nu s-a salvat nimic (W2/W7),
// share-ul de fișiere trimite doar fișierele (S1), iar invitația dă mereu linkul utilizatorului (S2).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isInAppBrowser, SAVE_HINT, saveToPhotos, shareFiles, shareInvite } from "@/lib/share";

const png = (name = "wrapped-intro.png") => new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const IG_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 350.0.0.0.0 Android";
const IG_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0";
const GENERIC_WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0 Mobile Safari/537.36";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";

type El = { href: string; download: string; value: string; click: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn>; select: ReturnType<typeof vi.fn>; setAttribute: ReturnType<typeof vi.fn>; style: Record<string, string> };
let els: El[];
let execCommand: ReturnType<typeof vi.fn>;

function stubDom({ copyOk = false }: { copyOk?: boolean } = {}) {
  els = [];
  execCommand = vi.fn(() => copyOk);
  vi.stubGlobal("document", {
    createElement: () => {
      const e: El = { href: "", download: "", value: "", click: vi.fn(), remove: vi.fn(), select: vi.fn(), setAttribute: vi.fn(), style: {} };
      els.push(e);
      return e;
    },
    body: { appendChild: vi.fn() },
    execCommand,
  });
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse"), media: q }));
  vi.stubGlobal("location", { origin: "https://wrapped.test" });
}
const anchors = () => els.filter((e) => e.download);

beforeEach(() => stubDom());
afterEach(() => vi.unstubAllGlobals());

describe("isInAppBrowser", () => {
  it("recunoaște browserele din aplicații și WebView-urile Android", () => {
    expect(isInAppBrowser(IG_ANDROID)).toBe(true);
    expect(isInAppBrowser(IG_IOS)).toBe(true);
    expect(isInAppBrowser(GENERIC_WEBVIEW)).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 ... [FBAN/FBIOS;FBAV/450.0]")).toBe(true);
    expect(isInAppBrowser(IPHONE)).toBe(false);
    expect(isInAppBrowser(CHROME_ANDROID)).toBe(false);
  });
});

describe("shareFiles (S1)", () => {
  it("trimite DOAR fișierele: unele ținte iau textul și aruncă poza (tehnic-verificat §5)", async () => {
    const share = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { userAgent: IPHONE, share, canShare: () => true });
    const files = [png()];
    await expect(shareFiles(files, "Wrapped-ul meu")).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ files });
  });
});

describe("saveToPhotos: rezultate oneste (W2/W7)", () => {
  it("Instagram pe Android (WebView, fără navigator.share) → NU descarcă (blob: nu ajunge în galerie), «unsupported»", async () => {
    vi.stubGlobal("navigator", { userAgent: IG_ANDROID });
    const p = saveToPhotos([png()]);
    expect(p.via).toBe("inapp");
    await expect(p).resolves.toBe("unsupported");
    expect(anchors()).toHaveLength(0);
  });

  it("browser din aplicație pe iOS, foaia refuză (gest pierdut) → «unsupported», fără descărcare", async () => {
    vi.stubGlobal("navigator", {
      userAgent: IG_IOS,
      share: () => Promise.reject(new DOMException("x", "NotAllowedError")),
      canShare: () => true,
    });
    const p = saveToPhotos([png()]);
    expect(p.via).toBe("sheet");
    await expect(p).resolves.toBe("unsupported");
    expect(anchors()).toHaveLength(0);
  });

  it("Chrome pe Android (nu din aplicație) → descarcă în continuare", async () => {
    vi.stubGlobal("navigator", { userAgent: CHROME_ANDROID });
    const p = saveToPhotos([png()]);
    expect(p.via).toBe("download");
    await expect(p).resolves.toBe("downloaded");
    expect(anchors()).toHaveLength(1);
  });

  it("hint-ul pentru browserele din aplicații trimite în Safari/Chrome", () => {
    expect(SAVE_HINT.inapp).toMatch(/Safari/);
    expect(SAVE_HINT.inapp).toMatch(/Chrome/);
  });
});

describe("shareInvite (S2): utilizatorul primește mereu linkul", () => {
  const URL_ = "https://wrapped.test/wrapped?ref=abc";

  it("expune linkul sincron (pentru afișare)", () => {
    vi.stubGlobal("navigator", { userAgent: IG_ANDROID });
    const p = shareInvite("abc", "hai");
    expect(p.url).toBe(URL_);
  });

  it("fără share, clipboard refuzat, execCommand refuzat → «failed» (nu «cancelled», care e tăcut)", async () => {
    vi.stubGlobal("navigator", { userAgent: IG_ANDROID, clipboard: { writeText: () => Promise.reject(new Error("denied")) } });
    const p = shareInvite("abc", "hai");
    await expect(p).resolves.toBe("failed");
    expect(p.url).toBe(URL_);
  });

  it("clipboard refuzat → încearcă execCommand('copy') → «copied»", async () => {
    stubDom({ copyOk: true });
    vi.stubGlobal("navigator", { userAgent: IG_ANDROID, clipboard: { writeText: () => Promise.reject(new Error("denied")) } });
    await expect(shareInvite("abc", "hai")).resolves.toBe("copied");
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(els.some((e) => e.value === URL_)).toBe(true);
  });

  it("fără navigator.clipboard → execCommand('copy')", async () => {
    stubDom({ copyOk: true });
    vi.stubGlobal("navigator", { userAgent: IG_ANDROID });
    await expect(shareInvite("abc", "hai")).resolves.toBe("copied");
  });

  it("execCommand aruncă → «failed», nu crapă", async () => {
    stubDom();
    execCommand.mockImplementation(() => {
      throw new Error("nope");
    });
    vi.stubGlobal("navigator", { userAgent: IG_ANDROID });
    await expect(shareInvite("abc", "hai")).resolves.toBe("failed");
  });

  it("clipboard merge → «copied»", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { userAgent: CHROME_ANDROID, clipboard: { writeText } });
    await expect(shareInvite("abc", "hai")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(URL_);
  });

  it("utilizatorul închide foaia → «cancelled» (tăcut, e alegerea lui)", async () => {
    vi.stubGlobal("navigator", { userAgent: IPHONE, share: () => Promise.reject(new DOMException("x", "AbortError")) });
    await expect(shareInvite("abc", "hai")).resolves.toBe("cancelled");
  });

  it("foaia eșuează (nu abort) → cade pe copiere", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", {
      userAgent: IPHONE,
      share: () => Promise.reject(new DOMException("x", "NotAllowedError")),
      clipboard: { writeText },
    });
    await expect(shareInvite("abc", "hai")).resolves.toBe("copied");
  });
});
