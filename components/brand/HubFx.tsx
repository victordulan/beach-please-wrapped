"use client";
// Hub-ul ca afiș viu: cer aurora care plutește, soare care respiră cu raze, valuri pe orizont, particule,
// titlu care intră cuvânt cu cuvânt, ticker de teasere și shimmer pe butonul lime.
// Doar transform/opacity (blur-ul e static pe straturi), CSS pur, oprit complet la prefers-reduced-motion.
import { useEffect, useRef, type ReactNode } from "react";

const NIGHT = "#001030";

/** Cerul din spate: 3 aure care plutesc + particule. Fix, sub conținut, cu parallax fin pe pointer/înclinare. */
export function HubSky() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      raf = 0;
      el.style.setProperty("--hub-px", x.toFixed(3));
      el.style.setProperty("--hub-py", y.toFixed(3));
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onPointer = (e: PointerEvent) => {
      x = e.clientX / window.innerWidth - 0.5;
      y = e.clientY / window.innerHeight - 0.5;
      queue();
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      x = Math.max(-0.5, Math.min(0.5, e.gamma / 60));
      y = Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 60));
      queue();
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("deviceorientation", onTilt, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // particule deterministe (fără Math.random: fără diferențe server/client)
  const dots = Array.from({ length: 16 }, (_, i) => {
    const left = (i * 37 + 11) % 100;
    const top = 8 + ((i * 53) % 70);
    const size = 2 + (i % 3);
    const color = i % 7 === 3 ? "#73F94C" : i % 2 ? "#FD7FD2" : "#FFFFFF";
    return { left, top, size, color, dur: 7 + (i % 5) * 1.6, delay: -((i * 1.3) % 9) };
  });

  return (
    <div ref={ref} aria-hidden className="hub-sky pointer-events-none fixed inset-0 overflow-hidden">
      <div className="hub-par absolute inset-0">
        <div className="hub-blob hub-b1" />
        <div className="hub-blob hub-b2" />
        <div className="hub-blob hub-b3" />
      </div>
      <div className="hub-par2 absolute inset-0">
        {dots.map((d, i) => (
          <span
            key={i}
            className="hub-dot"
            style={{
              left: `${d.left}%`,
              top: `${d.top}%`,
              width: d.size,
              height: d.size,
              background: d.color,
              boxShadow: `0 0 ${d.size * 3}px ${d.color}`,
              animationDuration: `${d.dur}s`,
              animationDelay: `${d.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="hub-grain absolute inset-0" />
      <HubStyles />
    </div>
  );
}

/** Apusul AFTR, animat: răsare o dată, apoi respiră; raze care se rotesc, dungi care curg spre orizont, valuri. */
export function HubHorizon({ className = "" }: { className?: string }) {
  const W = 400;
  const H = 206;
  const hy = 136;
  const r = 128;
  const cx = W / 2;
  const rays = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`block overflow-visible ${className}`} aria-hidden preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="hub-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD3EF" />
          <stop offset="0.3" stopColor="#FD7FD2" />
          <stop offset="0.65" stopColor="#EE43DF" />
          <stop offset="1" stopColor="#D12696" />
        </linearGradient>
        <radialGradient id="hub-glow" cx="0.5" cy="1" r="0.7">
          <stop offset="0" stopColor="#EE43DF" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#D12696" stopOpacity="0.18" />
          <stop offset="1" stopColor="#EE43DF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hub-ray" gradientUnits="userSpaceOnUse" cx={cx} cy={hy} r="250">
          <stop offset="0.45" stopColor="#FD7FD2" stopOpacity="0.3" />
          <stop offset="1" stopColor="#FD7FD2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hub-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.38" stopColor="#000" />
          <stop offset="0.62" stopColor="#fff" />
        </linearGradient>
        <mask id="hub-stripe-mask" maskUnits="userSpaceOnUse" x="0" y={hy - r} width={W} height={r}>
          <rect x="0" y={hy - r} width={W} height={r} fill="url(#hub-fade)" />
        </mask>
        <clipPath id="hub-sky-clip">
          <rect x="-200" y="-200" width={W + 400} height={hy + 200} />
        </clipPath>
        <clipPath id="hub-sun-clip">
          <circle cx={cx} cy={hy} r={r} />
        </clipPath>
        <linearGradient id="hub-sea" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FD7FD2" stopOpacity="0" />
          <stop offset="0.5" stopColor="#FD7FD2" />
          <stop offset="1" stopColor="#FD7FD2" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g clipPath="url(#hub-sky-clip)">
        <rect className="hub-breathe" x="-100" y="-40" width={W + 200} height={hy + 40} fill="url(#hub-glow)" />
        <g className="hub-rays">
          {rays.map((a) => (
            <path
              key={a}
              d={`M ${cx} ${hy} L ${cx - 7} ${hy - 250} L ${cx + 7} ${hy - 250} Z`}
              fill="url(#hub-ray)"
              transform={`rotate(${a} ${cx} ${hy})`}
            />
          ))}
        </g>
        <g className="hub-sunrise">
          <circle className="hub-halo" cx={cx} cy={hy} r={r + 14} fill="#EE43DF" opacity="0.18" />
          <circle cx={cx} cy={hy} r={r} fill="url(#hub-sun)" />
          <g clipPath="url(#hub-sun-clip)">
            <g mask="url(#hub-stripe-mask)">
              <g className="hub-stripes">
                {Array.from({ length: 10 }, (_, k) => (
                  <rect key={k} x="0" y={hy - r + k * 16 - 16} width={W} height={7} fill={NIGHT} />
                ))}
              </g>
            </g>
          </g>
        </g>
      </g>

      <rect className="hub-line" x="0" y={hy} width={W} height="1.5" fill="url(#hub-sea)" />
      {[0.62, 0.44, 0.28, 0.16].map((w, k) => (
        <rect
          key={w}
          className="hub-wave"
          style={{ animationDelay: `${-k * 0.7}s` }}
          x={cx - (W * w) / 2}
          y={hy + 12 + k * 16}
          width={W * w}
          height={5 - k}
          rx="2.5"
          fill="#FD7FD2"
          opacity={0.6 - k * 0.12}
        />
      ))}
      <g className="hub-drift" opacity="0.35">
        {Array.from({ length: 12 }, (_, k) => (
          <rect key={k} x={k * 66 - 400} y={hy + 6 + (k % 3) * 22} width={22} height={1.5} rx="1" fill="#FFFFFF" />
        ))}
      </g>
    </svg>
  );
}

/** Ticker cu ce dezvăluie Wrapped-ul (cifre de exemplu). */
export function HubTicker() {
  const items = ["287 poze", "14 seturi", "mosh 94", "ultima poză 04:12", "6h 20m în față", "tipul tău de festivalier"];
  const row = (
    <span className="hub-ticker-row">
      {items.map((t) => (
        <span key={t} className="inline-flex items-center gap-3 pr-3">
          <span>{t}</span>
          <span className="text-[#EE43DF]">✦</span>
        </span>
      ))}
    </span>
  );
  return (
    <div aria-hidden className="hub-ticker hub-in relative -mx-5 overflow-hidden py-1.5" style={{ animationDelay: "900ms" }}>
      <div className="hub-ticker-track flex w-max text-[12px] font-bold tracking-[0.06em] text-white/55 uppercase">
        {row}
        {row}
      </div>
    </div>
  );
}

/** Titlul pe cuvinte, cu intrare în cascadă. Textul rămâne citibil normal pentru cititoarele de ecran. */
export function HubWords({ text, start = 150, step = 110 }: { text: string; start?: number; step?: number }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          <span className="hub-word" style={{ animationDelay: `${start + i * step}ms` }}>
            {w}
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </>
  );
}

/** Intrare în cascadă pentru blocuri (fără transform persistent, ca .press:active să scaleze în continuare). */
export function HubIn({ delay, children, className = "" }: { delay: number; children: ReactNode; className?: string }) {
  return (
    <div className={`hub-in ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** Reflexul care trece peste butonul lime. */
export function HubShimmer() {
  return <span aria-hidden className="hub-shimmer" />;
}

function HubStyles() {
  return (
    <style>{`
.hub-sky { z-index: 0; }
.hub-par, .hub-par2 { transition: transform 900ms cubic-bezier(.23,1,.32,1); will-change: transform; }
.hub-par { transform: translate3d(calc(var(--hub-px, 0) * -26px), calc(var(--hub-py, 0) * -18px), 0); }
.hub-par2 { transform: translate3d(calc(var(--hub-px, 0) * 40px), calc(var(--hub-py, 0) * 30px), 0); }
.hub-blob { position: absolute; border-radius: 999px; filter: blur(56px); will-change: transform; }
.hub-b1 { width: 70vmax; height: 52vmax; left: -30vmax; top: -18vmax; background: radial-gradient(closest-side, #EE43DF, transparent); opacity: .42; animation: hub-d1 18s ease-in-out infinite alternate; }
.hub-b2 { width: 64vmax; height: 50vmax; right: -34vmax; top: 6vmax; background: radial-gradient(closest-side, #3A1260, transparent); opacity: .95; animation: hub-d2 22s ease-in-out infinite alternate; }
.hub-b3 { width: 60vmax; height: 44vmax; left: -10vmax; bottom: -22vmax; background: radial-gradient(closest-side, #D12696, transparent); opacity: .5; animation: hub-d3 16s ease-in-out infinite alternate; }
@keyframes hub-d1 { to { transform: translate3d(22vmax, 10vmax, 0) scale(1.15); } }
@keyframes hub-d2 { to { transform: translate3d(-24vmax, 16vmax, 0) scale(.9); } }
@keyframes hub-d3 { to { transform: translate3d(18vmax, -12vmax, 0) scale(1.2); } }
.hub-grain { background: radial-gradient(120% 70% at 50% 40%, transparent 40%, rgb(0 16 48 / .55)); }
.hub-dot { position: absolute; border-radius: 999px; opacity: 0; animation: hub-float linear infinite; }
@keyframes hub-float {
  0% { opacity: 0; transform: translate3d(0, 24px, 0) scale(.6); }
  20% { opacity: .9; }
  80% { opacity: .6; }
  100% { opacity: 0; transform: translate3d(14px, -90px, 0) scale(1); }
}
.hub-word { display: inline-block; animation: hub-word 900ms cubic-bezier(.16,1,.3,1) backwards; }
@keyframes hub-word { from { opacity: 0; transform: translate3d(0, .5em, 0) rotate(5deg) scale(.92); filter: blur(10px); } }
.hub-in { animation: hub-in 800ms cubic-bezier(.23,1,.32,1) backwards; }
@keyframes hub-in { from { opacity: 0; transform: translate3d(0, 16px, 0); } }
.hub-ticker { -webkit-mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent); mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent); }
.hub-ticker-track { animation: hub-tick 26s linear infinite; }
@keyframes hub-tick { to { transform: translate3d(-50%, 0, 0); } }
.hub-sunrise { animation: hub-rise 1500ms cubic-bezier(.16,1,.3,1) 200ms backwards; }
@keyframes hub-rise { from { transform: translateY(70px); } }
.hub-breathe { animation: hub-breathe 5s ease-in-out infinite alternate; }
@keyframes hub-breathe { from { opacity: .7; } to { opacity: 1; } }
.hub-halo { transform-origin: 200px 136px; animation: hub-halo 4s ease-in-out infinite alternate; }
@keyframes hub-halo { from { transform: scale(.96); opacity: .1; } to { transform: scale(1.06); opacity: .28; } }
.hub-rays { transform-origin: 200px 136px; animation: hub-spin 60s linear infinite, hub-rays-in 2s ease-out 600ms backwards; }
@keyframes hub-spin { to { transform: rotate(360deg); } }
@keyframes hub-rays-in { from { opacity: 0; } }
.hub-stripes { animation: hub-stripes 2.6s linear infinite; }
@keyframes hub-stripes { to { transform: translateY(16px); } }
.hub-line { animation: hub-breathe 3s ease-in-out infinite alternate; }
.hub-wave { transform-box: fill-box; transform-origin: center; animation: hub-wave 3.2s ease-in-out infinite alternate; }
@keyframes hub-wave { from { transform: scaleX(.82); } to { transform: scaleX(1.08); } }
.hub-drift { animation: hub-drift 9s linear infinite; }
@keyframes hub-drift { to { transform: translateX(132px); } }
.hub-cta { position: relative; overflow: hidden; isolation: isolate; }
.hub-cta::before { content: ""; position: absolute; inset: -6px; z-index: -2; border-radius: 999px; background: radial-gradient(closest-side, rgb(115 249 76 / .55), transparent); filter: blur(14px); animation: hub-pulse 2.4s ease-in-out infinite; }
.hub-cta-wrap { position: relative; }
.hub-cta-wrap::before { content: ""; position: absolute; left: 8%; right: 8%; top: 30%; bottom: -14px; border-radius: 999px; background: rgb(115 249 76 / .45); filter: blur(22px); opacity: .5; animation: hub-pulse 2.4s ease-in-out infinite; pointer-events: none; }
@keyframes hub-pulse { 0%, 100% { opacity: .25; } 50% { opacity: .7; } }
.hub-shimmer { position: absolute; inset: 0; z-index: -1; pointer-events: none; background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / .75) 50%, transparent 65%); transform: translateX(-120%); animation: hub-shine 3.4s cubic-bezier(.4,0,.2,1) 1.6s infinite; }
@keyframes hub-shine { 0% { transform: translateX(-120%); } 45%, 100% { transform: translateX(120%); } }
.hub-glass { -webkit-backdrop-filter: blur(14px) saturate(150%); backdrop-filter: blur(14px) saturate(150%); background: linear-gradient(to bottom, rgb(255 255 255 / .13), rgb(255 255 255 / .04)); }
@media (prefers-reduced-motion: reduce) {
  .hub-blob, .hub-dot, .hub-word, .hub-in, .hub-ticker-track, .hub-sunrise, .hub-breathe, .hub-halo, .hub-rays, .hub-stripes, .hub-line, .hub-wave, .hub-drift, .hub-shimmer, .hub-cta::before, .hub-cta-wrap::before { animation: none !important; }
  .hub-dot { opacity: .5; }
  .hub-shimmer { display: none; }
  .hub-par, .hub-par2 { transition: none; transform: none; }
}
`}</style>
  );
}
