// Rate limit în memorie, fereastră glisantă (jurnal de momente per cheie). Pur: ceasul se injectează.
//
// BEST-EFFORT: pe Vercel fiecare instanță serverless are memoria ei, iar instanțele apar și dispar după trafic.
// Două cereri pot nimeri pe instanțe diferite și nu se văd una pe alta, iar un cold start pornește de la zero.
// Oprește un telefon sau un script care bate în același endpoint, nu un atac distribuit. Pentru o limită
// globală reală ar trebui un store comun (Redis / Supabase); pentru demo ajunge.

export type RateLimitResult = { ok: true; remaining: number } | { ok: false; retryAfterMs: number };

export type RateLimiter = {
  /** Înregistrează o cerere pentru `key`, dacă mai e loc. Cererile refuzate nu se numără. */
  hit(key: string): RateLimitResult;
  /** Ca hit(), dar nu numără nimic: „ar trece acum?”. remaining = câte mai intră, cu tot cu cererea asta. */
  check(key: string): RateLimitResult;
  /** Câte chei ține minte acum (pentru teste). */
  size(): number;
};

export function createRateLimiter(opts: {
  limit: number;
  windowMs: number;
  now?: () => number;
  /** Memorie mărginită: peste atâtea chei, o uităm pe cea folosită cel mai demult. */
  maxKeys?: number;
}): RateLimiter {
  const { limit, windowMs, now = () => Date.now(), maxKeys = 10_000 } = opts; // citit la fiecare apel (ceas fals în teste)
  const log = new Map<string, number[]>(); // ordinea de inserare = ordinea folosirii (LRU)

  /** Momentele încă în fereastră (fără să modifice jurnalul). */
  function live(key: string, t: number): number[] {
    const prev = log.get(key) ?? [];
    const cutoff = t - windowMs;
    let i = 0;
    while (i < prev.length && prev[i] <= cutoff) i++;
    return i ? prev.slice(i) : prev;
  }

  return {
    hit(key) {
      const t = now();
      const times = live(key, t);

      log.delete(key); // re-inserată mai jos → devine cea mai recentă
      log.set(key, times);
      while (log.size > maxKeys) log.delete(log.keys().next().value as string);

      if (times.length >= limit) return { ok: false, retryAfterMs: times[0] + windowMs - t };
      times.push(t);
      return { ok: true, remaining: limit - times.length };
    },
    check(key) {
      const t = now();
      const times = live(key, t);
      return times.length >= limit ? { ok: false, retryAfterMs: times[0] + windowMs - t } : { ok: true, remaining: limit - times.length };
    },
    size: () => log.size,
  };
}

/**
 * Toate limitele sau niciuna: întâi verifică fiecare (check), apoi numără cererea în toate (hit), doar dacă trec toate.
 * Așa, o cerere refuzată de bugetul global nu consumă limita telefonului, iar una refuzată pe oră nu consumă bugetul
 * pe minut. Fără await între check și hit, deci nicio altă cerere nu se strecoară între ele (un singur fir).
 * Refuz → cel mai lung retryAfter dintre limitele care refuză. Fiecare (limită, cheie) o singură dată în listă.
 */
export function hitAll(checks: readonly (readonly [RateLimiter, string])[]): RateLimitResult {
  let refused = false;
  let wait = 0;
  for (const [rl, key] of checks) {
    const r = rl.check(key);
    if (!r.ok) {
      refused = true;
      wait = Math.max(wait, r.retryAfterMs);
    }
  }
  if (refused) return { ok: false, retryAfterMs: wait };

  let remaining = Infinity;
  for (const [rl, key] of checks) {
    const r = rl.hit(key);
    if (r.ok) remaining = Math.min(remaining, r.remaining);
  }
  return { ok: true, remaining };
}
