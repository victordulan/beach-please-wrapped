// Textele locale pentru „Scena ta”: o propoziție din vizite, un profil și nota zonă vs. seturi. Fără AI, fără rețea,
// fără nume de artiști; numele scenelor vin din data/ prin StageTimeSummary. Orele se afișează la București.
//
// API:
//   type StageProfileId = "proba" | "fidel" | "maratonist" | "bumerang" | "explorator" | "doua-scene"
//   type StageProfile = { id: StageProfileId; label: string; line: string }
//   function stageStoryLine(s: StageTimeSummary): string
//   function stageProfile(s: StageTimeSummary): StageProfile
//   function stageTimeNote(s: StageTimeSummary): string | null   // diferența zonă/seturi și porțiunea incertă
//   function stageSourceLabel(source: StageTimeSource): "Estimare GPS" | "Simulare GPS" | "Scanări simulate"
//   function fmtStageDuration(ms: number, opts?: { seconds?: boolean }): string   // „42 s”, „4 min 12 s”, „8h 57m”
//   function timeAtBucharest(at: string | number): string   // „HH:MM”, cu ora de vară/iarnă
import { capRo, deRo, durLong, durShort } from "@/lib/ro";
import type { StageShare, StageTimeSource, StageTimeSummary } from "@/lib/stageTime";

export type StageProfileId = "proba" | "fidel" | "maratonist" | "bumerang" | "explorator" | "doua-scene";
export type StageProfile = { id: StageProfileId; label: string; line: string };

const MIN = 60_000;
const MARATHON_MIN = 240;
const LOYAL_SHARE = 80;
const CLOSE_GAP_MIN = 60;

const HM = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Ora la București, „HH:MM”. Gol pentru un moment invalid. */
export function timeAtBucharest(at: string | number): string {
  const d = new Date(typeof at === "number" ? at : Date.parse(at));
  return Number.isFinite(d.getTime()) ? HM.format(d) : "";
}

/** Sub un minut: secunde. Cu `seconds`, sub o oră: „4 min 12 s”. Altfel ca durShort: „55 min”, „8h 57m”. */
export function fmtStageDuration(ms: number, opts: { seconds?: boolean } = {}): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec} s`;
  if (opts.seconds && sec < 3600) return sec % 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec / 60} min`;
  return durShort(Math.round(ms / MIN));
}

const SOURCE_LABEL: Record<StageTimeSource, "Estimare GPS" | "Simulare GPS" | "Scanări simulate"> = {
  gps: "Estimare GPS",
  replay: "Simulare GPS",
  tickets: "Scanări simulate",
};
export const stageSourceLabel = (source: StageTimeSource) => SOURCE_LABEL[source];

