// Legătura realtime cu ecranul mare: abonare cu reconectare, trimitere „doar ultimul”, starea pentru pastilă.
// Canal fals: testele controlează când vine SUBSCRIBED / CHANNEL_ERROR / CLOSED și ce mesaje sosesc.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backoffMs,
  type ChannelLike,
  combineStatus,
  createLatestSender,
  type LinkEnv,
  type LinkStatus,
  type SubStatus,
  subscribeWithRetry,
} from "@/lib/realtimeLink";

class FakeChannel implements ChannelLike {
  handlers: ((m: { payload?: unknown }) => void)[] = [];
  statusCb: ((s: SubStatus) => void) | null = null;
  on(_type: "broadcast", _f: { event: string }, cb: (m: { payload?: unknown }) => void) {
    this.handlers.push(cb);
    return this;
  }
  subscribe(cb: (s: SubStatus) => void) {
    this.statusCb = cb;
    return this;
  }
  emit(s: SubStatus) {
    this.statusCb?.(s);
  }
  deliver(payload: unknown) {
    for (const h of this.handlers) h({ payload });
  }
}

function fakeEnv() {
  const opened: FakeChannel[] = [];
  const closed: ChannelLike[] = [];
  const env = {
    online: true,
    openImpl: null as null | (() => ChannelLike),
    closeImpl: null as null | ((ch: ChannelLike) => Promise<unknown>),
  };
  const link: LinkEnv = {
    open: () => {
      if (env.openImpl) return env.openImpl();
      const ch = new FakeChannel();
      opened.push(ch);
      return ch;
    },
    close: (ch) => {
      closed.push(ch);
      return env.closeImpl ? env.closeImpl(ch) : Promise.resolve("ok");
    },
    online: () => env.online,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
    random: () => 0.5, // fără jitter: factor 1
  };
  return { env, link, opened, closed, last: () => opened[opened.length - 1] };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("backoffMs", () => {
  it("1 s, 2 s, 4 s, 8 s, apoi plafon 15 s; jitter ±25%", () => {
    expect([0, 1, 2, 3, 4, 10].map((a) => backoffMs(a, 0.5))).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);
    expect(backoffMs(0, 0)).toBe(750);
    expect(backoffMs(0, 1)).toBe(1250);
  });
});

