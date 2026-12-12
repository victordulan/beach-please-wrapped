// F4 Song Heat (lib/songHeat.ts): acumulatorul pe piesă de pe telefon, coada cu jitter, RPC-ul care se oprește
// singur fără SQL și legarea leneșă de onNowPlaying (abonarea comună, fără conexiune nouă). Date fictive.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHeatSender,
  createSongTracker,
  deviceHash,
  GAP_MS,
  heatArgs,
  type HeatRow,
  IDLE_MS,
  isMissingRpc,
  makeHeatRpc,
  MIN_SONG_MS,
  observeScore,
  type SendResult,
  songKey,
  STALE_SONG_MS,
} from "@/lib/songHeat";

const T0 = 1_765_000_000_000;
const A = { artist: "Artist Test", title: "Piesa Întâi", startedAt: 1 };
const B = { artist: "Artist Test", title: "Piesa a Doua", startedAt: 2 };

function tracker(opts: { qa?: () => boolean; emit?: (r: HeatRow) => void } = {}) {
  const rows: HeatRow[] = [];
  const onIdle = vi.fn();
  const t = createSongTracker({
    emit: opts.emit ?? ((r) => rows.push(r)),
    qa: opts.qa ?? (() => false),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    onIdle,
  });
  return { t, rows, onIdle };
}

/** Câte un scor la fiecare `step` ms, de la `from` până la `to` inclusiv. */
function play(t: ReturnType<typeof createSongTracker>, from: number, to: number, score: number | ((at: number) => number), step = 1000) {
  for (let at = from; at <= to; at += step) t.observe(typeof score === "function" ? score(at) : score, at);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/supabase");
});

describe("songKey", () => {
  it("artist|titlu, fără diacritice, litere mici, spații strânse; fără titlu → null", () => {
    expect(songKey("  Artist   Test ", "Piesa Întâi")).toBe("artist test|piesa intai");
    expect(songKey("Ștefan", "Țară")).toBe("stefan|tara");
    expect(songKey("", "Doar Titlu")).toBe("|doar titlu");
    expect(songKey("A|B", "C|D")).toBe("a b|c d"); // separatorul rămâne unic
    expect(songKey("Artist", "   ")).toBeNull();
    expect(songKey("Artist", "")).toBeNull();
  });

  it("fiecare parte e tăiată la 80 de caractere (pe puncte de cod, fără surogați rupți)", () => {
    const k = songKey("a".repeat(200), "😀".repeat(100))!;
    const [artist, title] = k.split("|");
    expect(Array.from(artist)).toHaveLength(80);
    expect(Array.from(title)).toHaveLength(80);
    expect(title).toBe("😀".repeat(80));
  });
});

