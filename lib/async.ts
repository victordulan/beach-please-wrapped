// Așteptări cu plafon (fz1): un await care poate să nu se mai termine (un chunk pe Wi-Fi-ul blocat din sală, un font,
// un canvas.toBlob fără callback) nu mai ține pe loc butoanele de share.

/**
 * `p` sau `fallback` dacă trec `ms`. Timer-ul se oprește imediat ce `p` se termină. O respingere venită la timp trece
 * mai departe; una venită după termen e înghițită (fără unhandled rejection). O valoare venită după termen ajunge la
 * `onLate` (ex. un ImageBitmap de închis), nu la apelant.
 */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T, onLate?: (late: T) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      resolve(fallback);
    }, ms);
    p.then(
      (v) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(v);
          return;
        }
        try {
          onLate?.(v);
        } catch {
          // curățenia unei valori întârziate nu are cui să raporteze
        }
      },
      (e: unknown) => {
        if (settled) return; // după termen nu mai ascultă nimeni
        settled = true;
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/**
 * `load` o singură dată: apelurile (și cele din timpul încărcării) primesc același Promise. După un eșec (ex. chunk
 * picat pe rețea), următorul apel reîncearcă.
 */
export function memoRetry<T>(load: () => Promise<T>): () => Promise<T> {
  let cur: Promise<T> | null = null;
  return () => {
    if (cur) return cur;
    let p: Promise<T>;
    try {
      p = load();
    } catch (e) {
      return Promise.reject(e);
    }
    cur = p;
    p.catch(() => {
      if (cur === p) cur = null;
    });
    return p;
  };
}
