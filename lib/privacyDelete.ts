// F11: „Șterge datele mele” legat de crew-ul real. Se încarcă abia la confirmare (aduce supabase-js),
// ca foaia «Ce a plecat de pe telefon» să rămână ușoară.
import { myCrews, normalizeCrewCode } from "@/lib/crew";
import { leaveCrew, PENDING_CREW_KEY } from "@/lib/crewApi";
import { clearLedger, record } from "@/lib/ledger";
import { deleteMyData, type DeleteReport } from "@/lib/privacy";

function safe(get: () => Storage | undefined): Storage | null {
  try {
    return get() ?? null;
  } catch {
    return null;
  }
}
const local = () => safe(() => (typeof localStorage === "undefined" ? undefined : localStorage));
const session = () => safe(() => (typeof sessionStorage === "undefined" ? undefined : sessionStorage));

/** Crew-urile din care ieși: lista locală plus cel în așteptare. Nu aruncă. */
export function crewsToLeave(): string[] {
  try {
    const pending = normalizeCrewCode(local()?.getItem(PENDING_CREW_KEY) ?? "");
    return [...new Set([...myCrews().map((c) => c.code), ...(pending ? [pending] : [])])];
  } catch {
    return [];
  }
}

/**
 * Iese din crew-uri (cât timp cheia crew-ului e încă pe telefon), apoi șterge bpw.* (fără QA și textele demo)
 * și lista «Ce a plecat». deviceId și cheia crew-ului se schimbă la următoarea folosire (după reîncărcare).
 * Nu aruncă.
 */
export async function deleteMyDataNow(timeoutMs = 8000): Promise<DeleteReport> {
  let report: DeleteReport = { crewsLeft: 0, crewsFailed: 0, keysCleared: 0 };
  try {
    report = await deleteMyData({ codes: crewsToLeave(), leave: leaveCrew, local: local(), session: session(), timeoutMs });
  } catch {
    /* deleteMyData nu aruncă; plasă în plus */
  }
  clearLedger();
  record({
    dest: "local",
    kind: "delete",
    label: "Ai șters datele de pe telefonul ăsta",
    payload: { crewuriParasite: report.crewsLeft, crewuriFaraRaspuns: report.crewsFailed, dateSterse: report.keysCleared },
  });
  return report;
}