describe("createSongTracker", () => {
  it("o sesiune: la schimbarea piesei pleacă UN rând pentru piesa veche (vârf, medie, scoruri, secunde)", () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    play(t, T0, T0 + 30_000, (at) => (at === T0 + 10_000 ? 90 : 60));
    expect(rows).toHaveLength(0); // nimic cât cântă piesa
    t.onSong(B, T0 + 31_000);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ song: "artist test|piesa intai", artist: "Artist Test", title: "Piesa Întâi", peak: 90, samples: 31, seconds: 31, qa: false });
    expect(rows[0].mean).toBe(61); // 90 ținut 1 s din 31
  });

  it("media e ponderată cu timpul: 100 ținut 1 s, apoi 0 ținut 9 s → 10, nu 50", () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    t.observe(100, T0);
    play(t, T0 + 1000, T0 + 10_000, 0);
    t.onSong(null, T0 + 10_000);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ peak: 100, mean: 10, samples: 11, seconds: 10 });
  });

  it(`o piesă auzită sub ${MIN_SONG_MS / 1000} s nu pleacă`, () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    play(t, T0, T0 + 3000, 80);
    t.onSong(B, T0 + 4000);
    expect(rows).toHaveLength(0);
  });

  it(`o pauză de peste ${GAP_MS / 1000} s între scoruri (ecran blocat) nu se numără`, () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    play(t, T0, T0 + 3000, 50); // 3 s
    play(t, T0 + 11_000, T0 + 13_000, 50); // 8 s de pauză, apoi încă 2 s
    t.onSong(null, T0 + 13_000);
    expect(rows).toHaveLength(1);
    expect(rows[0].seconds).toBe(5);
  });

  it("aceeași piesă retrimisă de /stage (la 15 s) nu închide rândul", () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    play(t, T0, T0 + 10_000, 40);
    t.onSong({ ...A, startedAt: 99 }, T0 + 10_500);
    play(t, T0 + 11_000, T0 + 20_000, 40);
    expect(rows).toHaveLength(0);
    t.onSong(B, T0 + 21_000);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ samples: 21, seconds: 21, mean: 40 });
  });

  it("„Oprește” (null) închide rândul; scorurile fără piesă nu se adună", () => {
    const { t, rows } = tracker();
    play(t, T0 - 20_000, T0 - 1000, 70); // înainte de prima piesă
    t.onSong(A, T0);
    play(t, T0, T0 + 10_000, 70);
    t.onSong(null, T0 + 10_000);
    play(t, T0 + 11_000, T0 + 40_000, 70);
    t.onSong(null, T0 + 41_000);
    t.checkpoint(T0 + 41_000);
    expect(rows).toHaveLength(1);
    expect(rows[0].seconds).toBe(10);
  });

  it("checkpoint (pagina ascunsă) trimite ce are fără să golească; a doua oară fără scoruri noi nu trimite nimic", () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    play(t, T0, T0 + 8000, 55);
    t.checkpoint(T0 + 9000);
    t.checkpoint(T0 + 9000);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ samples: 9, seconds: 9 });
    play(t, T0 + 9000, T0 + 15_000, 55);
    t.onSong(B, T0 + 16_000);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ samples: 16, seconds: 16 }); // tot rândul, nu doar restul (serverul păstrează maximul)
  });

  it(`piesa neretrimisă ${STALE_SONG_MS / 1000} s (ecranul mare închis) se închide singură`, () => {
    const { t, rows } = tracker();
    t.onSong(A, T0);
    play(t, T0, T0 + 50_000, 65);
    expect(rows).toHaveLength(1);
    expect(rows[0].seconds).toBe(45);
    play(t, T0 + 51_000, T0 + 70_000, 65); // tot fără piesă
    expect(rows).toHaveLength(1);
    t.onSong(A, T0 + 71_000); // /stage revine
    play(t, T0 + 71_000, T0 + 80_000, 65);
    t.onSong(null, T0 + 80_000);
    expect(rows).toHaveLength(2);
  });

  it(`${IDLE_MS / 1000} s fără scoruri (a ieșit din pit) → rândul pleacă o dată și se cheamă onIdle`, () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    const { t, rows, onIdle } = tracker();
    t.onSong(A, Date.now());
    for (let i = 0; i < 10; i++) {
      t.observe(77, Date.now());
      vi.advanceTimersByTime(1000);
    }
    expect(rows).toHaveLength(0);
    vi.advanceTimersByTime(IDLE_MS);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ mean: 77, samples: 10, seconds: 9 });
    expect(onIdle).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(IDLE_MS * 3);
    expect(rows).toHaveLength(1);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("scoruri ciudate: limitate la 0–100 și rotunjite; NaN ignorat; qa vine din deps (o eroare acolo = false)", () => {
    const { t, rows } = tracker({ qa: () => true });
    t.onSong(A, T0);
    t.observe(140, T0);
    t.observe(Number.NaN, T0 + 500);
    t.observe(-3, T0 + 1000);
    play(t, T0 + 2000, T0 + 6000, 49.6);
    t.onSong(null, T0 + 6000);
    expect(rows[0]).toMatchObject({ peak: 100, samples: 7, qa: true });
    const b = tracker({
      qa: () => {
        throw new Error("x");
      },
    });
    b.t.onSong(A, T0);
    play(b.t, T0, T0 + 6000, 50);
    b.t.onSong(null, T0 + 6000);
    expect(b.rows[0].qa).toBe(false);
  });

  it("emit care aruncă nu strică nimic; dispose oprește tot", () => {
    vi.useFakeTimers();
    const { t } = tracker({
      emit: () => {
        throw new Error("boom");
      },
    });
    expect(() => {
      t.onSong(A, T0);
      play(t, T0, T0 + 10_000, 50);
      t.checkpoint(T0 + 10_000);
      t.onSong(B, T0 + 11_000);
      t.dispose();
      vi.advanceTimersByTime(IDLE_MS * 2);
    }).not.toThrow();
  });
});

