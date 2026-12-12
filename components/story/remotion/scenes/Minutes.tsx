"use client";

// design-v2 §6.2 „La concerte” (minutes): setup → eyebrow (Magic Move), eroul „692” care numără, unitatea, „Adică 11 ore…”,
// coloanele pe zile (cea mai plină devine albă, cu durata deasupra), kicker-ul serii și tag-ul de estimare.
// Toate valorile vin din StoryExtras (x.minutes); fără nume de festival sau artiști în componentă.
import { AbsoluteFill } from "remotion";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { fmtInt } from "@/lib/ro";
import { Bars, Beat, Count, Field, Hero, heroNumSize, Line, Spot, Statement, Tag } from "../kit";
import { Footer, PAD } from "../primitives";
import type { SceneProps } from "./shared";

const WEEKDAYS = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"];
const CONTENT_W = 1080 - 2 * PAD;
const BASE_Y = 1350; // linia de bază a coloanelor
const MAX_H = 340;
const GAP = 49;

const cap = (t: string) => t.charAt(0).toLocaleUpperCase("ro-RO") + t.slice(1);
const abbr = (w: string) => cap(w.slice(0, 2)); // „miercuri” → „Mi”, „sâmbătă” → „Sâ”
/** Pluralul românesc: 1 oră, 2–19 ore, 20+ de ore (la fel pentru resturile 01–19 ale numerelor mari). */
const ro = (n: number, one: string, many: string) => {
  if (n === 1) return `1 ${one}`;
  const r = n % 100;
  return `${fmtInt(n)} ${n !== 0 && (r === 0 || r >= 20) ? "de " : ""}${many}`;
};
const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min} min`);

export function MinutesScene({ c, x }: SceneProps) {
  const m = x.minutes;
  const ink = c.ink;
  const total = Math.max(0, Math.round(m?.total ?? 0));
  const final = fmtInt(total);
  const heroSize = Math.min(560, heroNumSize(final));
  const h = m?.h ?? Math.floor(total / 60);
  const mm = m?.m ?? total % 60;

  // Coloanele: zilele 1–5 mereu (sau până la ultima zi prezentă); zilele lipsă primesc ciotul de 8 px.
  const perDay = m?.perDay ?? [];
  const nDays = Math.max(5, ...perDay.map((d) => d.day));
  const ref = perDay[0];
  const weekdayOf = (day: number) => {
    const known = perDay.find((d) => d.day === day);
    if (known) return known.weekday;
    if (!ref) return "";
    const i = WEEKDAYS.indexOf(ref.weekday);
    return i < 0 ? "" : WEEKDAYS[(((i + day - ref.day) % 7) + 7) % 7];
  };
  const cols = Array.from({ length: nDays }, (_, k) => {
    const day = k + 1;
    const d = perDay.find((p) => p.day === day);
    return { day, weekday: weekdayOf(day), minutes: d?.minutes ?? 0, sets: d?.sets ?? 0 };
  });
  const width = Math.floor((CONTENT_W - GAP * (nDays - 1)) / nDays);
  const daysWithSets = cols.filter((d) => d.sets > 0).length;
  let peak = m?.fullest ? cols.findIndex((d) => d.weekday === m.fullest!.weekday && d.sets > 0) : -1;
  if (peak < 0 && cols.some((d) => d.minutes > 0)) peak = cols.reduce((b, d, i) => (d.minutes > cols[b].minutes ? i : b), 0);
  const top = Math.max(1, ...cols.map((d) => d.minutes));
  const peakH = peak >= 0 ? Math.max(8, Math.round((MAX_H * cols[peak].minutes) / top)) : 0;
  const colLeft = (i: number) => PAD + i * (width + GAP);
  const showCols = perDay.length > 0;

  const unit = total === 1 ? "minut la concerte." : `${total % 100 === 0 || total % 100 >= 20 ? "de " : ""}minute la concerte.`;
  const lead = total >= 60 ? `Adică ${ro(h, "oră", "ore")}${mm > 0 ? ` și ${ro(mm, "minut", "minute")}` : ""}.` : null;
  const fullest = m?.fullest && daysWithSets >= 2 ? m.fullest : undefined;
  const kicker = fullest ? `${cap(fullest.weekday)} a fost seara ta: ${ro(fullest.sets, "set", "seturi")}.` : null;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.pink} opacity={0.45} x={300} y={560} r={600} at={24} />

      <Statement at={2} handoff={20} color={ink} eyebrowColor={alpha(ink, 0.72)}>
        Ai stat cu ochii pe scenă
      </Statement>

      {/* Eroul: numără 0 → total, în sloturi fixe */}
      <div style={{ position: "absolute", left: 56, top: 330 }}>
        <Hero text={final} template={final} at={30} size={heroSize} color={ink}>
          <Count to={total} at={30} duration={30} />
        </Hero>
      </div>

      <div style={{ position: "absolute", left: PAD, top: 800, width: CONTENT_W }}>
        <Line at={62} style={{ ...TYPE.lead, color: ink }}>{unit}</Line>
      </div>
      {lead && (
        <div style={{ position: "absolute", left: PAD, top: 880, width: CONTENT_W }}>
          <Line at={72} style={{ ...TYPE.body, color: alpha(ink, 0.85) }}>{lead}</Line>
        </div>
      )}

      {showCols && (
        <>
          <Bars
            values={cols.map((d) => d.minutes)}
            at={78}
            x={PAD}
            y={BASE_Y}
            width={width}
            gap={GAP}
            max={MAX_H}
            color={alpha(ink, 0.22)}
            peak={peak >= 0 ? peak : undefined}
            peakColor={B.white}
            peakAt={108}
            stagger={5}
          />
          {peak >= 0 && (
            <div style={{ position: "absolute", left: colLeft(peak) - 40, width: width + 80, top: BASE_Y - peakH - 64, textAlign: "center" }}>
              <Beat at={108} y={16}>
                <span style={{ fontFamily: TYPE.body.fontFamily, fontSize: 40, fontWeight: 700, color: ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                  {dur(cols[peak].minutes)}
                </span>
              </Beat>
            </div>
          )}
          {cols.map((d, i) => (
            <div key={d.day} style={{ position: "absolute", left: colLeft(i), width, top: 1368, textAlign: "center" }}>
              <Beat at={78 + i * 5} y={12}>
                <span style={{ fontFamily: TYPE.body.fontFamily, fontSize: 38, fontWeight: i === peak ? 700 : 600, color: i === peak ? ink : alpha(ink, 0.85) }}>
                  {d.weekday ? abbr(d.weekday) : `Z${d.day}`}
                </span>
              </Beat>
            </div>
          ))}
        </>
      )}

      {kicker && (
        <div style={{ position: "absolute", left: PAD, top: 1450, width: CONTENT_W }}>
          <Beat at={116}>
            <p style={{ ...TYPE.body, color: ink }}>{kicker}</p>
          </Beat>
        </div>
      )}
      <div style={{ position: "absolute", left: PAD, top: kicker ? 1532 : 1450 }}>
        <Beat at={122} y={12}>
          <Tag kind="estimat" color={ink}>Estimat din orele pozelor, set cu set.</Tag>
        </Beat>
      </div>

      <Footer ink={ink} mark={c.mark} festival={x.festival} />
    </AbsoluteFill>
  );
}
