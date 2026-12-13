// B2: ce arată ecranele din timpul pe scene (lib/stageTime.ts): previzualizarea „Timp pe scene” (StagePreview,
// TicketIntro) și cardul „Scena ta” din poveste (x.stage). Pur. Textele vin din lib/stageStory.ts (local, fără AI);
// numele scenelor din data/ (prin stageTime). Fără „exact”: sunt estimări din intervale.
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { festivalDay } from "@/lib/festival";
import { fmtStageDuration, stageSourceLabel, stageStoryLine, stageTimeNote, timeAtBucharest } from "@/lib/stageStory";
import type { StageTimeSummary } from "@/lib/stageTime";

export type StageView = {
  /** „Estimare GPS” / „Simulare GPS” / „Scanări simulate” (+ „· exemplu” la simularea locală) */
  sourceLabel: string;
  /** propoziția de sub titlu */
  summary: string;
  /** „1h 10m” (secunde sub un minut) */
  totalLabel: string;
  rows: { name: string; label: string; share: number; top: boolean }[];
  /** intrările și ieșirile (la cerere), în ordine cronologică */
  visits: { day: string; stage: string; from: string; to: string }[];
  note: string | null;
  privacy: string;
};

// o scenă fără timp: „0 min” (nu „0 s”); secunde doar sub un minut de timp real
const dur = (ms: number) => (ms <= 0 ? "0 min" : fmtStageDuration(ms, { seconds: ms < 60_000 }));

function rowsOf(s: StageTimeSummary): StageView["rows"] {
  const top = new Set(s.topStageIds);
  return s.stages.map((x) => ({ name: x.name, label: dur(x.ms), share: Math.max(0, Math.min(1, x.share / 100)), top: top.has(x.stageId) && x.ms > 0 }));
}

function dayOf(iso: string, festivalId: StageTimeSummary["festivalId"]): string {
  if (festivalId === "bp2026") {
    const d = festivalDay(new Date(iso));
    if (d) return `Ziua ${d}`;
  }
  return new Date(iso).toLocaleDateString("ro-RO", { day: "numeric", month: "short", timeZone: "Europe/Bucharest" });
}

export const IMPORT_PRIVACY =
  "Fișierul a fost citit doar pe telefonul ăsta: nu a plecat la server, la AI sau în link. E o estimare, nu o dovadă de prezență.";

export function stageView(s: StageTimeSummary, o: { example?: boolean; privacy?: string } = {}): StageView {
  const src = stageSourceLabel(s.source);
  return {
    sourceLabel: o.example ? `${src} · exemplu` : src,
    summary: stageStoryLine(s),
    totalLabel: dur(s.totalMs),
    rows: rowsOf(s),
    visits: s.visits.map((v) => ({
      day: dayOf(v.in, s.festivalId),
      stage: s.stages.find((x) => x.stageId === v.stageId)?.name ?? v.stageId,
      from: timeAtBucharest(v.in),
      to: timeAtBucharest(v.out),
    })),
    note: stageTimeNote(s),
    privacy: o.privacy ?? IMPORT_PRIVACY,
  };
}

/** Cardul „Scena ta” din poveste. Lipsă (undefined) fără timp atribuit: cardul nu apare. */
export function stageCard(s: StageTimeSummary): StoryExtras["stage"] {
  if (!(s.totalMs > 0)) return undefined;
  const dominant = s.dominantStageId ? s.stages.find((x) => x.stageId === s.dominantStageId) : null;
  const rows = rowsOf(s).filter((r) => r.share > 0 || s.stages.length <= 3);
  return {
    hero: s.tie || !dominant ? "La egalitate" : dominant.name,
    totalLine: `${dur(s.totalMs)} în zona scenelor`,
    rows,
    line: stageStoryLine(s),
    sourceLabel: stageSourceLabel(s.source),
    note: stageTimeNote(s) ?? undefined,
  };
}
