"use client";

import { Easing, interpolate, useCurrentFrame } from "remotion";
import { BRAND as B, FONT_TEXT } from "@/lib/brand";
import { clamp } from "../primitives";
import type { SlideColors } from "@/lib/slideTheme";
import type { PersonaId, SlideData } from "@/lib/types";
import { ESTIMATE_NOTE, sourceNote } from "@/lib/estimateNote";

/** Date în plus față de SlideData, ca să umplem machetele (ore, cronologie, recap). Fără nume în componente. */
export type StoryExtras = {
  festival: string;
  persona: PersonaId;
  lastShot?: string; // „04:12"
  setTimes?: string[]; // orele seturilor, „17:30"
  day?: { label: string; firstH: number; lastH: number; first: string; last: string; firstWord?: string };
  moshMeta?: string; // „vârf 4,8 g · 01:22"
  recap?: string[]; // pastilele de pe outro
  photoTimes?: string[];
  /** #22 quiz: varianta atinsă (null = încă nu a răspuns; -1 = n-a răspuns în 10 s, se dezvăluie singur). */
  quizAnswer?: number | null;

  // ── design-v2 (docs/design-v2.md). Regula: câmpul există ⇔ poarta lui de date trece ⇔ cardul apare (expandStory). ──
  /** Poze și clipuri din fereastra festivalului (cifra-erou de pe intro). */
  photos?: number;
  /** Cardul „La concerte” (minutes + săptămâna): Σ sets[].minutes. Poarta: total ≥ 30. */
  minutes?: {
    total: number;
    h: number;
    m: number;
    /** o coloană pe zi de festival prezentă, în ordine; weekday = „miercuri”… */
    perDay: { day: number; weekday: string; minutes: number; sets: number }[];
    /** seara cu cele mai multe seturi (egalitate → mai multe minute); lipsește sub 2 zile */
    fullest?: { weekday: string; sets: number };
  };
  /** Minute pe artist (toate seturile, artiștii cu mai multe sloturi adunați): bare la quiz. */
  minutesByArtist?: Record<string, number>;
  /** Top 5 artiști după minute (desc; egalitate → mai multe poze, apoi nume). label = „1h 10m” / „55 min”. Poarta: ≥ 3 artiști. */
  top5?: { name: string; minutes: number; label: string }[];
  /** „De la primul minut”: seturi cu oră confirmată (confidence high) și poză, prima poză în ±10 min de la start. Poarta: eligible ≥ 4 și hits/eligible ≥ .5. */
  ontime?: {
    hits: number;
    eligible: number;
    best?: { artist: string; at: string; delta: number };
    /** design-v2 valul 2: delta (minute, cu semn) a fiecărui set eligibil, în ordine cronologică (punctele de pe axă) */
    rows?: { delta: number }[];
  };
  /** Primul și ultimul set. x = poziția pe fereastra festivalului (0..1). Poarta: ≥ 2 seturi, în zile diferite. */
  firstLast?: {
    first: { artist: string; when: string; at: string; x: number; lineup?: boolean };
    last: { artist: string; when: string; at: string; x: number; lineup?: boolean };
    between: number;
  };
  /** Ora de aur: poze între 20:00 și 21:15 (constantele din lib/stats.ts). Poarta: count ≥ 3. */
  golden?: { count: number; from: string; to: string };
  /** Ceasul: minute la concerte pe ora locală (byHour[0..23]); vârful + % după miezul nopții. Poarta: Σ ≥ 60 și ≥ 3 ore. */
  clock?: { peakHour: string; peakMinutes: number; afterMidnightPct: number; byHour: number[] };
  /** Vârful de mosh e măsurat azi (în afara ferestrei festivalului), în Mosh Mode: „Măsurat azi, la HH:MM”. */
  moshToday?: { at: string };
  /** Ediția și următoarea ediție (din data/festival.json): odometrul 2026 → 2027 de pe outro. */
  edition?: string;
  nextEdition?: string;
  /** Wrapped-ul demo (date fictive): chip „Demo · date fictive”. Setat de StoryScreen, nu de buildStoryExtras. */
  demo?: boolean;

  // ── design-v2, valul 2 (contractul scenelor rămase). Le calculează buildStoryExtras, în afară de nickname și
  // nightAnswer (le pune RemotionStory). Toate sunt opționale: o scenă fără câmpul ei arată varianta fără el. ──
  /** Porecla din Mosh Mode (loadNickname), pusă de RemotionStory. „” și „Anonim” = fără poreclă (câmpul lipsește). */
  nickname?: string;
  /** Poze și clipuri făcute la concerte (Σ sets[].mediaIds): „178 dintre ele, la concerte.” pe intro. */
  atConcerts?: number;
  /** Seturile omului pe program (slotId din SLOTS), în ordinea primei poze: constelația de pe cardul seturilor. */
  mine?: string[];
  /** Cea mai lungă zi (cardul nopții): scrub-ul de timp și ghicitoarea „La ce oră ai făcut ultima poză?”. */
  night?: {
    /** „Vineri, 10 iulie” */
    dateLabel: string;
    /** „11,5” (fmtDec) și valoarea numerică (pentru „oră”/„ore”) */
    hours: string;
    hoursNum: number;
    /** capetele zilei, HH:MM, și momentele lor (ms); lipsesc când nu știm sigur că sunt din aceeași zi */
    from?: string;
    to?: string;
    fromMs?: number;
    toMs?: number;
    /** seturile zilei ca fracții 0..1 din [fromMs, toMs] */
    blocks: { a: number; b: number }[];
    /** ghicitoarea: 3 ore reale (HH:MM), `answer` = indexul orei `to`. Doar cu ≥ 2 variante false. */
    guess?: { options: string[]; answer: number };
  };
  /** Răspunsul la ghicitoarea nopții (index; -1 = a trecut singur; null/lipsă = încă nu). Îl pune RemotionStory. */
  nightAnswer?: number | null;
  /** Doar în player (RemotionStory): true = ghicitoarea nopții așteaptă răspunsul la oprire (scena nu trece de f40). */
  nightHold?: boolean;
  /** Doar în player (RemotionStory): true = persona așteaptă tap-ul la PERSONA_HOLD (scena nu trece de oprire). */
  personaHold?: boolean;
  /** Cardul mosh: varianta, eyebrow-ul cu ora reală, scorul, piesa (doar titluri permise) și dacă e simulat. */
  mosh?: {
    variant: "festival" | "clip" | "today" | "other" | "empty";
    /** „Vineri noaptea · 01:22”, „Măsurat azi, la 14:32, în Mosh Mode”… (gol pe empty) */
    eyebrow: string;
    score?: number;
    /** title lipsește când e blocat sau necunoscut; exact = melodia de pe ecranul mare (nu estimată din program) */
    song?: { title?: string; artist: string; exact: boolean };
    /** „4,8” (g), doar la vârful live */
    peakG?: string;
    /** demo + vârf de festival: eticheta „Simulat” */
    simulated: boolean;
  };
  /**
   * „Scena ta”: timpul în zona scenelor, din intervale (GPS, simulare GPS sau scanări). Câmpul există ⇔ sunt vizite
   * valide ⇔ cardul apare. Textele vin gata făcute din lib/stageCard.ts (fără artiști, fără „poze”).
   */
  stage?: {
    /** scena dominantă sau „La egalitate” */
    hero: string;
    /** „1h 10m în zona scenelor” */
    totalLine: string;
    /** câte un rând pe scenă, în ordinea minutelor; share = proporția din timpul atribuit (0..1) */
    rows: { name: string; label: string; share: number; top: boolean }[];
    /** propoziția din date (local, fără AI) */
    line: string;
    /** „Estimare GPS”, „Simulare GPS”, „Scanări simulate” */
    sourceLabel: string;
    /** notă opțională (ex. diferența dintre timpul în zonă și minutele la concerte, ambiguitate) */
    note?: string;
  };
  /** Sursa poveștii fără poze: schimbă etichetele „din orele pozelor” (Minutes, Top5, Summary). Lipsă = poze. */
  source?: "photos" | "ticket" | "gps" | "replay";
  /** Chip-urile de pe persona: doar reguli adevărate, regula persona-ului întâi (own). Max 3. */
  personaFacts?: { label: string; own: boolean }[];
  /**
   * Juriu, 13 dec: cardul „Festivalul tău, povestit de AI” (aimoments), chiar înaintea persona. 2–3 momente concrete
   * scrise de Claude din cifrele anonime ale omului și verificate pe server (lib/ai/moments.ts checkLine).
   * Doar din răspunsul AI (lib/storyExtras aiMomentsOf): fără AI, câmpul lipsește și cardul nu apare.
   */
  aiMoments?: string[];

  // ── 13 dec: cardurile „Vârsta ta muzicală” (musicage) și „Crew: cu cine ai stat cel mai mult” (crewtop) ──
  /**
   * Vârsta muzicală (lib/musicAge): anul mediu al pieselor din seturile tale, ponderat cu minutele (data/artist-years.json).
   * Poarta: ≥ 3 seturi cu an. `sets` = punctele de pe axa anilor (an rotunjit, minute).
   */
  musicAge?: {
    age: number;
    year: number;
    era: string;
    sets: { artist: string; year: number; minutes: number }[];
    oldest: { artist: string; year: number };
    newest: { artist: string; year: number };
  };
  /** Top oamenii cu care ai stat cel mai mult (lib/crewTime; în demo, porecle fictive). desc, 1–5; label = „9h 40m”. */
  crewTop?: { name: string; minutes: number; label: string }[];
  /** Fără crew sau fără ping-uri: cardul crewtop devine invitația „Fă-ți crew-ul…” (→ /crew). Ignorat când e crewTop. */
  crewInvite?: boolean;
};

