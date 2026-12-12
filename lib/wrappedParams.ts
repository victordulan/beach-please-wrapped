// Parametrii din URL-ul /wrapped. ?crew=CODE vine de pe butonul „Fă-ți Wrapped-ul” din /crew/CODE (C1):
// după story, omul se întoarce acolo. Doar coduri valide: niciun redirect spre /crew/<orice>.
import { isCrewCode, normalizeCrewCode } from "@/lib/crew";

export function crewFromSearch(search: string): string | null {
  const raw = new URLSearchParams(search).get("crew");
  if (!raw) return null;
  const code = normalizeCrewCode(raw);
  return isCrewCode(code) ? code : null;
}