describe("subscribeWithRetry", () => {
  it("connecting → live la SUBSCRIBED; mesajele ajung la callback", () => {
    const f = fakeEnv();
    const got: unknown[] = [];
    const st: LinkStatus[] = [];
    subscribeWithRetry(f.link, "stage", "now_playing", (p) => got.push(p), (s) => st.push(s));
    expect(f.opened).toHaveLength(1);
    expect(st).toEqual(["connecting"]);
    f.last().emit("SUBSCRIBED");
    f.last().deliver({ title: "x" });
    expect(st).toEqual(["connecting", "live"]);
    expect(got).toEqual([{ title: "x" }]);
  });

  for (const bad of ["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"] as const) {
    it(`${bad} → închide canalul vechi și se reabonează după backoff`, async () => {
      const f = fakeEnv();
      const st: LinkStatus[] = [];
      subscribeWithRetry(f.link, "stage", "ev", () => {}, (s) => st.push(s));
      const first = f.last();
      first.emit("SUBSCRIBED");
      first.emit(bad);
      expect(st.at(-1)).toBe("connecting");
      expect(f.closed).toContain(first);
      await vi.advanceTimersByTimeAsync(999);
      expect(f.opened).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(f.opened).toHaveLength(2);
      f.last().emit("SUBSCRIBED");
      expect(st.at(-1)).toBe("live");
    });
  }

  it("ignoră mesajele și stările venite pe canalul vechi după reconectare", async () => {
    const f = fakeEnv();
    const got: unknown[] = [];
    const st: LinkStatus[] = [];
    subscribeWithRetry(f.link, "t", "ev", (p) => got.push(p), (s) => st.push(s));
    const old = f.last();
    old.emit("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(1000);
    f.last().emit("SUBSCRIBED");
    old.deliver("vechi");
    old.emit("CLOSED"); // close-ul nostru declanșează CLOSED pe canalul vechi: nu trebuie să pornească altă buclă
    await vi.advanceTimersByTimeAsync(20_000);
    expect(got).toEqual([]);
    expect(f.opened).toHaveLength(2);
    expect(st.at(-1)).toBe("live");
  });

  it("backoff crescător la eșecuri repetate, resetat după SUBSCRIBED", async () => {
    const f = fakeEnv();
    subscribeWithRetry(f.link, "t", "ev", () => {}, () => {});
    const opensAfter = async (ms: number) => {
      const n = f.opened.length;
      f.last().emit("CHANNEL_ERROR");
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(f.opened.length).toBe(n);
      await vi.advanceTimersByTimeAsync(1);
      expect(f.opened.length).toBe(n + 1);
    };
    await opensAfter(1000);
    await opensAfter(2000);
    await opensAfter(4000);
    f.last().emit("SUBSCRIBED");
    await opensAfter(1000);
  });

  it("offline → stare „offline”; kick() (revenit online / tab vizibil) reconectează imediat", async () => {
    const f = fakeEnv();
    const st: LinkStatus[] = [];
    const sub = subscribeWithRetry(f.link, "t", "ev", () => {}, (s) => st.push(s));
    f.last().emit("SUBSCRIBED");
    for (let i = 0; i < 4; i++) {
      f.env.online = false;
      f.last().emit("CHANNEL_ERROR");
      await vi.advanceTimersByTimeAsync(backoffMs(i, 0.5));
    }
    expect(st.at(-1)).toBe("offline");
    const n = f.opened.length;
    f.env.online = true;
    f.last().emit("CHANNEL_ERROR"); // timer de 15 s
    sub.kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.opened.length).toBe(n + 1);
    expect(st.at(-1)).toBe("connecting");
  });

  it("kick() când e live nu face nimic", async () => {
    const f = fakeEnv();
    const sub = subscribeWithRetry(f.link, "t", "ev", () => {}, () => {});
    f.last().emit("SUBSCRIBED");
    sub.kick();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(f.opened).toHaveLength(1);
    expect(f.closed).toHaveLength(0);
  });

  it("open() care aruncă nu ajunge la UI; reîncearcă", async () => {
    const f = fakeEnv();
    f.env.openImpl = () => {
      throw new Error("ws blocked");
    };
    const st: LinkStatus[] = [];
    expect(() => subscribeWithRetry(f.link, "t", "ev", () => {}, (s) => st.push(s))).not.toThrow();
    f.env.openImpl = null;
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.opened).toHaveLength(1);
    f.last().emit("SUBSCRIBED");
    expect(st.at(-1)).toBe("live");
  });

  it("așteaptă să se închidă canalul vechi înainte să deschidă altul pe același topic", async () => {
    const f = fakeEnv();
    let release!: () => void;
    f.env.closeImpl = () => new Promise((r) => (release = () => r("ok")));
    subscribeWithRetry(f.link, "t", "ev", () => {}, () => {});
    f.last().emit("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(5000);
    expect(f.opened).toHaveLength(1);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.opened).toHaveLength(2);
  });

  it("nu refolosește un canal deja închis (open întoarce același obiect) → reîncearcă mai târziu", async () => {
    const f = fakeEnv();
    subscribeWithRetry(f.link, "t", "ev", () => {}, () => {});
    const old = f.last();
    f.env.openImpl = () => old; // clientul încă ține canalul vechi pe topic
    old.emit("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(1000);
    expect(old.handlers).toHaveLength(1); // nu i-am mai pus un ascultător
    f.env.openImpl = null;
    await vi.advanceTimersByTimeAsync(2000);
    expect(f.opened).toHaveLength(2);
    expect(f.last()).not.toBe(old);
  });

  it("un callback care aruncă nu strică abonarea", () => {
    const f = fakeEnv();
    subscribeWithRetry(f.link, "t", "ev", () => {
      throw new Error("ui");
    }, () => {});
    f.last().emit("SUBSCRIBED");
    expect(() => f.last().deliver(1)).not.toThrow();
  });

  it("stop() închide canalul, oprește reîncercările și ignoră tot ce vine după", async () => {
    const f = fakeEnv();
    const got: unknown[] = [];
    const st: LinkStatus[] = [];
    const sub = subscribeWithRetry(f.link, "t", "ev", (p) => got.push(p), (s) => st.push(s));
    const ch = f.last();
    ch.emit("CHANNEL_ERROR");
    sub.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f.opened).toHaveLength(1);
    ch.deliver("târziu");
    ch.emit("SUBSCRIBED");
    expect(got).toEqual([]);
    expect(st).not.toContain("live");
  });
});

