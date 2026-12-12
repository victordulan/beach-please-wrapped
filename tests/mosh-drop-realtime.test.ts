// THE DROP (F1): firul din lib/realtime.ts, legat de un client Supabase fals (ca tests/realtime.test.ts).
// Clientul fals întoarce același canal pentru același topic, exact ca supabase-js: de aceea drop-ul stă pe topicuri
// proprii și nu împarte canalul cu „ce cântă acum” (pe /mosh) sau cu scorurile (pe /drop).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SubStatus } from "@/lib/realtimeLink";
import { cueWire, summarize, summaryWire, type DropCue, type DropResult } from "@/lib/mosh/drop";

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

const cue: DropCue = { id: "d1aaaaaa", goInMs: 10000, windowMs: 10000, sponsorId: "demo", sentAt: 1_000_000 };
const result: DropResult = { id: "d1aaaaaa", deviceId: "dev1", nickname: "Ana", score: 91, reactionMs: 310 };
const room = summarize("d1aaaaaa", "demo", [result]);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/supabase");
});

describe("drop-ul pe Supabase", () => {
  it("/mosh: drop-ul are topicul lui; un canal de drop căzut nu închide „ce cântă acum”", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const songs: unknown[] = [];
    const cues: DropCue[] = [];
    rt.onNowPlaying((p) => songs.push(p));
    rt.onDrop((c) => cues.push(c));
    expect(sb.subscribed("stage")).toHaveLength(1);
    expect(sb.subscribed("drop")).toHaveLength(1);
    const stage = sb.subscribed("stage")[0];
    const drop = sb.subscribed("drop")[0];
    expect(drop).not.toBe(stage);
    stage.emit("SUBSCRIBED");
    drop.emit("SUBSCRIBED");
    drop.deliver("drop", cueWire(cue));
    expect(cues).toEqual([cue]);
    drop.emit("CLOSED");
    expect(sb.client.removeChannel).toHaveBeenCalledWith(drop);
    expect(sb.client.removeChannel).not.toHaveBeenCalledWith(stage);
    stage.deliver("now_playing", { artist: "A", title: "T", startedAt: 5 });
    expect(songs).toEqual([{ artist: "A", title: "T", startedAt: 5 }]);
    await vi.advanceTimersByTimeAsync(1250); // backoff 1 s ± 25%
    const drop2 = sb.subscribed("drop")[1];
    expect(drop2).toBeDefined();
    drop2.emit("SUBSCRIBED");
    drop2.deliver("drop", cueWire({ ...cue, id: "d2bbbbbb" }));
    expect(cues.map((c) => c.id)).toEqual(["d1aaaaaa", "d2bbbbbb"]);
  });

  it("cue-ul și rezultatul sălii împart o singură abonare (un eveniment pe topic); fiecare ajunge doar la ascultătorul lui", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const cues: unknown[] = [];
    const rooms: unknown[] = [];
    const offCue = rt.onDrop((c) => cues.push(c));
    const offRoom = rt.onDropSummary((s) => rooms.push(s));
    expect(sb.subscribed("drop")).toHaveLength(1);
    const ch = sb.subscribed("drop")[0];
    expect(ch.handlers).toHaveLength(1);
    ch.emit("SUBSCRIBED");
    ch.deliver("drop", cueWire(cue));
    ch.deliver("drop", summaryWire(room));
    ch.deliver("drop", { kind: "cue", ...cue, goInMs: 100 }); // prea scurt → ignorat
    ch.deliver("drop", { kind: "cue", ...cue, id: "X" }); // id invalid → ignorat
    ch.deliver("drop", { ...cue }); // fără kind → ignorat
    ch.deliver("drop", "gunoi");
    expect(cues).toEqual([cue]);
    expect(rooms).toEqual([room]);
    ch.deliver("drop", cueWire({ ...cue, goInMs: 90000 }));
    expect((cues[1] as DropCue).goInMs).toBe(30000);
    offCue();
    expect(sb.client.removeChannel).not.toHaveBeenCalled();
    ch.deliver("drop", summaryWire(room));
    expect(rooms).toHaveLength(2);
    offRoom();
    expect(sb.client.removeChannel).toHaveBeenCalledWith(ch);
  });

  it("/drop: rezultatele vin pe topicul drop_res, separat de scoruri (mosh); porecla și scorul sunt curățate", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const scores: number[] = [];
    const got: DropResult[] = [];
    rt.onScores((p) => scores.push(p.score));
    rt.onDropResults((r) => got.push(r));
    expect(sb.subscribed("mosh")).toHaveLength(1);
    expect(sb.subscribed("drop_res")).toHaveLength(1);
    const res = sb.subscribed("drop_res")[0];
    res.emit("SUBSCRIBED");
    res.deliver("drop_result", { ...result, nickname: "fuck", score: 300 });
    res.deliver("drop_result", { ...result, id: "!" });
    expect(got).toEqual([{ ...result, nickname: "Anonim", score: 100 }]);
    sb.subscribed("mosh")[0].deliver("score", { deviceId: "dev1", nickname: "Ana", score: 40, peakG: 2, at: 1 });
    expect(scores).toEqual([40]);
  });

  it("trimiterile: cue și sala pe `drop`, rezultatul pe `drop_res`; starea pastilei nu se schimbă", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    await expect(rt.publishDrop(cue)).resolves.toBe(true);
    await expect(rt.publishDropSummary(room)).resolves.toBe(true);
    await expect(rt.publishDropResult(result)).resolves.toBe(true);
    expect(sb.sender("drop").httpSend.mock.calls).toEqual([
      ["drop", cueWire(cue), { timeout: 4000 }],
      ["drop", summaryWire(room), { timeout: 4000 }],
    ]);
    expect(sb.sender("drop_res").httpSend).toHaveBeenCalledWith("drop_result", result, { timeout: 4000 });
    expect(rt.realtimeStatus()).toBe("connecting");
    sb.sender("drop_res").httpSend.mockRejectedValue(new TypeError("Failed to fetch"));
    for (let i = 0; i < 3; i++) await expect(rt.publishDropResult(result)).resolves.toBe(false);
    expect(rt.realtimeStatus()).toBe("connecting"); // doar scorurile decid „live” / „offline”
  });

  it("fiecare apel publishDrop pleacă (retrimiterea nu e înghițită ca la scoruri)", async () => {
    const sb = fakeSupabase();
    const rt = await load(sb);
    const a = rt.publishDrop(cue);
    const b = rt.publishDrop({ ...cue, goInMs: 9000 });
    await expect(Promise.all([a, b])).resolves.toEqual([true, true]);
    expect(sb.sender("drop").httpSend).toHaveBeenCalledTimes(2);
  });
});

