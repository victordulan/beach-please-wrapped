"use client";

// design-v2 §6.14 „Brățara ta” (P1, 150 f, plum, cerneală albă). Semnătura: bonul se tipărește.
// Setup: eyebrow-ul și fanta imprimantei (linie de 2 px care se desenează din centru). Bonul alb iese din fantă în
// 5 trepte de 172 px (f10–37: 3 cadre out-cubic + 3 cadre pauză), cu marginea de jos zimțată și umbra, ambele statice.
// O bătaie de liniște (f37–48), apoi ștampila „Simulat” (capsulă dreaptă, contur deep) coboară pe hârtie pe arcul hero:
// singura depășire a cardului (f48–66). Kicker: meta-ul spune de unde vin datele (f72). Bonul și cifrele stau apoi pe loc.
// Fundalul viu (spec §1.0): Field-ul plum plus o brățară de festival cu LED-uri, pe diagonală sub bon, prin care trece
// o undă de lumină la fiecare 3,5 s, ca la brățările care se aprind pe muzică.
// Datele: slide-ul L1 (lib/slides.ts), parsat ca înainte: intrările din slide.big, reîncărcările și categoria din
// slide.sub. Fără monedă și fără sume. Numele festivalului și ediția vin din StoryExtras (Art. 9.1); antetul ia doar
// numele, fără eticheta de proveniență pe care modul bilet o lipește de x.festival (ștampila și meta-ul o spun deja).
// Rândurile se așază optic între separator și „Mulțumim!” (de la vârful cifrelor la ultima linie de bază, goluri egale
// sus și jos). O categorie lungă („băuturi răcoritoare”) trece pe rândul următor, aliniată la dreapta, iar rândul ei
// păstrează punctele de ghidaj până la margine, ca pe bonurile reale.
import { memo, useMemo, type CSSProperties } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, dNum, TYPE } from "@/lib/brand";
import { fadeAt, springAt } from "@/lib/motion";
import { Beat, Eyebrow, Field } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import { nums, type SceneProps } from "./shared";

// ── Geometrie (px de compoziție, spec §6.14) ─────────────────────────────────────────────────────────────────
const SLOT = { x: 140, y: 376, w: 800, h: 2 };
const CLIP_Y = 378; // tot ce e deasupra (în fantă) e ascuns
const PAPER = { x: 160, y: 380, w: 760, h: 860 }; // bonul, cu tot cu zimți (y 380–1240)
const TOOTH_H = 12; // zimții: 32 de dinți (pas ≈ 24 px), adânci de 12 px
const TEETH = 32;
const BODY_H = PAPER.h - TOOTH_H;
const TUCK = 12; // hârtia continuă 12 px în fantă: nicio dungă de plum între fantă și bon
const IN = 56; // padding-ul bonului
const INNER_W = PAPER.w - 2 * IN; // 648
const STEPS = [10, 16, 22, 28, 34]; // treptele tipăririi: fiecare 3 cadre out-cubic, apoi 3 cadre pauză
const STEP = PAPER.h / STEPS.length; // 172
const STAMP = { cx: 620, cy: 1124, w: 400, h: 140, line: 6 }; // spec: cy 1110; +14 px pentru al doilea separator
const STAMP_AT = 48;
const META_AT = 72;
const META_Y = 1320;

// Ritmul vertical din bon (y absolut). Metrici măsurate: D-NUM 96 (lh .8) are linia de bază la 70,5 px de la vârful
// rândului, cifrele urcă .70 em (67 px); Inter 44/1.2 are linia de bază la 42,4 px, majuscula urcă 32 px.
const SEP_Y = 560; // separatorul punctat (3 px)
const SEP_END = SEP_Y + 3;
const THANKS_Y = 970; // „Mulțumim!” (Inter 700 44/1.2 → 1023); ștampila începe la 1054
const THANKS_ALONE_Y = STAMP.cy - 26; // fără ștampilă (date reale), „Mulțumim!” îi ia locul, centrat pe y 1124
const FOOT_GAP = 36; // al doilea separator → majuscula lui „Mulțumim!” (același ritm ca restul bonului)
const ROW_H = 77; // cutia unui rând = linia D-NUM 96 (line-height .8)
const BASE = 70.5; // linia de bază a rândului, de la vârful lui
const NUM_CAP = 67; // cât urcă cifrele deasupra liniei de bază
const TEXT_CAP = 32; // cât urcă majusculele Inter 44
const TEXT_BASE = 42.4; // linia de bază Inter 44/1.2, de la vârful liniei
const LINE = 53; // pasul rândurilor Inter 44 (1.2)
const PITCH = 120; // pasul liniilor de bază (spec: 130; 120 lasă aer între „Mulțumim!” și ștampilă)
const PITCH_MIN = 96; // sub el, cifrele s-ar lipi de rândul de sus
const GAP_MIN = 32; // separator → primul rând și ultimul rând → al doilea separator, cel puțin
const TEXT_SIZE = 44;

