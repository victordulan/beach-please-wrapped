import { describe, expect, it } from "vitest";
import { MAX_IMAGE_B64, MAX_IMAGES, clientIp, imagesProblem, isJpegBase64, readBodyCapped } from "@/lib/ai/guards";

// Un JPEG adevărat începe cu FF D8 FF → în base64 „/9j/”.
const jpeg = (chars = 1000) => "/9j/" + "A".repeat(chars - 4);

function req(body: string | ReadableStream<Uint8Array>, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/analyze", {
    method: "POST",
    body,
    headers,
    // @ts-expect-error: Node cere duplex pentru body de tip stream
    duplex: "half",
  });
}

describe("clientIp", () => {
  it("ia prima adresă din x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" }))).toBe("203.0.113.7");
  });
  it("cade pe x-real-ip, apoi pe „unknown”", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
    expect(clientIp(new Headers({ "x-forwarded-for": "" }))).toBe("unknown");
  });
  it("taie valorile absurd de lungi", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "x".repeat(500) })).length).toBeLessThanOrEqual(64);
  });
});

describe("readBodyCapped", () => {
  it("citește un body mic", async () => {
    expect(await readBodyCapped(req('{"a":"ă"}'), 100)).toEqual({ ok: true, text: '{"a":"ă"}', bytes: 10 });
  });

  it("refuză din Content-Length, fără să citească", async () => {
    const r = req("{}", { "content-length": "999999" });
    expect(await readBodyCapped(r, 1000)).toEqual({ ok: false, reason: "too_large" });
  });

  it("refuză un body prea mare chiar fără Content-Length (citit pe bucăți, se oprește la limită)", async () => {
    let pulled = 0;
    const chunk = new Uint8Array(1024).fill(65);
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled++;
        if (pulled > 1000) c.close();
        else c.enqueue(chunk);
      },
    });
    expect(await readBodyCapped(req(stream), 4096)).toEqual({ ok: false, reason: "too_large" });
    expect(pulled).toBeLessThan(20); // nu a tras tot megabyte-ul
  });

  it("body gol → empty", async () => {
    expect(await readBodyCapped(new Request("http://localhost/", { method: "POST" }), 100)).toEqual({ ok: false, reason: "empty" });
  });
});

describe("isJpegBase64", () => {
  it("acceptă base64 JPEG, cu sau fără prefixul data:", () => {
    expect(isJpegBase64(jpeg())).toBe(true);
    expect(isJpegBase64("data:image/jpeg;base64," + jpeg())).toBe(true);
  });
  it("refuză PNG, text, base64 stricat sau alt prefix", () => {
    expect(isJpegBase64("iVBORw0KGgo" + "A".repeat(989))).toBe(false); // PNG
    expect(isJpegBase64("data:image/png;base64," + jpeg())).toBe(false);
    expect(isJpegBase64("/9j/ nu e base64!")).toBe(false);
    expect(isJpegBase64("/9j/AAA")).toBe(false); // lungimea nu e multiplu de 4
    expect(isJpegBase64("")).toBe(false);
  });
  it("refuză peste MAX_IMAGE_B64 caractere", () => {
    expect(isJpegBase64(jpeg(MAX_IMAGE_B64))).toBe(true);
    expect(isJpegBase64(jpeg(MAX_IMAGE_B64 + 4))).toBe(false);
  });
});

describe("imagesProblem", () => {
  it("null pentru 1–24 de JPEG-uri valide", () => {
    expect(imagesProblem([jpeg()])).toBeNull();
    expect(imagesProblem(Array(MAX_IMAGES).fill(jpeg()))).toBeNull();
  });
  it("prea multe sau niciuna → too_many / no_images", () => {
    expect(imagesProblem(Array(MAX_IMAGES + 1).fill(jpeg()))).toBe("too_many_images");
    expect(imagesProblem([])).toBe("no_images");
  });
  it("o singură poză greșită strică tot lotul", () => {
    expect(imagesProblem([jpeg(), "iVBORw0KGgo="])).toBe("bad_image");
    expect(imagesProblem([jpeg(), jpeg(MAX_IMAGE_B64 + 4)])).toBe("bad_image");
  });
});
