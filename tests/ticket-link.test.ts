import { describe, expect, it } from "vitest";
import { DEV_TICKET_SECRET, signTicket, ticketSecret, verifyTicket } from "@/lib/ticketLink";

const SECRET = "test-secret-0123456789abcdef";
const EXP = Date.parse("2026-12-31T21:59:00Z") / 1000;
const NOW = Date.parse("2026-12-13T09:00:00Z");

const b64u = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

/** Semnătura HMAC a unui payload arbitrar (ca să testăm payload-uri semnate corect, dar stricate). */
async function signRaw(payloadB64: string, secret = SECRET): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64)));
  return `${payloadB64}.${b64u(String.fromCharCode(...sig))}`;
}

describe("signTicket / verifyTicket", () => {
  it("dus-întors", async () => {
    const tok = await signTicket("BP26-J1", SECRET, EXP);
    expect(await verifyTicket(tok, SECRET, NOW)).toEqual({ ok: true, code: "BP26-J1", exp: EXP });
  });

  it("forma tokenului: base64url, scurt, doar cod și expirare", async () => {
    const tok = await signTicket("BP26-J1", SECRET, EXP);
    expect(tok).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(tok.length).toBeLessThan(200);
    expect(Object.keys(JSON.parse(unb64u(tok.split(".")[0])))).toEqual(["c", "e"]);
  });

  it("determinist (cartonașele printate rămân valabile)", async () => {
    expect(await signTicket("BP26-J1", SECRET, EXP)).toBe(await signTicket("BP26-J1", SECRET, EXP));
  });

  it("payload modificat cu semnătura veche → bad_signature", async () => {
    const tok = await signTicket("BP26-J1", SECRET, EXP);
    const forged = `${b64u(JSON.stringify({ c: "BP26-J2", e: EXP }))}.${tok.split(".")[1]}`;
    expect(await verifyTicket(forged, SECRET, NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("semnătura schimbată sau secret greșit → bad_signature", async () => {
    const tok = await signTicket("BP26-J1", SECRET, EXP);
    // primul caracter al semnăturii (ultimul poartă și 2 biți de umplutură, care nu schimbă octeții)
    const [p, sig] = tok.split(".");
    const flipped = `${p}.${sig[0] === "A" ? "B" : "A"}${sig.slice(1)}`;
    expect(await verifyTicket(flipped, SECRET, NOW)).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verifyTicket(tok, "alt-secret-0123456789", NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("expirat → expired; expirat și modificat → bad_signature (semnătura întâi)", async () => {
    const tok = await signTicket("BP26-J1", SECRET, EXP);
    expect(await verifyTicket(tok, SECRET, (EXP + 1) * 1000)).toEqual({ ok: false, reason: "expired" });
    const forged = `${b64u(JSON.stringify({ c: "BP26-J2", e: EXP }))}.${tok.split(".")[1]}`;
    expect(await verifyTicket(forged, SECRET, (EXP + 1) * 1000)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("tokenuri stricate → malformed, fără excepții", async () => {
    for (const t of ["", "abc", "a.b.c", "!!!.???", "x".repeat(600) + ".y"]) {
      await expect(verifyTicket(t, SECRET, NOW)).resolves.toEqual({ ok: false, reason: "malformed" });
    }
    const notJson = await signRaw(b64u("nu e json"));
    await expect(verifyTicket(notJson, SECRET, NOW)).resolves.toEqual({ ok: false, reason: "malformed" });
    const noExp = await signRaw(b64u(JSON.stringify({ c: "BP26-J1" })));
    await expect(verifyTicket(noExp, SECRET, NOW)).resolves.toEqual({ ok: false, reason: "malformed" });
    const badCode = await signRaw(b64u(JSON.stringify({ c: "<script>", e: EXP })));
    await expect(verifyTicket(badCode, SECRET, NOW)).resolves.toEqual({ ok: false, reason: "malformed" });
    // @ts-expect-error: intrare greșită de la runtime
    await expect(verifyTicket(undefined, SECRET, NOW)).resolves.toEqual({ ok: false, reason: "malformed" });
  });

  it("cod invalid la semnare → aruncă", async () => {
    await expect(signTicket("bp26 j1<x>", SECRET, EXP)).rejects.toThrow();
  });
});

describe("ticketSecret", () => {
  it("cheia din mediu doar dacă are ≥ 16 caractere; altfel cheia publică de demo", () => {
    expect(ticketSecret({ TICKET_LINK_SECRET: SECRET })).toEqual({ secret: SECRET, dev: false });
    expect(ticketSecret({})).toEqual({ secret: DEV_TICKET_SECRET, dev: true });
    expect(ticketSecret({ TICKET_LINK_SECRET: "short" }).dev).toBe(true);
  });
});
