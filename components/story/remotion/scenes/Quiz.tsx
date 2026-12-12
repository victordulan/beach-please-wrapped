"use client";

// design-v2 §6.3 „Întrebare rapidă” (quiz, P0). Deschidere QUESTION: eyebrow-ul, întrebarea (rânduri echilibrate, din
// mască) și capsulele care urcă; oprire la QUIZ_HOLD (f40) până la tap. Butoanele reale le pune RemotionStory pe QUIZ_OPT.
// Semnătura, „poll fill”: capsula aleasă se apasă (.97) și trece imediat în starea „aleasă” (night, text alb: răspunsul
// vizual la tap, §1.0.4); barele greșite se umplu (night/14; pe capsula aleasă, o bandă albă/20 în night, cu „Tu”),
// cele corecte ultimele, în lime (pe capsula aleasă, lime-ul o inundă); bifa se desenează, apoi verdictul, pe arcul
// hero (singura depășire a cardului), iar întrebarea se retrage la .64. Egalitate pe primul loc (§1.0.6): `quiz.answers`
// = toate variantele corecte, verdictul „Egalitate: A și B, câte 1h 10m.”.
// Textul nu stă niciodată pe o margine lumină/întuneric în repaus. Fără shake, fără magenta. Numele vin din slide.quiz (Art. 9.1).
import { useMemo, type ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, FONT_TEXT, TYPE } from "@/lib/brand";
import { EASE, exitAt, fadeAt, springAt } from "@/lib/motion";
import { QUIZ_HOLD } from "@/lib/quizFlow";
import { durShort } from "@/lib/ro";
import { Beat, Eyebrow, Field, fitName, Line, Tag } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

/** Capsulele-variante (px de compoziție). RemotionStory pune butoanele reale exact aici: varianta k la y + k·(h + gap). */
export const QUIZ_OPT = { x: PAD, y: 700, w: 936, h: 168, gap: 28 };

const CONTENT_W = 1080 - 2 * PAD; // 936
const { x: OX, y: OY, w: OW, h: OH, gap: OG } = QUIZ_OPT;
const R = OH / 2; // capsulă adevărată (rază 84)
const DOT_FILL = OH / OW; // cea mai scurtă umplere: un cerc (Ø168), fracție din lățime
const IN = 56; // marginea interioară a capsulei, stânga și dreapta
const MAX_OPTS = 4; // cât desenează și butoanele din RemotionStory (L1 trimite 3)
const optY = (k: number) => OY + k * (OH + OG);
const SAFE_BOTTOM = 1600; // conținutul stă în y 250–1600

// Cadrele (spec §6.3). Dezvăluirea e relativă la oprire: tap-ul (sau auto-continuarea) reia redarea de la QUIZ_HOLD,
// deci cadrul 40 arată la fel cu și fără răspuns (nimic nu sare la tap).
const H = QUIZ_HOLD; // 40
const AT = {
  eyebrow: 0,
  question: 3, // + 3 pe rând
  options: 14, // + 4 pe capsulă (urcă 48 px)
  hint: 26,
  press: H, // capsula aleasă se apasă la .97 (snappy) și trece în starea „aleasă” ...
  release: H + 4, // ... apoi revine la 1
  wrong: H + 4, // barele greșite, + 3 între ele (f44–62)
  right: H + 16, // barele corecte, ultimele, în lime (f56–74)
  check: H + 34, // bifa se desenează în 8 cadre (f74–82)
  verdict: H + 44, // verdictul (f84–100)
  line2: H + 47,
  tag: H + 50,
} as const;
const STAGGER = 3;
const TU_DELAY = 4; // „Tu” intră când banda alegerii trece pe sub el
const RANK_FILL = 0.62; // fără minute: barele greșite egale (nu știm ordinea), destul cât să cuprindă numele și „Tu”
const BAND = alpha(B.white, 0.12); // banda de minute pe capsula aleasă (night): mai deschisă, ca la un slider pe întuneric
const VERDICT_GAP = 72; // de la ultima capsulă la verdict (spec §2.3: 72); 40 doar când altfel nu încape

