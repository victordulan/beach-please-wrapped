// WrappedStats → SlideData[]. Aceleași date desenează slide-ul în DOM (StoryPlayer)
// și pe canvas (export, Task 8). Fără nume de festival aici: vin din opțiuni (data/).
import { PERSONAS } from "@/lib/ai/personas";
import type { WrappedAI } from "@/lib/ai/schema";
import type { PersonaId, SlideData, WrappedStats } from "@/lib/types";

export type SlideAIText = { personaLine: string | null; captions: WrappedAI["captions"] | null } | null;

export type SlideOptions = {
  festivalName: string;
  nextEdition: string;
  badges?: string[]; // titluri de badge-uri câștigate (Task 4 Step 3b)
  collage?: Blob[]; // pozele pentru „Momentele tale"
  wristband?: { entries: number; topUps: number } | null; // Task 9
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min} min`);

export function buildSlides(s: WrappedStats, persona: PersonaId, ai: SlideAIText, o: SlideOptions): SlideData[] {
  const cap = ai?.captions ?? null;
  const aiMark = (text: string | undefined | null) => (text ? { aiNote: true as const } : {});
  const days = s.daysPresent.length;
  const out: SlideData[] = [];

  out.push({
    key: "intro",
    title: "Wrapped-ul tău",
    big:
      s.inWindowCount === 0 && s.sets.length
        ? `${plural(s.sets.length, "set", "seturi")}.`
        : days
          ? `${plural(days, "zi", "zile")}. ${plural(s.inWindowCount, "poză", "poze")}.`
          : `${plural(s.inWindowCount, "poză", "poze")}.`,
    sub:
      cap?.intro ??
      (s.latestShot
        ? `Ultima: ${s.latestShot.label}.`
        : s.inWindowCount === 0 && s.sets.length
          ? "Din lineup-ul ales de tine."
          : "Hai să vedem ce-ai trăit."),
    ...aiMark(cap?.intro),
  });

  if (s.sets.length) {
    out.push({
      key: "sets",
      title: "Seturile tale",
      big: plural(s.sets.length, "set", "seturi"),
      sub:
        cap?.sets ??
        [
          s.topArtist ? `Pe ${s.topArtist} l-ai văzut cel mai de aproape.` : null,
          s.mainStageMinutes ? `${hm(s.mainStageMinutes)} la scena principală.` : null,
        ]
          .filter(Boolean)
          .join(" "),
      ...aiMark(cap?.sets),
    });
  }

  if (s.longestDay) {
    out.push({
      key: "night",
      title: "Cea mai lungă zi",
      big: `${s.longestDay.hours.toString().replace(".", ",")} ore`,
      sub: cap?.night ?? "în picioare, de la prima la ultima poză.",
      badge: o.badges?.[0],
      ...aiMark(cap?.night),
    });
  }

  const m = s.topMosh;
  out.push(
    m
      ? {
          key: "mosh",
          title: "Cel mai mare mosh al tău",
          big: String(m.score),
          sub:
            cap?.mosh ??
            (m.song?.title
              ? `La „${m.song.title}" – ${m.song.artist}${m.song.estimated ? " (estimat)" : ""}`
              : m.song?.artist
                ? `În timpul setului ${m.song.artist}${m.song.estimated ? " (estimat)" : ""}`
                : `Vârf de ${m.peakG.toFixed(1)} g.`),
          ...aiMark(cap?.mosh),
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
      sub: `${plural(o.wristband.topUps, "reîncărcare", "reîncărcări")}.`,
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
  });

  return out;
}
