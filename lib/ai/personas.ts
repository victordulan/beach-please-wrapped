import type { PersonaId, WrappedStats } from "@/lib/types";

export const PERSONA_IDS = [
  "front_row_warrior",
  "sunset_chaser",
  "mosh_pit_menace",
  "night_shift",
  "squad_captain",
  "main_character",
  "beach_bum",
  "headliner_hunter",
] as const satisfies readonly PersonaId[];

// Draft din pitch/PITCH.md §6; numele și textele finale le dă colegul de marketing.
// Fără numele festivalului aici (Art. 9.1): acela vine doar din data/.
export const PERSONAS: Record<PersonaId, { name: string; emoji: string; defaultLine: string }> = {
  front_row_warrior: { name: "Front-Row Warrior", emoji: "🛡️", defaultLine: "Ai stat la gard mai mult decât security-ul. Respect." },
  sunset_chaser: { name: "Sunset Chaser", emoji: "🌅", defaultLine: "Ai venit pentru artiști, ai rămas pentru apusuri." },
  mosh_pit_menace: { name: "Mosh Pit Menace", emoji: "🌀", defaultLine: "Unde se deschidea cercul, apăreai tu." },
  night_shift: { name: "Night Shift", emoji: "🌙", defaultLine: "Ultima ta poză e de la ora la care alții se trezesc." },
  squad_captain: { name: "Squad Captain", emoji: "🫂", defaultLine: "N-ai pierdut pe nimeni din gașcă. Aproape." },
  main_character: { name: "Main Character", emoji: "🎬", defaultLine: "Festivalul a fost fundalul. Tu ai fost filmul." },
  beach_bum: { name: "Beach Bum", emoji: "🏖️", defaultLine: "Plaja a fost scena ta preferată." },
  headliner_hunter: { name: "Headliner Hunter", emoji: "🎯", defaultLine: "Ai bifat lineup-ul ca pe o listă de cumpărături." },
};

export type SignalSummary = { selfieShare: number; groupShare: number; facesAvailable: boolean };

const hourOf = (label: string) => Number(label.slice(0, 2));

export function personaFromStats(s: WrappedStats, sig: SignalSummary): PersonaId {
  if (s.topMosh && s.topMosh.score >= 85) return "mosh_pit_menace";
  if (s.latestShot) {
    const h = hourOf(s.latestShot.label);
    if (h >= 3 && h < 8) return "night_shift";
  }
  if (sig.facesAvailable && sig.groupShare >= 0.3) return "squad_captain";
  if (sig.facesAvailable && sig.selfieShare >= 0.3) return "main_character";
  if (s.goldenHourCount >= 5) return "sunset_chaser";
  if (s.sets.length >= 10) return "headliner_hunter";
  return "front_row_warrior";
}
