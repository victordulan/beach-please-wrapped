"use client";

// THE DROP (F1): operatorul + proiectorul, într-o singură pagină (încape pe 1280×720).
// D = drop în 10 s, 3 = drop în 3 s, R = înapoi. /drop?qa = drop de test: doar telefoanele cu ?qa îl primesc.
// Logica stă în lib/mosh/dropOperator.ts (testată); aici doar o legăm de browser și o desenăm.
// Tab-ul trebuie să fie în față: în fundal, browserul încetinește timerele.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AftrLogo } from "@/components/brand/Logo";
import Qr from "@/components/Qr";
import { displayFont, PrimaryButton, SecondaryButton } from "@/components/wrapped/ui";
import { BRAND } from "@/lib/brand";
import { CROWD_ONLINE_MS } from "@/lib/crowd";
import { isQA, readQA } from "@/lib/events";
import { DROP_GO_IN_MS, DROP_GO_IN_SHORT_MS, dropCount, dropStage, formatReaction } from "@/lib/mosh/drop";
import { createDropOperator, IDLE_OPERATOR_VIEW, type OperatorDeps, type OperatorView } from "@/lib/mosh/dropOperator";
import { onDropResults, onScores, publishDrop, publishDropSummary, realtimeAvailable } from "@/lib/realtime";
import { sponsorFor, sponsorLine } from "@/lib/sponsor";

const RUN_KEY = "bpw.drop.run"; // sessionStorage: drop-ul în curs supraviețuiește unei reîncărcări
const CLOCK_MS = 50;

function operatorDeps(): OperatorDeps {
  return {
    publishDrop,
    publishSummary: publishDropSummary,
    onResults: onDropResults,
    now: () => Date.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (t) => window.clearTimeout(t as number),
    random: Math.random,
    qa: isQA,
    load: () => sessionStorage.getItem(RUN_KEY),
    save: (v) => sessionStorage.setItem(RUN_KEY, v),
    clear: () => sessionStorage.removeItem(RUN_KEY),
  };
}

const idleView = () => IDLE_OPERATOR_VIEW;
const onStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};
const qaSnapshot = () => {
  try {
    return readQA(location.search, localStorage.getItem("bpw.qa"));
  } catch {
    return false;
  }
};

