"use client";

// design-v2 §6.17 „Cardul tău” (summary, deschidere OBJECT; semnătura: zborul insignei, asamblarea și sheen-ul).
// Continuă tăietura de pe persona: aceeași aură vie (inelele în aceeași fază) și insigna, care zboară din (540, 620, 400 px)
// în slotul ei de pe card (Magic Move pe arcul smooth, f0–14, același arc ca urcarea cardului, deci aterizează împreună;
// snappy o arunca în colț în 5 cadre). Cardul night800 urcă 120 px (f0–20) și se face opac repede (snappy: fără cardul
// mov-tulbure, pe jumătate transparent peste aura deschisă), conținutul urcă din
// măști (stagger 2), cifrele numără (f40–64), cardul se așază la .965 ca un obiect pus jos (f80–92), apoi un singur sheen
// (f92–116, singurul din poveste). Chrome-ul ține ultimul cadru până la tap. Numele tipului vine din PERSONAS; topul din
// x.top5 (același clasament ca pe cardul Top 5), altfel din rezumatul L1. Fără nume scrise de mână (Art. 9.1).
import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { PERSONAS } from "@/lib/ai/personas";
import { alpha, BRAND as B, dName, dNum, TYPE } from "@/lib/brand";
import { countAt, EASE, fadeAt, springAt } from "@/lib/motion";
import { framesOf } from "@/lib/quizFlow";
import { deRo } from "@/lib/ro";
import type { PersonaId } from "@/lib/types";
import { Beat, fitName, Line, Tag } from "../kit";
import { clamp, useReducedMotion } from "../primitives";
import { AuraField, PERSONA_AURA_T0, PERSONA_BADGE, PersonaHeroBadge } from "./Persona";
import type { SceneProps } from "./shared";

/** Cardul fizic (px de compoziție): night800, rază 56, padding 64. */
export const SUMMARY_CARD = { x: 48, y: 230, w: 984, h: 1410, r: 56, pad: 64 } as const;
/** Slotul insignei pe card: 112 px, colțul stânga-sus în (112, 300). Aici aterizează insigna de pe persona. */
export const SUMMARY_BADGE = { x: 112, y: 300, size: 112 } as const;

const IN_X = SUMMARY_CARD.x + SUMMARY_CARD.pad; // 112
const IN_W = SUMMARY_CARD.w - 2 * SUMMARY_CARD.pad; // 856
const HEAD_X = SUMMARY_BADGE.x + SUMMARY_BADGE.size + 24; // 248: eyebrow-ul și numele stau lângă insignă (lockup)
const HEAD_W = IN_X + IN_W - HEAD_X; // 720
const CARD_CX = SUMMARY_CARD.x + SUMMARY_CARD.w / 2;
const CARD_CY = SUMMARY_CARD.y + SUMMARY_CARD.h / 2;
const SLOT = { x: SUMMARY_BADGE.x + SUMMARY_BADGE.size / 2, y: SUMMARY_BADGE.y + SUMMARY_BADGE.size / 2 }; // centrul slotului
const BADGE_END = SUMMARY_BADGE.size / PERSONA_BADGE.size; // .28: insigna de 400 px se micșorează (nu se mărește)

// ── Timeline ──
const RISE = 120;
const EYEBROW_AT = 12;
const NAME_AT = 14;
const TOP_AT = 18;
const ROWS_AT = 20; // + 2 cadre pe rând
const STATS_AT = 32; // + 2 cadre pe celulă
const COUNT_AT = 40;
const COUNT_DUR = 24; // f40–64
const META_AT = 44;
const TAG_AT = 48;
const SETTLE_AT = 80;
const SETTLED = 0.965;
const SHEEN = [92, 116] as const;

