// THE DROP (F1): controlerul de pe telefon (lib/mosh/dropPhone.ts), cu ceas, senzor și rețea false.
// Acoperă drumurile din demo: telefon în pit (senzorul merge deja), intro pe iOS (permisiune din tap),
// intro pe Android (senzor fără permisiune), cue retrimis / întârziat / de QA, ieșire în mijlocul drop-ului.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DropCue, DropResult, DropSummary } from "@/lib/mosh/drop";
import { summarize } from "@/lib/mosh/drop";
import { createDropPhone, type DropPhoneDeps, EMPTY_DROP_VIEW } from "@/lib/mosh/dropPhone";

const T0 = 1_000_000;
const at = (ms: number) => vi.advanceTimersByTime(T0 + ms - Date.now());
const cue = (o: Partial<DropCue> = {}): DropCue => ({
  id: "d1aaaaaa",
  goInMs: 10_000,
  windowMs: 10_000,
  sponsorId: "demo",
  sentAt: Date.now(),
  ...o,
});

type Setup = ReturnType<typeof setup>;
function setup(o: { qa?: boolean; perm?: "ios" | "none" } = {}) {
  let cueCb: ((c: DropCue) => void) | null = null;
  let sumCb: ((s: DropSummary) => void) | null = null;
  let hiddenCb: (() => void) | null = null;
  let motionCb: ((t: number, m: number) => void) | null = null;
  const offs = { cue: vi.fn(), summary: vi.fn(), hidden: vi.fn() };
  let grant: ((ok: boolean) => void) | null = null;
  const published: DropResult[] = [];
  const sounds: string[] = [];
  const deps: DropPhoneDeps = {
    onCue: (cb) => ((cueCb = cb), offs.cue),
    onSummary: (cb) => ((sumCb = cb), offs.summary),
    onHidden: (cb) => ((hiddenCb = cb), offs.hidden),
    publishResult: vi.fn(async (r: DropResult) => {
      published.push(r);
      return true;
    }),
    listenMotion: vi.fn((cb: (t: number, m: number) => void) => {
      motionCb = cb;
      return () => {
        if (motionCb === cb) motionCb = null;
      };
    }),
    requestMotion: vi.fn(() => (o.perm === "ios" ? new Promise<boolean>((res) => (grant = res)) : null)),
    now: () => Date.now(),
    wallNow: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
    random: () => 0.5,
    deviceId: () => "dev1",
    nickname: () => "Ana",
    isQA: () => !!o.qa,
    cue: (k) => sounds.push(k),
  };
  const phone = createDropPhone(deps);
  const stop = phone.start();
  // senzorul: un eșantion la 20 ms cât timp e cineva abonat (dacă `sensor` e pornit)
  const s = { sensor: false, mag: 0.2 };
  const feed = setInterval(() => {
    if (s.sensor) motionCb?.(Date.now(), s.mag);
  }, 20);
  return {
    phone,
    deps,
    offs,
    published,
    sounds,
    s,
    stop: () => {
      clearInterval(feed);
      stop();
    },
    sendCue: (c: DropCue) => cueCb?.(c),
    sendSummary: (x: DropSummary) => sumCb?.(x),
    hide: () => hiddenCb?.(),
    grant: (ok: boolean) => grant?.(ok),
    listening: () => motionCb !== null,
    v: () => phone.getSnapshot(),
  };
}

