// Muzica de fundal a poveștii (punctul 4): ORIGINALĂ, generată în browser cu Web Audio (oscilatoare + zgomot), fără
// sample-uri, fără fișiere descărcate și fără melodiile artiștilor (Art. 9.1). Aici e doar logica pură (testată în
// tests/story-audio.test.ts): ce carduri au muzică, ce variație, ce se cântă pe fiecare șaisprezecime, rampele la
// schimbarea cardului și preferința de sunet. Sinteza și programarea în timp sunt în components/story/StoryMusic.tsx.
//
// Toate variațiile merg pe același ceas (120 BPM, 16 pași pe măsură), deci un crossfade între ele rămâne pe beat.

export type VariationId = "warm" | "drive" | "anthem" | "peak";
export type Voice = "kick" | "hat" | "clap" | "bass" | "pad" | "arp";
/** O notă / o lovitură pe un pas: `steps` = durata în șaisprezecimi, `vel` în (0, 1]. */
export type NoteEvent = { kind: Voice; midi?: number; steps: number; vel: number };

export const BPM = 120;
export const STEPS_PER_BAR = 16;
/** O șaisprezecime, în secunde (125 ms la 120 BPM). */
export const STEP_SEC = 60 / BPM / 4;
/** Volumul general, discret sub poveste. */
export const MASTER_DB = -14;
export const dbToGain = (db: number) => Math.pow(10, db / 20);
export const MASTER_GAIN = dbToGain(MASTER_DB);
/** Fade la intrarea / ieșirea muzicii și crossfade-ul între variații. */
export const FADE_MS = 500;
/** Pauza (ținut apăsat, foaia de share, tab ascuns): coboară mai repede, ca să nu „cânte peste” gest. */
export const PAUSE_FADE_MS = 180;
export const MUTE_KEY = "bpw.storyMusic";

export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Variation = {
  /** titlu intern (nu apare în UI) */
  name: string;
  /** progresia, 4 măsuri, câte un acord (3–4 note MIDI) pe măsură */
  chords: number[][];
  /** pașii (din 16) pe care cântă basul (rădăcina acordului, cu 1–2 octave mai jos) */
  bass: number[];
  bassSteps: number;
  bassOct: number;
  /** pașii arpegiului; nota = acordul[ARP_ORDER[i % len]] + 12 */
  arp: number[];
  arpOrder: number[];
  arpVel: number;
  clap: number[];
  /** hi-hat-uri moi pe șaisprezecimi, pe lângă contratimp */
  ghostHats: number[];
  padVel: number;
};

/**
 * Patru variații, toate scrise de noi (progresii obișnuite de pop/house, fără nimic preluat dintr-o piesă):
 * warm = la minor, liniștit (întrebarea, primul → ultimul set); drive = re minor, cu bas pe contratimp (seturile, punctual);
 * anthem = do major, luminos (top 5, rezumatul); peak = mi minor, energic (mosh).
 */
export const VARIATIONS: Record<VariationId, Variation> = {
  warm: {
    name: "Golden hour",
    chords: [
      [57, 60, 64],
      [53, 57, 60, 64],
      [55, 60, 64],
      [55, 59, 62],
    ],
    bass: [0, 8],
    bassSteps: 7,
    bassOct: 2,
    arp: [0, 2, 4, 6, 8, 10, 12, 14],
    arpOrder: [0, 1, 2, 1],
    arpVel: 0.32,
    clap: [],
    ghostHats: [],
    padVel: 0.5,
  },
  drive: {
    name: "Night drive",
    chords: [
      [50, 53, 57],
      [50, 53, 58],
      [48, 53, 57],
      [48, 52, 55],
    ],
    bass: [2, 6, 10, 14],
    bassSteps: 2,
    bassOct: 2,
    arp: [0, 3, 6, 8, 11, 14],
    arpOrder: [0, 2, 1, 2],
    arpVel: 0.3,
    clap: [4, 12],
    ghostHats: [],
    padVel: 0.42,
  },
  anthem: {
    name: "Main stage",
    chords: [
      [48, 52, 55, 60],
      [47, 50, 55, 59],
      [45, 48, 52, 57],
      [45, 48, 53, 57],
    ],
    bass: [0, 2, 4, 6, 8, 10, 12, 14],
    bassSteps: 2,
    bassOct: 1,
    arp: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    arpOrder: [0, 1, 2, 3, 2, 1],
    arpVel: 0.22,
    clap: [4, 12],
    ghostHats: [],
    padVel: 0.46,
  },
  peak: {
    name: "Pit",
    chords: [
      [52, 55, 59],
      [52, 55, 60],
      [50, 54, 57],
      [50, 54, 59],
    ],
    bass: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15],
    bassSteps: 1,
    bassOct: 2,
    arp: [3, 6, 10, 13],
    arpOrder: [0, 1, 2, 1],
    arpVel: 0.34,
    clap: [4, 12],
    ghostHats: [1, 3, 5, 7, 9, 11, 13, 15],
    padVel: 0.36,
  },
};