const INK = B.night;
const INK2 = alpha(B.night, 0.64); // night/64 pe alb: 5,5:1
const EASE_STEP = Easing.out(Easing.cubic);
// Umbra obiectelor fizice (spec §2.4), ca drop-shadow, ca să urmeze și zimții.
const PAPER_SHADOW = `drop-shadow(0 4px 8px ${alpha(B.night, 0.18)}) drop-shadow(0 36px 48px ${alpha(B.night, 0.34)})`;

/** Un rând al bonului. `lines` = câte rânduri ocupă valoarea sub etichetă (0 = pe același rând, după punctele de ghidaj). */
type Row = { label: string; value: string; num: boolean; lines: 0 | 1 | 2 };

// Lățimea aproximativă a unui text Inter la 44 px (em măsurați: minuscule .53, majuscule .68, spațiu .27; 700 cu 5% mai lat).
const interW = (t: string, bold = false) =>
  [...t].reduce((s, ch) => s + (ch === " " ? 0.27 : ch === ch.toLocaleUpperCase("ro-RO") && ch !== ch.toLocaleLowerCase("ro-RO") ? 0.68 : 0.53), 0) * TEXT_SIZE * (bold ? 1.05 : 1);
const LEADER_GAP = 18; // marginile punctelor de ghidaj
const LEADER_FIT = 64; // cel mai scurt șir de puncte acceptat pe un rând (4 puncte)

/** Rândurile bonului, din slide-ul L1 parsat ca înainte: „4 intrări”, „4 reîncărcări. Cel mai mult ai dat pe mâncare.” */
function rowsOf(big: string, sub: string): Row[] {
  const [entries] = nums(big);
  const [topUps] = nums(sub);
  const spend = sub.match(/Cel mai mult ai dat pe\s+([^.]+)/)?.[1]?.trim();
  const out: Row[] = [];
  if (entries) out.push({ label: "Intrări", value: entries, num: true, lines: 0 });
  if (topUps) out.push({ label: "Reîncărcări", value: topUps, num: true, lines: 0 });
  if (spend) {
    const label = "Cel mai mult pe";
    const w = interW(spend, true);
    const inline = interW(label) + 2 * LEADER_GAP + LEADER_FIT + w <= INNER_W;
    out.push({ label, value: spend, num: false, lines: inline ? 0 : w > INNER_W ? 2 : 1 });
  }
  return out;
}

/**
 * Vârful fiecărui rând (y absolut): blocul, de la vârful cifrelor primului rând la ultima linie de bază, stă centrat
 * între separator și majuscula lui „Mulțumim!”, cu goluri egale sus și jos. Pasul scade (până la 96) doar dacă o
 * categorie pe două rânduri n-ar încăpea cu cel puțin 36 px de aer.
 */
function placeRows(rows: Row[], thanksY: number): number[] {
  if (!rows.length) return [];
  const avail = thanksY + (TEXT_BASE - TEXT_CAP) - SEP_END;
  const cap = rows[0].num ? NUM_CAP : TEXT_CAP;
  const extra = rows.reduce((s, r) => s + r.lines * LINE, 0);
  const n = rows.length;
  const pitch = n > 1 ? Math.max(PITCH_MIN, Math.min(PITCH, (avail - cap - extra - 2 * GAP_MIN) / (n - 1))) : 0;
  const ink = cap + (n - 1) * pitch + extra;
  let base = SEP_END + (avail - ink) / 2 + cap;
  return rows.map((r) => {
    const top = Math.round(base - BASE);
    base += pitch + r.lines * LINE;
    return top;
  });
}

