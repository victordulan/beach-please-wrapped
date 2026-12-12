// Emailul „Wrapped-ul tău e gata” (issue #19): textele, pure, fără nume de festival scrise în cod.

export type EmailFigure = { value: string; label: string };

export const emailSubject = (f: { name: string; edition: string }) => `Wrapped-ul tău de la ${f.name} ${f.edition} e gata 🎉`;

export function emailFigures(s: { sets: unknown[]; inWindowCount: number; latestShot: { label: string } | null }): EmailFigure[] {
  const n = (x: number) => x.toLocaleString("ro-RO");
  return [
    { value: n(s.sets.length), label: s.sets.length === 1 ? "concert" : "concerte" },
    { value: n(s.inWindowCount), label: s.inWindowCount === 1 ? "poză" : "poze" },
    ...(s.latestShot ? [{ value: s.latestShot.label, label: "ultima poză" }] : []),
  ];
}
