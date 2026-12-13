// Nota de estimare a minutelor, într-un singur loc pentru ecran (components/story/remotion/scenes/shared.tsx) și PNG
// (lib/share.ts). Fără importuri: o pot trage și scenele Remotion, și lib/share fără bundle în plus.

/** Pozele de la festival: concertul e o estimare din ora pozelor (la multe ore cântau mai multe scene). */
export const ESTIMATE_NOTE = "Estimat după ora pozelor.";

/** Fluxurile fără poze (bilet, GPS, simulare GPS): sursa minutelor; scurt, ca să încapă în pastilă și în PNG. */
export const SOURCE_NOTE = {
  ticket: "Minute estimate din scanări simulate.",
  gps: "Minute estimate din GPS.",
  replay: "Minute estimate din simularea GPS.",
} as const;

export type NoteSource = "photos" | keyof typeof SOURCE_NOTE;

/** Nota sursei pentru fluxurile fără poze; undefined pentru poze sau sursă lipsă. */
export const sourceNote = (source?: NoteSource): string | undefined =>
  source && source !== "photos" ? SOURCE_NOTE[source] : undefined;