describe("createLatestSender", () => {
  it("trimite imediat când nu e nimic în zbor", async () => {
    const send = vi.fn(async () => true);
    const s = createLatestSender(send, { online: () => true });
    await expect(s.push(1)).resolves.toBe(true);
    expect(send).toHaveBeenCalledWith(1);
  });

  it("cât timp o trimitere e în zbor, păstrează doar ultima; cele sărite → false", async () => {
    const resolvers: ((ok: boolean) => void)[] = [];
    const send = vi.fn((_p: number) => new Promise<boolean>((r) => resolvers.push(r)));
    const s = createLatestSender(send, { online: () => true });
    const a = s.push(1);
    const b = s.push(2);
    const c = s.push(3);
    await expect(b).resolves.toBe(false);
    resolvers[0](true);
    await expect(a).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(send.mock.calls.map((x) => x[0])).toEqual([1, 3]);
    resolvers[1](true);
    await expect(c).resolves.toBe(true);
  });

  it("send care aruncă sau respinge → false, fără excepție; onResult raportează", async () => {
    const results: boolean[] = [];
    const s = createLatestSender(
      async () => {
        throw new Error("offline");
      },
      { online: () => true, onResult: (ok) => results.push(ok) },
    );
    await expect(s.push(1)).resolves.toBe(false);
    expect(results).toEqual([false]);
  });

  it("offline: nu trimite nimic, ține doar ultimul; flush() după revenire îl trimite", async () => {
    let online = false;
    const send = vi.fn(async (_p: number) => true);
    const s = createLatestSender(send, { online: () => online });
    const a = s.push(1);
    const b = s.push(2);
    await expect(a).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
    online = true;
    s.flush();
    await expect(b).resolves.toBe(true);
    expect(send.mock.calls.map((x) => x[0])).toEqual([2]);
  });
});

describe("combineStatus (pastila din pit)", () => {
  const base = { available: true, online: true, sub: "connecting" as LinkStatus | null, lastSendOk: null, sendFails: 0 };
  it("fără Supabase sau fără rețea → offline", () => {
    expect(combineStatus({ ...base, available: false, lastSendOk: true })).toBe("offline");
    expect(combineStatus({ ...base, online: false, lastSendOk: true })).toBe("offline");
  });
  it("ultima trimitere a ajuns → live", () => {
    expect(combineStatus({ ...base, lastSendOk: true })).toBe("live");
  });
  it("1–2 eșecuri la rând → connecting; 3+ → offline", () => {
    expect(combineStatus({ ...base, lastSendOk: false, sendFails: 2, sub: "live" })).toBe("connecting");
    expect(combineStatus({ ...base, lastSendOk: false, sendFails: 3, sub: "live" })).toBe("offline");
  });
  it("înainte de prima trimitere contează abonarea", () => {
    expect(combineStatus({ ...base, sub: "live" })).toBe("live");
    expect(combineStatus({ ...base, sub: null })).toBe("connecting");
  });
});
