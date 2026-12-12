import { describe, it, expect } from "vitest";
import { parseExifDate, pickCapturedAt } from "@/lib/media/readTime";

describe("parseExifDate", () => {
  it("fără offset → +03:00", () =>
    expect(parseExifDate("2026:07:09 22:40:00")?.toISOString()).toBe("2026-07-09T19:40:00.000Z"));
  it("cu OffsetTimeOriginal", () =>
    expect(parseExifDate("2026:07:09 22:40:00", "+02:00")?.toISOString()).toBe("2026-07-09T20:40:00.000Z"));
  it("gunoi → null", () => {
    expect(parseExifDate("0000:00:00 00:00:00")).toBeNull();
    expect(parseExifDate(undefined)).toBeNull();
  });
});

describe("pickCapturedAt", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  const july = new Date("2026-07-09T19:40:00Z");
  it("clip: creationTime = momentul selecției → trece la lastModified", () => {
    const r = pickCapturedAt({ kind: "video", meta: new Date("2026-12-12T11:59:30Z"), lastModified: july.getTime(), now });
    expect(r).toEqual({ capturedAt: july, timeSource: "file-modified" });
  });
  it("clip: ora din metadate bună → video-meta", () => {
    const r = pickCapturedAt({ kind: "video", meta: july, lastModified: now.getTime(), now });
    expect(r.timeSource).toBe("video-meta");
  });
  it("poză: EXIF are prioritate", () => {
    const r = pickCapturedAt({ kind: "photo", meta: july, lastModified: 0, now });
    expect(r).toEqual({ capturedAt: july, timeSource: "exif" });
  });
  it("lastModified = acum (selecția) → none", () => {
    const r = pickCapturedAt({ kind: "photo", meta: null, lastModified: now.getTime() - 5000, now });
    expect(r).toEqual({ capturedAt: null, timeSource: "none" });
  });
});
