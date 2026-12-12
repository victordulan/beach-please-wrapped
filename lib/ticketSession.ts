// Mici ajutoare de sesiune pentru /bilet (F3), separate ca să fie testate fără DOM.

type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };

/** true doar la prima deschidere a cartonașului în sesiunea asta (wrapped_generated se numără o dată per card). */
export function firstOpenOfTicket(code: string, store: Store | null): boolean {
  const key = `bpw.ticketSeen.${code}`;
  try {
    if (!store) return true;
    if (store.getItem(key)) return false;
    store.setItem(key, "1");
    return true;
  } catch {
    return true;
  }
}

/** Adresa curentă cu ?cod=… (ca reîncărcarea să redeschidă același bilet), fără ?eroare. Doar calea + query. */
export function ticketHref(href: string, code: string): string {
  const u = new URL(href);
  u.searchParams.delete("eroare");
  u.searchParams.set("cod", code);
  return `${u.pathname}?${u.searchParams.toString()}`;
}
