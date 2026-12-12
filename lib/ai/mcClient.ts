// F12: clientul pentru /api/mc. Nu aruncă niciodată: la orice problemă, ecranul rămâne pe replicile locale.
// Corpul trimis vine din buildRequest (lib/stageMC.ts): doar cifre, tipuri, venue și runda (Art. 9.5).
import { MCResponse, type MCRequest } from "@/lib/ai/mcSchema";
import { validateTemplate } from "@/lib/stageMC";

export type MCFetchResult = { ok: true; lines: MCResponse["lines"]; dropped: number } | { ok: false; retryAfterMs?: number };

export async function fetchMCLines(req: MCRequest): Promise<MCFetchResult> {
  try {
    const r = await fetch("/api/mc", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ venue: req.venue, snapshot: req.snapshot, kinds: req.kinds, round: req.round }),
      signal: AbortSignal.timeout(15_000),
    });
    if (r.status === 429) {
      const s = Number(r.headers.get("retry-after"));
      return Number.isFinite(s) && s > 0 ? { ok: false, retryAfterMs: s * 1000 } : { ok: false };
    }
    if (!r.ok) return { ok: false };
    const parsed = MCResponse.safeParse(await r.json().catch(() => null));
    if (!parsed.success) return { ok: false };
    // a doua verificare, pe telefon/laptop: fără lista de nume (o are doar serverul)
    const lines = parsed.data.lines.filter((l) => validateTemplate(l.tpl, l.kind).ok);
    return { ok: true, lines, dropped: (parsed.data.dropped ?? 0) + parsed.data.lines.length - lines.length };
  } catch {
    return { ok: false };
  }
}
