"use client";

// Procesarea pe telefon (Task 4 Step 1): momentul de așteptare dinaintea story-ului, făcut cinematic.
// Cerul de aurora se mișcă lent, soarele urcă și se aprinde odată cu progresul, inelele (vinil + cadran) se rotesc,
// pașii se aprind pe rând, iar procentul numără în sus. La „gata” (etapa textelor) pornește o singură explozie de lumină.
// Performanță: doar transform/opacity pe câteva straturi, gradiente fără blur; prefers-reduced-motion = static.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Horizon } from "@/components/brand/Horizon";
import { displayFont, Screen } from "@/components/wrapped/ui";
import { isIOSDevice } from "@/lib/inApp";
import type { Progress } from "@/lib/wrapped/flow";

const MESSAGES = [
  "Numărăm câte poze ai cu scena…",
  "Căutăm ora la care ai plecat acasă…",
  "Verificăm dacă ai prins apusul…",
  "Măsurăm cât de tare ai sărit în clipuri…",
  "Punem seturile în ordine…",
  "Nicio poză nu pleacă de pe telefon. Promitem.",
];

const STEPS: { phase: Exclude<Progress["phase"], "done">; label: string }[] = [
  { phase: "times", label: "Citim ora pozelor" },
  { phase: "signals", label: "Ne uităm la poze" },
  { phase: "videos", label: "Măsurăm mosh-ul din clipuri" },
];
const ORDER: Progress["phase"][] = ["times", "signals", "videos", "done"];

// fiecare fază are o felie din bară, ca progresul să nu sară înapoi
const PHASE_SPAN: Record<Progress["phase"], [number, number]> = {
  times: [0, 0.45],
  signals: [0.45, 0.8],
  videos: [0.8, 0.98],
  done: [1, 1],
};

// W1: pe iPhone, între „Adaugă” în selector și primirea fișierelor pot trece 1–2 minute (iOS copiază pozele).
// Doar după o atingere, deci numai pe client; „Telefonul” dacă ecranul apare și pe Android (poze din cloud).
const preparingText = () =>
  isIOSDevice() ? "iPhone pregătește pozele…" : "Telefonul pregătește pozele…";

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia?.(REDUCE_QUERY);
  mq?.addEventListener?.("change", cb);
  return () => mq?.removeEventListener?.("change", cb);
}
const readReduced = () => !!window.matchMedia?.(REDUCE_QUERY).matches;

