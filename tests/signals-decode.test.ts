import { afterEach, describe, expect, it, vi } from "vitest";
import { decode } from "@/lib/media/signals";

const file = new File([""], "p.jpg", { type: "image/jpeg" });
const bitmap = { width: 4032, height: 3024, close: () => {} } as unknown as ImageBitmap;

afterEach(() => vi.unstubAllGlobals());

describe("decode: plasă de siguranță pentru Safari (colajul nu mai iese gol)", () => {
  it("dacă opțiunile de micșorare sunt respinse, reîncearcă fără opțiuni", async () => {
    const cib = vi.fn(async (_f: Blob, opts?: ImageBitmapOptions) => {
      if (opts) throw new TypeError("resizeWidth not supported");
      return bitmap;
    });
    vi.stubGlobal("createImageBitmap", cib);
    await expect(decode(file, 1080)).resolves.toBe(bitmap);
    expect(cib).toHaveBeenCalledTimes(2);
    expect(cib.mock.calls[1]).toHaveLength(1); // a doua oară: doar fișierul
  });

  it("merge și fără resizeWidth, când nici imageOrientation nu e acceptat", async () => {
    const cib = vi.fn(async (_f: Blob, opts?: ImageBitmapOptions) => {
      if (opts) throw new TypeError("imageOrientation not supported");
      return bitmap;
    });
    vi.stubGlobal("createImageBitmap", cib);
    await expect(decode(file)).resolves.toBe(bitmap);
  });

  it("dacă merge din prima, nu reîncearcă", async () => {
    const cib = vi.fn(async () => bitmap);
    vi.stubGlobal("createImageBitmap", cib);
    await expect(decode(file, 1024)).resolves.toBe(bitmap);
    expect(cib).toHaveBeenCalledTimes(1);
  });

  it("dacă poza nu se decodează deloc, întoarce null", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("corrupt"))));
    await expect(decode(file, 1024)).resolves.toBeNull();
  });
});
