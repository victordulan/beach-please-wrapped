"use client";

// F12, crainicul de pe proiector: o bandă cu o replică scurtă când se întâmplă ceva în sală.
// Doar props: NU se abonează la scoruri și nu trimite nimic pe realtime (ecranul care îl montează are deja datele).
//
// - Replicile scrise de AI sunt șabloane pregătite dinainte (deck), deci apar pe loc, cu eticheta „AI · live”.
// - Cifrele și numele le pune ecranul, local; la /api/mc pleacă doar cifre (Art. 9.5).
// - Fără cheie API, la timeout sau refuz: replicile scrise de oameni acoperă orice moment.
// - Operator: M deschide panoul (Auto / Regie / Oprit, aprobare, jurnal), Esc scoate replica de pe ecran.
//   ?mc=off|auto|regie în URL fixează modul (ținut minte în bpw.mc.mode).
// - Mai multe instanțe pe aceeași pagină (ex. /stage + bătălia pe B): vorbește doar ultima montată; deck-ul e comun.
// - Ceasul evenimentelor e al fiecărei instanțe (lib/stageMC.ts, startClock): pornește din starea sălii la primul
//   tick activ (montare, reîncărcare, revenire după bătălie / vitrină / QR mare / Oprit), deci nu anunță ce era deja
//   pe ecran; în primele 10 s de la montare doar ascultă (sosesc datele). Comune rămân modul, deck-ul, jurnalul și
//   bugetul de cereri (un proiector).
// - Replici noi de la AI doar cu telefoane în pit (roomActive); în regie, cele care așteaptă aprobarea contează.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { fetchMCLines } from "@/lib/ai/mcClient";
import {
  addAILines,
  afterFetch,
  buildRequest,
  type DeckLine,
  type FetchState,
  INITIAL_CLOCK,
  INITIAL_FETCH,
  markSpoke,
  type MCInput,
  type MCMode,
  type MCPerson,
  type MCVenue,
  needKinds,
  pickLine,
  pushSample,
  readMode,
  RECENT_N,
  roomActive,
  type Sample,
  setStatus,
  SHOW_MS,
  shouldFetch,
  shouldSpeak,
  type Spoken,
  tickClock,
  trendOf,
  valuesFrom,
  VENUE_KINDS,
  WARMUP_MS,
} from "@/lib/stageMC";

export type StageMCProps = {
  venue: MCVenue;
  online: number;
  avg: number;
  max: number;
  record: number;
  hypeAt?: number;
  leader: MCPerson | null;
  runnerUp?: MCPerson | null;
  song?: { key: number; title: string } | null;
  crews?: number;
  paused?: boolean;
  className?: string;
};

const STORAGE_KEY = "bpw.mc.mode";
const TICK_MS = 1000;
const LOG_MAX = 30;

