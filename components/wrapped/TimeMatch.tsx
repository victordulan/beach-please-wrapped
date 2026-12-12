"use client";

import { useRef } from "react";

// Ilustrația de pe /wrapped: ce face aplicația, într-o privire. O noapte de festival (20:00 → 06:00), două scene
// cu seturile lor și orele a trei poze puse peste program; seturile în care cade o poză se aprind.
// Date de exemplu, fără nume de artiști (Art. 9.1).
// Animația (doar transform/opacity, CSS): seturile se desenează, pozele „cad” pe program una câte una, iar setul
// în care cade fiecare se aprinde. Apoi un scanner trece încet peste noapte. prefers-reduced-motion → static.
const START = 20 * 60; // 20:00
const SPAN = 10 * 60; // până la 06:00
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const min = h * 60 + m;
  return ((min < START ? min + 24 * 60 : min) - START) / SPAN;
};
const pct = (x: number) => `${(x * 100).toFixed(2)}%`;

const STAGES: { name: string; sets: [string, string][] }[] = [
  { name: "Scena principală", sets: [["21:00", "22:15"], ["23:30", "01:00"], ["02:00", "03:30"]] },
  { name: "Scena 2", sets: [["22:00", "23:15"], ["00:30", "01:45"], ["03:00", "04:30"]] },
];
const PHOTOS = ["23:41", "01:20", "04:12"];
/** indexul primei poze care cade în set, sau -1 */
const hitIndex = (from: string, to: string) => PHOTOS.findIndex((p) => at(p) >= at(from) && at(p) <= at(to));

const T0 = 0.55; // când încep seturile (s)
const PHOTO_AT = (i: number) => 1.15 + i * 0.42; // când cade poza i
const LIGHT_AT = (i: number) => PHOTO_AT(i) + 0.38; // când se aprinde setul ei

const CSS = `
.wentry-tm-card{transform:perspective(700px) rotateX(var(--wentry-rx,0deg)) rotateY(var(--wentry-ry,0deg));transition:transform .5s var(--ease)}
.wentry-tm-set{transform-origin:left center;animation:wentry-tm-grow .7s var(--ease) both}
.wentry-tm-lit{opacity:1;animation:wentry-tm-light .55s var(--ease) both, wentry-tm-breathe 3.2s ease-in-out infinite}
.wentry-tm-flash{opacity:0;animation:wentry-tm-flash .8s ease-out both}
.wentry-tm-chip{animation:wentry-tm-drop .62s cubic-bezier(.34,1.56,.64,1) both}
.wentry-tm-line{transform-origin:top center;animation:wentry-tm-line .45s var(--ease) both}
.wentry-tm-dot{animation:wentry-tm-pop .45s cubic-bezier(.34,1.56,.64,1) both}
.wentry-tm-ring{opacity:0;animation:wentry-tm-ring 2.6s ease-out infinite}
.wentry-tm-scan{opacity:0;animation:wentry-tm-scan 5.5s cubic-bezier(.45,0,.55,1) 3.2s infinite}
.wentry-tm-axis{animation:wentry-tm-fade .6s var(--ease) both}
@keyframes wentry-tm-grow{from{transform:scaleX(0);opacity:0}}
@keyframes wentry-tm-light{from{opacity:0;transform:scaleY(.6)}}
@keyframes wentry-tm-breathe{0%,100%{filter:brightness(1)}50%{filter:brightness(1.18)}}
@keyframes wentry-tm-flash{0%{opacity:0;transform:scale(.8)}25%{opacity:.9}100%{opacity:0;transform:scale(1.6)}}
@keyframes wentry-tm-drop{0%{opacity:0;transform:translate(-50%,-26px) scale(.6) rotate(-8deg)}60%{opacity:1}100%{opacity:1;transform:translate(-50%,0) scale(1) rotate(0)}}
@keyframes wentry-tm-line{from{transform:scaleY(0)}}
@keyframes wentry-tm-pop{from{transform:scale(0)}}
@keyframes wentry-tm-ring{0%{opacity:.7;transform:scale(.6)}70%,100%{opacity:0;transform:scale(2.8)}}
@keyframes wentry-tm-scan{0%{opacity:0;transform:translateX(0)}12%{opacity:1}88%{opacity:1}100%{opacity:0;transform:translateX(var(--wentry-w,320px))}}
@keyframes wentry-tm-fade{from{opacity:0}}
@media (prefers-reduced-motion: reduce){
  .wentry-tm-card{transition:none;transform:none}
  .wentry-tm-set,.wentry-tm-lit,.wentry-tm-chip,.wentry-tm-line,.wentry-tm-dot,.wentry-tm-axis{animation:none}
  .wentry-tm-chip{transform:translateX(-50%)}
  .wentry-tm-flash,.wentry-tm-ring,.wentry-tm-scan{animation:none;opacity:0}
}
`;

const d = (s: number) => ({ animationDelay: `${s.toFixed(2)}s` });

