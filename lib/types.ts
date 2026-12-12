// Tipurile comune pentru toate task-urile (plan: „Tipurile comune").
// Nume de festival/artiști NU apar aici: doar în data/ (Art. 9.1).

export type Vec3 = { x: number; y: number; z: number };

export type Stage = { id: string; name: string; priority: number }; // priority 1 = scena principală

export type FestivalDay = 1 | 2 | 3 | 4 | 5;

export type SetSlot = {
  id: string;
  artist: string;
  stageId: string;
  day: FestivalDay;
  start: string; // ISO cu +03:00
  end: string; // ISO cu +03:00
  confidence: "high" | "medium" | "low";
};

export type FestivalConfig = {
  id: "bp2026";
  name: string;
  windowStart: string;
  windowEnd: string;
  timezoneOffset: "+03:00";
  stages: Stage[];
  dayStartHour: 12;
  dayEndHour: 8;
};

export type TimeSource = "exif" | "video-meta" | "file-modified" | "none";

export type CapturedMedia = {
  id: string;
  file: File;
  kind: "photo" | "video";
  capturedAt: Date | null;
  timeSource: TimeSource;
  lat?: number;
  lon?: number;
};

export type SetMatch = {
  slotId: string;
  artist: string;
  stageId: string;
  day: number;
  mediaIds: string[];
  firstAt: Date;
  lastAt: Date;
  minutes: number;
};

export type SongGuess = { artist: string; title: string; estimated: boolean };

export type MoshPeak = {
  score: number;
  peakG: number;
  at: Date;
  song: SongGuess | null;
  source: "live" | "video";
  mediaId?: string;
};

export type ShotLabel = { at: Date; label: string };

export type WrappedStats = {
  photoCount: number;
  videoCount: number;
  undatedCount: number;
  inWindowCount: number;
  daysPresent: number[];
  sets: SetMatch[];
  topArtist: string | null;
  mainStageMinutes: number;
  latestShot: ShotLabel | null;
  earliestShot: ShotLabel | null;
  goldenHourCount: number;
  longestDay: { day: number; hours: number; firstAt?: Date; lastAt?: Date } | null; // firstAt/lastAt: L1, opționale (bara zilei din story)
  topMosh: MoshPeak | null;
};

export type PersonaId =
  | "front_row_warrior"
  | "sunset_chaser"
  | "mosh_pit_menace"
  | "night_shift"
  | "squad_captain"
  | "main_character"
  | "beach_bum"
  | "headliner_hunter";

export type PhotoSignals = {
  mediaId: string;
  faces: number | null;
  largestFaceRatio: number | null;
  brightness: number;
  sharpness: number;
};

// Aceleași date desenează slide-ul în DOM și pe canvas (Task 4 + Task 8).
export type SlideData = {
  key: string;
  title: string;
  big: string;
  sub?: string;
  photos?: Blob[];
  badge?: string;
  aiNote?: boolean; // textul de pe slide e scris de AI → etichetă mică „text generat cu AI” (Art. 9.2)
  /** Quiz înainte de dezvăluire (#22): variante din seturile omului, `answer` = indexul corect. */
  quiz?: {
    question: string;
    options: string[];
    answer: number;
    /** Toate variantele corecte când mai mulți artiști sunt la egalitate pe primul loc (cererea lui Victor, 12 dec). Lipsă = doar `answer`. */
    answers?: number[];
  };
  /** Doar pe outro: datele cardului-rezumat de la final (PNG în lib/share.ts, scena Remotion la L2). */
  summary?: WrappedSummary;
  /** Doar pe slide-ul mosh, din sesiunea salvată a vârfului (Mod buzunar). Lipsește fără sesiune măsurată. */
  moshMore?: { minutesInPit: number; longestSec: number; waves: number };
};

/** Cardul-rezumat (ca la Spotify): tipul, top seturi, cifrele cheie, deja formatate. */
export type WrappedSummary = {
  festival: string;
  persona: string;
  topSets: string[];
  stats: { label: string; value: string }[];
};

// Realtime (Task 1)
/** Crew-ul pentru care intră omul în pit (bătălia de crew pe /stage). Doar codul grupului și numele lui. */
export type CrewTag = { code: string; name: string };

export type MoshBroadcast = {
  deviceId: string;
  nickname: string;
  score: number;
  peakG: number;
  at: number;
  crew?: CrewTag | null;
};

export type NowPlaying = { artist: string; title: string; startedAt: number };
