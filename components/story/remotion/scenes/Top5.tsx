"use client";

// design-v2 §6.5 „Seturile tale de top” (top5, PEAK 1: singurul flood magenta din poveste).
// Plum, o singură lumină pe locul gol de sus. #5 → #2 intră pe rând (bare + minute); respirația stinge scena și lasă
// aprinsă doar întrebarea; flood-ul pornește din lumină; #1 aterizează pe arcul hero (singura depășire a cardului):
// „1” ca inițială mare lângă nume, minutele care numără, bara, chip-ul de quiz; apoi #2–#5 revin în night/80.
// 210 cadre: mișcarea se termină pe la f140, cue-ul chrome-ului începe la f201. Numele vin din x.top5 (Art. 9.1).
import { memo, useMemo, type CSSProperties } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, dNum, TYPE } from "@/lib/brand";
import { countAt, EASE, fadeAt, springAt } from "@/lib/motion";
import { durShort } from "@/lib/ro";
import { Beat, Eyebrow, Field, fitName, Flood, Line, Spot, Tag } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps, StoryExtras } from "./shared";
import { minutesSourceRo } from "@/lib/quizFlow";

type Row = NonNullable<StoryExtras["top5"]>[number];

/** Cadrele cardului (30 fps). */
const T = {
  rows: [42, 34, 26, 18], // intrarea rândurilor #2 … #5 (#5 primul): numărătoarea inversă
  fill: 4, // bara și minutele pornesc la 4 cadre după rând
  count: 18,
  teaser: 48, // „Și pe primul loc…”, singurul text în lumină
  breath: [56, 70], // respirația: rândurile la .4, scena se întunecă în jurul luminii
  flood: 70, // discul magenta: 12 cadre, acoperă tot la f82
  out: [70, 76], // copiile albe dispar
  ink: [73, 78], // eyebrow-ul trece pe night cât trece discul peste el
  hero: 84, // „1”: 1.25 → 1 pe arcul hero
  name: 86,
  minutes: 94, // după ce numele a urcat ~85% (masca lui coboară sub linia de bază); numără până la f112
  bar: 96, // subliniază minutele; arcul slow, așezat pe la f122
  chip: 106,
  back: 112, // #2–#5 revin, la 3 cadre unul de altul
  meta: 120,
  tag: 126,
} as const;

// ── Așezarea (px de compoziție) ──────────────────────────────────────────────────────────────────────────────
const RIGHT = 1080 - PAD; // 1008
const ROW = { x: 200, y: [860, 1000, 1140, 1280], h: 120, line: 96, rank: 96, name: 80, nameMin: 48, min: 44, barY: 108, barH: 6 };
const HERO_TOP = 330; // cutia lui „1”
const NAME_X = 250;
const COL_W = RIGHT - NAME_X; // 758: și lungimea barei lui #1, deci scara comună a tuturor barelor
const TEASER_Y = 400; // în lumină, cu ~40 px deasupra centrului flood-ului: discul urcă de sub rând și îl înghite
const LIGHT = { x: 540, y: 520 };

// Metrici măsurate în Chrome (em). Archivo 900: cifrele urcă .70; cutia D-NUM (lh .80) are vârful cifrei la .035 și
// linia de bază la .735; D-NAME (lh .90): majuscula la .097, linia de bază la .785. Inter (lh 1): majuscula la .137,
// linia de bază la .865. „1” tabular stă centrat în avansul de .44 em: cerneala începe la ~.046 em.
const DIGIT = 0.7;
const NUM_TOP = 0.035;
const NAME_CAP = 0.097;
const NAME_BASE = 0.785;
const NAME_LH = 0.9;
const INTER_CAP = 0.137;
const INTER_BASE = 0.865;
const ONE_BEARING = 0.046;
// Virgula lui Ș Ț (Archivo) coboară .33em sub linia de bază: la pasul D-NAME de .90 ar cădea pe majusculele rândului
// de dedesubt („ȘATRA” / „B.E.N.Z.” → un punct pe B). Un rând de sus cu virgulă primește pasul 1.07: virgula se
// oprește la ~.05em deasupra majusculelor următoare.
const COMMA_BELOW = /[ȘȚșțŞŢşţ]/;
const COMMA_LH = 1.07;
const COMMA_GAP = 0.44; // linia de bază a ultimului rând → majuscula minutelor, când rândul are virgulă
const HERO_MIN = 56; // minutele lui #1 (Inter 700)