/** „{festival} {ediție}”: doar numele (fără „· exemplu · date simulate” din modul bilet), ediția o singură dată. */
function headerOf(festival?: string, edition?: string): string {
  const name = (festival ?? "").split(" · ")[0].trim();
  const ed = (edition ?? "").trim();
  return ed && !name.endsWith(ed) ? `${name} ${ed}`.trim() : name;
}

/** Linia de bază comună a rândurilor: un „0” invizibil în D-NUM 96, ca rândurile cu text să stea pe aceeași linie. */
const STRUT: CSSProperties = { ...dNum(96), width: 0, overflow: "hidden", visibility: "hidden" };
const labelStyle: CSSProperties = { fontFamily: TYPE.body.fontFamily, fontWeight: 600, fontSize: TEXT_SIZE, lineHeight: 1.2, color: INK, whiteSpace: "nowrap" };
const textValue: CSSProperties = { fontFamily: TYPE.body.fontFamily, fontWeight: 700, fontSize: TEXT_SIZE, lineHeight: 1.2, color: INK, whiteSpace: "nowrap", margin: 0 };
// Valoarea de pe rândul următor: aliniată la dreapta, cel mult 2 rânduri echilibrate (apoi elipsă).
const stackedValue: CSSProperties = {
  ...textValue,
  position: "absolute",
  left: 0,
  top: BASE + LINE - TEXT_BASE,
  width: INNER_W,
  whiteSpace: "normal",
  textAlign: "right",
  textWrap: "balance",
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
};

/** Punctele de ghidaj: puncte rotunde de 6 px, pe linia de bază (ca punctul de la final de propoziție). */
function Leader() {
  return (
    <span
      aria-hidden
      style={{
        flex: 1,
        minWidth: 40,
        height: 6,
        margin: `0 ${LEADER_GAP}px`,
        backgroundImage: `radial-gradient(circle, ${alpha(B.night, 0.36)} 2.6px, transparent 3.2px)`,
        backgroundSize: "16px 6px",
        backgroundRepeat: "space no-repeat",
      }}
    />
  );
}

/** Separatorul bonului: liniuțe de 12 px, pauze de 10 px. */
function Dashes({ y }: { y: number }) {
  return (
    <div
      aria-hidden
      style={{ position: "absolute", left: IN, top: y, width: INNER_W, height: 3, backgroundImage: `repeating-linear-gradient(90deg, ${alpha(B.night, 0.28)} 0 12px, transparent 12px 22px)` }}
    />
  );
}

/** Conturul hârtiei: dreptunghi alb cu zimți jos, plus porțiunea ascunsă în fantă. */
const PAPER_PATH = (() => {
  const step = PAPER.w / TEETH;
  let d = `M0 ${-TUCK} H${PAPER.w} V${BODY_H}`;
  for (let k = TEETH - 1; k >= 0; k--) d += ` L${((k + 0.5) * step).toFixed(2)} ${PAPER.h} L${(k * step).toFixed(2)} ${BODY_H}`;
  return `${d} Z`;
})();

