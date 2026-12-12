// Modul test (?qa): fără niciun import, ca pastila „Mod test” (QaBadge, în <Screen> pe fiecare ecran de telefon)
// să nu tragă supabase-js în primul load. lib/events.ts le re-exportă, importurile vechi merg în continuare.

/**
 * Trafic de test (QA, repetiții): nu intră în cifrele de tracțiune. `?qa` o dată → ținut minte pe telefon;
 * `?qa=0` iese din modul ăsta.
 */
export function isQA(): boolean {
  try {
    const q = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("qa");
    if (q === "0") {
      localStorage.removeItem("bpw.qa");
      return false;
    }
    if (q !== null) {
      localStorage.setItem("bpw.qa", "1");
      return true;
    }
    return typeof localStorage !== "undefined" && localStorage.getItem("bpw.qa") === "1";
  } catch {
    return false;
  }
}

/** Fără efecte: e activ modul test? ?qa în URL (altul decât ?qa=0) sau bpw.qa = "1" ținut minte. Pentru pastila „Mod test”. */
export function readQA(search: string, stored: string | null): boolean {
  const q = new URLSearchParams(search).get("qa");
  if (q === "0") return false;
  if (q !== null) return true;
  return stored === "1";
}

/** Link-ul de ieșire din modul test: aceeași pagină, ceilalți parametri rămân, qa=0. */
export function qaExitHref(pathname: string, search: string): string {
  const p = new URLSearchParams(search);
  p.set("qa", "0");
  return `${pathname}?${p.toString()}`;
}