export function TimeMatch() {
  const card = useRef<HTMLDivElement>(null);
  // înclinare ușoară după deget / mouse (doar transform, prin variabile CSS)
  const tilt = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = card.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--wentry-ry", `${(x * 8).toFixed(2)}deg`);
    el.style.setProperty("--wentry-rx", `${(-y * 8).toFixed(2)}deg`);
    el.style.setProperty("--wentry-w", `${r.width - 24}px`);
  };
  const reset = () => {
    card.current?.style.setProperty("--wentry-ry", "0deg");
    card.current?.style.setProperty("--wentry-rx", "0deg");
  };

  return (
    <figure className="select-none">
      <style>{CSS}</style>
      <figcaption className="sr-only">
        Exemplu: trei poze, la 23:41, 01:20 și 04:12, puse peste programul a două scene.
      </figcaption>
      <div
        ref={card}
        aria-hidden
        onPointerMove={tilt}
        onPointerLeave={reset}
        onPointerCancel={reset}
        onPointerUp={reset}
        className="wentry-tm-card edge relative overflow-hidden rounded-[22px] px-3 pt-2 pb-1.5"
        style={{
          background:
            "linear-gradient(160deg, rgb(255 255 255 / 0.09), rgb(255 255 255 / 0.02) 55%), radial-gradient(120% 90% at 50% 120%, rgb(238 67 223 / 0.22), transparent 70%), rgb(11 27 69 / 0.55)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          boxShadow: "0 24px 60px -28px rgb(238 67 223 / 0.55), inset 0 1px 0 rgb(255 255 255 / 0.10)",
        }}
      >
        {/* scannerul: o lumină care trece încet peste noapte, după ce s-au aprins seturile */}
        <span
          className="wentry-tm-scan pointer-events-none absolute top-0 bottom-0 left-3 w-10"
          style={{ background: "linear-gradient(90deg, transparent, rgb(253 127 210 / 0.22), transparent)" }}
        />
        <div className="relative">
          {/* orele pozelor, sus: „etichete” de poză care cad pe program */}
          <div className="relative h-6">
            {PHOTOS.map((p, i) => (
              <span
                key={p}
                className="wentry-tm-chip absolute top-0 flex -translate-x-1/2 items-center rounded-full bg-white px-[6px] py-[3px] text-[13px] leading-none font-black tracking-[0.01em] text-[#001030] tabular-nums shadow-[0_6px_16px_-6px_rgb(253_127_210/0.9)]"
                style={{ left: pct(at(p)), fontFamily: "var(--font-display)", fontStretch: "75%", ...d(PHOTO_AT(i)) }}
              >
                {p}
              </span>
            ))}
          </div>
          <div className="relative space-y-2 pt-1">
            {STAGES.map((st, si) => (
              <div key={st.name} className="relative h-7">
                <span className="sr-only">{st.name}</span>
                {st.sets.map(([a, b], k) => {
                  const hi = hitIndex(a, b);
                  return (
                    <span
                      key={a}
                      className="wentry-tm-set absolute top-0 bottom-0 rounded-[8px]"
                      style={{
                        left: pct(at(a)),
                        width: pct(at(b) - at(a)),
                        background: "rgb(255 255 255 / 0.08)",
                        boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 0.06)",
                        ...d(T0 + si * 0.12 + k * 0.1),
                      }}
                    >
                      {hi >= 0 && (
                        <>
                          <span
                            className="wentry-tm-lit absolute inset-0 rounded-[8px]"
                            style={{
                              background: "linear-gradient(180deg,#FD7FD2,#EE43DF 60%,#D12696)",
                              boxShadow: "0 8px 22px -6px rgb(238 67 223 / 0.85), inset 0 1px 0 rgb(255 255 255 / 0.35)",
                              animationDelay: `${LIGHT_AT(hi).toFixed(2)}s, ${(LIGHT_AT(hi) + 0.6).toFixed(2)}s`,
                            }}
                          />
                          <span
                            className="wentry-tm-flash absolute -inset-1 rounded-[11px]"
                            style={{ boxShadow: "0 0 0 2px rgb(253 127 210 / 0.8), 0 0 24px rgb(238 67 223 / 0.9)", ...d(LIGHT_AT(hi)) }}
                          />
                        </>
                      )}
                    </span>
                  );
                })}
              </div>
            ))}
            {/* liniile pozelor, peste scene */}
            {PHOTOS.map((p, i) => (
              <span key={p} className="absolute top-0 -bottom-1 w-px" style={{ left: pct(at(p)) }}>
                <span className="wentry-tm-line absolute inset-0 bg-white/85" style={d(PHOTO_AT(i) + 0.22)} />
                <span className="wentry-tm-ring absolute -top-[3px] -left-[5px] h-[11px] w-[11px] rounded-full border border-white" style={d(LIGHT_AT(i) + 0.1)} />
                <span className="wentry-tm-dot absolute -top-0.5 -left-[3px] h-[7px] w-[7px] rounded-full bg-white shadow-[0_0_10px_#fff]" style={d(PHOTO_AT(i) + 0.2)} />
              </span>
            ))}
          </div>
          {/* axa nopții */}
          <div className="wentry-tm-axis relative mt-2 h-4 text-[11px] font-semibold text-white/48 tabular-nums" style={d(T0)}>
            {["21:00", "00:00", "03:00", "06:00"].map((t, k) => (
              <span key={t} className={`absolute ${k === 3 ? "right-0" : "-translate-x-1/2"}`} style={k === 3 ? undefined : { left: pct(at(t)) }}>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