// ── Așezarea în card (coordonate absolute pe canvas, pentru cardul întreg: 230–1640) ──
const TOP_LABEL_Y = 620;
const ROW_Y = 676; // primul rând; eticheta de deasupra are nevoie de ~26 px până la majuscule
const ROW_STEP = 80;
const ROW_H = 65; // cutia unui rând D-NAME 72 (line-height .9)
const RANK_W = 56;
const ROW_NAME_W = 760;
const STAT_X = [IN_X, IN_X + IN_W / 2] as const;
const STAT_STEP = 160; // al doilea rând de cifre (1110 → 1270)
const STAT_H = 135; // eticheta (38 × 1,2) + 6 + cifra (104 × ,8)
const META_H = 50; // T-META 40 × 1,25
const TAG_H = 56;
const PAD_BOTTOM = 66; // de la ultimul element la marginea de jos a cardului (1574 → 1640)
const STAT_ORDER = ["Seturi", "La concerte", "Ultima poză", "Mosh"] as const;
const NUM_BASE = 0.734; // linia de bază D-NUM de la vârful rândului (line-height .8), în em

/**
 * Așezarea pe verticală: totul curge de sus în jos. Cu 5 rânduri și 4 cifre iese exact spec-ul (cifrele la 1110 și 1270,
 * meta la 1452, eticheta la 1518, cardul 230–1640). Cu mai puține (top scurt, cifre lipsă), cardul se scurtează și rămâne
 * centrat, în loc să lase o gaură în mijloc: `shift` = cât coboară cardul (jumătate din înălțimea pierdută).
 */
function layoutOf(rows: number, statCount: number, meta: boolean, tag: boolean) {
  const statRows = Math.ceil(statCount / 2);
  const statY0 = rows > 0 ? ROW_Y + rows * ROW_STEP + 34 : TOP_LABEL_Y; // 5 rânduri → 1110
  const lastStatY = statY0 + Math.max(0, statRows - 1) * STAT_STEP;
  const metaY = statRows > 0 ? lastStatY + 182 : statY0; // 1270 → 1452
  const tagY = meta ? metaY + 66 : metaY; // 16 px sub meta → 1518
  const bottom = tag
    ? tagY + TAG_H
    : meta
      ? metaY + META_H
      : statRows > 0
        ? lastStatY + STAT_H
        : rows > 0
          ? ROW_Y + (rows - 1) * ROW_STEP + ROW_H
          : TOP_LABEL_Y - 48;
  const h = Math.min(SUMMARY_CARD.h, bottom + PAD_BOTTOM - SUMMARY_CARD.y);
  return { statY: [statY0, statY0 + STAT_STEP] as const, metaY, tagY, h, shift: (SUMMARY_CARD.h - h) / 2 };
}

const INK2 = alpha(B.white, 0.6);
const CARD_SHADOW = `0 4px 8px ${alpha(B.night, 0.18)}, 0 48px 96px -32px ${alpha(B.night, 0.4)}, inset 0 0 0 1px ${alpha(B.white, 0.09)}`;
const rel = (x: number, y: number) => ({ left: x - SUMMARY_CARD.x, top: y - SUMMARY_CARD.y });

/** Valoarea care numără (fără rolă): întregi, „11h 32m” și „55 min”; ora („04:12”) rămâne fixă. */
function countText(value: string, frame: number, still: boolean): string {
  if (still || frame >= COUNT_AT + COUNT_DUR) return value;
  const n = (to: number) => Math.round(countAt(frame, 0, to, COUNT_AT, COUNT_DUR));
  let m = /^(\d+)$/.exec(value);
  if (m) return String(n(Number(m[1])));
  m = /^(\d+)h (\d{2})m$/.exec(value);
  if (m) {
    const v = n(Number(m[1]) * 60 + Number(m[2]));
    return `${Math.floor(v / 60)}h ${String(v % 60).padStart(2, "0")}m`;
  }
  m = /^(\d+) min$/.exec(value);
  if (m) return `${n(Number(m[1]))} min`;
  return value;
}