/** Sare 2 s la ~250 ms după GO, apoi stă. mag 30 → vârf ~100; mag 14 → scor instant 63, vârf ~63. */
function jump(t: Setup, mag = 30) {
  at(10_250);
  t.s.mag = mag;
  at(12_250);
  t.s.mag = 0.2;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("telefon în pit (senzorul merge deja)", () => {
  it("intră singur în drop, numără cu bip/vibrație, măsoară și trimite UN rezultat după jitter", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    expect(t.v()).toMatchObject({ visible: true, id: "d1aaaaaa", stage: "announce", count: 10, arm: "probing" });
    at(40);
    expect(t.v().arm).toBe("armed");
    expect(t.v().late).toBe(false);
    jump(t);
    expect(t.sounds).toEqual(["tick", "tick", "tick", "go"]);
    at(15_000);
    expect(t.v().stage).toBe("measure");
    at(20_100);
    const out = t.v().outcome!;
    expect(out.reactionMs).toBe(260); // primul eșantion de 20 ms după 10 250
    expect(out.late).toBe(false);
    expect(out.score).toBeGreaterThan(90);
    expect(t.v().sent).toBe("waiting");
    expect(t.deps.publishResult).not.toHaveBeenCalled();
    expect(t.listening()).toBe(false); // senzorul nostru s-a oprit la final
    await vi.advanceTimersByTimeAsync(1500); // jitter 0,5 × 3000 ms
    expect(t.published).toEqual([{ id: "d1aaaaaa", deviceId: "dev1", nickname: "Ana", score: out.score, reactionMs: 260 }]);
    expect(t.v().sent).toBe("sent");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(t.deps.publishResult).toHaveBeenCalledTimes(1);
    t.stop();
  });

  it("drop de 3 s: cue-ul vine fix la „3”, deci bipul lui se aude imediat după intrare (nu se pierde)", () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue({ goInMs: 3000 }));
    at(20);
    expect(t.sounds).toEqual(["tick"]);
    at(3000);
    expect(t.sounds).toEqual(["tick", "tick", "tick", "go"]);
    t.stop();
  });

  it("retrimiterea (același id) nu repornește nimic; ceasul drop-ului rămâne cel de la primul cue", () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    at(1000);
    t.sendCue(cue({ goInMs: 9000, sentAt: Date.now() }));
    expect(t.v().count).toBe(9);
    at(10_000);
    expect(t.v().stage).toBe("go");
    t.stop();
  });

  it("rezultatul sălii cu același id → locul; alt id sau unul venit înainte de final → ignorat", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    jump(t, 14);
    const early = summarize("d1aaaaaa", "demo", []);
    t.sendSummary({ ...early, phones: 9, scores: [100] }); // în mijlocul ferestrei: fals
    expect(t.v().summary).toBeNull();
    at(20_100);
    await vi.advanceTimersByTimeAsync(1500);
    const mine = t.published[0];
    const room = summarize("d1aaaaaa", "demo", [
      { ...mine, deviceId: "x", score: 100 },
      mine,
      { ...mine, deviceId: "y", score: 10 },
    ]);
    t.sendSummary({ ...room, id: "zzzzzzzz" });
    expect(t.v().summary).toBeNull();
    t.sendSummary(room);
    expect(t.v().place).toEqual({ place: 2, of: 3 });
    expect(t.v().summary?.phones).toBe(3);
    await vi.advanceTimersByTimeAsync(20_000); // rezultatul se ascunde singur
    expect(t.v().visible).toBe(false);
    t.stop();
  });

  it("fără rezultatul sălii: după final + 9 s spune că n-a venit, apoi se ascunde singur", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    jump(t);
    at(29_000);
    expect(t.v()).toMatchObject({ noRoom: true, visible: true });
    expect(t.v().outcome).not.toBeNull();
    at(49_100);
    expect(t.v().visible).toBe(false);
    t.stop();
  });

  it("a ieșit din aplicație / a stins ecranul în mijlocul drop-ului → nu trimite nimic", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    jump(t);
    t.hide();
    expect(t.v()).toMatchObject({ abandoned: true, finished: true, outcome: null });
    expect(t.listening()).toBe(false);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(t.deps.publishResult).not.toHaveBeenCalled();
    t.stop();
  });

  it("„Închide” înainte de final: nimic trimis, iar retrimiterea nu-l mai deschide", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    at(500);
    t.phone.close();
    expect(t.v()).toBe(EMPTY_DROP_VIEW);
    t.sendCue(cue({ goInMs: 9000, sentAt: Date.now() }));
    expect(t.v().visible).toBe(false);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(t.deps.publishResult).not.toHaveBeenCalled();
    // următorul drop (alt id, după fereastră) apare din nou
    t.sendCue(cue({ id: "d2bbbbbb", sentAt: Date.now() }));
    expect(t.v()).toMatchObject({ visible: true, id: "d2bbbbbb" });
    t.stop();
  });
});