const COUNT_WORD: Record<number, string> = { 1: "o", 2: "două", 3: "trei", 4: "patru", 5: "cinci" };
const countWord = (n: number) => COUNT_WORD[n] ?? String(n);
const active = (s: StageTimeSummary): StageShare[] => s.stages.filter((x) => x.ms > 0);
const nameOf = (s: StageTimeSummary, stageId: string) => s.stages.find((x) => x.stageId === stageId)?.name ?? stageId;
const listRo = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} și ${xs[xs.length - 1]}`);
const zoneOf = (s: StageTimeSummary) => {
  if (s.festivalId === "test") return "zona de test";
  const a = active(s);
  return a.length === 1 ? `zona ${a[0].name}` : "zonele scenelor";
};

/** O propoziție din vizite: revenire, mai multe seri pe aceeași scenă, egalitate, diferența dintre scene sau durata. */
export function stageStoryLine(s: StageTimeSummary): string {
  if (s.totalMs < MIN) {
    const n = Math.round(s.totalMs / 1000);
    return `Doar ${deRo(n, "secundă", "secunde")} în ${zoneOf(s)}. Prea puțin pentru o concluzie.`;
  }
  if (s.festivalId === "test") return `Ai stat ${fmtStageDuration(s.totalMs, { seconds: true })} în zona de test.`;

  if (s.returns.length > 0) {
    const r = s.returns[0];
    const back = r.stageId === s.lastExit.stageId ? `Te-ai întors la ${timeAtBucharest(r.at)}.` : `Te-ai întors la ${nameOf(s, r.stageId)} la ${timeAtBucharest(r.at)}.`;
    return `${back} Ultima ieșire de la ${nameOf(s, s.lastExit.stageId)} a fost la ${timeAtBucharest(s.lastExit.at)}.`;
  }
  const a = active(s);
  if (a.length === 1 && s.days >= 2) {
    return `${capRo(countWord(s.days))} seri, o singură scenă: ${a[0].name}, ${durShort(s.totalMinutes)} în total.`;
  }
  if (s.tie) {
    const top = s.stages.filter((x) => s.topStageIds.includes(x.stageId));
    return `${listRo(top.map((x) => x.name))} la egalitate, cu câte ${durShort(top[0].minutes)}.`;
  }
  if (a.length >= 2) {
    const [x, y] = a;
    const gap = x.minutes - y.minutes;
    if (gap <= CLOSE_GAP_MIN) return `Între ${x.name} și ${y.name} au fost doar ${durLong(gap)}: ${durShort(x.minutes)} față de ${durShort(y.minutes)}.`;
    return `${x.name} a luat ${x.share}% din timpul tău: ${durShort(x.minutes)} din ${durShort(s.totalMinutes)}.`;
  }
  return `Ai stat ${durLong(s.totalMinutes)} în zona ${a[0].name}.`;
}

/** Profilul local, din distribuție, reveniri și cea mai lungă vizită. */
export function stageProfile(s: StageTimeSummary): StageProfile {
  if (s.totalMs < MIN) return { id: "proba", label: "Abia ai ajuns", line: "Câteva secunde în zonă. Încă nu se poate spune ce fel de festivalier ești." };
  if (s.festivalId === "test") return { id: "proba", label: "Probă de teren", line: `${fmtStageDuration(s.totalMs, { seconds: true })} măsurate în zona de test.` };
  const a = active(s);
  const top = a[0];
  const longestMin = Math.round(s.longestVisit.ms / MIN);
  if (!s.tie && top.share >= LOYAL_SHARE) return { id: "fidel", label: "Fidel scenei", line: `${top.share}% din timp la ${top.name}.` };
  if (longestMin >= MARATHON_MIN) {
    return { id: "maratonist", label: "Maratonist", line: `Cea mai lungă vizită a ținut ${durLong(longestMin)}, la ${nameOf(s, s.longestVisit.stageId)}.` };
  }
  if (s.returnCount > 0) {
    return { id: "bumerang", label: "Bumerang", line: s.returnCount === 1 ? "Ai plecat și te-ai întors o dată." : `Ai plecat și te-ai întors de ${s.returnCount} ori.` };
  }
  if (a.length >= 3 || top.share < 50) return { id: "explorator", label: "Explorator", line: `Ai împărțit timpul între ${countWord(a.length)} scene.` };
  const second = a[1];
  return { id: "doua-scene", label: "Între două scene", line: `${top.share}% la ${top.name}, ${second ? `${second.share}% la ${second.name}` : "restul pe drum"}.` };
}

/** Diferența dintre timpul în zone și minutele din timpul seturilor, plus porțiunea incertă. null dacă n-ai ce explica. */
export function stageTimeNote(s: StageTimeSummary): string | null {
  const parts: string[] = [];
  if (s.festivalId === "bp2026") {
    if (s.setMinutes === 0) parts.push(`Niciun set nu a atins pragul, dar cele ${durShort(s.totalMinutes)} din ${zoneOf(s)} rămân.`);
    else if (s.setMinutes === s.totalMinutes) parts.push(`Tot timpul din ${zoneOf(s)} (${durShort(s.totalMinutes)}) a căzut în timpul seturilor din program.`);
    else {
      parts.push(`${durShort(s.totalMinutes)} în zonele scenelor, din care ${durShort(s.setMinutes)} în timpul seturilor din program.`);
    }
  }
  if (s.ambiguousMs > 0) parts.push(`${fmtStageDuration(s.ambiguousMs)} la limita a două scene nu intră în total.`);
  return parts.length ? parts.join(" ") : null;
}