// Stare comună tuturor instanțelor de pe pagină.
const shared: { mode: MCMode | null; deck: DeckLine[]; log: Spoken[]; fetch: FetchState; filtered: number; panel: boolean } = {
  mode: null,
  deck: [],
  log: [],
  fetch: INITIAL_FETCH,
  filtered: 0,
  panel: false,
};
const owners: symbol[] = [];
const listeners = new Set<() => void>();
let version = 0;
function emit() {
  version++;
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
const getVersion = () => version;
const getServerVersion = () => 0;

function saveMode(m: MCMode) {
  try {
    localStorage.setItem(STORAGE_KEY, m);
  } catch {
    // stocare blocată: modul ține doar cât e pagina deschisă
  }
}

// Acțiunile panoului (în afara componentelor: starea e a modulului, nu a unei instanțe).
function changeMode(m: MCMode) {
  shared.mode = m;
  saveMode(m);
  emit();
}
function decideLine(id: string, s: "ok" | "rejected") {
  shared.deck = setStatus(shared.deck, id, s);
  emit();
}

export default function StageMC(props: StageMCProps) {
  const [me] = useState(() => Symbol("mc"));
  useSyncExternalStore(subscribe, getVersion, getServerVersion);
  const [current, setCurrent] = useState<Spoken | null>(null);
  const [visible, setVisible] = useState(false);
  const propsRef = useRef(props);
  const forceRef = useRef(false);
  const hideRef = useRef<() => void>(() => {});

  useEffect(() => {
    propsRef.current = props;
  });

  // modul (o singură dată pe pagină) + stiva de proprietari
  useEffect(() => {
    if (shared.mode === null) {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(STORAGE_KEY);
      } catch {
        stored = null;
      }
      const search = window.location.search;
      shared.mode = readMode(search, stored);
      if (new URLSearchParams(search).has("mc")) saveMode(shared.mode);
    }
    owners.push(me);
    emit();
    return () => {
      const k = owners.indexOf(me);
      if (k >= 0) owners.splice(k, 1);
      emit();
    };
  }, [me]);

  // un singur interval de 1 s: evenimente → replică; din când în când, cere șabloane noi
  useEffect(() => {
    let clock = INITIAL_CLOCK;
    let restart = true; // primul tick activ: ceasul pornește din starea sălii, fără replică
    // încălzirea ține de montare (atunci sosesc datele sălii); o reluare după vitrină / QR / bătălie doar preia starea
    const warmUntil = Date.now() + WARMUP_MS;
    let samples: Sample[] = [];
    let hideTimer = 0;
    hideRef.current = () => {
      window.clearTimeout(hideTimer);
      setVisible(false);
      setCurrent(null);
    };

    const tick = () => {
      const p = propsRef.current;
      const mode = shared.mode;
      if (owners.at(-1) !== me || !mode || mode === "off" || p.paused) {
        restart = true; // la revenire nu anunță, cu întârziere, ce s-a întâmplat cât nu era pe ecran
        return;
      }
      const now = Date.now();
      const input: MCInput = {
        venue: p.venue,
        online: p.online,
        avg: p.avg,
        max: p.max,
        record: p.record,
        hypeAt: p.hypeAt ?? 0,
        leader: p.leader,
        runnerUp: p.runnerUp ?? null,
        song: p.song ?? null,
        crews: p.crews ?? 0,
      };
      samples = pushSample(samples, now, input.avg);

      const d = tickClock(clock, input, now, restart, warmUntil);
      restart = false;
      clock = d.clock;
      if (d.event && shouldSpeak(clock, d.event, now)) {
        const recent = shared.log.slice(-RECENT_N).map((l) => l.tpl);
        const r = pickLine(shared.deck, d.event, valuesFrom(input), recent, mode, now);
        if (r) {
          shared.deck = r.deck;
          shared.log = [...shared.log, r.spoken].slice(-LOG_MAX);
          clock = markSpoke(clock, d.event, input, now);
          setCurrent(r.spoken);
          setVisible(true);
          window.clearTimeout(hideTimer);
          hideTimer = window.setTimeout(() => setVisible(false), SHOW_MS);
          emit();
        }
      }

      const force = forceRef.current;
      forceRef.current = false;
      const need = needKinds(shared.deck, input.venue, mode);
      const kinds = force && !need.length ? VENUE_KINDS[input.venue] : need;
      const ctx = { mode, active: roomActive(input), visible: document.visibilityState === "visible", need: kinds, force };
      if (!shouldFetch(shared.fetch, ctx, now)) return;
      const req = buildRequest(input, trendOf(samples, now), kinds, shared.fetch.round);
      shared.fetch = { ...shared.fetch, inFlight: true };
      emit();
      fetchMCLines(req)
        .then((r) => {
          if (r.ok) {
            shared.deck = addAILines(shared.deck, r.lines, shared.mode === "regie" ? "regie" : "auto", Date.now());
            shared.filtered += r.dropped;
          }
          shared.fetch = afterFetch(shared.fetch, r.ok ? { ok: true } : r, Date.now());
        })
        .catch(() => {
          shared.fetch = afterFetch(shared.fetch, { ok: false }, Date.now());
        })
        .finally(emit);
    };

    const id = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(hideTimer);
    };
  }, [me]);

  // tastele operatorului (doar proprietarul): M = panoul, Esc = scoate replica de pe ecran
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (owners.at(-1) !== me) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") hideRef.current();
      else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        shared.panel = !shared.panel;
        emit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [me]);

  const mode = shared.mode;
  const owner = owners.at(-1) === me;
  const panel = owner && shared.panel ? <Panel onHide={() => hideRef.current()} onForce={() => (forceRef.current = true)} /> : null;
  if (!mode || mode === "off") return panel;

  const { className = "" } = props;
  return (
    <>
      <div
        data-testid="stage-mc"
        data-mode={mode}
        aria-live="polite"
        className={`flex min-h-[min(7vh,5vw)] min-w-0 items-center justify-center gap-[1vw] transition-opacity duration-300 ${visible && current ? "opacity-100" : "opacity-0"} ${className}`}
      >
        {current?.source === "ai" && (
          <span
            data-testid="stage-mc-ai"
            className="shrink-0 rounded-full px-[0.9vw] py-[0.3vh] text-[min(2.4vh,1.5vw)] font-semibold whitespace-nowrap text-[#73F94C] shadow-[inset_0_0_0_2px_#73F94C]"
          >
            {current.approved ? "AI · aprobat de regie" : "AI · live"}
          </span>
        )}
        <p data-testid="stage-mc-line" data-source={current?.source} data-kind={current?.kind} className="min-w-0 truncate text-[min(4.4vh,2.6vw)] font-bold">
          {current?.text}
        </p>
      </div>
      {panel}
    </>
  );
}