describe("telefon pe intro, iPhone (permisiunea vine doar dintr-un tap)", () => {
  it("fără mișcare în 300 ms → butonul; tap-ul cere permisiunea sincron; „Permite” → măsoară și trimite", async () => {
    const t = setup({ perm: "ios" });
    t.sendCue(cue());
    at(299);
    expect(t.v().arm).toBe("probing");
    at(300);
    expect(t.v()).toMatchObject({ arm: "need-tap", canJoin: true });
    t.phone.join();
    expect(t.deps.requestMotion).toHaveBeenCalledTimes(1); // în același tick cu tap-ul (gestul iOS)
    expect(t.v().arm).toBe("asking");
    t.grant(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.v().arm).toBe("armed");
    t.s.sensor = true; // iOS: evenimentele încep după „Permite”
    jump(t);
    at(20_100);
    await vi.advanceTimersByTimeAsync(1500);
    expect(t.published).toHaveLength(1);
    expect(t.published[0].reactionMs).toBe(260);
    t.stop();
  });

  it("„Nu permite” → privește doar; fără sunete, fără rezultat", async () => {
    const t = setup({ perm: "ios" });
    t.sendCue(cue());
    at(300);
    t.phone.join();
    t.grant(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.v().arm).toBe("denied");
    at(10_100);
    expect(t.v().flash).toBe("d1aaaaaa"); // flash-ul la GO apare și pentru spectatori
    at(20_100);
    expect(t.v().outcome).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.deps.publishResult).not.toHaveBeenCalled();
    expect(t.sounds).toEqual([]);
    t.stop();
  });

  it("intrat după GO → reflexul nu se măsoară (late), vârful da", async () => {
    const t = setup({ perm: "ios" });
    t.sendCue(cue());
    at(12_000);
    t.phone.join();
    t.grant(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.v()).toMatchObject({ arm: "armed", late: true });
    t.s.sensor = true;
    t.s.mag = 30;
    at(14_000);
    t.s.mag = 0.2;
    at(20_100);
    expect(t.v().outcome).toMatchObject({ late: true, reactionMs: null });
    expect(t.v().outcome!.score).toBeGreaterThan(50);
    await vi.advanceTimersByTimeAsync(1500);
    expect(t.published[0].reactionMs).toBeNull();
    t.stop();
  });

  it("în ultimele 2 s nu se mai poate intra: butonul dispare, tap-ul nu cere nimic", () => {
    const t = setup({ perm: "ios" });
    t.sendCue(cue());
    at(18_000);
    expect(t.v().canJoin).toBe(false);
    t.phone.join();
    expect(t.deps.requestMotion).not.toHaveBeenCalled();
    t.stop();
  });
});

describe("telefon pe intro, Android (senzorul merge fără permisiune)", () => {
  it("evenimentele vin imediat → intră singur, fără buton", () => {
    const t = setup({ perm: "none" });
    t.s.sensor = true;
    t.sendCue(cue());
    at(20);
    expect(t.v().arm).toBe("armed");
    t.stop();
  });

  it("senzor lent sau tap pe buton: requestPermission lipsește → intră direct", () => {
    const t = setup({ perm: "none" });
    t.sendCue(cue());
    at(300);
    expect(t.v().arm).toBe("need-tap");
    t.phone.join();
    expect(t.v().arm).toBe("armed");
    t.stop();
  });

  it("intrat, dar niciun eșantion în fereastră (laptop fără senzor) → „n-am prins mișcare”, nimic trimis", async () => {
    const t = setup({ perm: "none" });
    t.sendCue(cue());
    at(300);
    t.phone.join();
    at(20_100);
    expect(t.v()).toMatchObject({ finished: true, outcome: null });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.deps.publishResult).not.toHaveBeenCalled();
    t.stop();
  });
});