// ── Măsurători Inter (em), luate în Chrome pe fontul aplicației ─────────────────────────────────────────────
// Avansuri Inter 700 (cifre proporționale); necunoscute .62. Inter 600 e cu ~1,5% mai îngust.
const INTER_W: Record<string, number> = {
  a: 0.58, b: 0.63, c: 0.59, d: 0.63, e: 0.6, f: 0.36, g: 0.63, h: 0.62, i: 0.27, j: 0.27, k: 0.58, l: 0.27, m: 0.91,
  n: 0.62, o: 0.61, p: 0.63, q: 0.63, r: 0.41, s: 0.56, t: 0.36, u: 0.62, v: 0.6, w: 0.85, x: 0.58, y: 0.6, z: 0.57,
  A: 0.76, B: 0.66, C: 0.74, D: 0.72, E: 0.61, F: 0.59, G: 0.75, H: 0.75, I: 0.28, J: 0.58, K: 0.72, L: 0.57, M: 0.93,
  N: 0.76, O: 0.77, P: 0.65, Q: 0.78, R: 0.66, S: 0.65, T: 0.67, U: 0.73, V: 0.76, W: 1.06, X: 0.74, Y: 0.73, Z: 0.66,
  ă: 0.58, â: 0.58, î: 0.27, ș: 0.56, ț: 0.36, Ă: 0.76, Â: 0.76, Î: 0.28, Ș: 0.65, Ț: 0.67,
  "0": 0.67, "1": 0.43, "2": 0.63, "3": 0.65, "4": 0.68, "5": 0.62, "6": 0.65, "7": 0.6, "8": 0.65, "9": 0.65,
  " ": 0.24, ".": 0.33, ",": 0.33, ":": 0.33, ";": 0.34, "!": 0.34, "?": 0.56, "„": 0.51, "”": 0.53, "'": 0.34, "’": 0.31,
  "-": 0.47, "–": 0.5, "(": 0.38, ")": 0.38, "&": 0.67, "/": 0.39, "+": 0.68,
};
const TNUM = 0.66; // cifră tabulară, Inter 700
const interW = (t: string, size: number, tracking = 0, tabular = false) =>
  [...t].reduce((s, ch) => s + (tabular && /\d/.test(ch) ? TNUM : (INTER_W[ch] ?? 0.62)) + tracking, 0) * size;

const MIN_SIZE = 44; // minutele din bară: Inter 700 44, tabular
const TU_W = Math.ceil(interW("Tu", 38) * 0.985) + 40; // capsula „Tu”: Inter 600 38 + 2 × 20
// Bifa ține pasul cu numele (ca un simbol lângă text): cutia = .8 din mărimea numelui (64 la 80), trasul cât un fus de literă.
const checkBox = (nameSize: number) => Math.round(nameSize * 0.8);
const MARK_GAP = 28;
const NAME_SIZES = [80, 72, 64]; // D-NAME 80, apoi 72 și 64; sub 64 numele trece pe două rânduri echilibrate

// Întrebarea: Inter 700 76/1.08, −0.02em, max 3 rânduri echilibrate; coboară la 68/60 doar dacă nu încape.
const Q_SIZES = [76, 68, 60];
const Q_TRACK = -0.02;
const SHORT_END = /^[\p{L}]{1,2}$/u; // „ai”, „la”, „în”, „și”…: nu rămân la capăt de rând

/**
 * Cele mai echilibrate rânduri (cel mai lung cât mai scurt) din `words`, după lățimea `w(rând)`, între `minLines` și
 * `maxLines` (max 3); null = nu încap în `limit`. `shortPenalty`: cât costă un cuvânt de 1–2 litere lăsat la capăt de rând.
 */
function balanceBy(words: string[], w: (line: string) => number, limit: number, maxLines: number, shortPenalty = 0, minLines = 1): string[] | null {
  const n = words.length;
  const cost = (cuts: number[]) => {
    const b = [0, ...cuts, n];
    let worst = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const lw = w(words.slice(b[i], b[i + 1]).join(" "));
      if (lw > limit) return Infinity;
      worst = Math.max(worst, lw);
    }
    return worst + cuts.filter((c) => SHORT_END.test(words[c - 1])).length * shortPenalty;
  };
  const lines = (cuts: number[]) => {
    const b = [0, ...cuts, n];
    return b.slice(0, -1).map((start, i) => words.slice(start, b[i + 1]).join(" "));
  };
  if (minLines <= 1 && cost([]) < Infinity) return [words.join(" ")];
  const best: { cuts: number[] | null; c: number } = { cuts: null, c: Infinity };
  const consider = (cuts: number[]) => {
    const c = cost(cuts);
    if (c < best.c) Object.assign(best, { cuts, c });
  };
  if (maxLines >= 2) for (let i = 1; i < n; i++) consider([i]);
  if (!best.cuts && maxLines >= 3) for (let i = 1; i < n - 1; i++) for (let j = i + 1; j < n; j++) consider([i, j]);
  return best.cuts ? lines(best.cuts) : null;
}