function Panel({ onHide, onForce }: { onHide: () => void; onForce: () => void }) {
  const mode = shared.mode ?? "auto";
  const pending = shared.deck.filter((d) => d.status === "pending").slice(0, 8);
  const ready = shared.deck.filter((d) => d.status === "ok" && (mode !== "regie" || d.approved)).length;

  const setMode = (m: MCMode) => {
    if (m === "off") onHide();
    changeMode(m);
  };
  const copyLog = () => {
    try {
      void navigator.clipboard.writeText(JSON.stringify(shared.log, null, 1)).catch(() => undefined);
    } catch {
      // clipboard indisponibil (HTTP, permisiuni): jurnalul rămâne în panou
    }
  };

  return (
    <div data-testid="stage-mc-panel" className="fixed bottom-6 left-6 z-50 w-96 space-y-2 rounded-2xl bg-zinc-900 p-4 text-left text-sm text-white shadow-2xl">
      <p className="font-bold">Crainic (M). Esc ascunde replica.</p>
      <div className="flex gap-2">
        {(["auto", "regie", "off"] as const).map((m) => (
          <button key={m} data-testid={`mc-mode-${m}`} onClick={() => setMode(m)} className={`flex-1 rounded p-2 font-bold ${mode === m ? "bg-fuchsia-600" : "bg-zinc-800"}`}>
            {m === "auto" ? "Auto" : m === "regie" ? "Regie" : "Oprit"}
          </button>
        ))}
      </div>
      {mode === "regie" && (
        <div className="max-h-48 space-y-1 overflow-y-auto border-t border-zinc-700 pt-2">
          <p className="text-zinc-400">{pending.length ? "Propuneri AI de aprobat:" : "Nicio propunere AI nouă."}</p>
          {pending.map((d) => (
            <div key={d.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate" title={d.tpl}>
                {d.tpl}
              </span>
              <button onClick={() => decideLine(d.id, "ok")} className="rounded bg-fuchsia-600 px-2 py-1 font-bold">
                Aprobă
              </button>
              <button onClick={() => decideLine(d.id, "rejected")} className="rounded bg-zinc-700 px-2 py-1">
                Respinge
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="text-zinc-400">
        {ready} replici AI gata · {shared.filtered} respinse de filtru
      </p>
      <ol className="max-h-40 space-y-0.5 overflow-y-auto border-t border-zinc-700 pt-2">
        {shared.log
          .slice(-10)
          .reverse()
          .map((l) => (
            <li key={`${l.at}-${l.tpl}`} className="truncate">
              <span className={l.source === "ai" ? "text-[#73F94C]" : "text-zinc-400"}>{l.source === "ai" ? "AI" : "local"}</span> {l.text}
            </li>
          ))}
      </ol>
      <div className="flex gap-2">
        <button onClick={copyLog} className="flex-1 rounded bg-zinc-700 p-2">
          Copiază jurnalul
        </button>
        <button onClick={onForce} disabled={mode === "off" || shared.fetch.inFlight} className="flex-1 rounded bg-zinc-700 p-2 disabled:opacity-50">
          Cere replici acum
        </button>
      </div>
    </div>
  );
}