describe("cue-uri care nu pornesc nimic", () => {
  it("cue de QA pe un telefon normal → ignorat; pe un telefon cu ?qa → pornește", () => {
    const a = setup();
    a.sendCue(cue({ qa: true }));
    expect(a.v().visible).toBe(false);
    a.stop();
    const b = setup({ qa: true });
    b.sendCue(cue({ qa: true }));
    expect(b.v().visible).toBe(true);
    b.stop();
  });

  it("cue întârziat (ex. ținut de iOS cât era ecranul blocat) → ignorat", () => {
    const t = setup();
    t.sendCue(cue({ sentAt: Date.now() - 13_000 }));
    expect(t.v().visible).toBe(false);
    t.stop();
  });

  it("R pe /drop, apoi D: drop-ul nou (replaces = cel în curs) îl înlocuiește; cel oprit nu trimite nimic", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    at(3000);
    expect(t.v()).toMatchObject({ id: "d1aaaaaa", arm: "armed" });
    t.sendCue(cue({ id: "d2bbbbbb", sentAt: Date.now(), replaces: "d1aaaaaa" }));
    at(3040);
    expect(t.v()).toMatchObject({ id: "d2bbbbbb", arm: "armed", stage: "announce", count: 10 });
    t.sendCue(cue({ id: "d1aaaaaa", goInMs: 6000, sentAt: Date.now() })); // retrimiterea întârziată a celui oprit
    expect(t.v().id).toBe("d2bbbbbb");
    at(23_100); // GO-ul nou la 13 000, finalul la 23 000
    await vi.advanceTimersByTimeAsync(3000);
    expect(t.published.map((r) => r.id)).toEqual(["d2bbbbbb"]);
    t.stop();
  });

  it("alt drop cât rulează unul → ignorat", () => {
    const t = setup();
    t.sendCue(cue());
    at(5000);
    t.sendCue(cue({ id: "d2bbbbbb", sentAt: Date.now() }));
    expect(t.v().id).toBe("d1aaaaaa");
    t.stop();
  });

  it("un script care înlănțuie cue-uri (replaces = cel activ) preia ecranul de cel mult 6 ori în 2 minute", () => {
    const t = setup();
    t.s.sensor = true;
    const ids: string[] = [];
    let prev: string | undefined;
    for (let i = 0; i < 8; i++) {
      const id = `x${i}aaaaaaa`;
      t.sendCue(cue({ id, goInMs: 300, windowMs: 3000, sentAt: Date.now(), ...(prev ? { replaces: prev } : {}) }));
      ids.push(t.v().id ?? "");
      prev = id;
      vi.advanceTimersByTime(1000);
    }
    expect(ids).toEqual(["x0aaaaaaa", "x1aaaaaaa", "x2aaaaaaa", "x3aaaaaaa", "x4aaaaaaa", "x5aaaaaaa", "x5aaaaaaa", "x5aaaaaaa"]);
    vi.advanceTimersByTime(120_000);
    t.sendCue(cue({ id: "d9aaaaaa", sentAt: Date.now() }));
    expect(t.v()).toMatchObject({ visible: true, id: "d9aaaaaa" });
    t.stop();
  });
});

describe("ciclul de viață", () => {
  it("instantaneul nu se schimbă fără motiv (useSyncExternalStore)", () => {
    const t = setup();
    expect(t.v()).toBe(EMPTY_DROP_VIEW);
    expect(t.phone.getSnapshot()).toBe(t.phone.getSnapshot());
    const seen = vi.fn();
    t.phone.subscribe(seen);
    at(5000);
    expect(seen).not.toHaveBeenCalled();
    t.sendCue(cue());
    const a = t.phone.getSnapshot();
    expect(t.phone.getSnapshot()).toBe(a);
    t.stop();
  });

  it("stop(): se dezabonează, oprește senzorul și timer-ele (rezultatul în așteptare nu mai pleacă)", async () => {
    const t = setup();
    t.s.sensor = true;
    t.sendCue(cue());
    jump(t);
    at(20_100);
    expect(t.v().sent).toBe("waiting");
    t.stop();
    expect(t.offs.cue).toHaveBeenCalledTimes(1);
    expect(t.offs.summary).toHaveBeenCalledTimes(1);
    expect(t.offs.hidden).toHaveBeenCalledTimes(1);
    expect(t.v()).toBe(EMPTY_DROP_VIEW);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.deps.publishResult).not.toHaveBeenCalled();
  });

  it("start() de două ori nu se abonează de două ori; pornește din nou după stop (StrictMode, Activity)", () => {
    const t = setup();
    t.phone.start();
    expect(t.offs.cue).not.toHaveBeenCalled();
    t.stop();
    const again = t.phone.start();
    t.sendCue(cue({ id: "d3cccccc" }));
    expect(t.v().visible).toBe(true);
    again();
    expect(t.v().visible).toBe(false);
  });
});