/**
 * Cardurile cu artiști / seturi / melodii au muzică; restul stau în liniște (intro, minutele, ora de aur, noaptea,
 * ceasul, brățara, momentele, tipul de festivalier, outro). Variațiile alternează, ca vecinii să sune diferit.
 */
export const MUSIC_CARDS: Readonly<Record<string, VariationId>> = Object.freeze({
  quiz: "warm", // întrebarea despre artistul la care ai stat cel mai mult
  sets: "drive", // seturile tale din program
  top5: "anthem", // top 5 artiști
  ontime: "drive", // la ce seturi ai ajuns de la primul minut
  stage: "drive", // scena (când vine ca slide)
  firstlast: "warm", // primul și ultimul set
  mosh: "peak", // vârful de mosh + melodia care cânta
  musicage: "warm", // vârsta muzicală: anii pieselor din seturile tale (între top5 anthem și ontime drive)
  aimoments: "warm", // festivalul tău, povestit de AI: artiști, seturi și piesa din pit
  summary: "anthem", // rezumatul, cu topul seturilor
});

export function musicFor(key: string): VariationId | null {
  return Object.prototype.hasOwnProperty.call(MUSIC_CARDS, key) ? MUSIC_CARDS[key] : null;
}

export function barChord(id: VariationId, bar: number): number[] {
  const c = VARIATIONS[id].chords;
  return c[((bar % c.length) + c.length) % c.length];
}

/** Ce se cântă pe pasul global `step` (șaisprezecimi de la pornirea ceasului). */
export function stepEvents(id: VariationId, step: number): NoteEvent[] {
  if (!Number.isInteger(step) || step < 0) return [];
  const v = VARIATIONS[id];
  const s = step % STEPS_PER_BAR;
  const bar = Math.floor(step / STEPS_PER_BAR);
  const chord = barChord(id, bar);
  const out: NoteEvent[] = [];
  if (s % 4 === 0) out.push({ kind: "kick", steps: 2, vel: s === 0 ? 1 : 0.9 });
  if (s % 4 === 2) out.push({ kind: "hat", steps: 1, vel: 0.55 });
  else if (v.ghostHats.includes(s)) out.push({ kind: "hat", steps: 1, vel: 0.2 });
  if (v.clap.includes(s)) out.push({ kind: "clap", steps: 2, vel: 0.6 });
  if (s === 0) for (const midi of chord) out.push({ kind: "pad", midi, steps: STEPS_PER_BAR, vel: v.padVel });
  if (v.bass.includes(s)) out.push({ kind: "bass", midi: chord[0] - 12 * v.bassOct, steps: v.bassSteps, vel: 0.7 });
  const ai = v.arp.indexOf(s);
  if (ai >= 0) {
    const n = chord[v.arpOrder[ai % v.arpOrder.length] % chord.length];
    out.push({ kind: "arp", midi: n + 12, steps: 1, vel: v.arpVel });
  }
  return out;
}

/** La schimbarea cardului: ce variație iese (fade out) și ce intră (fade in). Aceeași variație = merge mai departe. */
export function transition(from: VariationId | null, to: VariationId | null): { out: VariationId | null; in: VariationId | null } {
  if (from === to) return { out: null, in: null };
  return { out: from, in: to };
}

export type SoundState = {
  /** AudioContext-ul a pornit dintr-un gest (iOS) */
  unlocked: boolean;
  muted: boolean;
  /** tab ascuns / ecran stins */
  hidden: boolean;
  /** ținut apăsat (captură curată) */
  held: boolean;
  /** foaia de share deschisă */
  busy: boolean;
  /** pauză de la tastatură (Space) */
  paused: boolean;
};
export const shouldSound = (s: SoundState) => s.unlocked && !s.muted && !s.hidden && !s.held && !s.busy && !s.paused;

type KV = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };
/** Implicit sunetul e pornit; „off” în localStorage = mut (ținut minte între vizite). */
export function readMuted(store: KV | null | undefined): boolean {
  try {
    return store?.getItem(MUTE_KEY) === "off";
  } catch {
    return false;
  }
}
export function writeMuted(store: KV | null | undefined, muted: boolean): void {
  try {
    store?.setItem(MUTE_KEY, muted ? "off" : "on");
  } catch {}
}
