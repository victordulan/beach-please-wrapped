// Textul AI al Wrapped-ului demo (date fictive, anonime). Pe un telefon „rece” răspunsul vine în 4–5 s
// (AI1 / e2e W3), deci îl așteptăm până la 9 s în spatele ecranului „Îți scriem Wrapped-ul…”. Dacă AI-ul
// cade, fallback-ul local câștigă imediat. Răspunsul se ține 36 h: repetiția de sâmbătă seara acoperă pitch-ul.

export const DEMO_AI_WAIT_MS = 9000;
export const DEMO_AI_TTL_MS = 36 * 3600_000;

type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };

const defaultStore = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export async function demoAI<T>(
  key: string,
  fetcher: () => Promise<T | null>,
  o: { storage?: Store | null; now?: () => number; waitMs?: number; ttlMs?: number } = {},
): Promise<T | null> {
  const storage = o.storage === undefined ? defaultStore() : o.storage;
  const now = o.now ?? Date.now;
  const ttl = o.ttlMs ?? DEMO_AI_TTL_MS;
  try {
    const c = JSON.parse(storage?.getItem(key) ?? "null") as { at: number; v: T | null } | null;
    if (c && c.v && now() - c.at < ttl) return c.v;
  } catch {}

  let req: Promise<T | null>;
  try {
    req = fetcher().catch(() => null);
  } catch {
    return null;
  }
  // se salvează și dacă vine după buget: următorul demo pornește direct cu textul AI
  void req.then((v) => {
    if (!v) return;
    try {
      storage?.setItem(key, JSON.stringify({ at: now(), v }));
    } catch {}
  });
  let t: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((r) => (t = setTimeout(() => r(null), o.waitMs ?? DEMO_AI_WAIT_MS)));
  try {
    return await Promise.race([req, timeout]);
  } finally {
    clearTimeout(t);
  }
}