const ROW: HeatRow = { song: "artist test|piesa intai", artist: "Artist Test", title: "Piesa Întâi", peak: 90, mean: 61, samples: 31, seconds: 31, qa: false };

describe("createHeatSender", () => {
  beforeEach(() => vi.useFakeTimers());

  it("așteaptă jitter-ul (0–2 s), trimite pe rând (unul în zbor), în ordine", async () => {
    let release: (r: SendResult) => void = () => {};
    const sent: string[] = [];
    const send = vi.fn((r: HeatRow) => {
      sent.push(r.song);
      return new Promise<SendResult>((res) => (release = res));
    });
    const s = createHeatSender({ send, setTimer: (fn, ms) => setTimeout(fn, ms), random: () => 0.5 });
    s.push({ ...ROW, song: "a|1" });
    s.push({ ...ROW, song: "a|2" });
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(999);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toEqual(["a|1"]);
    await vi.advanceTimersByTimeAsync(5000); // al doilea așteaptă răspunsul primului
    expect(send).toHaveBeenCalledTimes(1);
    release("ok");
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toEqual(["a|1", "a|2"]);
  });

  it("„disable” (SQL-ul nu e rulat) → coada se golește, nimic nu mai pleacă: un singur RPC eșuat pe sesiune", async () => {
    const onDisable = vi.fn();
    const send = vi.fn(async (): Promise<SendResult> => "disable");
    const s = createHeatSender({ send, setTimer: (fn, ms) => setTimeout(fn, ms), random: () => 0, onDisable });
    s.push(ROW);
    s.push(ROW);
    s.push(ROW);
    await vi.advanceTimersByTimeAsync(10_000);
    s.push(ROW);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onDisable).toHaveBeenCalledTimes(1);
    expect(s.disabled()).toBe(true);
    expect(s.size()).toBe(0);
  });

  it("3 eșecuri la rând (rețea, timeout, send care aruncă) → oprit; un „ok” între ele resetează numărătoarea", async () => {
    const answers: (SendResult | "throw")[] = ["fail", "throw", "ok", "fail", "fail", "fail", "ok"];
    const send = vi.fn(async (): Promise<SendResult> => {
      const a = answers.shift()!;
      if (a === "throw") throw new Error("x");
      return a;
    });
    const s = createHeatSender({ send, setTimer: (fn, ms) => setTimeout(fn, ms), random: () => 0 });
    for (let i = 0; i < 7; i++) {
      s.push(ROW);
      await vi.advanceTimersByTimeAsync(10);
    }
    expect(send).toHaveBeenCalledTimes(6);
    expect(s.disabled()).toBe(true);
  });

  it("coada are o limită (pleacă cele mai vechi), iar push nu aruncă niciodată", async () => {
    const sent: number[] = [];
    let release: (r: SendResult) => void = () => {};
    const send = vi.fn((r: HeatRow) => {
      sent.push(r.peak);
      return new Promise<SendResult>((res) => (release = res));
    });
    const s = createHeatSender({ send, setTimer: (fn, ms) => setTimeout(fn, ms), random: () => 0, maxQueue: 3 });
    s.push({ ...ROW, peak: 0 });
    await vi.advanceTimersByTimeAsync(1); // primul e în zbor
    for (let i = 1; i <= 6; i++) s.push({ ...ROW, peak: i });
    expect(s.size()).toBe(3);
    for (let i = 0; i < 4; i++) {
      release("ok");
      await vi.advanceTimersByTimeAsync(1);
    }
    expect(sent).toEqual([0, 4, 5, 6]);
    expect(() => s.push(null as unknown as HeatRow)).not.toThrow();
  });
});

type Answer = { data?: unknown; error?: unknown; status?: number } | "throw" | "hang";
function fakeRpc(answer: Answer) {
  const calls: { fn: string; args?: Record<string, unknown> }[] = [];
  return {
    calls,
    client: {
      rpc(fn: string, args?: Record<string, unknown>) {
        calls.push({ fn, args });
        if (answer === "throw") throw new TypeError("Failed to fetch");
        if (answer === "hang") return new Promise<never>(() => {});
        return Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null, status: answer.status ?? 200 });
      },
    },
  };
}
const HASH = "a".repeat(64);

