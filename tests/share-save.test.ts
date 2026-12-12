// „Salvează” pe telefon: foaia nativă de share (are „Salvează imaginea” → Poze), nu <a download> (pe iPhone → Fișiere).
// Fallback la descărcare unde foaia nu poate primi fișiere (browsere din aplicații, desktop).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAVE_HINT, saveToPhotos } from "@/lib/share";

const png = (name = "wrapped-mosh.png") => new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });

type Anchor = { href: string; download: string; click: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
let anchors: Anchor[];

function stubDom({ coarse = true }: { coarse?: boolean } = {}) {
  anchors = [];
  vi.stubGlobal("document", {
    createElement: () => {
      const a: Anchor = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
      anchors.push(a);
      return a;
    },
    body: { appendChild: vi.fn() },
  });
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse") ? coarse : false, media: q }));
}

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";

// implicit: iPhone (singurul loc unde foaia de share e calea spre Poze)
function stubNavigator(nav: { share?: unknown; canShare?: unknown; userAgent?: string }) {
  vi.stubGlobal("navigator", { userAgent: IPHONE, ...nav });
}

beforeEach(() => stubDom());
afterEach(() => vi.unstubAllGlobals());

describe("saveToPhotos", () => {
  it("telefon cu share de fișiere → deschide foaia SINCRON, doar cu fișierele (fără text: iOS ascunde „Salvează imaginea”)", async () => {
    const share = vi.fn(() => Promise.resolve());
    stubNavigator({ share, canShare: () => true });
    const files = [png()];
    const p = saveToPhotos(files);
    // fără await înainte de navigator.share: Safari pierde gestul utilizatorului
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ files });
    expect(p.via).toBe("sheet");
    await expect(p).resolves.toBe("sheet");
    expect(anchors).toHaveLength(0);
  });

  it("canShare({files}) = false (browser din aplicație) → descarcă, fără foaie", async () => {
    const share = vi.fn(() => Promise.resolve());
    stubNavigator({ share, canShare: () => false });
    const p = saveToPhotos([png("a.png"), png("b.png")]);
    expect(share).not.toHaveBeenCalled();
    expect(p.via).toBe("download");
    await expect(p).resolves.toBe("downloaded");
    expect(anchors.map((a) => a.download)).toEqual(["a.png", "b.png"]);
    expect(anchors.every((a) => a.click.mock.calls.length === 1)).toBe(true);
  });

  it("fără navigator.share → descarcă", async () => {
    stubNavigator({});
    const p = saveToPhotos([png()]);
    expect(p.via).toBe("download");
    await expect(p).resolves.toBe("downloaded");
    expect(anchors).toHaveLength(1);
  });

  it("canShare aruncă → descarcă (nu crapă click-ul)", async () => {
    stubNavigator({
      share: vi.fn(),
      canShare: () => {
        throw new TypeError("bad files");
      },
    });
    const p = saveToPhotos([png()]);
    expect(p.via).toBe("download");
    await expect(p).resolves.toBe("downloaded");
  });

  it("desktop (pointer fin) cu share → descarcă: acolo „salvează” = fișier, nu foaia sistemului", async () => {
    stubDom({ coarse: false });
    const share = vi.fn(() => Promise.resolve());
    stubNavigator({ share, canShare: () => true });
    const p = saveToPhotos([png()]);
    expect(share).not.toHaveBeenCalled();
    expect(p.via).toBe("download");
    await expect(p).resolves.toBe("downloaded");
    expect(anchors).toHaveLength(1);
  });

  it("utilizatorul închide foaia (AbortError) → „cancelled”, fără descărcare", async () => {
    stubNavigator({ share: () => Promise.reject(new DOMException("x", "AbortError")), canShare: () => true });
    await expect(saveToPhotos([png()])).resolves.toBe("cancelled");
    expect(anchors).toHaveLength(0);
  });

  it("foaia refuză (NotAllowedError: gest pierdut) → cade pe descărcare", async () => {
    stubNavigator({ share: () => Promise.reject(new DOMException("x", "NotAllowedError")), canShare: () => true });
    const p = saveToPhotos([png()]);
    expect(p.via).toBe("sheet");
    await expect(p).resolves.toBe("downloaded");
    expect(anchors).toHaveLength(1);
  });

  it("Android cu share de fișiere → descarcă: descărcarea apare oricum în galerie, foaia n-are „Salvează imaginea”", async () => {
    const share = vi.fn(() => Promise.resolve());
    stubNavigator({ share, canShare: () => true, userAgent: ANDROID });
    const p = saveToPhotos([png()]);
    expect(share).not.toHaveBeenCalled();
    expect(p.via).toBe("download");
    await expect(p).resolves.toBe("downloaded");
    expect(anchors).toHaveLength(1);
  });

  it("are un hint pentru fiecare cale", () => {
    expect(SAVE_HINT.sheet).toContain("Salvează imaginea");
    expect(SAVE_HINT.download).toMatch(/Descărcat/);
  });
});
