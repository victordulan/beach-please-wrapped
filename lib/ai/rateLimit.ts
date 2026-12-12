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

  return {
    hit(key) {
      const t = now();
      const cutoff = t - windowMs;
      const prev = log.get(key) ?? [];
      let i = 0;
      while (i < prev.length && prev[i] <= cutoff) i++;
      const times = i ? prev.slice(i) : prev;

      log.delete(key); // re-inserată mai jos → devine cea mai recentă
      log.set(key, times);
      while (log.size > maxKeys) log.delete(log.keys().next().value as string);

      if (times.length >= limit) return { ok: false, retryAfterMs: times[0] + windowMs - t };
      times.push(t);
      return { ok: true, remaining: limit - times.length };
    },
    size: () => log.size,
  };
}
