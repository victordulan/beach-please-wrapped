// Nucleul legăturii realtime (pur, testat cu un canal fals; lib/realtime.ts îl leagă de Supabase).
//
// Ce face biblioteca singură: reconectează socket-ul (inclusiv la revenirea tab-ului pe iOS) și reintră în
// canalele căzute cu eroare. Ce NU face, și facem noi aici:
//   - un canal CLOSED (sau un join refuzat) nu mai revine niciodată → îl închidem și deschidem altul, cu backoff;
//   - trimiterile prin REST (httpSend) se adună când rețeaua e lentă/căzută → păstrăm doar ultima;
//   - o stare simplă („live” / „connecting” / „offline”) pentru pastila din /mosh.
// Nimic de aici nu aruncă spre UI.

export type LinkStatus = "live" | "connecting" | "offline";
export type SubStatus = "SUBSCRIBED" | "CHANNEL_ERROR" | "TIMED_OUT" | "CLOSED";

/** Cât folosim dintr-un RealtimeChannel. */
export interface ChannelLike {
  on(type: "broadcast", filter: { event: string }, cb: (msg: { payload?: unknown }) => void): unknown;
  subscribe(cb: (status: SubStatus, err?: Error) => void): unknown;
}

export type LinkEnv = {
  /** Creează canalul pe topic (clientul Supabase poate întoarce unul existent pe același topic). */
  open(topic: string): ChannelLike;
  close(ch: ChannelLike): unknown;
  online(): boolean;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(t: unknown): void;
  random(): number;
};

const MAX_BACKOFF_MS = 15_000;

/** 1 s, 2 s, 4 s, 8 s, apoi 15 s; ±25% jitter, ca o sală întreagă să nu revină în aceeași milisecundă. */
export function backoffMs(attempt: number, rand: number): number {
  return Math.round(Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt) * (0.75 + 0.5 * rand));
}

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* un callback din UI nu are voie să strice legătura */
  }
};

// Canalele pe care le-am închis noi. Dacă clientul ni-l dă înapoi pe același topic (închiderea nu s-a
// terminat încă, ex. la dublul mount din StrictMode), nu-l refolosim: ar fi o abonare moartă, fără mesaje.
const retired = new WeakSet<object>();

export type Subscription = { stop(): void; kick(): void };

/** Abonare la un eveniment broadcast care se reface singură, cu backoff, după CHANNEL_ERROR / TIMED_OUT / CLOSED. */
export function subscribeWithRetry(
  env: LinkEnv,
  topic: string,
  event: string,
  onMessage: (payload: unknown) => void,
  onStatus: (s: LinkStatus) => void,
): Subscription {
  let ch: ChannelLike | null = null;
  let attempt = 0;
  let timer: unknown = null;
  let waiting = false; // așteptăm să se închidă canalul vechi
  let stopped = false;
  let closing: Promise<unknown> = Promise.resolve();
  let status: LinkStatus | null = null;

  const set = (s: LinkStatus) => {
    if (s === status) return;
    status = s;
    safe(() => onStatus(s));
  };
  const notLive = () => set(env.online() ? "connecting" : "offline");

  function retire(old: ChannelLike) {
    retired.add(old);
    try {
      closing = Promise.resolve(env.close(old)).catch(() => undefined);
    } catch {
      closing = Promise.resolve();
    }
  }

  function open() {
    if (stopped) return;
    notLive();
    let mine: ChannelLike;
    try {
      mine = env.open(topic);
    } catch {
      return schedule();
    }
    if (retired.has(mine)) return schedule();
    ch = mine;
    try {
      mine.on("broadcast", { event }, (msg) => {
        if (stopped || ch !== mine) return;
        safe(() => onMessage(msg?.payload));
      });
      mine.subscribe((s) => {
        if (stopped || ch !== mine) return; // stări întârziate de pe un canal vechi
        if (s === "SUBSCRIBED") {
          attempt = 0;
          set("live");
        } else fail();
      });
    } catch {
      fail();
    }
  }

  /** Canalul curent e mort: îl închidem (oprește și reîncercările proprii ale bibliotecii) și programăm altul. */
  function fail() {
    if (stopped) return;
    if (ch) {
      const old = ch;
      ch = null;
      retire(old);
    }
    schedule();
  }

  function schedule() {
    if (stopped || timer !== null || waiting) return;
    notLive();
    timer = env.setTimer(run, backoffMs(attempt++, env.random()));
  }

  function run() {
    timer = null;
    if (waiting || stopped) return;
    waiting = true;
    void closing.then(() => {
      waiting = false;
      open();
    });
  }

  open();

  return {
    stop() {
      stopped = true;
      if (timer !== null) env.clearTimer(timer);
      timer = null;
      if (ch) {
        const old = ch;
        ch = null;
        retire(old);
      }
    },
    /** Revenit online / tab vizibil din nou: nu mai așteptăm backoff-ul. */
    kick() {
      if (stopped || status === "live") return;
      if (timer !== null) {
        env.clearTimer(timer);
        timer = null;
      } else if (ch || waiting) {
        notLive(); // un join e deja în curs
        return;
      }
      attempt = 0;
      run();
    },
  };
}

export type LatestSender<T> = {
  /** true dacă a ajuns; false dacă a eșuat sau a fost înlocuit de unul mai nou înainte să plece. */
  push(p: T): Promise<boolean>;
  /** Trimite ce așteaptă (la revenirea online / a tab-ului). */
  flush(): void;
};

/**
 * O singură trimitere în zbor; cât timp așteaptă (sau suntem offline), ține doar ultimul payload.
 * Pentru scoruri și „ce cântă acum” doar ultima valoare contează, iar așa nu se adună cereri pe o rețea lentă.
 */
export function createLatestSender<T>(
  send: (p: T) => Promise<boolean>,
  opts: { online(): boolean; onResult?(ok: boolean): void },
): LatestSender<T> {
  let busy = false;
  let pending: { p: T; resolve: (ok: boolean) => void } | null = null;

  async function pump(): Promise<void> {
    if (busy || !pending || !opts.online()) return;
    const job = pending;
    pending = null;
    busy = true;
    let ok = false;
    try {
      ok = (await send(job.p)) === true;
    } catch {
      ok = false;
    }
    busy = false;
    safe(() => opts.onResult?.(ok));
    job.resolve(ok);
    void pump();
  }

  return {
    push(p) {
      return new Promise<boolean>((resolve) => {
        pending?.resolve(false);
        pending = { p, resolve };
        void pump();
      });
    },
    flush() {
      void pump();
    },
  };
}

/**
 * Starea arătată pe telefon. Cel mai bun semn că scorul ajunge pe ecranul mare e ultima trimitere reușită;
 * înainte de prima trimitere ne uităm la abonarea la „ce cântă acum”.
 */
export function combineStatus(s: {
  available: boolean;
  online: boolean;
  sub: LinkStatus | null;
  lastSendOk: boolean | null;
  sendFails: number;
}): LinkStatus {
  if (!s.available || !s.online) return "offline";
  if (s.lastSendOk === true) return "live";
  if (s.sendFails >= 3) return "offline";
  if (s.sendFails > 0) return "connecting";
  return s.sub ?? "connecting";
}
