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