/** Cifre în sloturi fixe: textul curent aliniat la dreapta pe lățimea finalului; kern −0.08em după fiecare „1” din final. */
function Slots({ text, final }: { text: string; final: string }) {
  const tpl = text.length > final.length ? text : final;
  const lead = tpl.length - text.length;
  const out: ReactNode[] = [];
  for (let i = 0; i < tpl.length; i++) {
    const hidden = i < lead;
    const kern = tpl[i] === "1" && i < tpl.length - 1;
    out.push(
      <span key={i} style={hidden || kern ? { opacity: hidden ? 0 : undefined, marginRight: kern ? "-0.08em" : undefined } : undefined}>
        {hidden ? tpl[i] : text[i - lead]}
      </span>,
    );
  }
  return (
    <span role="img" aria-label={final} style={{ whiteSpace: "pre", fontVariantNumeric: "tabular-nums lining-nums" }}>
      <span aria-hidden>{out}</span>
    </span>
  );
}

export function SummaryScene({ slide, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();

  const persona = (Object.prototype.hasOwnProperty.call(PERSONAS, x.persona) ? x.persona : "night_shift") as PersonaId;
  const name = PERSONAS[persona].name;
  const sum = slide.summary;
  const nick = x.nickname?.trim();
  // aceeași regulă ca linia de brand (WrappedComposition): fără ediția dublată când numele festivalului o conține deja
  const fest = (x.festival ?? "").trim();
  const edition = (x.edition ?? "").trim();
  const brand = fest ? `Wrapped · ${fest}${edition && !fest.endsWith(edition) ? ` ${edition}` : ""}` : "Wrapped";
  const withNick = nick && nick !== "Anonim" ? `${nick} · ${brand}` : brand;
  // o poreclă lungă nu rupe rândul la „·”: porecla pe un rând, „Wrapped · {festival} {ediție}” pe următorul
  const eyebrow = withNick !== brand && withNick.length * TYPE.floor.fontSize * 0.53 > HEAD_W ? `${nick}\n${brand}` : withNick;
  const tops = (x.top5?.length ? x.top5.map((r) => r.name) : (sum?.topSets ?? [])).filter(Boolean).slice(0, 5);
  const byLabel = new Map((sum?.stats ?? []).map((s) => [s.label, s.value]));
  const stats = STAT_ORDER.filter((l) => byLabel.has(l)).map((label) => ({ label, value: byLabel.get(label)! }));
  const days = Number(byLabel.get("Zile"));
  const meta = [days > 0 ? deRo(days, "zi", "zile") : null, x.photos ? deRo(x.photos, "poză sau clip", "poze și clipuri") : null].filter(Boolean).join(" · ");
  const moshSimulated = x.mosh?.simulated ?? !!x.demo; // demo: vârful e fictiv → „Simulat” lângă cifră
  const minutesShown = byLabel.has("La concerte");
  const nameFit = fitName(name, { maxWidth: HEAD_W, size: 96, minSize: 72, lines: 2 });
  const L = layoutOf(tops.length, stats.length, !!meta, minutesShown);

  // ── Cardul: urcă 120 px (smooth) și apare; se așază la .965; insigna zboară în slot (smooth) și rămâne lipită de card ──
  const rise = still ? 1 : springAt(frame, fps, "smooth", 0);
  const cardDy = RISE * (1 - rise);
  const cardOn = still ? fadeAt(frame, fps, 0) : springAt(frame, fps, "snappy", 0, true);
  const settle = still ? SETTLED : 1 - (1 - SETTLED) * springAt(frame, fps, "smooth", SETTLE_AT);
  const fly = still ? 1 : rise; // același arc ca urcarea: insigna și cardul aterizează în același cadru
  const bx = PERSONA_BADGE.cx + (SLOT.x - PERSONA_BADGE.cx) * fly;
  const by = PERSONA_BADGE.cy + (SLOT.y + L.shift + cardDy - PERSONA_BADGE.cy) * fly;
  const bs = 1 + (BADGE_END - 1) * fly;
  // reduced motion (ca Handoff din kit): insigna se stinge 100 ms în centru (unde a lăsat-o persona), reapare 100 ms în slot
  const rmT = frame / (0.1 * fps);
  const rmFrom = still && rmT < 1 ? 1 - Math.max(0, rmT) : 0;
  const rmTo = still ? Math.min(1, Math.max(0, rmT - 1)) : 1;
  const sheenOn = !still && frame >= SHEEN[0] && frame <= SHEEN[1];
  const sheenX = interpolate(frame, SHEEN, [-1300, 1300], { ...clamp, easing: EASE.time });

  // ── Fundalul: aura persona-ului, cu inelele în faza în care le-a lăsat cardul de dinainte ──
  const auraT = frame + framesOf("persona") - PERSONA_AURA_T0;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AuraField persona={persona} t={auraT} still={still} />

      <AbsoluteFill style={{ scale: settle.toFixed(4), transformOrigin: `${CARD_CX}px ${CARD_CY}px`, willChange: !still && frame >= SETTLE_AT && frame < SETTLE_AT + 20 ? "transform" : undefined }}>
        {/* ── Cardul fizic ── */}
        <div
          style={{
            position: "absolute",
            left: SUMMARY_CARD.x,
            top: SUMMARY_CARD.y + L.shift,
            width: SUMMARY_CARD.w,
            height: L.h,
            borderRadius: SUMMARY_CARD.r,
            background: B.night800,
            boxShadow: CARD_SHADOW,
            overflow: "hidden",
            translate: `0 ${cardDy.toFixed(2)}px`,
            opacity: cardOn.toFixed(4),
            willChange: !still && frame < 24 ? "transform, opacity" : undefined,
          }}
        >
          {/* eyebrow + numele tipului, lângă slotul insignei */}
          <div style={{ position: "absolute", ...rel(HEAD_X, 294), width: HEAD_W }}>
            <Line at={EYEBROW_AT} style={{ ...TYPE.floor, color: INK2, textWrap: "balance" }}>
              {eyebrow}
            </Line>
            <div style={{ marginTop: 14 }}>
              <Line at={NAME_AT} pad="name" style={{ ...dName(nameFit.size), color: B.white }}>
                <div style={nameFit.fits ? undefined : { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{name}</div>
              </Line>
            </div>
          </div>

          {/* „Seturile tale de top” + 5 rânduri */}
          {tops.length > 0 && (
            <>
              <div style={{ position: "absolute", ...rel(IN_X, TOP_LABEL_Y), width: IN_W }}>
                <Line at={TOP_AT} style={{ ...TYPE.floor, color: INK2 }}>
                  Seturile tale de top
                </Line>
              </div>
              {tops.map((artist, k) => {
                const fit = fitName(artist, { maxWidth: ROW_NAME_W, size: 72, minSize: 64, lines: 1 });
                return (
                  <div key={`${k}-${artist}`} style={{ position: "absolute", ...rel(IN_X, ROW_Y + k * ROW_STEP), width: RANK_W + ROW_NAME_W }}>
                    <Line at={ROWS_AT + 2 * k} pad="name" style={{ ...dName(fit.size), color: B.white }}>
                      <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", padding: "0.14em 0 0.26em", margin: "-0.14em 0 -0.26em" }}>
                        <span
                          style={{
                            display: "inline-block",
                            width: RANK_W,
                            fontFamily: TYPE.eyebrow.fontFamily,
                            fontWeight: 700,
                            fontSize: 44,
                            fontStretch: "100%",
                            fontVariationSettings: "normal",
                            letterSpacing: 0,
                            lineHeight: 1,
                            textTransform: "none",
                            fontVariantNumeric: "tabular-nums",
                            color: INK2,
                          }}
                        >
                          {k + 1}
                        </span>
                        {artist}
                      </div>
                    </Line>
                  </div>
                );
              })}
            </>
          )}

          {/* cifrele: 2×2, în ordinea Seturi, La concerte, Ultima poză, Mosh (doar cele prezente) */}
          {stats.map((s, k) => {
            const size = s.value.length > 5 ? 88 : 104;
            const at = STATS_AT + 2 * k;
            return (
              <div key={s.label} style={{ position: "absolute", ...rel(STAT_X[k % 2], L.statY[Math.floor(k / 2)]), width: IN_W / 2 - 24 }}>
                <Line at={at} style={{ ...TYPE.floor, color: INK2 }}>
                  {s.label}
                </Line>
                <div style={{ marginTop: 6 + (104 - size) * NUM_BASE, display: "flex", alignItems: "center", gap: 20 }}>
                  <Line at={at + 1} pad="num" style={{ ...dNum(size), color: B.white, whiteSpace: "nowrap" }}>
                    <Slots text={countText(s.value, frame, still)} final={s.value} />
                  </Line>
                  {s.label === "Mosh" && moshSimulated && (
                    <Beat at={COUNT_AT + COUNT_DUR} y={8}>
                      <Tag kind="simulat" color={B.white} />
                    </Beat>
                  )}
                </div>
              </div>
            );
          })}

          {meta && (
            <div style={{ position: "absolute", ...rel(IN_X, L.metaY), width: IN_W }}>
              <Line at={META_AT} style={{ ...TYPE.meta, color: INK2 }}>
                {meta}
              </Line>
            </div>
          )}
          {minutesShown && (
            <div style={{ position: "absolute", ...rel(IN_X, L.tagY) }}>
              <Beat at={TAG_AT} y={12}>
                <Tag kind="estimat" color={B.white}>
                  Minute estimate din orele pozelor.
                </Tag>
              </Beat>
            </div>
          )}
        </div>

        {/* ── Insigna: aceeași ca pe persona, zboară în slot și apoi stă lipită de card ── */}
        {rmTo > 0 && (
          <div
            aria-hidden
            style={{
              position: "absolute",
              left: PERSONA_BADGE.cx - PERSONA_BADGE.size / 2,
              top: PERSONA_BADGE.cy - PERSONA_BADGE.size / 2,
              width: PERSONA_BADGE.size,
              height: PERSONA_BADGE.size,
              translate: `${(bx - PERSONA_BADGE.cx).toFixed(2)}px ${(by - PERSONA_BADGE.cy).toFixed(2)}px`,
              scale: bs.toFixed(4),
              opacity: still ? rmTo : undefined,
              willChange: !still && frame < 18 ? "transform" : undefined,
            }}
          >
            <PersonaHeroBadge id={persona} />
          </div>
        )}

        {/* ── Sheen-ul: o bandă de lumină care trece o dată peste card (și peste insignă) ── */}
        {sheenOn && (
          <div aria-hidden style={{ position: "absolute", left: SUMMARY_CARD.x, top: SUMMARY_CARD.y + L.shift, width: SUMMARY_CARD.w, height: L.h, borderRadius: SUMMARY_CARD.r, overflow: "hidden" }}>
            <div
              style={{
                position: "absolute",
                left: SUMMARY_CARD.w / 2 - 110,
                top: L.h / 2 - 1300,
                width: 220,
                height: 2600,
                translate: `${sheenX.toFixed(1)}px 0`,
                rotate: "20deg",
                background: `linear-gradient(90deg, ${alpha(B.white, 0)} 0%, ${alpha(B.white, 0.16)} 50%, ${alpha(B.white, 0)} 100%)`,
                willChange: "transform",
              }}
            />
          </div>
        )}
      </AbsoluteFill>

      {/* reduced motion: copia din centru (exact ca ultimul cadru al persona-ului, peste card, în afara grupului scalat)
          se stinge înainte să apară cea din slot; niciodată amândouă montate (id-urile de gradient din PersonaBadge) */}
      {rmFrom > 0 && (
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: PERSONA_BADGE.cx - PERSONA_BADGE.size / 2,
            top: PERSONA_BADGE.cy - PERSONA_BADGE.size / 2,
            width: PERSONA_BADGE.size,
            height: PERSONA_BADGE.size,
            opacity: rmFrom,
          }}
        >
          <PersonaHeroBadge id={persona} />
        </div>
      )}
    </AbsoluteFill>
  );
}