export type SceneProps = { slide: SlideData; c: SlideColors; x: StoryExtras; duration: number };


/**
 * Doar numele festivalului, fără nota din spate („{festival} · exemplu · date simulate” în demo și în modul bilet).
 * Demo-ul rămâne marcat de chrome („Demo · date fictive”), de linia de brand și de rezumat; în propozițiile
 * cardurilor nota nu mai lungește rândul (eyebrow-ul intro-ului se tăia în elipsă, outro-ul spunea „Ne vedem la … ·
 * exemplu · date simulate.”).
 */
export const festivalOnly = (festival?: string) => (festival ?? "").split(" · ")[0].trim();

/**
 * Nota de estimare de pe cardurile cu concerte și minute (juriul: concertul vine din ora pozelor, iar la multe ore
 * cântau mai multe scene). Cu poze la concerte: „Estimat după ora pozelor.”; fără (seturi din lineup, bilet): „Estimat”.
 * Același text și pe PNG-uri (lib/share.ts, ESTIMATE_NOTE).
 */
export { ESTIMATE_NOTE };
export const estimateNote = (x: Pick<StoryExtras, "atConcerts" | "source">): string =>
  sourceNote(x.source) ?? ((x.atConcerts ?? 0) > 0 ? ESTIMATE_NOTE : "Estimat");