describe("makeHeatRpc", () => {
  it("song_heat_add cu exact cele 9 argumente; telefonul e doar hash-ul; true → ok, false → refused", async () => {
    const ok = fakeRpc({ data: true });
    expect(await makeHeatRpc(ok.client, async () => HASH)(ROW)).toBe("ok");
    expect(ok.calls).toHaveLength(1);
    expect(ok.calls[0].fn).toBe("song_heat_add");
    expect(ok.calls[0].args).toEqual({
      p_device: HASH,
      p_song: ROW.song,
      p_artist: ROW.artist,
      p_title: ROW.title,
      p_peak: 90,
      p_mean: 61,
      p_samples: 31,
      p_seconds: 31,
      p_qa: false,
    });
    expect(heatArgs(ROW, HASH)).toEqual(ok.calls[0].args);
    expect(await makeHeatRpc(fakeRpc({ data: false }).client, async () => HASH)(ROW)).toBe("refused");
  });

  it("funcția lipsă (PGRST202, 404, 42883) sau fără drepturi → disable; restul erorilor → fail", async () => {
    const run = (a: Answer, ms = 1000) => makeHeatRpc(fakeRpc(a).client, async () => HASH, ms)(ROW);
    expect(await run({ error: { code: "PGRST202", message: "Could not find the function public.song_heat_add" }, status: 404 })).toBe("disable");
    expect(await run({ error: { message: "Not Found" }, status: 404 })).toBe("disable");
    expect(await run({ error: { code: "42883" }, status: 400 })).toBe("disable");
    expect(await run({ error: { code: "42501", message: "permission denied for function song_heat_add" }, status: 401 })).toBe("disable");
    expect(await run({ error: { code: "XX000", message: "boom" }, status: 500 })).toBe("fail");
    expect(await run("throw")).toBe("fail");
    expect(await run("hang", 20)).toBe("fail");
  });

  it("fără Supabase sau fără sha256 (context nesigur) → disable, fără nicio cerere: id-ul în clar nu pleacă niciodată", async () => {
    expect(await makeHeatRpc(null, async () => HASH)(ROW)).toBe("disable");
    const f = fakeRpc({ data: true });
    expect(await makeHeatRpc(f.client, async () => null)(ROW)).toBe("disable");
    expect(await makeHeatRpc(f.client, async () => "abc12345")(ROW)).toBe("disable"); // nu e un hash
    expect(f.calls).toHaveLength(0);
  });

  it("F11: fiecare trimitere apare în lista locală (Supabase, mosh), cu telefonul mascat", async () => {
    const map = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
    const L = await import("@/lib/ledger");
    L.clearLedger();
    const f = fakeRpc({ data: true });
    await makeHeatRpc(f.client, async () => HASH)(ROW);
    await makeHeatRpc(f.client, async () => HASH)(ROW);
    const rows = L.readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dest: "supabase", kind: "mosh", count: 2 });
    expect(rows[0].fields.p_device).toBe(L.ID_MASK);
    expect(rows[0].fields.p_peak).toBe(90);
    expect(JSON.stringify(rows) + map.get(L.LEDGER_KEY)).not.toContain(HASH);
    L.clearLedger();
  });

  it("isMissingRpc", () => {
    expect(isMissingRpc({ code: "PGRST202" })).toBe(true);
    expect(isMissingRpc({ message: "Could not find the function public.song_heat_add(p_device...)" })).toBe(true);
    expect(isMissingRpc({ code: "PGRST116" }, 406)).toBe(false);
    expect(isMissingRpc(null, 404)).toBe(true);
    expect(isMissingRpc("x")).toBe(false);
  });
});