const ROWS_TOP = 860; // primul rând (#2), același înainte și după flood
const ROWS_GAP = 88; // aerul dintre blocul lui #1 și listă când blocul se centrează
// Un bloc foarte înalt (nume pe 2 rânduri + chip) nu mai are loc deasupra listei: lista coboară cât să rămână
// măcar 64 px de aer, cel mult 100 px (eticheta rămâne deasupra lui y 1600).
const ROWS_GAP_MIN = 64;
const ROWS_SHIFT_MAX = 100;

const fits1 = (t: string, size: number) => fitName(t, { maxWidth: COL_W, size, minSize: size, lines: 1 }).fits;

/**
 * Rândurile numelui lui #1, rupte explicit (nu lăsăm browserul să decidă, ca lockup-ul să știe câte rânduri are):
 * un rând mare (170 → 150); altfel două rânduri echilibrate (140 → 128 → 112) dacă ies mai mari decât un rând;
 * altfel un rând (140 → 112); ce nu încape nici la 112 se taie cu elipsă.
 */
function nameLinesOf(name: string): { size: number; lines: string[]; fits: boolean } {
  const one = [170, 150, 140, 128, 112, 96, 88].find((s) => fits1(name, s));
  if (one && one >= 150) return { size: one, lines: [name], fits: true };
  const words = name.trim().split(/\s+/);
  const split = (size?: number) => {
    let best: string[] | null = null;
    let score = Infinity;
    for (let k = 1; k < words.length; k++) {
      const a = words.slice(0, k).join(" ");
      const b = words.slice(k).join(" ");
      const d = Math.abs(a.length - b.length);
      if (d < score && (size === undefined || (fits1(a, size) && fits1(b, size)))) [best, score] = [[a, b], d];
    }
    return best;
  };
  // treptele mici (96, 88): un nume lung („X & Y”) se micșorează pe două rânduri în loc să se taie în elipsă
  for (const size of [140, 128, 112, 96, 88]) {
    if (one && one >= size) break; // un rând la fel de mare e mai curat decât două
    const lines = split(size);
    if (lines) return { size, lines, fits: true };
  }
  if (one) return { size: one, lines: [name], fits: true };
  return { size: 88, lines: split() ?? [name], fits: false };
}

/**
 * Lockup-ul lui #1: numele (vezi nameLinesOf); minutele la .3 din mărimea numelui sub ultima lui linie de bază,
 * bara la 32 px sub ele, chip-ul la 40 px sub bară. „1” e o inițială (drop cap): vârful cifrei = vârful majusculei;
 * cu un rând coboară până la baza barei, cu două, până la ultima linie de bază a numelui.
 * Blocul stă între eyebrow și listă, cu jumătate din aerul liber deasupra.
 */
function lockupOf(name: string, chip: boolean) {
  const { size, lines: text, fits } = nameLinesOf(name);
  const lines = text.length;
  const pitch = text.slice(0, -1).some((t) => COMMA_BELOW.test(t)) ? COMMA_LH : NAME_LH;
  // relativ la vârful cutiei numelui
  const capTop = NAME_CAP * size;
  const lastBase = NAME_BASE * size + (lines - 1) * pitch * size;
  // virgula lui Ș Ț de pe ultimul rând coboară .33em: minutele pleacă de sub ea, nu de la .3em
  const gap = COMMA_BELOW.test(text[lines - 1]) ? COMMA_GAP : 0.3;
  const minTop = lastBase + Math.round(gap * size) - INTER_CAP * HERO_MIN;
  const barTop = minTop + INTER_BASE * HERO_MIN + 32;
  const barBottom = barTop + 12;
  const R = Math.round(Math.min(380, Math.max(240, ((lines === 1 ? barBottom : lastBase) - capTop) / DIGIT)));
  // relativ la vârful cutiei lui „1”
  const nameRel = NUM_TOP * R - capTop;
  const chipRel = nameRel + barBottom + 40;
  const height = chip ? chipRel + 72 : nameRel + barBottom;
  const top = Math.round(HERO_TOP + Math.max(0, ROWS_TOP - ROWS_GAP - height - HERO_TOP) / 2);
  return {
    size,
    text,
    fits,
    pitch,
    R,
    oneX: PAD - Math.round(ONE_BEARING * R),
    oneY: top,
    nameY: Math.round(top + nameRel),
    minY: Math.round(top + nameRel + minTop),
    barY: Math.round(top + nameRel + barTop),
    chipY: Math.round(top + chipRel),
    bottom: Math.round(top + height),
  };
}

