// Ilustrația de pe /wrapped: ce face aplicația, într-o privire. O noapte de festival (20:00 → 06:00), două scene
// cu seturile lor și orele a trei poze puse peste program; seturile în care cade o poză se aprind.
// Date de exemplu, fără nume de artiști (Art. 9.1).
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
const hit = (from: string, to: string) => PHOTOS.some((p) => at(p) >= at(from) && at(p) <= at(to));

export function TimeMatch() {
  return (
    <figure className="select-none">
      <figcaption className="sr-only">
        Exemplu: trei poze, la 23:41, 01:20 și 04:12, puse peste programul a două scene.
      </figcaption>
      <div aria-hidden className="relative">
        {/* orele pozelor, sus */}
        <div className="relative h-6">
          {PHOTOS.map((p) => (
            <span
              key={p}
              className="absolute -translate-x-1/2 text-[15px] leading-none font-black tracking-[0.01em] text-white tabular-nums"
              style={{ left: pct(at(p)), fontFamily: "var(--font-display)", fontStretch: "75%" }}
            >
              {p}
            </span>
          ))}
        </div>
        <div className="relative space-y-2 pt-1">
          {STAGES.map((st) => (
            <div key={st.name} className="relative h-7">
              <span className="sr-only">{st.name}</span>
              {st.sets.map(([a, b]) => {
                const on = hit(a, b);
                return (
                  <span
                    key={a}
                    className="absolute top-0 bottom-0 rounded-[8px]"
                    style={{
                      left: pct(at(a)),
                      width: pct(at(b) - at(a)),
                      background: on ? "linear-gradient(180deg,#FD7FD2,#EE43DF)" : "rgb(255 255 255 / 0.08)",
                      boxShadow: on ? "0 6px 18px -8px rgb(238 67 223 / 0.8)" : "inset 0 0 0 1px rgb(255 255 255 / 0.06)",
                    }}
                  />
                );
              })}
            </div>
          ))}
          {/* liniile pozelor, peste scene */}
          {PHOTOS.map((p) => (
            <span key={p} className="absolute top-0 -bottom-1 w-px bg-white/80" style={{ left: pct(at(p)) }}>
              <span className="absolute -top-0.5 -left-[3px] h-[7px] w-[7px] rounded-full bg-white" />
            </span>
          ))}
        </div>
        {/* axa nopții */}
        <div className="relative mt-2 h-4 text-[11px] font-semibold text-white/48 tabular-nums">
          {["21:00", "00:00", "03:00", "06:00"].map((t, k) => (
            <span key={t} className={`absolute ${k === 3 ? "right-0" : "-translate-x-1/2"}`} style={k === 3 ? undefined : { left: pct(at(t)) }}>
              {t}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}