describe("deviceHash", () => {
  it("sha256('song_heat:' + id) în hex, stabil; diferit de sha256(id)", async () => {
    const hex = async (s: string) =>
      [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const h = await deviceHash("k3j9x2ab");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(await hex("song_heat:k3j9x2ab"));
    expect(h).not.toBe(await hex("k3j9x2ab"));
    expect(await deviceHash("k3j9x2ab")).toBe(h);
  });
});

describe("observeScore", () => {
  it("pe server / fără fereastră nu face nimic și nu aruncă", () => {
    expect(() => {
      observeScore(50);
      observeScore(Number.NaN);
      observeScore(undefined as unknown as number);
    }).not.toThrow();
  });
});

// ── legătura cu lib/realtime.ts: abonarea comună la now_playing și oprirea fără SQL ──────────────────
type Handler = (m: { payload?: unknown }) => void;
function fakeSupabase(rpc: (fn: string, args?: Record<string, unknown>) => Promise<unknown>) {
  class Ch {
    handlers: { event: string; cb: Handler }[] = [];
    statusCb: ((s: string) => void) | null = null;
    httpSend = vi.fn(async () => ({ success: true }));
    constructor(public topic: string) {}
    on(_t: string, f: { event: string }, cb: Handler) {
      this.handlers.push({ event: f.event, cb });
      return this;
    }
    subscribe(cb: (s: string) => void) {
      this.statusCb = cb;
      return this;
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
    rpc: vi.fn(rpc),
  };
  return { client, subscribed: (topic: string) => created.filter((c) => c.topic === topic && c.statusCb) };
}

describe("publishScore → Song Heat (integrare cu lib/realtime.ts)", () => {
  const PHONE_ID = "k3j9x2ab";
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
    // ca pe un telefon: id-ul aleator stă în localStorage (lib/events.ts → deviceId)
    const store = new Map<string, string>([["bpw.deviceId", PHONE_ID]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  const score = (s: number) => ({ deviceId: "dev1", nickname: "Ana", score: s, peakG: 2, at: Date.now() });

  it("se leagă de abonarea now_playing a paginii (fără canal nou) și o lasă în pace la ieșire", async () => {
    const sb = fakeSupabase(async () => ({ data: true, error: null, status: 200 }));
    vi.resetModules();
    vi.doMock("@/lib/supabase", () => ({ supabase: sb.client }));
    const rt = await import("@/lib/realtime");
    const pageSongs: unknown[] = [];
    rt.onNowPlaying((p) => pageSongs.push(p)); // /mosh se abonează la montare
    expect(sb.subscribed("stage")).toHaveLength(1);
    const stage = sb.subscribed("stage")[0];
    stage.statusCb?.("SUBSCRIBED");

    await rt.publishScore(score(10)); // primul scor: Song Heat se leagă, leneș
    stage.deliver("now_playing", A);
    for (let i = 0; i < 12; i++) {
      await rt.publishScore(score(70));
      await vi.advanceTimersByTimeAsync(1000);
    }
    stage.deliver("now_playing", B); // schimbarea piesei: rândul pentru A
    await vi.advanceTimersByTimeAsync(2500); // jitter 0–2 s + sha256
    expect(sb.client.rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = sb.client.rpc.mock.calls[0];
    expect(fn).toBe("song_heat_add");
    expect(args).toMatchObject({ p_song: "artist test|piesa intai", p_title: "Piesa Întâi", p_qa: false });
    expect(String(args?.p_device)).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(args)).not.toContain("dev1");
    expect(JSON.stringify(args)).not.toContain("Ana");
    expect(JSON.stringify(args)).not.toContain(PHONE_ID); // id-ul real al telefonului nu pleacă, doar hash-ul

    expect(sb.subscribed("stage")).toHaveLength(1); // același canal, nicio abonare nouă
    expect(sb.client.channel.mock.calls.filter((c) => c[0] === "stage").length).toBeLessThanOrEqual(2); // ascultare + (eventual) trimitere
    await vi.advanceTimersByTimeAsync(IDLE_MS + 1000); // a ieșit din pit
    expect(sb.client.removeChannel).not.toHaveBeenCalled(); // pagina încă ascultă
    stage.deliver("now_playing", A);
    expect(pageSongs).toHaveLength(3);
  });

  it("fără SQL (PGRST202): un singur RPC eșuat pe sesiune, scorurile pleacă la fel, nimic nu aruncă", async () => {
    const sb = fakeSupabase(async () => ({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.song_heat_add" },
      status: 404,
    }));
    vi.resetModules();
    vi.doMock("@/lib/supabase", () => ({ supabase: sb.client }));
    const rt = await import("@/lib/realtime");
    rt.onNowPlaying(() => {});
    const stage = sb.subscribed("stage")[0];
    await rt.publishScore(score(10));
    for (const song of [A, B, A, B]) {
      stage.deliver("now_playing", song);
      for (let i = 0; i < 8; i++) {
        await expect(rt.publishScore(score(60))).resolves.toBe(true);
        await vi.advanceTimersByTimeAsync(1000);
      }
    }
    stage.deliver("now_playing", null);
    await vi.advanceTimersByTimeAsync(IDLE_MS * 2);
    expect(sb.client.rpc).toHaveBeenCalledTimes(1);
    expect(sb.subscribed("mosh").length + sb.client.channel.mock.calls.length).toBeGreaterThan(0);
  });

  it("fără localStorage (deviceId() dă id-ul comun „server”): niciun rând, ca să nu amestece telefoanele", async () => {
    vi.stubGlobal("localStorage", undefined);
    const sb = fakeSupabase(async () => ({ data: true, error: null, status: 200 }));
    vi.resetModules();
    vi.doMock("@/lib/supabase", () => ({ supabase: sb.client }));
    const rt = await import("@/lib/realtime");
    rt.onNowPlaying(() => {});
    const stage = sb.subscribed("stage")[0];
    await rt.publishScore(score(10));
    stage.deliver("now_playing", A);
    for (let i = 0; i < 8; i++) {
      await expect(rt.publishScore(score(60))).resolves.toBe(true);
      await vi.advanceTimersByTimeAsync(1000);
    }
    stage.deliver("now_playing", B);
    await vi.advanceTimersByTimeAsync(IDLE_MS * 2);
    expect(sb.client.rpc).not.toHaveBeenCalled();
  });
});

// supabase/song_heat.sql nu rulează în teste (Victor îl rulează în SQL Editor): păzim textul, ca în tests/privacy.test.ts.
describe("supabase/song_heat.sql (textul)", () => {
  const sql = readFileSync("supabase/song_heat.sql", "utf8");
  const live = sql
    .split("\n")
    .filter((l) => !l.trimStart().startsWith("--"))
    .join("\n");

  it("titlul și artistul afișate sunt ale primului telefon care a raportat piesa: un apel nou nu le poate rescrie", () => {
    expect(live).not.toMatch(/order by h\.updated_at desc/);
    expect(live.match(/\(array_agg\(h\.title order by h\.created_at, h\.device_hash\)\)\[1\]/g)).toHaveLength(2);
    expect(live.match(/\(array_agg\(h\.artist order by h\.created_at, h\.device_hash\)\)\[1\]/g)).toHaveLength(2);
  });

  it("security definer cu search_path gol; tabelul închis pentru anon; view-urile fără hash-uri, doar select", () => {
    expect(live).toMatch(/security definer\s+set search_path = ''/);
    expect(live).toContain("revoke all on table public.song_heat from public, anon, authenticated;");
    expect(live).toContain("alter table public.song_heat enable row level security;");
    for (const v of ["song_heat_agg", "song_heat_agg_all"]) {
      expect(live).toContain(`revoke all on public.${v} from public, anon, authenticated;`);
      expect(live).toContain(`grant select on public.${v} to anon, authenticated;`);
    }
    // device_hash apare în view-uri doar numărat (count distinct) sau ca departajare în ordonare, niciodată ca o coloană
    const views = live.slice(live.indexOf("create or replace view"), live.indexOf("revoke all on public.song_heat_agg "));
    expect(views).toContain("count(distinct h.device_hash)");
    expect(views.replace(/count\(distinct h\.device_hash\)|order by h\.created_at, h\.device_hash\)/g, "")).not.toContain("device_hash");
  });
});

// /privacy (lib/privacy.ts): rândul Song Heat descrie fiecare argument trimis la song_heat_add (ca rândurile AI de pe main).
describe("/privacy: rândul Song Heat", () => {
  it("fiecare argument al song_heat_add e descris, plus contoarele din rate_hits și cine vede totalurile", async () => {
    const { DATA_MAP } = await import("@/lib/privacy");
    const r = DATA_MAP.find((x) => /^Song Heat/.test(x.what));
    expect(r).toBeDefined();
    const t = Object.values(r!).join(" ");
    const WORDS: Record<string, string> = {
      p_device: "sha256",
      p_song: "piesa pusă pe ecranul mare",
      p_artist: "artist",
      p_title: "titlu",
      p_peak: "vârful",
      p_mean: "media",
      p_samples: "câte scoruri",
      p_seconds: "câte secunde",
      p_qa: "modul test",
    };
    expect(Object.keys(heatArgs(ROW, HASH)).sort()).toEqual(Object.keys(WORDS).sort()); // argument nou → descrie-l în DATA_MAP
    for (const w of Object.values(WORDS)) expect(t).toContain(w);
    for (const w of ["rate_hits", "hash-ul telefonului", "amprenta sha256 a IP-ului", "20 de minute", "oricine"]) expect(t).toContain(w);
  });
});
