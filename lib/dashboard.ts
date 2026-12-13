// Calculele dashboard-ului (issue #10), pure, ca să le putem testa și explica la întrebările juriului.

/**
 * Câți prieteni aduce fiecare share: click-uri pe invitații / story-uri distribuite. null când nu avem share-uri.
 * NU se afișează pe dashboard (13 dec): QR-ul din imaginea distribuită și invitațiile au trasee diferite, iar
 * invite_click nu prinde scanările QR-ului, deci raportul ar subestima/amesteca două canale.
 */
export function kFactor(inviteClicks: number, storiesShared: number): number | null {
  return storiesShared > 0 ? inviteClicks / storiesShared : null;
}

/** Reach estimat ca interval: afișări = share-uri × vizualizări pe story; valoare = afișări / 1000 × CPM (jos–sus). */
export function reachValue(shares: number, viewsPerStory: number, cpmLow: number, cpmHigh: number) {
  const impressions = shares * viewsPerStory;
  return { impressions, usdLow: (impressions / 1000) * cpmLow, usdHigh: (impressions / 1000) * cpmHigh };
}

/** Cifre rotunjite, lizibile pe proiector: 2,6 mil. / 14 mii / 950. */
export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")} mil.`;
  if (n >= 10_000) return `${Math.round(n / 1000)} mii`;
  return Math.round(n).toLocaleString("ro-RO");
}