describe("drop-ul fără Supabase (BroadcastChannel, între taburi)", () => {
  it("nimic nu aruncă; mesajele pleacă pe canalele locale bpw-drop / bpw-drop_res", async () => {
    const posted: { name: string; m: unknown }[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        constructor(public name: string) {}
        postMessage(m: unknown) {
          posted.push({ name: this.name, m });
        }
        addEventListener() {}
        removeEventListener() {}
      },
    );
    const rt = await load(null);
    const offs = [rt.onDrop(() => {}), rt.onDropSummary(() => {}), rt.onDropResults(() => {})];
    await expect(rt.publishDrop(cue)).resolves.toBe(true);
    await expect(rt.publishDropResult(result)).resolves.toBe(true);
    await expect(rt.publishDropSummary(room)).resolves.toBe(true);
    expect(posted.map((p) => p.name)).toEqual(["bpw-drop", "bpw-drop_res", "bpw-drop"]);
    expect(posted[0].m).toEqual({ event: "drop", payload: cueWire(cue) });
    for (const off of offs) expect(() => off()).not.toThrow();
  });
});

describe("lista «Ce a plecat de pe telefon» (F11) numește drop-ul cinstit", () => {
  it("rezultatul din drop și cue-ul au etichetele lor, porecla și id-ul mascate", async () => {
    vi.resetModules();
    const map = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("sessionStorage", {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
    const L = await import("@/lib/ledger");
    L.ledgerBroadcast("drop_res", result, true);
    L.ledgerBroadcast("drop", cueWire(cue), true);
    L.ledgerBroadcast("stage", { title: "x" }, true);
    const rows = L.readLedger();
    expect(rows.map((r) => [r.kind, r.label])).toEqual([
      ["mosh", "Rezultatul tău din drop, spre proiector"],
      ["now_playing", "Drop-ul, de la proiector spre telefoane"],
      ["now_playing", "Melodia de pe scenă, spre telefoane"],
    ]);
    expect(rows[0].fields.nickname).toBe(L.NICK_MASK);
    expect(rows[0].fields.deviceId).toBe(L.ID_MASK);
  });
});
