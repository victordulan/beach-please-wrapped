// Eticheta datelor fictive, fără niciun import: o pot folosi și /wrapped (demo), și /bilet (F3) fără să tragă unul
// codul celuilalt în bundle (lib/ticketWrapped vine cu data/tickets-demo.json).

/** Eticheta de pe fiecare ecran și din fiecare PNG cu date fictive: datele nu sunt ale nimănui (Art. 9.2, 9.5). */
export const SIMULATED_LABEL = "exemplu · date simulate";

/**
 * Ref-ul de analytics pentru datele simulate. Dashboard-ul scade din cifrele reale exact ref-ul „demo” (n_demo din view-ul
 * event_counts, supabase/hardening.sql), deci tot ce vine din date fictive pleacă cu el: Wrapped-ul demo, biletele
 * simulate (J1…T2) și „Simulare GPS”. Brief-ul AFTR: activitatea biletelor simulate nu apare drept conversii reale.
 */
export const SIMULATED_REF = "demo";

/** Sursele poveștii care sunt mereu simulate: biletele de exemplu și simularea GPS. GPS-ul real și pozele nu sunt. */
const SIMULATED_SOURCES: ReadonlySet<string> = new Set(["ticket", "replay"]);

/**
 * Ref-ul pentru track() de pe o poveste: „demo” pentru Wrapped-ul demo și sursele simulate; altfel undefined, adică id-ul
 * dispozitivului (o distribuire reală).
 */
export function storyTrackRef(x: { demo?: boolean; source?: string } | null | undefined): string | undefined {
  if (!x) return undefined;
  return x.demo || (x.source !== undefined && SIMULATED_SOURCES.has(x.source)) ? SIMULATED_REF : undefined;
}