export const nums = (s: string) => s.match(/\d+(?:[.,]\d+)?/g) ?? [];
export const isNum = (s: string) => /^\d+([.,]\d+)?$/.test(s);
export const text = (size: number, weight = 700, color: string = B.white) => ({ fontFamily: FONT_TEXT, fontSize: size, fontWeight: weight, color, margin: 0, lineHeight: 1.22 }) as const;

/** Soarele cu dungi care apune pe mare (logo-ul, la scară mare). */
export function Sunset({ cx = 540, r, horizon, from, to, line, delay = 0 }: { cx?: number; r: number; horizon: number; from: string; to: string; line: string; delay?: number }) {
  const frame = useCurrentFrame();
  const up = interpolate(frame, [delay, delay + 55], [r + 40, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const stripes = [0.38, 0.62, 0.82].map((f, k) => ({ y: horizon - r + r * f + Math.sin(frame / 18 + k) * 3, h: 11 + k * 6 }));
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <linearGradient id={`sun${r}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <clipPath id={`sky${r}`}>
          <rect x="0" y="0" width="1080" height={horizon} />
        </clipPath>
      </defs>
      <g clipPath={`url(#sky${r})`}>
        <path d={`M${cx - r} ${horizon + up} A${r} ${r} 0 0 1 ${cx + r} ${horizon + up} Z`} fill={`url(#sun${r})`} />
        {stripes.map((s, k) => (
          <rect key={k} x="0" y={s.y} width="1080" height={s.h} fill={B.night} opacity="0.6" />
        ))}
      </g>
      <rect x="0" y={horizon} width="1080" height={1920 - horizon} fill={B.night} />
      {[0.44, 0.29, 0.16].map((w, k) => {
        const ww = w * 1080 * (1 + Math.sin(frame / 14 + k) * 0.06);
        return <rect key={k} x={cx - ww / 2} y={horizon + 22 + k * 25 * (r / 430)} width={ww} height={13 * (r / 430) + 2} rx="6" fill={line} opacity={0.55 - k * 0.15} />;
      })}
    </svg>
  );
}