/** Bonul static (memoizat): antet, separator, rânduri cu puncte de ghidaj, „Mulțumim!”. Se mișcă doar învelișul lui. */
const Receipt = memo(function Receipt({ header, rows, stamped }: { header: string; rows: Row[]; stamped: boolean }) {
  const thanksY = stamped ? THANKS_Y : THANKS_ALONE_Y;
  const tops = placeRows(rows, thanksY);
  const rel = (y: number) => y - PAPER.y; // coordonate în bon

  return (
    <div style={{ position: "relative", width: PAPER.w, height: PAPER.h, filter: PAPER_SHADOW }}>
      <svg aria-hidden width={PAPER.w} height={PAPER.h + TUCK} viewBox={`0 ${-TUCK} ${PAPER.w} ${PAPER.h + TUCK}`} style={{ position: "absolute", left: 0, top: -TUCK, display: "block" }}>
        <path d={PAPER_PATH} fill={B.white} />
      </svg>

      {/* Antetul: festivalul și ediția (din StoryExtras), „Bon de festival” */}
      <div style={{ position: "absolute", left: IN, top: IN, width: INNER_W, textAlign: "center" }}>
        <p style={{ fontFamily: TYPE.eyebrow.fontFamily, fontWeight: 700, fontSize: 40, lineHeight: 1.2, color: INK, margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{header}</p>
        <p style={{ ...TYPE.floor, color: INK2, marginTop: 6 }}>Bon de festival</p>
      </div>

      <Dashes y={rel(SEP_Y)} />

      {rows.map((r, i) => (
        <div key={r.label} style={{ position: "absolute", left: IN, top: rel(tops[i]), width: INNER_W }}>
          <div style={{ display: "flex", alignItems: "baseline", height: ROW_H }}>
            <span style={STRUT}>0</span>
            <span style={labelStyle}>{r.label}</span>
            <Leader />
            {r.lines === 0 && (r.num ? <span style={{ ...dNum(96), color: INK, whiteSpace: "nowrap" }}>{r.value}</span> : <span style={textValue}>{r.value}</span>)}
          </div>
          {r.lines > 0 && <p style={stackedValue}>{r.value}</p>}
        </div>
      ))}

      <p style={{ position: "absolute", left: IN, top: rel(thanksY), width: INNER_W, textAlign: "center", ...textValue }}>Mulțumim!</p>
    </div>
  );
});

// ── Brățara din fundal (spec §1.0: stratul care respiră, legat de conținut) ─────────────────────────────────────
// O bandă textilă pe diagonală (−8°), sub bon și sub meta, cu 9 LED-uri roz. O undă de lumină o parcurge de la stânga
// la dreapta o dată la 3,5 s. Contrast mic, departe de text; doar opacitate pe LED-uri. Reduced motion: poza de la f0.
const STRAP = { cx: 540, cy: 1505, len: 1500, thick: 150, angle: -8 };
const LEDS = 9;
const LED_GAP = 160;
const WAVE = 105; // cadre: o trecere la 3,5 s
const LED_X = Array.from({ length: LEDS }, (_, i) => (i - (LEDS - 1) / 2) * LED_GAP);

const StrapBand = memo(function StrapBand() {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: -STRAP.len / 2,
        top: -STRAP.thick / 2,
        width: STRAP.len,
        height: STRAP.thick,
        background: `repeating-linear-gradient(90deg, ${alpha(B.white, 0.03)} 0 2px, transparent 2px 14px), ${alpha(B.night, 0.2)}`,
        boxShadow: `inset 0 2px 0 ${alpha(B.white, 0.07)}, inset 0 -2px 0 ${alpha(B.night, 0.14)}`,
      }}
    />
  );
});

const LedHalo = memo(function LedHalo() {
  return <div style={{ width: 96, height: 96, borderRadius: 48, background: `radial-gradient(closest-side, ${alpha(B.pink, 0.36)}, ${alpha(B.pink, 0.1)} 55%, ${alpha(B.pink, 0)})` }} />;
});

function Strap({ t }: { t: number }) {
  return (
    <div aria-hidden style={{ position: "absolute", left: STRAP.cx, top: STRAP.cy, width: 0, height: 0, rotate: `${STRAP.angle}deg` }}>
      <StrapBand />
      {LED_X.map((x, i) => {
        // unda: o cocoașă netedă care trece pe la fiecare LED, de la stânga la dreapta
        const u = t / WAVE - i / LEDS;
        const w = (0.5 + 0.5 * Math.cos(2 * Math.PI * u)) ** 3;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: 0 }}>
            <div style={{ position: "absolute", left: -48, top: -48, opacity: w.toFixed(3) }}>
              <LedHalo />
            </div>
            <div style={{ position: "absolute", left: -8, top: -8, width: 16, height: 16, borderRadius: 8, background: B.pink, opacity: (0.3 + 0.7 * w).toFixed(3) }} />
          </div>
        );
      })}
    </div>
  );
}

/** Deplasarea bonului la cadrul `f`: −860 → 0 în 5 trepte de 172 px (3 cadre out-cubic, apoi 3 cadre pauză). */
function printY(f: number): number {
  let y = -PAPER.h;
  for (const at of STEPS) y += STEP * EASE_STEP(Math.min(1, Math.max(0, (f - at) / 3)));
  return y;
}

