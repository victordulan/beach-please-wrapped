// lib/realtime.ts legat de un client Supabase fals: trimiteri fără SUBSCRIBED, rețea care pică, canal închis,
// revenire online, plus modul fără Supabase (variabile lipsă). Nimic nu are voie să arunce spre UI.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SubStatus } from "@/lib/realtimeLink";

type Handler = (m: { payload?: unknown }) => void;

function fakeSupabase() {
  class Ch {
    handlers: { event: string; cb: Handler }[] = [];
    statusCb: ((s: SubStatus) => void) | null = null;
    httpSend = vi.fn(async (_event: string, _payload: unknown, _o?: unknown) => ({ success: true }));
    constructor(public topic: string) {}
    on(_t: string, f: { event: string }, cb: Handler) {
      this.handlers.push({ event: f.event, cb });
      return this;
    }
    subscribe(cb: (s: SubStatus) => void) {
      this.statusCb = cb;
      return this;
    }
    emit(s: SubStatus) {
      this.statusCb?.(s);
    }
    deliver(event: string, payload: unknown) {
      for (const h of this.handlers) if (h.event === event) h.cb({ payload });
    }
  }
  const byTopic = new Map<string, Ch>();
  const created: Ch[] = [];
  const client = {
    channel: vi.fn((topic: string) => {
      let c = byTopic.get(topic);
      if (!c) {
        c = new Ch(topic);
        byTopic.set(topic, c);
        created.push(c);
      }
      return c;
    }),
    removeChannel: vi.fn(async (c: Ch) => {
      byTopic.delete(c.topic);
      return "ok";
    }),
  };
  const subscribed = (topic: string) => created.filter((c) => c.topic === topic && c.statusCb);
  return { client, created, subscribed, sender: (topic: string) => client.channel(topic) };
}

async function load(sb: ReturnType<typeof fakeSupabase> | null) {
  vi.resetModules();
  vi.doMock("@/lib/supabase", () => ({ supabase: sb ? sb.client : null }));
  return import("@/lib/realtime");
}

const score = (s: number) => ({ deviceId: "dev1", nickname: "Ana", score: s, peakG: 2, at: 1 });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/supabase");
});