/**
 * Chip-ul de quiz (spec §6.5). Scena nu primește slide-ul quiz-ului, deci variantele se refac ca în lib/slides.ts
 * (setsQuiz): primii 3 artiști, în ordine alfabetică (ro); `x.quizAnswer` e indexul atins. Corect = artistul ales are
 * minutele lui #1 (și la egalitate pe primul loc, ca `quiz.answers`). Fără răspuns sau cu -1 (a trecut singur): fără chip.
 */
function quizChipOf(x: StoryExtras, top: Row[]): { right: true } | { right: false; name: string } | null {
  const a = x.quizAnswer;
  if (a == null || !Number.isInteger(a) || a < 0 || top.length < 2) return null;
  const options = top.slice(0, 3).sort((p, q) => p.name.localeCompare(q.name, "ro"));
  const picked = options[a];
  if (!picked) return null;
  return picked.minutes === top[0].minutes ? { right: true } : { right: false, name: picked.name };
}

/**
 * Durata în timpul numărătorii, în forma de cronometru a valorilor finale („38 min” → „59 min” → „1h 07m”), nu
 * „0h 38m”. Lățimea slotului o ține eticheta finală (MinLabel), deci numele de alături nu se re-taie din mers.
 */
function durAt(v: number, final: number): string {
  const f = Math.max(0, Math.round(final));
  return durShort(Math.max(0, Math.min(f, Math.round(v))));
}

/** Eticheta minutelor: cât numără, valoarea curentă stă la dreapta peste locul (invizibil) al etichetei finale. */
function MinLabel({ text, final }: { text: string; final: string }) {
  if (text === final) return <>{final}</>;
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <span style={{ visibility: "hidden" }}>{final}</span>
      <span style={{ position: "absolute", right: 0, top: 0 }}>{text}</span>
    </span>
  );
}

// ── Rândurile #2–#5 ──────────────────────────────────────────────────────────────────────────────────────────
type Ink = { rank: string; name: string; minutes: string; bar: string };
const NIGHT_INK: Ink = { rank: alpha(B.night, 0.64), name: alpha(B.night, 0.8), minutes: alpha(B.night, 0.8), bar: alpha(B.night, 0.24) };
const whiteInk = (ink: string): Ink => ({ rank: alpha(ink, 0.64), name: ink, minutes: alpha(ink, 0.8), bar: alpha(ink, 0.3) });

