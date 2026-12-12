// /crew și /crew/CODE: logica de intrare, pură, ca să se poată testa fără browser.
import { isCrewCode, normalizeCrewCode } from "@/lib/crew";

/** CR8: fără net, router.push duce la pagina de eroare a browserului (dinozaurul) și se pierde aplicația. */
export const OFFLINE_CODE_MSG = "Nu ai net acum. Încearcă din nou când ai semnal.";

/** Ce face „Intră” cu codul tastat: întâi formatul (mai util), apoi netul. */
export function openCrewCode(raw: string, online: boolean): { go: string } | { error: "format" | "offline" } {
  const c = normalizeCrewCode(raw);
  if (!isCrewCode(c)) return { error: "format" };
  if (!online) return { error: "offline" };
  return { go: `/crew/${c}` };
}

/**
 * CR9: la /crew/%E0 (un „%” tăiat într-un chat) Next nu poate decoda param-ul și promisiunea `params` se respinge,
 * iar pagina rămânea pe „Se încarcă crew-ul…”. Respinsă → "", pe care CrewView îl arată ca un cod invalid.
 */
export function crewCodeFromParams(params: Promise<{ code: string }>): Promise<string> {
  return params.then(
    ({ code }) => (typeof code === "string" ? code : ""),
    () => "",
  );
}

/**
 * CR9, partea a doua: Next 16.5 decodează param-ul încă din router (route-matcher → DecodeError), înainte să ruleze
 * pagina, deci catch-ul de mai sus nu prinde, iar pe Vercel rămâne doar shell-ul static, fără hidratare.
 * Ținta pazei: un segment care nu e niciodată un cod (se normalizează la ""), deci CrewView arată „Crew-ul ăsta nu
 * există”, exact ca la params respins. E bine formată, deci paza nu se repetă pe ea.
 */
export const MALFORMED_CREW_TARGET = "/crew/-";

/** true când un „%” din cale nu se poate decoda (decodeURIComponent aruncă): /crew/%E0, /crew/%, UTF-8 tăiat. */
export function isMalformedPath(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

/**
 * Scriptul inline din app/crew/[code]/layout.tsx: aceeași regulă ca isMalformedPath, rulată de browser cât parsează
 * HTML-ul, deci merge și când React nu hidratează. `<` e scăpat, ca ținta să nu poată închide tag-ul <script>.
 */
export function malformedPathGuard(target: string): string {
  const t = JSON.stringify(target).replace(/</g, "\\u003c");
  return `try{decodeURIComponent(location.pathname)}catch(e){location.replace(${t})}`;
}
