"use client";

// Elementul de ținut minte de pe /crew/CODE: tu și prietenul nr. 1, pe aceeași noapte de festival. Două rânduri de
// seturi pe axa nopții (ca TimeMatch de pe /wrapped); seturile la care ați fost amândoi se aprind roz și sunt legate
// între rânduri. Sub ele, seturile comune din noaptea aleasă. Static: fără animație de intrare.
import { Fragment, useMemo, useState } from "react";
import { fmtDuration, type CrewSet, plural } from "@/lib/crew";
import { type Bar, bestNight, nightAxis, overlapNights } from "./overlap";

type Axis = ReturnType<typeof nightAxis>;
const LIT = "linear-gradient(180deg,#FD7FD2,#EE43DF)";

/** Desenul: două rânduri de bare pe axa nopții. Folosit și ca exemplu pe /crew (date inventate, fără artiști). */
export function Tracks({ rows, axis }: { rows: { label: string; bars: Bar[] }[]; axis: Axis }) {
  const span = axis.to - axis.from;
  const pct = (m: number) => `${(((m - axis.from) / span) * 100).toFixed(2)}%`;
  const width = (b: Bar) => `${(((b.to - b.from) / span) * 100).toFixed(2)}%`;
  const together = rows[0]?.bars.filter((b) => b.on) ?? [];
  return (
    <div aria-hidden className="grid grid-cols-[minmax(0,4.75rem)_minmax(0,1fr)] items-center gap-x-3 gap-y-3 select-none">
      {/* legătura dintre rânduri, sub bare: aceeași oră, același set */}
      <div className="relative self-stretch" style={{ gridColumn: 2, gridRow: `1 / span ${rows.length}` }}>
        {together.map((b) => (
          <span
            key={b.id}
            className="absolute -inset-y-1.5 rounded-[10px]"
            style={{
              left: pct(b.from),
              width: width(b),
              background: "rgb(238 67 223 / 0.2)",
              boxShadow: "inset 0 0 0 1px rgb(253 127 210 / 0.28)",
            }}
          />
        ))}
      </div>
      {rows.map((r, i) => (
        <Fragment key={i}>
          <span className="truncate text-[15px] font-semibold text-white/65" style={{ gridColumn: 1, gridRow: i + 1 }}>
            {r.label}
          </span>
          <div className="relative h-6" style={{ gridColumn: 2, gridRow: i + 1 }}>
            {r.bars.map((b) => (
              <span
                key={b.id}
                className="absolute inset-y-0 rounded-[6px]"
                style={{
                  left: pct(b.from),
                  width: width(b),
                  background: b.on ? LIT : "rgb(255 255 255 / 0.09)",
                  boxShadow: b.on ? "0 6px 18px -8px rgb(238 67 223 / 0.8)" : "inset 0 0 0 1px rgb(255 255 255 / 0.07)",
                }}
              />
            ))}
          </div>
        </Fragment>
      ))}
      <div className="relative mt-1 h-4 text-[11px] font-semibold text-white/48 tabular-nums" style={{ gridColumn: 2, gridRow: rows.length + 1 }}>
        {axis.ticks.map((t) => {
          const edge = t.at === axis.from ? "left" : t.at === axis.to ? "right" : null;
          return (
            <span
              key={t.at}
              className={`absolute ${edge === "right" ? "right-0" : edge === "left" ? "" : "-translate-x-1/2"}`}
              style={edge === "right" ? undefined : { left: pct(t.at) }}
            >
              {t.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function OverlapNight({ mine, theirs, name }: { mine: CrewSet[]; theirs: CrewSet[]; name: string }) {
  const nights = useMemo(() => overlapNights(mine, theirs), [mine, theirs]);
  const [picked, setPicked] = useState<number | null>(null);
  // la reîmprospătare noaptea aleasă poate dispărea: atunci revine cea mai bună
  const night = nights.find((n) => n.day === picked) ?? nights.find((n) => n.day === bestNight(nights));
  if (!night) return null;
  const axis = nightAxis(night);

  return (
    <figure className="space-y-4">
      {nights.length > 1 && (
        <div role="group" aria-label="Alege noaptea" className="edge flex rounded-full bg-white/[0.05] p-1">
          {nights.map((n) => {
            const on = n.day === night.day;
            return (
              <button
                key={n.day}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(n.day)}
                className={`press relative flex h-11 min-w-0 flex-1 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums ${
                  on ? "bg-white/[0.14] text-white" : n.shared.length ? "text-white/65" : "text-white/35"
                }`}
              >
                Ziua {n.day}
                {n.shared.length > 0 && (
                  <span aria-hidden className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#FD7FD2]" />
                )}
                {n.shared.length > 0 && <span className="sr-only">, împreună</span>}
              </button>
            );
          })}
        </div>
      )}

      <figcaption className="sr-only">
        Ziua {night.day}:{" "}
        {night.shared.length
          ? `${plural(night.shared.length, "set", "seturi")} împreună, ${fmtDuration(night.together)}.`
          : "niciun set împreună."}
      </figcaption>
      <Tracks
        axis={axis}
        rows={[
          { label: "Tu", bars: night.mine },
          { label: name, bars: night.theirs },
        ]}
      />

      {night.shared.length ? (
        <ul className="border-t border-white/[0.09]">
          {night.shared.map((s) => (
            <li key={s.slotId} className="flex min-h-12 items-center gap-3 border-b border-white/[0.09] py-2">
              <span className="w-12 shrink-0 text-[15px] text-white/48 tabular-nums">{s.time}</span>
              <span className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">{s.artist}</span>
              <span className="shrink-0 text-[15px] text-white/65 tabular-nums">{fmtDuration(s.minutes)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-white/48">În noaptea asta n-ați prins niciun set împreună.</p>
      )}
    </figure>
  );
}
