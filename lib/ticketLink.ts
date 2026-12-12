// Linkul semnat de pe cartonaș / din emailul de după festival (F3): /t/{token} → /bilet?cod=…
// token = base64url(JSON {c: cod, e: expirare în secunde}) + "." + base64url(HMAC-SHA256(secret, payload)).
// Fără nume, email, telefon sau număr real de bilet. Web Crypto: merge pe server (Node/Edge) și în teste.
// Doar pe server (ruta /t și /print-tickets): nu-l importa din componente client.

/** Cheia publică de demo, folosită când TICKET_LINK_SECRET lipsește. Semnează doar codurile demo (date simulate). */
export const DEV_TICKET_SECRET = "aftr-demo-ticket-key-not-secret";
export const MIN_SECRET_LEN = 16;
const MAX_TOKEN_LEN = 512;
const CODE_RE = /^[A-Z0-9-]{2,32}$/;
const B64U_RE = /^[A-Za-z0-9_-]+$/;

export function ticketSecret(env: Record<string, string | undefined>): { secret: string; dev: boolean } {
  const s = env.TICKET_LINK_SECRET?.trim();
  return s && s.length >= MIN_SECRET_LEN ? { secret: s, dev: false } : { secret: DEV_TICKET_SECRET, dev: true };
}

const enc = new TextEncoder();
const toB64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function fromB64u(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const hmacKey = (secret: string, use: "sign" | "verify") =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [use]);

export async function signTicket(code: string, secret: string, expSec: number): Promise<string> {
  if (!CODE_RE.test(code)) throw new Error("cod de bilet invalid");
  if (!Number.isInteger(expSec)) throw new Error("expirare invalidă");
  const payload = toB64u(enc.encode(JSON.stringify({ c: code, e: expSec })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), enc.encode(payload)));
  return `${payload}.${toB64u(sig)}`;
}

export type TicketCheck = { ok: true; code: string; exp: number } | { ok: false; reason: "malformed" | "bad_signature" | "expired" };

/** Nu aruncă niciodată. Ordinea: formă → semnătură (înaintea expirării) → conținut → expirare. */
export async function verifyTicket(token: string, secret: string, nowMs: number = Date.now()): Promise<TicketCheck> {
  try {
    if (typeof token !== "string" || token.length > MAX_TOKEN_LEN) return { ok: false, reason: "malformed" };
    const parts = token.split(".");
    if (parts.length !== 2 || !parts.every((p) => B64U_RE.test(p))) return { ok: false, reason: "malformed" };
    const [payload, sig] = parts;
    let sigBytes: Uint8Array;
    try {
      sigBytes = fromB64u(sig);
    } catch {
      return { ok: false, reason: "malformed" };
    }
    const good = await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), sigBytes as BufferSource, enc.encode(payload));
    if (!good) return { ok: false, reason: "bad_signature" };
    const data: unknown = JSON.parse(new TextDecoder().decode(fromB64u(payload)));
    if (!data || typeof data !== "object") return { ok: false, reason: "malformed" };
    const { c, e } = data as { c?: unknown; e?: unknown };
    if (typeof c !== "string" || !CODE_RE.test(c) || typeof e !== "number" || !Number.isInteger(e)) return { ok: false, reason: "malformed" };
    if (e * 1000 <= nowMs) return { ok: false, reason: "expired" };
    return { ok: true, code: c, exp: e };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}