/** Ceasul de perete, la 50 ms, doar cât rulează drop-ul `key`; 0 până la primul tic al acestui drop. */
function useClock(key: string | null): number {
  const [c, setC] = useState<{ key: string | null; now: number }>({ key: null, now: 0 });
  useEffect(() => {
    if (!key) return;
    const tick = () => setC({ key, now: Date.now() });
    const raf = requestAnimationFrame(tick);
    const id = window.setInterval(tick, CLOCK_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [key]);
  return c.key === key ? c.now : 0;
}

/** „Telefoane în pit acum”: scorurile din ultimele 7 s (un telefon nemișcat trimite semn de viață la 5 s, ca pe /stage).
 *  Doar cât nu rulează un drop: în timpul drop-ului nu dublăm livrările de scoruri de lângă /stage (limita Supabase Free).
 *  Reabonarea vine la 3 s după rezultat, ca să nu cadă peste rezultatul sălii trimis tuturor telefoanelor. */
const PIT_RESUME_MS = 3000;
// Tab-ul /drop în fundal (proiectorul arată /stage) nu ascultă scorurile: altfel fiecare scor se numără de 3 ori, nu de 2.
const onVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
const tabVisible = () => document.visibilityState === "visible";

function usePitCount(on: boolean): number {
  const [n, setN] = useState(0);
  const shown = useSyncExternalStore(onVisibility, tabVisible, () => false);
  useEffect(() => {
    if (!on || !shown) return;
    const seen = new Map<string, number>();
    let off: (() => void) | null = null;
    const wait = window.setTimeout(() => {
      off = onScores((p) => seen.set(p.deviceId, Date.now()));
    }, PIT_RESUME_MS);
    const id = window.setInterval(() => {
      const now = Date.now();
      for (const [d, at] of seen) if (now - at > CROWD_ONLINE_MS) seen.delete(d);
      setN(seen.size);
    }, 1000);
    return () => {
      window.clearTimeout(wait);
      off?.();
      window.clearInterval(id);
    };
  }, [on, shown]);
  return n;
}

type RunView = Extract<OperatorView, { k: "run" }>;

function Running({ v, now: t }: { v: RunView; now: number }) {
  if (!t) return null; // primul cadru, înainte de primul tic al ceasului
  if (t >= v.endAt) {
    return (
      <div className="text-center">
        <p className="text-[min(9vh,6vw)] font-black uppercase leading-none" style={displayFont(75)}>
          Se adună rezultatele…
        </p>
        <p className="mt-[2vh] text-[min(5vh,3.4vw)] text-white/80">
          {v.got} {v.got === 1 ? "telefon" : "telefoane"}
        </p>
      </div>
    );
  }
  const stage = dropStage(v, t);
  const count = dropCount(v, t);
  if (stage === "go") {
    return (
      <p className="text-[min(42vh,26vw)] leading-[0.85] font-black uppercase" style={{ ...displayFont(62), color: BRAND.lime }}>
        SARI!
      </p>
    );
  }
  if (stage === "measure") {
    return (
      <div className="text-center">
        <p className="text-[min(12vh,8vw)] font-black uppercase leading-none" style={displayFont(75)}>
          Măsurăm…
        </p>
        <p className="mt-[2vh] text-[min(30vh,18vw)] leading-[0.85] font-black tabular-nums" style={displayFont(62)}>
          {count}
        </p>
      </div>
    );
  }
  return (
    <div className="text-center">
      <p
        className={`${stage === "count" ? "text-[min(52vh,32vw)]" : "text-[min(34vh,22vw)]"} leading-[0.85] font-black tabular-nums`}
        style={displayFont(62)}
      >
        {count}
      </p>
      <p className="mt-[2vh] text-[min(6vh,4vw)] font-black uppercase" style={displayFont(75)}>
        Jos toată lumea. La zero sărim.
      </p>
      {v.resumed && <p className="mt-[1vh] text-[min(2.6vh,1.8vw)] text-white/50">Continuat după reîncărcarea paginii.</p>}
    </div>
  );
}

function RoomResult({
  v,
  pit,
  onAgain,
  onBack,
}: {
  v: Extract<OperatorView, { k: "result" }>;
  pit: number;
  onAgain: () => void;
  onBack: () => void;
}) {
  const s = v.summary;
  if (s.phones === 0) {
    return (
      <div className="max-w-[70vw] text-center">
        <p className="text-[min(7vh,4.6vw)] font-black uppercase leading-tight" style={displayFont(75)}>
          Niciun telefon n-a răspuns.
        </p>
        <p className="mt-[2vh] text-[min(3.4vh,2.3vw)] text-white/80">
          Telefoanele sunt pe /mosh, cu pagina deschisă? Acum în pit: {pit}.
        </p>
        <PrimaryButton className="mt-[4vh]" onClick={onBack}>
          Înapoi
        </PrimaryButton>
      </div>
    );
  }
  return (
    <div className="grid w-full grid-cols-[1.1fr_1fr] items-center gap-[4vw]">
      <div>
        <p className="label">Energia sălii</p>
        <p className="text-[min(30vh,18vw)] leading-[0.85] font-black tabular-nums" style={displayFont(62)}>
          {s.energy}
        </p>
        <p className="mt-[1.5vh] text-[min(5vh,3.2vw)] font-black uppercase leading-tight" style={displayFont(75)}>
          {s.jumped} din {s.phones} au sărit
        </p>
        <p className="mt-[1vh] text-[min(3.4vh,2.3vw)] text-white/80">
          {s.syncPct !== null ? `Sincron ${s.syncPct}%` : "Sincron: prea puține reflexe"}
          {s.fastest ? ` · Cel mai rapid: ${s.fastest.nickname}, ${formatReaction(s.fastest.ms)}` : ""}
        </p>
      </div>
      <div>
        <p className="label">Top 3</p>
        <ol className="mt-[1.5vh] flex flex-col gap-[1.2vh]">
          {s.top.map((t, i) => (
            <li
              key={`${i}-${t.nickname}`}
              className="edge flex items-baseline justify-between gap-4 rounded-[22px] bg-[#0B1B45] px-[1.6vw] py-[1.2vh] text-[min(4.4vh,2.9vw)]"
            >
              <span className="min-w-0 truncate font-bold">
                {i + 1}. {t.nickname}
              </span>
              <span className="font-black tabular-nums" style={displayFont(62)}>
                {t.score}
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-[4vh] flex flex-wrap gap-[1.2vw]">
          <PrimaryButton onClick={onAgain}>Încă un drop</PrimaryButton>
          <SecondaryButton onClick={onBack}>Înapoi</SecondaryButton>
        </div>
      </div>
    </div>
  );
}

export default function DropPage() {
  const [op] = useState(() => createDropOperator(operatorDeps()));
  const v = useSyncExternalStore(op.subscribe, op.getSnapshot, idleView);
  const qa = useSyncExternalStore(onStorage, qaSnapshot, () => false);
  const running = v.k === "run";
  const now = useClock(running ? v.id : null);
  // pauză de la apăsarea DROP până la rezultat: cue-ul (N livrări) nu se adună peste scorurile livrate și aici
  const pit = usePitCount(v.k === "idle" || v.k === "failed" || v.k === "result");
  const flashRef = useRef<HTMLDivElement>(null);
  const flashed = useRef<string | null>(null);

  useEffect(() => {
    isQA(); // ține minte ?qa / ?qa=0 din URL (ca pastila „Mod test”)
    return op.start();
  }, [op]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === "d") op.fire(DROP_GO_IN_MS);
      else if (k === "3") op.fire(DROP_GO_IN_SHORT_MS);
      else if (k === "r") op.reset();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [op]);

  // „SARI!”: un singur flash pe drop, niciodată stroboscop; deloc cu „reduce motion”
  const goId = running && now >= v.goAt && now < v.goAt + 700 ? v.id : null;
  useEffect(() => {
    if (!goId || flashed.current === goId) return;
    flashed.current = goId;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    flashRef.current?.animate?.([{ opacity: 0 }, { opacity: 0.85, offset: 0.15 }, { opacity: 0 }], { duration: 500, easing: "ease-out" });
  }, [goId]);

  const sponsor = sponsorLine(sponsorFor(v.k === "run" || v.k === "result" ? v.sponsorId : null));
  const live = realtimeAvailable();

  return (
    <main
      className="flex h-dvh w-full flex-col overflow-hidden px-[4vw] pt-[4vh] pb-[3vh] text-white"
      // proiectoarele spală negrul: noapte mai închisă decât pe telefon (ca /battle)
      style={{ background: "#000a26", fontFamily: "var(--font-text), system-ui, sans-serif" }}
    >
      <header className="flex items-start justify-between gap-[3vw]">
        <div className="flex items-center gap-[1.6vw]">
          <AftrLogo height={44} />
          <div>
            <h1 className="text-[min(6vh,4vw)] leading-none font-black uppercase" style={displayFont(75)}>
              Drop-ul nopții
            </h1>
            <p className="mt-[0.6vh] text-[min(2.8vh,1.9vw)] text-white/65">{sponsor}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-[0.8vh] text-right text-[min(2.4vh,1.6vw)]">
          {qa && (
            <a href="/drop?qa=0" className="rounded-full bg-[#FD7FD2] px-3 py-1 font-semibold text-[#001030]">
              Mod test: doar telefoanele cu ?qa primesc drop-ul. <span className="underline underline-offset-2">Ieși</span>
            </a>
          )}
          {!live && <p className="text-white/65">Fără Supabase: merge doar între taburile acestui browser.</p>}
        </div>
      </header>

      <section className="flex min-h-0 flex-1 items-center justify-center">
        {(v.k === "idle" || v.k === "failed") && (
          <div className="grid w-full grid-cols-[1.2fr_1fr] items-center gap-[4vw]">
            <div>
              <p className="text-[min(8vh,5.4vw)] leading-[0.95] font-black uppercase" style={displayFont(75)}>
                Toată sala sare la zero.
              </p>
              <p className="mt-[2vh] text-[min(3.4vh,2.3vw)] text-white/80">
                {pit} {pit === 1 ? "telefon" : "telefoane"} în pit acum. Drop-ul ajunge pe orice telefon cu /mosh deschis.
              </p>
              {v.k === "failed" && (
                <p className="mt-[2vh] text-[min(3.4vh,2.3vw)] text-[#FD7FD2]">N-a plecat. Verifică netul și apasă din nou.</p>
              )}
              <div className="mt-[4vh] flex flex-wrap gap-[1.2vw]">
                <PrimaryButton onClick={() => op.fire(DROP_GO_IN_MS)}>DROP în 10 s</PrimaryButton>
                <SecondaryButton onClick={() => op.fire(DROP_GO_IN_SHORT_MS)}>DROP în 3 s</SecondaryButton>
              </div>
            </div>
            <div className="flex flex-col items-center gap-[1.5vh]">
              <Qr path="/mosh" size={240} className="h-[min(40vh,24vw)] w-[min(40vh,24vw)]" />
              <p className="max-w-[28vw] text-center text-[min(2.6vh,1.8vw)] text-white/80">
                Scanează, ține /mosh deschis și așteaptă drop-ul.
              </p>
            </div>
          </div>
        )}
        {v.k === "sending" && (
          <p className="text-[min(9vh,6vw)] font-black uppercase" style={displayFont(75)}>
            Trimit drop-ul…
          </p>
        )}
        {v.k === "run" && <Running v={v} now={now} />}
        {v.k === "result" && (
          <RoomResult v={v} pit={pit} onAgain={() => op.fire(DROP_GO_IN_MS)} onBack={() => op.reset()} />
        )}
      </section>

      <footer className="text-[min(2.2vh,1.5vw)] text-white/45">D = drop în 10 s · 3 = drop în 3 s · R = înapoi</footer>
      <div ref={flashRef} aria-hidden className="pointer-events-none fixed inset-0 z-50 opacity-0" style={{ background: BRAND.white }} />
    </main>
  );
}