const MIN_STYLE: CSSProperties = { fontFamily: TYPE.eyebrow.fontFamily, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap", margin: 0 };
// numele pe un rând, cu elipsă; masca are loc pentru Î Ă (sus) și virgula lui Ș Ț (jos), fără să miște linia de bază
const NAME_ROW: CSSProperties = { flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", padding: "0.14em 24px 0.26em 0", margin: "-0.14em 0 -0.26em" };
// numele lui #1 care nu încape nici la 112: un rând tăiat cu elipsă, cu același loc pentru diacritice
const NAME_CUT: CSSProperties = { display: "block", overflow: "hidden", textOverflow: "ellipsis", padding: "0.14em 0 0.26em", margin: "-0.14em 0 -0.26em" };

/** Un rând: rang (D-NUM 96), nume (D-NAME 80 → 64), minute la dreapta pe linia de bază, bara proporțională dedesubt. */
const RankRow = memo(function RankRow({ rank, name, size, label, final, ratio, ink, bar }: { rank: number; name: string; size: number; label: string; final: string; ratio: number; ink: Ink; bar: number }) {
  return (
    <>
      <div style={{ display: "flex", alignItems: "baseline", height: ROW.line }}>
        <span style={{ ...dNum(ROW.rank), color: ink.rank, width: ROW.x - PAD, flexShrink: 0 }}>{rank}</span>
        <span style={{ ...dName(size), ...NAME_ROW, color: ink.name }}>{name}</span>
        <span style={{ ...MIN_STYLE, fontSize: ROW.min, color: ink.minutes }}>
          <MinLabel text={label} final={final} />
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          left: ROW.x - PAD,
          top: ROW.barY,
          width: Math.max(ROW.barH, Math.round(ratio * COL_W)),
          height: ROW.barH,
          borderRadius: ROW.barH / 2,
          background: ink.bar,
          transformOrigin: "0 50%",
          scale: bar >= 1 ? undefined : `${bar.toFixed(4)} 1`,
        }}
      />
    </>
  );
});

// Lățimea minutelor (Inter 700 44, em măsurați în Chrome; necunoscute .62): numele ia tot restul rândului.
const MIN_EM: Record<string, number> = { " ": 0.26, h: 0.6, m: 0.9, i: 0.26, n: 0.6 };
const minW = (t: string) => [...t].reduce((s, ch) => s + (MIN_EM[ch] ?? 0.62), 0) * ROW.min;
/** Lățimea numelui pe rând: coloana dintre rang și minute, minus golul de 24 px din NAME_ROW. */
const ROW_STEPS = [80, 72, 64, 56, 48] as const;
const rowNameW = (final: string) => RIGHT - ROW.x - 24 - Math.ceil(minW(final));

const rowBox = (y: number): CSSProperties => ({ position: "absolute", left: PAD, top: y, width: RIGHT - PAD, height: ROW.h });
const r4 = (v: number) => Math.round(v * 1e4) / 1e4; // după ce arcul s-a așezat, props identice → memo nu mai randează