describe("realtime cu Supabase", () => {
  it("publishScore cu crew: pe broadcast pleacă id-ul de grup (sha256), nu codul (cheia de citire, review)", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ABC234"));
    const group = [...new Uint8Array(digest)].slice(0, 4).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    await rt.publishScore({ ...score(40), crew: { code: "ABC234", name: "Masa 4" } });
    await rt.publishScore({ ...score(41), crew: { code: "ABC234", name: "ABC234" } }); // crew fără nume: myCrews dă codul
    const sent = sb.sender("mosh").httpSend.mock.calls.map((c) => (c[1] as { crew: unknown }).crew);
    expect(sent).toEqual([
      { code: group, name: "Masa 4" },
      { code: group, name: "" },
    ]);
    expect(JSON.stringify(sent)).not.toContain("ABC234");
  });

  it("publishScore merge fără SUBSCRIBED (httpSend prin REST) → starea devine live", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const st: string[] = [];
    rt.onRealtimeStatus((s) => st.push(s));
    await expect(rt.publishScore(score(40))).resolves.toBe(true);
    expect(sb.sender("mosh").httpSend).toHaveBeenCalledWith("score", score(40), { timeout: 4000 });
    expect(st).toEqual(["connecting", "live"]);
  });

  it("rețeaua pică la trimitere: fără excepții, connecting → offline după 3 eșecuri, live la revenire", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const ch = sb.sender("mosh");
    ch.httpSend.mockRejectedValue(new TypeError("Failed to fetch"));
    const st: string[] = [];
    rt.onRealtimeStatus((s) => st.push(s));
    for (let i = 0; i < 3; i++) await expect(rt.publishScore(score(10 + i))).resolves.toBe(false);
    expect(st).toEqual(["connecting", "offline"]);
    ch.httpSend.mockResolvedValue({ success: true });
    await rt.publishScore(score(50));
    expect(st.at(-1)).toBe("live");
  });

  it("onScores: eticheta de crew trece curățată; una invalidă devine null, iar fără ea câmpul lipsește", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const got: unknown[] = [];
    rt.onScores((p) => got.push(p.crew));
    const ch = sb.subscribed("mosh")[0];
    ch.emit("SUBSCRIBED");
    ch.deliver("score", { ...score(50), crew: { code: "ab3k7q", name: "Masa 4" } });
    ch.deliver("score", { ...score(50), crew: { code: "x", name: "Masa 4" } });
    ch.deliver("score", score(50));
    expect(got).toEqual([{ code: "AB3K7Q", name: "Masa 4" }, null, undefined]);
  });

  it("onNowPlaying: după CLOSED se reabonează singur, iar melodiile noi ajung", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const songs: unknown[] = [];
    const off = rt.onNowPlaying((p) => songs.push(p));
    const first = sb.subscribed("stage")[0];
    first.emit("SUBSCRIBED");
    expect(rt.realtimeStatus()).toBe("live");
    first.emit("CLOSED");
    expect(sb.client.removeChannel).toHaveBeenCalledWith(first);
    expect(rt.realtimeStatus()).toBe("connecting");
    await vi.advanceTimersByTimeAsync(1250); // backoff 1 s ± 25%
    const second = sb.subscribed("stage")[1];
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    second.emit("SUBSCRIBED");
    second.deliver("now_playing", { artist: "A", title: "T", startedAt: 5 });
    second.deliver("now_playing", { nope: true }); // invalid → ignorat
    expect(songs).toEqual([{ artist: "A", title: "T", startedAt: 5 }]);
    off();
    expect(sb.client.removeChannel).toHaveBeenCalledWith(second);
  });

  it("două onScores pe aceeași pagină (/stage + overlay-ul B) împart o abonare: ambele primesc și după reconectare (M1)", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const a: number[] = [];
    const b: number[] = [];
    const offA = rt.onScores((p) => a.push(p.score));
    const offB = rt.onScores((p) => b.push(p.score));
    expect(sb.subscribed("mosh")).toHaveLength(1);
    const first = sb.subscribed("mosh")[0];
    expect(first.handlers).toHaveLength(1); // un singur .on() pe canal, nu câte unul per ascultător
    first.emit("SUBSCRIBED");
    first.deliver("score", score(10));
    first.emit("CHANNEL_ERROR"); // blip de Wi-Fi
    await vi.advanceTimersByTimeAsync(1250);
    const second = sb.subscribed("mosh")[1];
    expect(second).toBeDefined();
    second.emit("SUBSCRIBED");
    second.deliver("score", score(20));
    expect(a).toEqual([10, 20]);
    expect(b).toEqual([10, 20]);
    // B oprit: overlay-ul pleacă, clasamentul rămâne abonat, fără să închidă canalul
    offB();
    expect(sb.client.removeChannel).not.toHaveBeenCalledWith(second);
    expect(rt.realtimeStatus()).toBe("live");
    second.deliver("score", score(30));
    expect(a).toEqual([10, 20, 30]);
    expect(b).toEqual([10, 20]);
    offB(); // dublu off: nu închide abonarea celuilalt
    expect(sb.client.removeChannel).not.toHaveBeenCalledWith(second);
    offA();
    expect(sb.client.removeChannel).toHaveBeenCalledWith(second);
    // pornit din nou după ce toți au plecat: abonare nouă
    const c: number[] = [];
    rt.onScores((p) => c.push(p.score));
    await vi.advanceTimersByTimeAsync(1250);
    sb.subscribed("mosh").at(-1)!.emit("SUBSCRIBED");
    sb.subscribed("mosh").at(-1)!.deliver("score", score(40));
    expect(c).toEqual([40]);
  });

  it("onNowPlaying: textul e validat (≤ 80, fără caractere de control, fără HTML); gol sau null = oprit (AI2, M3)", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const songs: unknown[] = [];
    rt.onNowPlaying((p) => songs.push(p));
    const ch = sb.subscribed("stage")[0];
    ch.emit("SUBSCRIBED");
    ch.deliver("now_playing", { artist: "Ar\u0000tist\u202E", title: "<b>Hit</b>\u0007 " + "x".repeat(300), startedAt: 7 });
    const got = songs[0] as { artist: string; title: string; startedAt: number };
    expect(got.artist).toBe("Artist");
    expect(got.title.startsWith("Hit x")).toBe(true);
    expect(Array.from(got.title).length).toBeLessThanOrEqual(80);
    expect(got.title).not.toMatch(/[<>\u0000-\u001f]/);
    expect(got.startedAt).toBe(7);
    ch.deliver("now_playing", { artist: "A", title: "<script>alert(1)</script>Ok <3", startedAt: 1 });
    expect((songs[1] as { title: string }).title).toBe("alert(1)Ok 3");
    ch.deliver("now_playing", { artist: 5, title: "T", startedAt: 1 }); // tip greșit → ignorat
    ch.deliver("now_playing", { title: ["T"] }); // tip greșit → ignorat
    expect(songs).toHaveLength(2);
    ch.deliver("now_playing", { artist: "", title: "", startedAt: 9 }); // operatorul a apăsat „Oprește”
    ch.deliver("now_playing", { artist: "A", title: "<i></i>  \u0007" }); // nimic după curățare → oprit
    ch.deliver("now_playing", null);
    expect(songs.slice(2)).toEqual([null, null, null]);
  });

  it("onNowPlaying: 200 KB de „<a” fără „>” se curăță repede (ReDoS pe topicul public)", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const songs: unknown[] = [];
    rt.onNowPlaying((p) => songs.push(p));
    const ch = sb.subscribed("stage")[0];
    ch.emit("SUBSCRIBED");
    const evil = "<a".repeat(100_000); // 200 KB, niciun „>”: regex-ul de etichete era pătratic aici
    const t0 = process.hrtime.bigint();
    ch.deliver("now_playing", { artist: evil, title: evil, startedAt: 3 });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    expect(ms).toBeLessThan(50);
    expect(songs[0]).toEqual({ artist: "a".repeat(80), title: "a".repeat(80), startedAt: 3 });
  });

  it("publishNowPlaying(null) trimite „oprit” (titlu gol), ca telefoanele să șteargă melodia (M3)", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    vi.setSystemTime(1234);
    await expect(rt.publishNowPlaying(null)).resolves.toBe(true);
    expect(sb.sender("stage").httpSend).toHaveBeenCalledWith("now_playing", { artist: "", title: "", startedAt: 1234 }, { timeout: 4000 });
  });

  it("offline: nu trimite nimic, păstrează doar ultimul scor; la evenimentul „online” îl trimite", async () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
    const nav = { onLine: false };
    vi.stubGlobal("navigator", nav);
    const sb = fakeSupabase();
    const rt = await load(sb);
    const st: string[] = [];
    rt.onRealtimeStatus((s) => st.push(s));
    void rt.publishScore(score(20));
    const last = rt.publishScore(score(30));
    expect(sb.sender("mosh").httpSend).not.toHaveBeenCalled();
    expect(st).toEqual(["offline"]);
    nav.onLine = true;
    window.dispatchEvent(new Event("online"));
    await expect(last).resolves.toBe(true);
    expect(sb.sender("mosh").httpSend.mock.calls.map((c) => c[1])).toEqual([score(30)]);
    expect(st.at(-1)).toBe("live");
  });

  it("tab-ul revine din fundal → abonarea căzută se reface imediat, fără să aștepte backoff-ul", async () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: "hidden" });
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", doc);
    const sb = fakeSupabase();
    const rt = await load(sb);
    rt.onNowPlaying(() => {});
    const first = sb.subscribed("stage")[0];
    first.emit("SUBSCRIBED");
    for (let i = 0; i < 4; i++) {
      sb.subscribed("stage").at(-1)!.emit("CHANNEL_ERROR");
      await vi.advanceTimersByTimeAsync(20_000);
    }
    const n = sb.subscribed("stage").length;
    sb.subscribed("stage").at(-1)!.emit("CHANNEL_ERROR"); // următoarea încercare abia peste ~15 s
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(sb.subscribed("stage").length).toBe(n + 1);
  });
});

describe("realtime fără Supabase (variabile lipsă)", () => {
  it("starea e offline, nimic nu aruncă, publish/listen merg local", async () => {
    const rt = await load(null);
    expect(rt.realtimeAvailable()).toBe(false);
    expect(rt.realtimeStatus()).toBe("offline");
    const st: string[] = [];
    const offStatus = rt.onRealtimeStatus((s) => st.push(s));
    expect(st).toEqual(["offline"]);
    await expect(rt.publishScore(score(10))).resolves.toBe(true);
    const off = rt.onNowPlaying(() => {});
    expect(() => off()).not.toThrow();
    offStatus();
  });
});