/** Cifra urcă lin spre țintă (contor), fără să coboare. Cu prefers-reduced-motion: direct ținta, fără animație. */
function useTicker(target: number) {
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, () => false);
  const [v, setV] = useState(0);
  const cur = useRef(0);
  useEffect(() => {
    if (reduced) {
      cur.current = target; // ținta se afișează derivat (mai jos), fără setState în efect
      return;
    }
    let raf = 0;
    const tick = () => {
      const d = target - cur.current;
      if (Math.abs(d) < 0.5) {
        cur.current = target;
        setV(target);
        return;
      }
      cur.current += d * 0.06;
      setV(Math.round(cur.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  return reduced ? target : v;
}

const CSS = `
.proc-sky{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}
.proc-handoff{position:fixed;inset:0;pointer-events:none;z-index:0;background:#001030;transition:opacity 900ms cubic-bezier(.23,1,.32,1)}
@media (prefers-reduced-motion: reduce){.proc-handoff{transition:none}}
.proc-blob{position:absolute;border-radius:9999px;will-change:transform;opacity:var(--o,1);transition:opacity 900ms var(--ease)}
.proc-b1{width:150%;height:62%;left:-55%;top:-14%;background:radial-gradient(closest-side,rgb(238 67 223/.42),rgb(238 67 223/0) 72%);animation:proc-drift1 17s ease-in-out infinite alternate}
.proc-b2{width:130%;height:58%;right:-60%;top:8%;background:radial-gradient(closest-side,rgb(58 18 96/.95),rgb(58 18 96/0) 74%);animation:proc-drift2 21s ease-in-out infinite alternate}
.proc-b3{width:140%;height:55%;left:-20%;top:34%;background:radial-gradient(closest-side,rgb(209 38 150/.38),rgb(209 38 150/0) 72%);animation:proc-drift3 14s ease-in-out infinite alternate}
.proc-b4{width:90%;height:40%;right:-30%;top:-10%;background:radial-gradient(closest-side,rgb(253 127 210/.28),rgb(253 127 210/0) 70%);animation:proc-drift2 19s ease-in-out -6s infinite alternate-reverse}
@keyframes proc-drift1{to{transform:translate3d(22%,10%,0) scale(1.12)}}
@keyframes proc-drift2{to{transform:translate3d(-24%,14%,0) scale(1.18) rotate(14deg)}}
@keyframes proc-drift3{to{transform:translate3d(14%,-12%,0) scale(.9)}}
.proc-stars{position:absolute;left:0;top:0;width:2px;height:2px;border-radius:9999px;background:transparent;animation:proc-twinkle 3.6s ease-in-out infinite alternate}
.proc-stars.s2{animation-duration:4.8s;animation-delay:-2s}
@keyframes proc-twinkle{from{opacity:.15}to{opacity:.9}}
.proc-grain{position:absolute;inset:0;opacity:.35;background:linear-gradient(180deg,rgb(0 16 48/0) 40%,rgb(0 16 48/.85) 100%)}

.proc-stage{position:relative}
.proc-halo{position:absolute;left:50%;top:66%;width:120%;aspect-ratio:1;translate:-50% -50%;border-radius:9999px;
  background:radial-gradient(closest-side,rgb(253 127 210/.55),rgb(238 67 223/.28) 38%,rgb(58 18 96/0) 70%);
  opacity:var(--heat);transition:opacity 900ms var(--ease);animation:proc-breathe 3.2s ease-in-out infinite;will-change:transform}
@keyframes proc-breathe{0%,100%{transform:scale(.92)}50%{transform:scale(1.06)}}
.proc-dial{position:absolute;left:0;right:0;bottom:34%;aspect-ratio:400/172;overflow:hidden;pointer-events:none}
.proc-ring{position:absolute;left:50%;top:100%;aspect-ratio:1;translate:-50% -50%;will-change:transform}
.proc-spin{animation:proc-spin 26s linear infinite}
.proc-spin-r{animation:proc-spin 40s linear infinite reverse}
.proc-spin-f{animation:proc-spin 9s linear infinite}
@keyframes proc-spin{to{transform:rotate(360deg)}}
.proc-arc{transition:stroke-dashoffset 800ms var(--ease)}
.proc-tip{transition:transform 800ms var(--ease)}
.proc-burst{position:absolute;left:50%;top:66%;width:70%;aspect-ratio:1;translate:-50% -50%;border-radius:9999px;
  border:2px solid rgb(253 127 210/.9);box-shadow:0 0 40px rgb(238 67 223/.8),inset 0 0 30px rgb(253 127 210/.6);
  opacity:0;animation:proc-burst 1.3s var(--ease) 1 both;pointer-events:none}
.proc-burst.b2{animation-delay:.18s;border-color:rgb(255 255 255/.75)}
@keyframes proc-burst{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(2.3)}}
.proc-flash{position:absolute;inset:-20% -10%;background:radial-gradient(closest-side at 50% 66%,rgb(253 127 210/.55),transparent 70%);
  opacity:0;animation:proc-flash 1.1s ease-out 1 both;pointer-events:none}
@keyframes proc-flash{0%{opacity:0}18%{opacity:1}100%{opacity:0}}

.proc-msg{animation:proc-msg-in 700ms var(--ease) backwards}
@keyframes proc-msg-in{from{opacity:0;transform:translateY(18px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
.proc-grad-text{background:linear-gradient(100deg,#fff 0%,#fff 38%,#FD7FD2 62%,#EE43DF 100%);-webkit-background-clip:text;background-clip:text;color:transparent}

.proc-row{animation:proc-row-in 600ms var(--ease) backwards}
@keyframes proc-row-in{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
.proc-shimmer{background:linear-gradient(90deg,#fff 0%,#fff 40%,#FD7FD2 50%,#fff 60%,#fff 100%);background-size:250% 100%;
  -webkit-background-clip:text;background-clip:text;color:transparent;animation:proc-shimmer 2.2s linear infinite}
@keyframes proc-shimmer{from{background-position:100% 0}to{background-position:-150% 0}}
.proc-dot{position:relative;display:grid;place-items:center;width:18px;height:18px;border-radius:9999px;flex:none;
  transition:background-color 400ms var(--ease),box-shadow 400ms var(--ease),border-color 400ms var(--ease)}
.proc-dot[data-s="todo"]{border:1.5px solid rgb(255 255 255/.22)}
.proc-dot[data-s="live"]{border:1.5px solid #EE43DF;box-shadow:0 0 12px rgb(238 67 223/.7)}
.proc-dot[data-s="live"]::after{content:"";position:absolute;inset:3px;border-radius:9999px;background:#EE43DF;animation:proc-ping 1.4s ease-in-out infinite}
.proc-dot[data-s="ok"]{background:linear-gradient(135deg,#FD7FD2,#D12696);box-shadow:0 0 10px rgb(238 67 223/.45)}
.proc-dot svg{animation:proc-check 420ms var(--ease) backwards}
@keyframes proc-ping{0%,100%{transform:scale(.7);opacity:.7}50%{transform:scale(1);opacity:1}}
@keyframes proc-check{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}
.proc-track{position:relative;height:3px;border-radius:9999px;background:rgb(255 255 255/.1);overflow:hidden}
.proc-fill{position:absolute;inset:0;transform-origin:left;transition:transform 800ms var(--ease);
  background:linear-gradient(90deg,#3A1260,#D12696 40%,#EE43DF 70%,#FD7FD2)}
.proc-fill::after{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(90deg,transparent,rgb(255 255 255/.7),transparent);
  animation:proc-sweep 1.8s var(--ease) infinite}
@keyframes proc-sweep{from{transform:translateX(-100%)}to{transform:translateX(260%)}}

@media (prefers-reduced-motion: reduce){
  .proc-blob,.proc-stars,.proc-halo,.proc-spin,.proc-spin-r,.proc-spin-f,.proc-shimmer,.proc-fill::after,.proc-dot[data-s="live"]::after{animation:none!important}
  .proc-burst,.proc-flash{display:none}
  .proc-msg,.proc-row,.proc-dot svg{animation:proc-fade 1ms backwards}
  .proc-shimmer{color:#fff;background:none}
}
@keyframes proc-fade{from{opacity:1}}
`;

// stele fixe (un singur element, box-shadow): două straturi care clipesc defazat
const STARS_A =
  "36px 60px #fff, 120px 140px #fff, 300px 40px #fff, 350px 190px #fff, 200px 90px #FD7FD2, 80px 260px #fff, 260px 300px #fff";
const STARS_B =
  "60px 120px #fff, 170px 30px #fff, 330px 110px #FD7FD2, 240px 210px #fff, 20px 200px #fff, 380px 280px #fff, 150px 330px #fff";


// ── Trecerea în story (cadrul 0 al intro-ului): același cer, același soare Ø760 la (540, 1180), orizontul la 1560.
// Geometria player-ului (RemotionStory): contain pe înălțimea utilă 1720, centrat, ecranul întreg (fixed inset-0).
const COMP_W = 1080;
const COMP_H = 1920;
const USEFUL_H = 1720;
const HANDOFF_SKY = "linear-gradient(180deg, #001030 0%, #1E1347 25%, #3A1260 55%, #82237B 80%, #D12696 100%)"; // SUNSET din Intro
const HANDOFF_SUN = "linear-gradient(180deg, #FD7FD2, #F664D9, #EE43DF)";
const HANDOFF_MASK =
  "linear-gradient(180deg, #000 0%, #000 52%, transparent 52%, transparent 55.6%, #000 55.6%, #000 68%, transparent 68%, transparent 73.2%, #000 73.2%, #000 84%, transparent 84%, transparent 90.8%, #000 90.8%)";

function useStoryBox() {
  const [box, setBox] = useState<{ s: number; left: number; top: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      // clientWidth, nu innerWidth: un element decorativ care iese din ecran lărgește layout viewport-ul pe mobil
      const w = document.documentElement.clientWidth || window.innerWidth;
      const h = window.visualViewport?.height ?? window.innerHeight;
      const s = Math.min(w / COMP_W, h / USEFUL_H);
      setBox({ s, left: (w - COMP_W * s) / 2, top: (h - COMP_H * s) / 2 });
    };
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);
  return box;
}

function StoryHandoff({ on }: { on: boolean }) {
  const box = useStoryBox();
  if (!box) return null;
  const { s, left, top } = box;
  const horizon = top + 1560 * s;
  const d = 760 * s;
  return (
    <div className="proc-handoff" aria-hidden style={{ opacity: on ? 1 : 0 }}>
      <div style={{ position: "absolute", left: 0, right: 0, top, height: 1560 * s, background: HANDOFF_SKY }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: horizon, bottom: 0, background: "#001030" }} />
      <div
        style={{
          position: "absolute",
          left: left + 540 * s - d / 2,
          top: top + 1180 * s - d / 2,
          width: d,
          height: d,
          borderRadius: "50%",
          background: HANDOFF_SUN,
          WebkitMaskImage: HANDOFF_MASK,
          maskImage: HANDOFF_MASK,
        }}
      />
    </div>
  );
}

export default function ProcessingScreen({
  progress,
  label,
  preparing = false,
  onCancel,
}: {
  progress: Progress | null;
  label?: string;
  /** W1: selectorul iPhone încă predă pozele: un singur mesaj fix, fără pași și fără 0%. */
  preparing?: boolean;
  /** Dacă e dat, apare „Anulează”. */
  onCancel?: () => void;
}) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (preparing) return; // mesajul de așteptare stă pe loc
    const t = window.setInterval(
      () => setK((x) => (x + 1) % MESSAGES.length),
      2400,
    );
    return () => window.clearInterval(t);
  }, [preparing]);

  const [a, b] = progress && !preparing ? PHASE_SPAN[progress.phase] : [0, 0];
  const frac = progress && progress.total ? progress.done / progress.total : 0;
  const pct = Math.round(100 * (a + (b - a) * frac));
  const generating = !preparing && !!label; // a doua etapă: textele și colajul
  const waiting = preparing ? preparingText() : "";
  // pasul curent, sub bară; înainte de primul progres arătăm primul pas
  const step =
    preparing || generating
      ? undefined
      : progress
        ? STEPS.find((s) => s.phase === progress.phase)
        : STEPS[0];

  // soarele răsare odată cu progresul: noaptea se termină când e gata Wrapped-ul
  const sun = generating ? 1 : Math.max(0.04, pct / 100);
  const shown = useTicker(generating ? 100 : preparing ? 0 : pct);
  const heat = 0.35 + 0.65 * sun; // cât de tare arde cerul
  const curIdx = generating ? 3 : progress ? ORDER.indexOf(progress.phase) : 0;

  // cadranul: semicerc deasupra soarelui (viewBox 400×200, centrul jos)
  const ARC_R = 150;
  const ARC_LEN = Math.PI * ARC_R;
  const arcFrac = generating ? 1 : preparing ? 0 : Math.max(0.015, pct / 100);
  const counter =
    generating || preparing
      ? ""
      : progress && progress.total > 1 && step
        ? `${progress.done}/${progress.total}`
        : "";

  return (
    <Screen className="flex flex-col justify-end gap-5 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <style>{CSS}</style>

      {/* cerul: aurora lentă în culorile AFTR + stele; se încălzește cu progresul */}
      <div className="proc-sky" aria-hidden style={{ ["--o" as string]: heat }}>
        <div className="proc-blob proc-b2" />
        <div className="proc-blob proc-b1" />
        <div className="proc-blob proc-b3" />
        <div className="proc-blob proc-b4" />
        <div className="proc-stars" style={{ boxShadow: STARS_A }} />
        <div className="proc-stars s2" style={{ boxShadow: STARS_B }} />
        <div className="proc-grain" />
      </div>

      {/* la etapa textelor: cadrul 0 al intro-ului apare în spate, ca procesare → story să fie un singur cadru */}
      <StoryHandoff on={generating} />

      {/* bloc de înălțime fixă: mesajele de 2 sau 4 rânduri nu mută soarele */}
      <div className="relative z-[1] flex min-h-[clamp(8.5rem,24dvh,13rem)] flex-col justify-end">
        {!preparing && (
          <div className="mb-3 flex items-start gap-1">
            <span
              className="proc-grad-text text-[64px] leading-[0.8] font-black tabular-nums"
              style={displayFont(62)}
              aria-hidden
            >
              {shown}
            </span>
            {!preparing && (
              <span
                className="mt-0.5 text-[28px] leading-none font-black text-[#FD7FD2]"
                style={displayFont(62)}
                aria-hidden
              >
                %
              </span>
            )}
          </div>
        )}
        {/* key = mesajul: fiecare mesaj nou intră cu fade, pe loc */}
        <p
          key={preparing ? "preparing" : generating ? label : k}
          aria-live="polite"
          className="proc-msg text-[clamp(34px,10.5vw,44px)] leading-[0.95] font-black text-balance uppercase"
          style={displayFont(62)}
        >
          {preparing ? waiting : generating ? label : MESSAGES[k]}
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={preparing ? undefined : generating ? 100 : pct}
        aria-valuetext={preparing ? waiting : (step?.label ?? label)}
        className="proc-stage relative z-[1] -mx-5 w-[calc(100%+2.5rem)]"
        style={{ ["--heat" as string]: heat, opacity: generating ? 0 : 1, transition: "opacity 900ms var(--ease)" }}
      >
        <div className="proc-halo" aria-hidden />
        <Horizon
          id="proc"
          progress={sun}
          className="relative w-full max-w-none"
        />

        {/* inelele: vinil (șanțuri care se rotesc) + cadranul de progres, doar deasupra orizontului */}
        <div className="proc-dial" aria-hidden>
          <svg
            className="proc-ring proc-spin"
            style={{ width: "85%" }}
            viewBox="0 0 200 200"
          >
            <circle
              cx="100"
              cy="100"
              r="97"
              fill="none"
              stroke="#FD7FD2"
              strokeOpacity=".28"
              strokeWidth=".6"
              strokeDasharray="1 3.2"
            />
          </svg>
          <svg
            className="proc-ring proc-spin-r"
            style={{ width: "70%" }}
            viewBox="0 0 200 200"
          >
            <circle
              cx="100"
              cy="100"
              r="98"
              fill="none"
              stroke="#EE43DF"
              strokeOpacity=".35"
              strokeWidth="1"
              strokeDasharray="22 10 4 10"
            />
          </svg>
          <svg
            className="proc-ring proc-spin-f"
            style={{ width: "66.5%" }}
            viewBox="0 0 200 200"
          >
            <defs>
              <linearGradient id="proc-sweep" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#FD7FD2" stopOpacity="0" />
                <stop offset="1" stopColor="#FD7FD2" stopOpacity=".9" />
              </linearGradient>
            </defs>
            <circle
              cx="100"
              cy="100"
              r="98"
              fill="none"
              stroke="url(#proc-sweep)"
              strokeWidth="1.4"
              strokeDasharray="70 546"
              strokeLinecap="round"
            />
          </svg>
          {/* cadranul: arc care se umple de la stânga la dreapta */}
          <svg
            className="absolute inset-x-0 bottom-0 w-full"
            viewBox="0 0 400 172"
            style={{ height: "auto" }}
          >
            <defs>
              <linearGradient id="proc-arc" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#3A1260" />
                <stop offset=".45" stopColor="#D12696" />
                <stop offset=".8" stopColor="#EE43DF" />
                <stop offset="1" stopColor="#FD7FD2" />
              </linearGradient>
            </defs>
            <path
              d={`M ${200 - ARC_R} 172 A ${ARC_R} ${ARC_R} 0 0 1 ${200 + ARC_R} 172`}
              fill="none"
              stroke="#fff"
              strokeOpacity=".08"
              strokeWidth="3"
            />
            <path
              className="proc-arc"
              d={`M ${200 - ARC_R} 172 A ${ARC_R} ${ARC_R} 0 0 1 ${200 + ARC_R} 172`}
              fill="none"
              stroke="url(#proc-arc)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={ARC_LEN}
              strokeDashoffset={ARC_LEN * (1 - arcFrac)}
              style={{ filter: "drop-shadow(0 0 6px rgb(238 67 223 / .8))" }}
            />
            {/* vârful cadranului */}
            <g
              className="proc-tip"
              style={{
                transform: `rotate(${(arcFrac * 180).toFixed(1)}deg)`,
                transformOrigin: "200px 172px",
              }}
            >
              <circle
                cx={200 - ARC_R}
                cy="172"
                r="5"
                fill="#fff"
                style={{ filter: "drop-shadow(0 0 8px #FD7FD2)" }}
              />
            </g>
          </svg>
        </div>

        {/* „gata”: o singură explozie de lumină când începe etapa textelor */}
        {generating && (
          <>
            <div className="proc-flash" aria-hidden />
            <div className="proc-burst" aria-hidden />
            <div className="proc-burst b2" aria-hidden />
          </>
        )}
      </div>

      <div className="relative z-[1] space-y-3">
        {preparing ? (
          <p className="proc-row flex min-h-6 items-center gap-3 text-[15px] font-semibold text-white">
            <span className="proc-dot" data-s="live" aria-hidden />
            <span className="proc-shimmer">Poate dura un minut</span>
          </p>
        ) : (
          <>
            <div className="proc-track" aria-hidden>
              <div
                className="proc-fill"
                style={{ transform: `scaleX(${generating ? 1 : pct / 100})` }}
              />
            </div>
            <ul className="space-y-1.5">
              {[...STEPS.map((s) => s.label), "Scriem textele"].map(
                (txt, i) => {
                  const s = i < curIdx ? "ok" : i === curIdx ? "live" : "todo";
                  return (
                    <li
                      key={txt}
                      className="proc-row flex min-h-6 items-center gap-3 text-[15px] font-semibold"
                      style={{ animationDelay: `${120 + i * 110}ms` }}
                    >
                      <span className="proc-dot" data-s={s} aria-hidden>
                        {s === "ok" && (
                          <svg
                            key="ok"
                            width="10"
                            height="10"
                            viewBox="0 0 10 10"
                          >
                            <path
                              d="M1.5 5.2 4 7.6 8.6 2.6"
                              fill="none"
                              stroke="#fff"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                      <span
                        className={`flex-1 transition-colors duration-500 ${s === "live" ? "proc-shimmer" : s === "ok" ? "text-white/75" : "text-white/35"}`}
                      >
                        {txt}
                      </span>
                      {s === "live" && counter && (
                        <span className="shrink-0 text-white/65 tabular-nums">
                          {counter}
                        </span>
                      )}
                    </li>
                  );
                },
              )}
            </ul>
          </>
        )}
        <p className="text-[13px] leading-snug text-white/48">
          {generating
            ? "Textele le scrie AI-ul din statisticile tale, fără numele tău."
            : "Totul se întâmplă pe telefonul tău. Stai pe ecran până termină; dacă închizi pagina, o luăm de la capăt."}
        </p>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="press -mb-2 flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-white/65"
          >
            Anulează
          </button>
        )}
      </div>
    </Screen>
  );
}
