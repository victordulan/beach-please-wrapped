import { describe, expect, it } from "vitest";
import { createRateLimiter, hitAll } from "@/lib/ai/rateLimit";

function clock(start = 0) {
  let t = start;
  return { now: () => t, set: (v: number) => (t = v) };
}

describe("createRateLimiter (fereastră glisantă)", () => {
  it("lasă `limit` cereri în fereastră, o refuză pe următoarea și spune cât să aștepte", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.hit("a")).toEqual({ ok: true, remaining: 2 });
    c.set(400);
    expect(rl.hit("a")).toEqual({ ok: true, remaining: 1 });
    c.set(800);
    expect(rl.hit("a")).toEqual({ ok: true, remaining: 0 });
    c.set(900);
    expect(rl.hit("a")).toEqual({ ok: false, retryAfterMs: 100 });
  });

  it("e glisantă: când expiră cea mai veche cerere, intră exact una nouă (nu se resetează tot)", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    for (const t of [0, 400, 800]) {
      c.set(t);
      rl.hit("a");
    }
    c.set(1000);
    expect(rl.hit("a").ok).toBe(true); // cea de la 0 a ieșit din fereastră
    c.set(1100);
    expect(rl.hit("a")).toEqual({ ok: false, retryAfterMs: 300 }); // 400 + 1000 − 1100
  });

  it("cheile sunt independente", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.hit("a").ok).toBe(true);
    expect(rl.hit("a").ok).toBe(false);
    expect(rl.hit("b").ok).toBe(true);
  });

  it("cererile refuzate nu se numără (cine insistă nu se blochează la nesfârșit)", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.hit("a");
    c.set(10);
    rl.hit("a");
    for (let t = 20; t < 1000; t += 50) {
      c.set(t);
      expect(rl.hit("a").ok).toBe(false);
    }
    c.set(1000);
    expect(rl.hit("a").ok).toBe(true);
  });

  it("memorie mărginită: peste maxKeys iese cheia folosită cel mai demult", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000, now: c.now, maxKeys: 2 });
    rl.hit("a");
    rl.hit("b");
    rl.hit("a"); // refuzată, dar „a” devine cea mai recentă
    rl.hit("c"); // scoate „b”
    expect(rl.size()).toBe(2);
    expect(rl.hit("a").ok).toBe(false); // „a” e încă ținută minte
    expect(rl.hit("b").ok).toBe(true); // „b” a fost uitată
  });

  it("folosește Date.now dacă nu primește ceas", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.hit("x").ok).toBe(true);
    const r = rl.hit("x");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.retryAfterMs).toBeGreaterThan(59_000);
  });
});

describe("check() și hitAll(): toate limitele sau niciuna", () => {
  it("check() spune dacă mai e loc, fără să numere", () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.check("a")).toEqual({ ok: true, remaining: 1 });
    expect(rl.check("a")).toEqual({ ok: true, remaining: 1 });
    expect(rl.hit("a")).toEqual({ ok: true, remaining: 0 });
    c.set(300);
    expect(rl.check("a")).toEqual({ ok: false, retryAfterMs: 700 });
    c.set(1000);
    expect(rl.check("a").ok).toBe(true); // fereastra a trecut
  });

  it("un refuz al bugetului global nu consumă limita telefonului", () => {
    const c = clock();
    const device = createRateLimiter({ limit: 5, windowMs: 1000, now: c.now });
    const global = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    const both = () => hitAll([[device, "d"], [global, "all"]]);
    expect(both()).toEqual({ ok: true, remaining: 0 });
    for (let i = 0; i < 10; i++) expect(both().ok).toBe(false);
    expect(device.check("d")).toEqual({ ok: true, remaining: 4 }); // doar cererea care a trecut s-a numărat
  });

  it("un refuz pe oră nu consumă bugetul pe minut", () => {
    const c = clock();
    const minute = createRateLimiter({ limit: 3, windowMs: 60_000, now: c.now });
    const hour = createRateLimiter({ limit: 1, windowMs: 3_600_000, now: c.now });
    expect(hitAll([[minute, "all"], [hour, "all"]]).ok).toBe(true);
    c.set(61_000);
    for (let i = 0; i < 5; i++) expect(hitAll([[minute, "all"], [hour, "all"]]).ok).toBe(false);
    expect(minute.check("all")).toEqual({ ok: true, remaining: 3 });
  });

  it("refuzat de mai multe limite → cel mai lung retryAfter", () => {
    const c = clock();
    const minute = createRateLimiter({ limit: 1, windowMs: 60_000, now: c.now });
    const hour = createRateLimiter({ limit: 1, windowMs: 3_600_000, now: c.now });
    hitAll([[minute, "all"], [hour, "all"]]);
    c.set(1000);
    expect(hitAll([[minute, "all"], [hour, "all"]])).toEqual({ ok: false, retryAfterMs: 3_599_000 });
  });

  it("toate trec → fiecare numără o dată; remaining = cel mai mic", () => {
    const c = clock();
    const a = createRateLimiter({ limit: 5, windowMs: 1000, now: c.now });
    const b = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(hitAll([[a, "k"], [b, "k"]])).toEqual({ ok: true, remaining: 1 });
    expect(a.check("k")).toEqual({ ok: true, remaining: 4 });
    expect(b.check("k")).toEqual({ ok: true, remaining: 1 });
  });
});