export function WristbandScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const ink = c.ink;

  const big = slide.big ?? "";
  const sub = slide.sub ?? "";
  const rows = useMemo(() => rowsOf(big, sub), [big, sub]); // aceeași referință pe fiecare cadru: Receipt (memo) nu se re-randează
  const header = headerOf(x.festival, x.edition);
  const simulated = !!slide.badge; // „date demo”: datele brățării sunt simulate

  // Fanta se desenează din centru (f0–10); bonul se tipărește (f10–37); ștampila coboară pe arcul hero (f48).
  const slot = reduced ? 1 : springAt(frame, fps, "smooth", 0, true);
  const paperY = reduced ? 0 : printY(frame);
  const paperOn = reduced ? fadeAt(frame, fps, STEPS[0]) : frame > STEPS[0] ? 1 : 0; // din f11: umbra nu iese din fantă înaintea hârtiei
  const lip = reduced ? paperOn : interpolate(frame, [STEPS[0], STEPS[0] + 2], [0, 1], clamp);
  const printing = !reduced && frame >= STEPS[0] && frame < STEPS[STEPS.length - 1] + 4;
  const p = reduced ? 1 : springAt(frame, fps, "hero", STAMP_AT);
  const stampScale = 1.4 - 0.4 * p; // 1,4 → 1, cu 1,1% depășire (singura pe card)
  const stampOn = reduced ? fadeAt(frame, fps, STAMP_AT) : interpolate(p, [0, 0.55], [0, 1], clamp);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Strap t={reduced ? 0 : frame} />

      <Eyebrow at={0} color={alpha(ink, 0.75)} dotColor={c.accent}>
        Brățara ta
      </Eyebrow>

      {/* Fanta imprimantei: linie de 2 px white/24, x 140–940 */}
      <div aria-hidden style={{ position: "absolute", left: SLOT.x, top: SLOT.y, width: SLOT.w, height: SLOT.h, background: alpha(ink, 0.24), scale: `${slot.toFixed(4)} 1` }} />

      {/* Bonul iese din fantă: tăiat deasupra lui y 378 */}
      <div style={{ position: "absolute", left: 0, top: CLIP_Y, width: 1080, height: 1920 - CLIP_Y, overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: PAPER.x,
            top: PAPER.y - CLIP_Y,
            translate: `0 ${paperY.toFixed(2)}px`,
            opacity: paperOn,
            willChange: printing ? "transform" : undefined,
          }}
        >
          <Receipt header={header} rows={rows} stamped={simulated} />
        </div>
        {/* buza fantei: hârtia intră în umbră acolo unde iese din imprimantă */}
        <div aria-hidden style={{ position: "absolute", left: PAPER.x, top: 0, width: PAPER.w, height: 24, opacity: lip, background: `linear-gradient(180deg, ${alpha(B.night, 0.14)}, ${alpha(B.night, 0)})` }} />
      </div>

      {/* Ștampila „Simulat”: capsulă dreaptă, contur deep de 6 px (4,74:1 pe alb), D-NAME 88 */}
      {simulated && (
        <div
          style={{
            position: "absolute",
            left: STAMP.cx - STAMP.w / 2,
            top: STAMP.cy - STAMP.h / 2,
            width: STAMP.w,
            height: STAMP.h,
            boxSizing: "border-box",
            border: `${STAMP.line}px solid ${B.deep}`,
            borderRadius: STAMP.h / 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            scale: stampScale.toFixed(4),
            opacity: stampOn,
          }}
        >
          <span style={{ ...dName(88), color: B.deep, lineHeight: 1, paddingTop: 4 }}>Simulat</span>
        </div>
      )}

      {simulated && (
        <div style={{ position: "absolute", left: PAD, top: META_Y, width: 1080 - 2 * PAD }}>
          <Beat at={META_AT}>
            <p style={{ ...TYPE.meta, color: alpha(ink, 0.75) }}>Date simulate, din brățara demo.</p>
          </Beat>
        </div>
      )}
    </AbsoluteFill>
  );
}
