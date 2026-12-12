// Aura tipului de festivalier (design-v2, spec §2.1 „Auras”): statică, pe persona, din tokenii AFTR și intermediarele
// OKLab (MIX), fără lime (pink↔lime ar ieși kaki). Fiecare aură = un gradient vertical (sus → jos) + un disc „bloom”
// în spatele insignei; sunset_chaser are în plus un apus deep sub marginea de jos. Pur (fără React): o folosesc scena
// persona, rezumatul (același fundal) și chrome-ul (marginile ecranului). Înlocuiește petele aleatoare din #22.
import { alpha, BRAND as B, MIX } from "@/lib/brand";

/** Stop-urile aurei (sus → jos) pentru fiecare tip de festivalier. */
export const AURA_STOPS: Record<string, readonly string[]> = {
  mosh_pit_menace: [B.magenta, MIX.mp, B.pink],
  front_row_warrior: [B.magenta, B.pink, B.mist],
  squad_captain: [B.pink, MIX.mp, B.magenta],
  sunset_chaser: [B.pink, MIX.pm, B.mist],
  beach_bum: [B.mist, MIX.pm, B.pink],
  night_shift: [B.night, MIX.np, B.plum, MIX.pd],
  headliner_hunter: [B.deep, MIX.pd, B.plum],
  main_character: [B.magenta, B.deep, MIX.pd],
};

/** Culoarea discului bloom (lumina din spatele insignei, la dezvăluire). */
export const AURA_BLOOM: Record<string, string> = {
  mosh_pit_menace: B.pink,
  front_row_warrior: B.mist,
  squad_captain: B.magenta,
  sunset_chaser: MIX.pm,
  beach_bum: MIX.pm,
  night_shift: B.plum,
  headliner_hunter: MIX.pd,
  main_character: B.deep,
};

/**
 * Cerneala numelui și a rândului (contrast WCAG măsurat): night pe aurele deschise (≥ 5,8), alb pe cele închise (≥ 8,5).
 * main_character: alb doar sub y 860 (sus e magenta, 3,2), acolo unde stă coloana cu textul.
 */
export const AURA_INK: Record<string, string> = {
  mosh_pit_menace: B.night,
  front_row_warrior: B.night,
  squad_captain: B.night,
  sunset_chaser: B.night,
  beach_bum: B.night,
  night_shift: B.white,
  headliner_hunter: B.white,
  main_character: B.white,
};

/** sunset_chaser: soarele tocmai a apus, un disc radial deep static centrat la 50% 108% (sub cadru), rază 40%. */
export const SUNSET_RADIAL = `radial-gradient(circle at 50% 108%, ${B.deep} 0%, ${alpha(B.deep, 0)} 40%)`;

export type AuraSpec = {
  /** gradientul vertical, sus → jos */
  stops: readonly string[];
  /** discul bloom din spatele insignei */
  bloom: string;
  /** cerneala numelui, a rândului, a etichetei AI și a chip-urilor */
  ink: string;
  /** opacitatea rândului (T-BODY): ink/80, iar pe main_character alb plin (deep: alb/85 ar avea 3,8) */
  lineAlpha: number;
};

const FALLBACK = "mosh_pit_menace";
/** Doar cheile proprii: „constructor” sau „toString” nu sunt tipuri de festivalier. */
const known = (persona: string) => (Object.prototype.hasOwnProperty.call(AURA_STOPS, persona) ? persona : FALLBACK);

/** Aura statică a tipului de festivalier (un id necunoscut primește aura mosh_pit_menace). */
export function aura(persona: string): AuraSpec {
  const id = known(persona);
  return { stops: AURA_STOPS[id], bloom: AURA_BLOOM[id], ink: AURA_INK[id], lineAlpha: id === "main_character" ? 1 : 0.8 };
}

/** Fundalul aurei (CSS static): gradientul vertical, plus apusul radial la sunset_chaser. Niciodată animat (doar opacitatea stratului). */
export function auraCss(persona: string): string {
  const id = known(persona);
  const linear = `linear-gradient(180deg, ${AURA_STOPS[id].join(", ")})`;
  return id === "sunset_chaser" ? `${SUNSET_RADIAL}, ${linear}` : linear;
}

/** Discul bloom (radial moale, fără blur): plin în centru, se stinge spre margine. Se animă doar prin scale și opacitate. */
export function auraBloomCss(persona: string): string {
  const c = AURA_BLOOM[known(persona)];
  return `radial-gradient(closest-side, ${c} 0%, ${alpha(c, 0.78)} 32%, ${alpha(c, 0.36)} 62%, ${alpha(c, 0.1)} 84%, ${alpha(c, 0)} 100%)`;
}

/** Culorile de sus și de jos ale aurei: chrome-ul (RemotionStory) vopsește marginile ecranului cu ele la dezvăluire. */
export function auraEdges(persona: string): { top: string; bottom: string } {
  const s = AURA_STOPS[known(persona)];
  return { top: s[0], bottom: s[s.length - 1] };
}
