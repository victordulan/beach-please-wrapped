// WrappedStats → SlideData[]. Aceleași date desenează slide-ul în DOM (StoryPlayer)
// și pe canvas (export, Task 8). Fără nume de festival aici: vin din opțiuni (data/).
import { PERSONAS } from "@/lib/ai/personas";
import type { WrappedAI } from "@/lib/ai/schema";
import type { PersonaId, SlideData, WrappedStats, WrappedSummary } from "@/lib/types";
import { localHHMM } from "@/lib/festival";
import type { MoshSessionStats } from "@/lib/mosh/session";

export type SlideAIText = { personaLine: string | null; captions: WrappedAI["captions"] | null } | null;

export type SlideOptions = {
  festivalName: string;
  nextEdition: string;
  badges?: string[]; // titluri de badge-uri câștigate (Task 4 Step 3b)
  collage?: Blob[]; // pozele pentru „Momentele tale"
  wristband?: { entries: number; topUps: number; topSpend?: string | null } | null; // Task 9
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Orele dintr-un text („05:00”, „5.00”), normalizate la HH:MM. */
const timesIn = (t: string) =>
  [...t.matchAll(/\b(\d{1,2})[:.](\d{2})\b/g)].map((x) => `${x[1].padStart(2, "0")}:${x[2]}`);

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min} min`);

/**
 * Quiz-ul de pe slide-ul seturilor: „La ce concert ai stat cel mai mult?”. Variantele = primii 3 artiști ai omului
 * după minute (același artist în mai multe zile se adună), în ordine alfabetică, ca poziția să nu dea răspunsul.
 * Fără quiz sub 2 artiști sau la egalitate pe primul loc.
 */
function setsQuiz(sets: WrappedStats["sets"]): Pick<SlideData, "quiz"> {
  const mins = new Map<string, number>();
  for (const m of sets) mins.set(m.artist, (mins.get(m.artist) ?? 0) + m.minutes);
  const top = [...mins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length < 2 || top[0][1] === top[1][1]) return {};
  const options = top.map(([a]) => a).sort((a, b) => a.localeCompare(b, "ro"));
  return { quiz: { question: "La ce concert ai stat cel mai mult?", options, answer: options.indexOf(top[0][0]) } };
}

/** Statisticile sesiunii vârfului (doar ce s-a măsurat), dacă vârful vine din /mosh cu sesiune salvată. */
function moshMoreOf(m: NonNullable<WrappedStats["topMosh"]>): Pick<SlideData, "moshMore"> {
  const ss = (m as { session?: Partial<MoshSessionStats> }).session;
  if (!ss) return {};
  const minutesInPit = Math.round((Number(ss.measuredMs) || 0) / 60_000);
  const longestSec = Math.round((Number(ss.longestMoshMs) || 0) / 1000);
  const waves = Math.round(Number(ss.waves) || 0);
  // doar o sesiune care spune ceva: măcar un minut în pit și măcar un val (altfel „1 min · 0 s · 0 valuri”)
  if (minutesInPit < 1 || longestSec < 1 || waves < 1) return {};
  return { moshMore: { minutesInPit, longestSec, waves } };
}

/** Cardul-rezumat de la final: doar cifre care există (fără „0 seturi” sau „Mosh —”). */
function summaryOf(s: WrappedStats, persona: PersonaId, festival: string): WrappedSummary {
  const mins = new Map<string, number>();
  for (const m of s.sets) mins.set(m.artist, (mins.get(m.artist) ?? 0) + m.minutes);
  const total = s.sets.reduce((a, m) => a + m.minutes, 0);
  const p = PERSONAS[persona];
  const stats: WrappedSummary["stats"] = [];
  if (s.sets.length) stats.push({ label: "Seturi", value: String(s.sets.length) });
  if (total > 0) stats.push({ label: "La concerte", value: hm(total) });
  if (s.daysPresent.length) stats.push({ label: "Zile", value: String(s.daysPresent.length) });
  if (s.latestShot) stats.push({ label: "Ultima poză", value: localHHMM(s.latestShot.at) });
  if (s.topMosh && s.topMosh.score > 0) stats.push({ label: "Mosh", value: String(Math.round(s.topMosh.score)) });
  return {
    festival,
    persona: `${p.emoji} ${p.name}`,
    topSets: [...mins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a]) => a),
    stats,
  };
}

export function buildSlides(s: WrappedStats, persona: PersonaId, ai: SlideAIText, o: SlideOptions): SlideData[] {
  const cap = ai?.captions ?? null;
  const aiMark = (text: string | undefined | null) => (text ? { aiNote: true as const } : {});
  const days = s.daysPresent.length;
  const out: SlideData[] = [];

  // Fără poze de la festival (Wrapped doar din lineup): sărim intro-ul cu „N zile. N poze.”;
  // slide-ul cu seturile deschide story-ul.
  if (s.inWindowCount > 0 || !s.sets.length) {
    out.push({
      key: "intro",
      title: "Wrapped-ul tău",
      big: days
        ? `${plural(days, "zi", "zile")}. ${plural(s.inWindowCount, "poză", "poze")}.`
        : `${plural(s.inWindowCount, "poză", "poze")}.`,
      sub: cap?.intro ?? (s.latestShot ? `Ultima: ${s.latestShot.label}.` : "Hai să vedem ce-ai trăit."),
      ...aiMark(cap?.intro),
    });
  }

  if (s.sets.length) {
    out.push({
      key: "sets",
      title: "Seturile tale",
      big: plural(s.sets.length, "set", "seturi"),
      sub:
        cap?.sets ??
        [
          // doar dacă top artistul chiar are poze (nu un set adăugat din lineup)
          s.topArtist && s.sets.some((x) => x.artist === s.topArtist && x.mediaIds.length > 0)
            ? `Pe ${s.topArtist} l-ai pozat cel mai mult.`
            : null,
          s.mainStageMinutes ? `${hm(s.mainStageMinutes)} la scena principală.` : null,
        ]
          .filter(Boolean)
          .join(" "),
      ...aiMark(cap?.sets),
      ...setsQuiz(s.sets),
    });
  }

  // sub o oră nu e „cea mai lungă zi”; rămâne doar dacă poartă un badge
  if (s.longestDay && (s.longestDay.hours >= 1 || o.badges?.length)) {
    const { firstAt, lastAt } = s.longestDay;
    const range = firstAt && lastAt ? [localHHMM(firstAt), localHHMM(lastAt)] : null;
    // QA: AI-ul vede ultima poză din tot festivalul și o punea pe ziua asta. Textul AI rămâne doar dacă orele
    // din el sunt chiar ale zilei; altfel scriem intervalul real.
    const aiNight = cap?.night && (!range || timesIn(cap.night).every((t) => range.includes(t))) ? cap.night : null;
    out.push({
      key: "night",
      title: "Cea mai lungă zi",
      big: `${s.longestDay.hours.toString().replace(".", ",")} ore`,
      sub: aiNight ?? (range ? `De la ${range[0]} la ${range[1]}, în picioare.` : "în picioare, de la prima la ultima poză."),
      badge: o.badges?.[0],
      ...aiMark(aiNight),
    });
  }

  const m = s.topMosh;
  out.push(
    m
      ? {
          key: "mosh",
          title: "Cel mai mare mosh al tău",
          big: String(m.score),
          // melodia e diferențiatorul Moshpit Meter: când o știm, are prioritate față de textul AI (QA)
          sub: m.song?.title
            ? `La „${m.song.title}" – ${m.song.artist}${m.song.estimated ? " (estimat)" : ""}`
            : m.song?.artist
              ? `În timpul setului ${m.song.artist}${m.song.estimated ? " (estimat)" : ""}`
              : (cap?.mosh ??
                (m.source === "video"
                  ? `Din clipul tău de la ${localHHMM(m.at)}.` // din clip n-avem g, doar mișcare + volum
                  : `Vârf de ${m.peakG.toFixed(1).replace(".", ",")} g.`)),
          ...aiMark(m.song?.artist ? null : cap?.mosh),
          ...moshMoreOf(m),
        }
      : {
          key: "mosh",
          title: "Cel mai mare mosh al tău",
          big: "Intră în Mosh Mode",
          sub: "la următorul festival și află la ce piesă ai sărit cel mai tare.",
        },
  );

  if (o.wristband) {
    out.push({
      key: "wristband",
      title: "Brățara ta",
      big: plural(o.wristband.entries, "intrare", "intrări"),
      sub: [
        `${plural(o.wristband.topUps, "reîncărcare", "reîncărcări")}.`,
        o.wristband.topSpend ? `Cel mai mult ai dat pe ${o.wristband.topSpend}.` : null,
      ]
        .filter(Boolean)
        .join(" "),
      badge: "date demo", // date simulate: le marcăm ca atare
    });
  }

  if (o.collage?.length) {
    out.push({ key: "moments", title: "Momentele tale", big: "", sub: cap?.moments, photos: o.collage, ...aiMark(cap?.moments) });
  }

  const p = PERSONAS[persona];
  out.push({
    key: "persona",
    title: "Tipul tău de festivalier",
    big: `${p.emoji} ${p.name}`,
    sub: ai?.personaLine ?? p.defaultLine,
    badge: ai?.personaLine ? "text generat cu AI" : undefined,
  });

  out.push({
    key: "outro",
    title: "Ne vedem la anul",
    big: `${o.festivalName} ${o.nextEdition}`,
    sub: cap?.outro ?? "Presale-ul e deschis.",
    ...aiMark(cap?.outro),
    summary: summaryOf(s, persona, o.festivalName),
  });

  return out;
}