export function Top5Scene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();

  const data = useMemo(() => {
    const top = (x.top5 ?? []).filter((r) => r && r.name);
    const rows = top.slice(1, 5).map((r) => {
      const final = durShort(r.minutes);
      const maxWidth = rowNameW(final);
      // D-NAME 80 → 48 (sub treptele kit-ului, care se opresc la 64): un nume de 23 de litere încape fără elipsă
      const size = ROW_STEPS.find((z) => fitName(r.name, { maxWidth, size: z, minSize: z, lines: 1 }).fits) ?? ROW.nameMin;
      return { ...r, final, size };
    });
    const max = Math.max(1, ...top.map((r) => r.minutes || 0));
    const chip = quizChipOf(x, top);
    return { first: top[0], rows, max, hero: top[0] ? lockupOf(top[0].name, !!chip) : null, chip };
  }, [x]);
  const { first, rows, max, hero, chip } = data;
  const meta = (x as StoryExtras & { top1Meta?: string }).top1Meta?.trim() || null; // spec §10; lipsește → fără rând

  const ink = c.ink; // plum: alb
  const white = useMemo(() => whiteInk(ink), [ink]); // același obiect la fiecare cadru: RankRow (memo) nu se mai randează după ce s-a așezat
  const night85 = alpha(B.night, 0.85);
  const ease = { ...clamp, easing: EASE.time };

  // Respirația: rândurile se sting la .4 și scena se întunecă în jurul luminii; apoi copiile albe dispar sub flood.
  const breath = still ? fadeAt(frame, fps, T.breath[0]) : interpolate(frame, [...T.breath], [0, 1], ease);
  const gone = still ? 1 - fadeAt(frame, fps, T.out[0]) : interpolate(frame, [...T.out], [1, 0], clamp);
  const swap = still ? fadeAt(frame, fps, T.ink[0]) : interpolate(frame, [...T.ink], [0, 1], clamp);
  const pre = frame < T.flood + 12;
  const post = frame >= T.ink[0];
  // discul plat al flood-ului devine fundalul viu de magenta (blooms + lumini de scenă) printr-un crossfade
  const fieldOn = still ? fadeAt(frame, fps, T.flood + 12) : interpolate(frame, [T.flood + 10, T.flood + 22], [0, 1], ease);

  // #1: „1” vine de la 1.25 (centrul glifei) pe arcul hero; minutele numără f94 → f112; bara se desenează pe arcul slow.
  const heroP = still ? 1 : springAt(frame, fps, "hero", T.hero);
  const oneScale = r4(1.25 - 0.25 * heroP);
  const oneOn = still ? fadeAt(frame, fps, T.hero) : interpolate(frame, [T.hero, T.hero + 5], [0, 1], ease);
  const heroBar = still ? 1 : r4(springAt(frame, fps, "slow", T.bar, true));
  const barOn = still ? fadeAt(frame, fps, T.bar) : 1;
  const heroMin = first ? (still ? first.minutes : countAt(frame, 0, first.minutes, T.minutes, 18)) : 0;

  const shift = hero ? Math.max(0, Math.min(ROWS_SHIFT_MAX, hero.bottom + ROWS_GAP_MIN - ROWS_TOP)) : 0;
  const rowY = (k: number) => ROW.y[k] + shift;
  const rowsEnd = rows.length ? rowY(rows.length - 1) + ROW.h : ROWS_TOP;
  const metaY = rowsEnd + 40; // 1440 cu patru rânduri
  const tagY = meta ? metaY + 80 : metaY; // 1520 cu meta

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* ── Înainte de flood: plum, o lumină pe locul gol al lui #1 ── */}
      {pre && (
        <>
          <Field css={c.css} />
          <AbsoluteFill style={{ background: B.night, opacity: r4(0.35 * breath) }} />
          <Spot color={B.pink} opacity={0.18} x={LIGHT.x} y={LIGHT.y} r={560} />
          {/* lumina se adună cât sala se întunecă: un al doilea spot, doar opacitatea lui crește (fără gradient animat) */}
          {breath > 0 && (
            <div style={{ opacity: r4(breath * gone) }}>
              <Spot color={B.pink} opacity={0.24} x={LIGHT.x} y={LIGHT.y} r={380} />
            </div>
          )}
          {rows.map((r, k) => {
            const at = T.rows[k];
            const p = still ? 1 : springAt(frame, fps, "smooth", at);
            const shown = still ? fadeAt(frame, fps, at) : Math.min(1, Math.max(0, p));
            const fill = still ? 1 : r4(springAt(frame, fps, "smooth", at + T.fill, true));
            const v = still ? r.minutes : countAt(frame, 0, r.minutes, at + T.fill, T.count);
            const o = r4(shown * (1 - 0.6 * breath) * gone);
            if (o <= 0) return null;
            return (
              <div key={`w${k}`} style={{ ...rowBox(rowY(k)), translate: still || p >= 1 ? undefined : `${((1 - p) * 120).toFixed(2)}px 0`, opacity: o }}>
                <RankRow rank={k + 2} name={r.name} size={r.size} label={durAt(v, r.minutes)} final={r.final} ratio={r.minutes / max} ink={white} bar={fill} />
              </div>
            );
          })}
          {first && gone > 0 && (
            <div style={{ position: "absolute", left: PAD, top: TEASER_Y, width: RIGHT - PAD, opacity: gone }}>
              <Line at={T.teaser} style={{ ...TYPE.statement, color: ink }}>Și pe primul loc…</Line>
            </div>
          )}
        </>
      )}

      {/* ── FLOOD: discul magenta pornește din lumină (o singură dată în poveste) ── */}
      {first && <Flood x={LIGHT.x} y={LIGHT.y} color={B.magenta} at={T.flood} />}

      {/* ── După flood: magenta viu (§1.0), cu luminile de scenă pe #1; cerneală night ── */}
      {post && first && hero && (
        <>
          {fieldOn > 0 && (
            <div style={{ position: "absolute", inset: 0, opacity: fieldOn }}>
              <Field css={B.magenta} motif="beams" />
            </div>
          )}
          <Spot color={B.pink} opacity={0.3} x={420} y={hero.oneY + 150} r={620} at={T.hero} />

          <div style={{ position: "absolute", left: hero.oneX, top: hero.oneY, transformOrigin: "50% 50%", scale: oneScale === 1 ? undefined : oneScale, opacity: oneOn }}>
            <span style={{ ...dNum(hero.R), display: "block", color: B.night }}>1</span>
          </div>
          {hero.text.map((t, i) => (
            <div key={`h${i}`} style={{ position: "absolute", left: NAME_X, top: Math.round(hero.nameY + i * hero.pitch * hero.size), width: COL_W }}>
              <Line at={T.name + 3 * i} pad="name" style={{ ...dName(hero.size), color: B.night, whiteSpace: "nowrap" }}>
                {hero.fits ? t : <span style={NAME_CUT}>{t}</span>}
              </Line>
            </div>
          ))}
          <div style={{ position: "absolute", left: NAME_X, top: hero.minY }}>
            <Beat at={T.minutes} y={16}>
              <p style={{ ...MIN_STYLE, fontSize: HERO_MIN, color: B.night }}>{durAt(heroMin, first.minutes)}</p>
            </Beat>
          </div>
          <div
            style={{
              position: "absolute",
              left: NAME_X,
              top: hero.barY,
              width: COL_W,
              height: 12,
              borderRadius: 6,
              background: B.night,
              transformOrigin: "0 50%",
              scale: heroBar >= 1 ? undefined : `${heroBar} 1`,
              opacity: barOn,
            }}
          />
          {chip && (
            <div style={{ position: "absolute", left: NAME_X, top: hero.chipY, maxWidth: COL_W }}>
              <Beat at={T.chip} y={16} spring="snappy">
                <span style={{ display: "inline-flex", alignItems: "center", maxWidth: COL_W, height: 72, padding: "0 30px", borderRadius: 36, background: B.night, color: B.white, ...MIN_STYLE, fontSize: 40 }}>
                  {chip.right ? (
                    "Ai ghicit la quiz."
                  ) : (
                    <>
                      La quiz ai zis{"\u00A0"}
                      {/* un nume prea lung se taie cu elipsă, punctul final pleacă odată cu el */}
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, padding: "0.12em 0", margin: "-0.12em 0" }}>{`${chip.name}.`}</span>
                    </>
                  )}
                </span>
              </Beat>
            </div>
          )}

          {rows.map((r, k) => (
            <Beat key={`n${k}`} at={T.back + 3 * k} y={16} style={rowBox(rowY(k))}>
              <RankRow rank={k + 2} name={r.name} size={r.size} label={r.final} final={r.final} ratio={r.minutes / max} ink={NIGHT_INK} bar={1} />
            </Beat>
          ))}

          {meta && (
            <div style={{ position: "absolute", left: PAD, top: metaY, width: RIGHT - PAD }}>
              <Beat at={T.meta} y={12}>
                <p style={{ ...TYPE.meta, fontSize: 44, color: night85, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{meta}</p>
              </Beat>
            </div>
          )}
          <div style={{ position: "absolute", left: PAD, top: tagY }}>
            <Beat at={T.tag} y={12}>
              <Tag kind="estimat" color={B.night}>{`Minute ${minutesSourceRo(x.source)}.`}</Tag>
            </Beat>
          </div>
        </>
      )}

      {/* ── Eyebrow-ul rămâne pe loc tot cardul: cerneala trece de pe alb pe night cât îl acoperă discul ── */}
      {swap < 1 && (
        <div style={{ opacity: r4(1 - swap) }}>
          <Eyebrow at={0} color={alpha(ink, 0.75)} dotColor={c.accent}>Seturile tale de top</Eyebrow>
        </div>
      )}
      {swap > 0 && (
        <div style={{ opacity: swap }}>
          <Eyebrow color={night85} dotColor={B.white}>Seturile tale de top</Eyebrow>
        </div>
      )}
    </AbsoluteFill>
  );
}