/** Lățimea (px) unui nume D-NAME pe un rând, după tabelul kit-ului: fitName e oracolul (căutare binară pe lățime). */
function nameW(t: string, size: number): number {
  let lo = 0;
  let hi = 4096;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (fitName(t, { maxWidth: mid, size, minSize: size, lines: 1 }).fits) hi = mid;
    else lo = mid;
  }
  return hi * 0.97; // fitName lasă 3% marjă: înapoi la lățimea estimată
}

type NameLayout = { size: number; lines: string[][]; width: number[]; fits: boolean[]; room: number[] };

/**
 * Numele din capsule: aceeași mărime pe toate (80 → 72 → 64), cu loc de la început pentru minute și semn (bifa pe cele
 * corecte, „Tu” pe oricare greșită: alegerea vine abia la tap), ca dezvăluirea să nu mute nimic. Un nume care nu încape
 * nici la 64 trece pe două rânduri echilibrate (în loc de elipsă); elipsa rămâne doar pentru un cuvânt prea lung.
 */
function layoutNames(names: string[], minutesW: number[], rights: ReadonlySet<number>): NameLayout {
  const roomAt = (s: number, k: number) => (OW - 2 * IN - minutesW[k] - MARK_GAP - (rights.has(k) ? checkBox(s) : TU_W)) * 0.97;
  const size = NAME_SIZES.find((s) => names.every((t, k) => nameW(t, s) <= roomAt(s, k))) ?? NAME_SIZES[NAME_SIZES.length - 1];
  const room = names.map((_, k) => roomAt(size, k));
  const lines = names.map((t, k) => {
    if (nameW(t, size) <= room[k]) return [t];
    const words = t.trim().split(/\s+/);
    const w = (l: string) => nameW(l, size);
    // o paranteză („DJ Moon (Ken Carson DJ)”) trece întreagă pe rândul doi, dacă încape
    const paren = words.findIndex((wd, i) => i > 0 && wd.startsWith("("));
    if (paren > 0) {
      const pair = [words.slice(0, paren).join(" "), words.slice(paren).join(" ")];
      if (pair.every((l) => w(l) <= room[k])) return pair;
    }
    // două rânduri care încap; altfel tot două, cele mai echilibrate, cu elipsă pe rândul prea lung
    return balanceBy(words, w, room[k], 2, 0, 2) ?? balanceBy(words, w, Infinity, 2, 0, 2) ?? [t];
  });
  const width = lines.map((ls) => Math.max(...ls.map((l) => nameW(l, size))));
  return {
    size,
    lines,
    width,
    fits: width.map((w, k) => w <= room[k]),
    room: room.map((r) => Math.floor(r / 0.97)),
  };
}

/** Întrebarea în max 3 rânduri echilibrate, la 76 (apoi 68, 60); `lines` null = nu încape, o lăsăm să se rupă singură. */
function layoutQuestion(question: string): { size: number; lines: string[] | null } {
  const words = question.trim().split(/\s+/);
  for (const s of Q_SIZES) {
    const lines = balanceBy(words, (l) => interW(l, s, Q_TRACK), CONTENT_W * 0.97, 3, CONTENT_W * 0.25);
    if (lines) return { size: s, lines };
  }
  return { size: Q_SIZES[Q_SIZES.length - 1], lines: null };
}

