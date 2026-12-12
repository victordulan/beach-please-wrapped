// THE DROP (F1): sponsorul drop-ului. Doar un placeholder neutru, fără niciun brand real.
// Pe fir (topicul public `drop`) pleacă doar id-ul sponsorului, niciodată text liber: numele vine din build-ul fiecărui telefon.
// Un nume real apare doar după acordul organizatorilor, prin NEXT_PUBLIC_DROP_SPONSOR (fără schimbare de cod).

export type Sponsor = { id: string; name: string };

export const DEFAULT_SPONSOR_ID = "demo";

const fromEnv = (process.env.NEXT_PUBLIC_DROP_SPONSOR ?? "").replace(/\s+/g, " ").trim().slice(0, 32);

export const SPONSORS: readonly Sponsor[] = [{ id: DEFAULT_SPONSOR_ID, name: fromEnv || "Sponsor demo" }];

/** Id necunoscut sau lipsă → sponsorul implicit. */
export function sponsorFor(id?: string | null): Sponsor {
  return SPONSORS.find((s) => s.id === id) ?? SPONSORS[0];
}

export function sponsorLine(s: Sponsor): string {
  return `Drop-ul nopții, adus de ${s.name}`;
}