/** „A”, „A și B”, „A, B și C”. */
const joinRo = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} și ${xs[xs.length - 1]}`);

// ── Piesele barei ───────────────────────────────────────────────────────────────────────────────────────────
const CHECK_D = "M6 21 L15.5 30.5 L34 9";

/** Bifa (SVG, cutie `size`), desenată cu stroke-dashoffset: singurul traseu desenat al cardului (câte una la egalitate). */
function Check({ p, opacity, color, size }: { p: number; opacity: number; color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={{ marginLeft: MARK_GAP, flexShrink: 0, overflow: "visible", opacity }}>
      <path
        d={CHECK_D}
        pathLength={1}
        fill="none"
        stroke={color}
        strokeWidth={5.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1 1"
        strokeDashoffset={(1 - p).toFixed(4)}
      />
    </svg>
  );
}

/** Micro-capsula „Tu” (Inter 600 38) de pe alegerea greșită: albă, plină, cu text night, pe capsula aleasă (night). */
function Tu({ p }: { p: number }) {
  return (
    <span
      style={{
        ...TYPE.floor, // întâi: are `margin: 0`, care altfel ar șterge golul din stânga
        marginLeft: MARK_GAP,
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        height: 56,
        padding: "0 20px",
        borderRadius: 28,
        background: B.white,
        color: B.night,
        lineHeight: 1,
        whiteSpace: "nowrap",
        opacity: Math.min(1, Math.max(0, p)),
        scale: (0.92 + 0.08 * p).toFixed(4),
      }}
    >
      Tu
    </span>
  );
}

/** Rândul dintr-o capsulă: numele (D-NAME, 1–2 rânduri), semnul (bifa sau „Tu”) și minutele aliniate la dreapta. Fără hook-uri. */
function Row({ lines, size, fits, maxW, color, mark, minutes, minutesOpacity }: {
  lines: string[];
  size: number;
  fits: boolean;
  maxW: number;
  color: string;
  mark?: ReactNode;
  minutes: string | null;
  minutesOpacity: number;
}) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", padding: `0 ${IN}px` }}>
      <span
        style={{
          ...dName(size),
          color,
          whiteSpace: "pre", // rândurile vin gata rupte: cutia ține lățimea textului, iar semnul stă lipit de el
          flexShrink: 0,
          maxWidth: maxW,
          // elipsa taie și pe verticală: loc pentru Ă Â Î sus și virgula lui Ș Ț jos
          ...(fits ? {} : { overflow: "hidden", textOverflow: "ellipsis", padding: "0.14em 0 0.26em", margin: "-0.14em 0 -0.26em" }),
        }}
      >
        {lines.join("\n")}
      </span>
      {mark}
      {minutes !== null && (
        <span
          style={{
            marginLeft: "auto",
            paddingLeft: MARK_GAP,
            fontFamily: FONT_TEXT,
            fontWeight: 700,
            fontSize: MIN_SIZE,
            lineHeight: 1,
            fontVariantNumeric: "tabular-nums lining-nums",
            whiteSpace: "nowrap",
            color,
            opacity: minutesOpacity,
          }}
        >
          {minutes}
        </span>
      )}
    </div>
  );
}

export function QuizScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const q = slide.quiz;
  const opts = useMemo(() => (q?.options ?? []).slice(0, MAX_OPTS), [q]);
  // Variantele corecte (§1.0.6): `answers` la egalitate pe primul loc, altfel `answer` (validat de expandWithQuiz).
  const rights = useMemo(() => {
    const raw = q?.answers?.length ? q.answers : q ? [q.answer] : [];
    return [...new Set(raw.filter((k) => Number.isInteger(k) && k >= 0 && k < opts.length))].sort((a, b) => a - b);
  }, [q, opts.length]);
  const rightSet = useMemo(() => new Set(rights), [rights]);

  // Minutele fiecărei variante (toate seturile artistului). Le arătăm doar dacă sunt toate și nu contrazic răspunsul
  // (o variantă greșită cu mai multe minute decât cea corectă ar ieși mai lungă); altfel barele după rang, fără etichete.
  const byArtist = x.minutesByArtist;
  const mins = useMemo(() => opts.map((o) => byArtist?.[o]), [opts, byArtist]);
  const known = useMemo(() => {
    if (!mins.length || !rights.length || !mins.every((m) => typeof m === "number" && Number.isFinite(m) && m > 0)) return false;
    const best = Math.min(...rights.map((k) => Math.round(mins[k] as number)));
    return mins.every((m, k) => rightSet.has(k) || Math.round(m as number) < best);
  }, [mins, rights, rightSet]);
  const minOf = (k: number) => (known ? Math.round(mins[k] as number) : 0);

  // Calculele de text se fac o dată pe card, nu pe cadru.
  const layout = useMemo(() => {
    const mw = opts.map((_, k) => (known ? Math.ceil(interW(durShort(Math.round(mins[k] as number)), MIN_SIZE, 0, true)) + MARK_GAP : 0));
    return layoutNames(opts, mw, rightSet);
  }, [opts, mins, known, rightSet]);
  const question = q?.question ?? "";
  const qText = useMemo(() => layoutQuestion(question), [question]);

  if (!q || opts.length < 2) {
    return (
      <AbsoluteFill>
        <Field css={c.css} />
      </AbsoluteFill>
    );
  }

  const ink = c.ink;
  const n = opts.length;
  const a = x.quizAnswer;
  const revealed = a !== null && a !== undefined; // -1 = a trecut singur, fără tap
  const pick = typeof a === "number" && a >= 0 && a < n ? a : null;
  const top = known ? Math.max(1, ...opts.map((_, k) => minOf(k))) : 1;
  // o bară umplută e măcar un cerc (h/w), altfel capătul rotund devine o lamă
  // fără minute, greșitele au aceeași lungime (nicio ordine inventată), cât să cuprindă cel mai lung nume plus „Tu”
  const rankFill = Math.min(0.8, Math.max(RANK_FILL, ...opts.map((_, k) => (rightSet.has(k) ? 0 : (IN + Math.min(layout.width[k], layout.room[k]) + MARK_GAP + TU_W + 48) / OW))));
  const ratio = (k: number) => Math.max(DOT_FILL, known ? minOf(k) / top : rightSet.has(k) ? 1 : rankFill);

  // Ordinea umplerii: greșitele de sus în jos, corectele ultimele (tot de sus în jos).
  const wrongs = opts.map((_, k) => k).filter((k) => !rightSet.has(k));
  const fillAt = (k: number) => (rightSet.has(k) ? AT.right + STAGGER * rights.indexOf(k) : AT.wrong + STAGGER * wrongs.indexOf(k));
  const fillP = (at: number) => (!revealed ? 0 : reduced ? (frame >= at ? 1 : 0) : springAt(frame, fps, "smooth", at, true));
  // cercul de pornire apare din opacitate în primele ~2 cadre ale arcului, ca să nu „cadă” pe ecran
  const fillOpacity = (at: number, p: number) => (reduced ? fadeAt(frame, fps, at) : Math.min(1, p / 0.15));

  // Apăsarea: în jos la tap, înapoi după 4 cadre (două arcuri snappy suprapuse); fără, la reduced motion.
  const press = pick === null || reduced ? 1 : 1 - 0.03 * (springAt(frame, fps, "snappy", AT.press) - springAt(frame, fps, "snappy", AT.release));
  // Starea „aleasă” (răspunsul imediat la tap): capsula trece în night în ~8 cadre (snappy); textul alb vine în a doua
  // jumătate, când fundalul e deja închis (altfel, la mijloc, textul și fundalul ar fi același gri).
  const sel = pick === null ? 0 : reduced ? fadeAt(frame, fps, AT.press) : springAt(frame, fps, "snappy", AT.press, true);
  const selText = interpolate(sel, [0.45, 1], [0, 1], clamp);

  const checkOf = (k: number) => {
    const at = AT.check + STAGGER * rights.indexOf(k);
    const p = !revealed ? 0 : reduced ? 1 : interpolate(frame, [at, at + 8], [0, 1], { ...clamp, easing: EASE.time });
    return { p, o: !revealed ? 0 : reduced ? fadeAt(frame, fps, at) : p > 0 ? 1 : 0 };
  };

  // Verdictul: rândul 1 (Inter 700 72), rândul 2 (T-BODY 48 night/72), tag-ul de estimare 16 px dedesubt.
  const rightNames = rights.map((k) => opts[k]).filter(Boolean);
  const rightMins = rightNames.map((nm) => x.minutesByArtist?.[nm]);
  const sameMin = rightMins.length > 0 && rightMins.every((m) => typeof m === "number" && Number.isFinite(m) && m > 0 && Math.round(m) === Math.round(rightMins[0] as number));
  const rightMin = sameMin ? Math.round(rightMins[0] as number) : null;
  const v1 = pick === null ? "Uite răspunsul." : rightSet.has(pick) ? "Ai ghicit." : "Aproape.";
  const v2 = !rightNames.length
    ? null
    : rightNames.length >= 2
      ? `Egalitate: ${joinRo(rightNames)}${rightMin !== null ? `, câte ${durShort(rightMin)}` : ""}.`
      : `Ai stat cel mai mult la ${rightNames[0]}${rightMin !== null ? `: ${durShort(rightMin)}` : ""}.`;
  const v2Size = v2 && interW(v2, 48, -0.01) * 0.985 > CONTENT_W * 1.9 ? 40 : 48; // max 2 rânduri
  const v2Lines = v2 ? Math.min(2, Math.ceil((interW(v2, v2Size, -0.01) * 0.985) / (CONTENT_W * 0.97))) : 0;
  const V1_H = 72 * 1.1;
  const v2H = v2 ? 12 + v2Lines * v2Size * 1.25 : 0;
  const wantTag = !!v2 && (known || rightMin !== null);
  const lastBottom = optY(n - 1) + OH; // 1260 cu trei variante
  const hintY = lastBottom + 70; // 1330
  // Verdictul stă la 72 px sub capsule (bloc separat, nu un al patrulea rând); se strânge la 40 doar dacă altfel nu încape.
  const blockH = V1_H + v2H + (wantTag ? 16 + 56 : 0);
  const verdictY = lastBottom + (lastBottom + VERDICT_GAP + blockH <= SAFE_BOTTOM ? VERDICT_GAP : 40);
  const v2Bottom = verdictY + V1_H + v2H;
  const showV2 = !!v2 && v2Bottom <= SAFE_BOTTOM;
  const showTag = showV2 && wantTag && v2Bottom + 16 + 56 <= SAFE_BOTTOM;
  // „O lumină, un fapt”: când aterizează verdictul, întrebarea se retrage la .64 (cât eyebrow-ul), doar opacitate.
  const qDim = !revealed ? 0 : reduced ? fadeAt(frame, fps, AT.verdict) : interpolate(frame, [AT.verdict, AT.verdict + 12], [0, 1], { ...clamp, easing: EASE.time });
  const hintGone = revealed ? exitAt(frame, H) : { y: 0, opacity: 1 };
  const hintOpacity = revealed && reduced ? 1 - fadeAt(frame, fps, H) : hintGone.opacity;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />

      <Eyebrow at={AT.eyebrow} color={alpha(ink, 0.64)} dotColor={B.plum}>
        Întrebare rapidă
      </Eyebrow>

      <div style={{ position: "absolute", left: PAD, top: 330, width: CONTENT_W, opacity: qDim > 0 ? (1 - 0.36 * qDim).toFixed(4) : undefined }}>
        <Line
          at={AT.question}
          step={3}
          style={{
            fontFamily: FONT_TEXT,
            fontWeight: 700,
            fontSize: qText.size,
            lineHeight: 1.08,
            letterSpacing: `${Q_TRACK}em`,
            color: ink,
            whiteSpace: qText.lines ? "pre" : "normal",
            textWrap: "balance",
          }}
        >
          {qText.lines ? qText.lines.join("\n") : q.question}
        </Line>
      </div>

      {opts.map((o, k) => {
        const isRight = rightSet.has(k);
        const isPick = k === pick;
        const at = fillAt(k);
        const p = fillP(at);
        const fo = fillOpacity(at, p);
        // umplerea pornește dintr-un cerc lipit de capătul stâng (apare din opacitate), apoi se întinde spre dreapta
        const tx = (DOT_FILL + (ratio(k) - DOT_FILL) * p - 1) * OW;
        const filled = revealed && p > 0;
        const minutes = known && filled ? durShort(Math.round(minOf(k) * p)) : null;
        const minutesOpacity = reduced ? fo : Math.min(1, p * 4);
        const tuP = !isPick || isRight || !revealed ? 0 : reduced ? fadeAt(frame, fps, at + TU_DELAY) : springAt(frame, fps, "snappy", at + TU_DELAY, true);
        const ck = isRight ? checkOf(k) : null;
        const check = ck && ck.o > 0 ? <Check p={ck.p} opacity={ck.o} color={B.night} size={checkBox(layout.size)} /> : null;
        const row = (color: string, mark: ReactNode, mins: string | null = minutes) => (
          <Row lines={layout.lines[k]} size={layout.size} fits={layout.fits[k]} maxW={layout.room[k]} color={color} mark={mark} minutes={mins} minutesOpacity={minutesOpacity} />
        );
        // Umplerea: o capsulă întreagă mutată spre stânga în capsula care o decupează (capătul rotund nu se turtește).
        const fill = (bg: string) =>
          filled && (
            <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: OW, height: OH, borderRadius: R, background: bg, translate: `${tx.toFixed(2)}px 0`, opacity: fo }} />
          );
        return (
          <div key={`${k}-${o}`} style={{ position: "absolute", left: OX, top: optY(k), width: OW, height: OH }}>
            <Beat at={AT.options + 4 * k} y={48}>
              <div
                style={{
                  position: "relative",
                  width: OW,
                  height: OH,
                  borderRadius: R,
                  overflow: "hidden",
                  isolation: "isolate",
                  background: B.white,
                  boxShadow: `inset 0 0 0 2px ${alpha(B.night, 0.14)}`,
                  scale: isPick && press !== 1 ? press.toFixed(4) : undefined,
                }}
              >
                {!isPick ? (
                  <>
                    {fill(isRight ? B.lime : alpha(B.night, 0.14))}
                    {row(ink, check)}
                  </>
                ) : (
                  <>
                    {/* înainte de tap: ca celelalte; apoi starea „aleasă” (night, text alb) o acoperă */}
                    {row(ink, null, null)}
                    {sel > 0 && !(isRight && p >= 0.999 && fo >= 0.999) && (
                      // (sub lime-ul complet nu mai e nevoie de ea: altfel marginea ei s-ar vedea ca un fir pe curbă)
                      <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: R, overflow: "hidden" }}>
                        <div style={{ position: "absolute", inset: 0, background: B.night, opacity: sel }} />
                        {!isRight && fill(BAND)}
                        <div style={{ position: "absolute", inset: 0, opacity: selText }}>{row(B.white, tuP > 0 ? <Tu p={tuP} /> : null)}</div>
                      </div>
                    )}
                    {isRight && filled && (
                      // alegerea corectă: lime-ul inundă capsula aleasă; numele trece în night exact pe umplere
                      <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: R, overflow: "hidden", background: B.lime, translate: `${tx.toFixed(2)}px 0`, opacity: fo }}>
                        <div style={{ position: "absolute", inset: 0, translate: `${(-tx).toFixed(2)}px 0` }}>{row(ink, check)}</div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </Beat>
          </div>
        );
      })}

      {/* Indiciul: stă până la tap, apoi iese (6 cadre) */}
      <div
        style={{
          position: "absolute",
          left: PAD,
          top: hintY,
          translate: reduced || !revealed ? undefined : `0 ${hintGone.y.toFixed(2)}px`,
          opacity: hintOpacity,
          visibility: hintOpacity <= 0 ? "hidden" : undefined,
        }}
      >
        <Beat at={AT.hint} y={16}>
          <p style={{ fontFamily: FONT_TEXT, fontWeight: 600, fontSize: 44, lineHeight: 1.2, color: alpha(ink, 0.64), margin: 0, whiteSpace: "nowrap" }}>
            Atinge varianta ta.
          </p>
        </Beat>
      </div>

      {revealed && (
        <div style={{ position: "absolute", left: PAD, top: verdictY, width: CONTENT_W }}>
          <Line at={AT.verdict} spring="hero" style={{ fontFamily: FONT_TEXT, fontWeight: 700, fontSize: 72, lineHeight: 1.1, letterSpacing: "-0.02em", color: ink }}>
            {v1}
          </Line>
          {showV2 && (
            <Line at={AT.line2} style={{ ...TYPE.body, fontSize: v2Size, color: alpha(ink, 0.72), marginTop: 12, textWrap: "balance" }}>
              {v2}
            </Line>
          )}
          {showTag && (
            <div style={{ marginTop: 16 }}>
              <Beat at={AT.tag} y={16}>
                <Tag kind="estimat" color={ink}>
                  Minute estimate din orele pozelor.
                </Tag>
              </Beat>
            </div>
          )}
        </div>
      )}
    </AbsoluteFill>
  );
}
