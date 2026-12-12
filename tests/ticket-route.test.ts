import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/t/[token]/route";
import { DEV_TICKET_SECRET, signTicket } from "@/lib/ticketLink";
import { TICKET_CODES, TICKET_LINK_EXP_SEC } from "@/lib/ticketWrapped";

const SECRET = "test-secret-0123456789abcdef";
const call = (t: string) => GET(new Request(`https://wrapped.test/t/${t}`), { params: Promise.resolve({ token: t }) });
const exp = () => Math.floor(Date.now() / 1000) + 3600;

afterEach(() => vi.unstubAllEnvs());

describe("GET /t/[token]", () => {
  it("token valid → 307 spre /bilet?cod=…, fără cache", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", SECRET);
    const r = await call(await signTicket("BP26-J1", SECRET, exp()));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("https://wrapped.test/bilet?cod=BP26-J1");
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(r.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("expirat → ?eroare=expired", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", SECRET);
    const r = await call(await signTicket("BP26-J1", SECRET, 1000));
    expect(r.headers.get("location")).toBe("https://wrapped.test/bilet?eroare=expired");
  });

  it("modificat → ?eroare=invalid", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", SECRET);
    const tok = await signTicket("BP26-J1", SECRET, exp());
    const [p, s] = tok.split(".");
    const r = await call(`${p}.${s[0] === "A" ? "B" : "A"}${s.slice(1)}`);
    expect(r.headers.get("location")).toBe("https://wrapped.test/bilet?eroare=invalid");
  });

  it("semnat corect, dar biletul nu e în demo → ?eroare=unknown", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", SECRET);
    const r = await call(await signTicket("BP26-ZZ9", SECRET, exp()));
    expect(r.headers.get("location")).toBe("https://wrapped.test/bilet?eroare=unknown");
  });

  it("fără variabilă de mediu: cheia de demo merge, alta nu", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", "");
    const ok = await call(await signTicket("BP26-J2", DEV_TICKET_SECRET, exp()));
    expect(ok.headers.get("location")).toBe("https://wrapped.test/bilet?cod=BP26-J2");
    const bad = await call(await signTicket("BP26-J1", SECRET, exp()));
    expect(bad.headers.get("location")).toBe("https://wrapped.test/bilet?eroare=invalid");
  });

  it("cu cheia reală setată, un token făcut cu cheia publică de demo nu mai trece", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", SECRET);
    const r = await call(await signTicket("BP26-J1", DEV_TICKET_SECRET, exp()));
    expect(r.headers.get("location")).toBe("https://wrapped.test/bilet?eroare=invalid");
  });

  it("fiecare cartonaș printat (cheia de demo, expirarea din date) deschide biletul lui", async () => {
    vi.stubEnv("TICKET_LINK_SECRET", "");
    for (const code of TICKET_CODES) {
      const r = await call(await signTicket(code, DEV_TICKET_SECRET, TICKET_LINK_EXP_SEC));
      expect(r.headers.get("location")).toBe(`https://wrapped.test/bilet?cod=${code}`);
    }
  });

  it("gunoi → 307 spre invalid, niciodată 5xx", async () => {
    for (const t of ["x", "a".repeat(600), "%E0%A4%A", "..", "a.b"]) {
      const r = await call(t);
      expect(r.status).toBe(307);
      expect(r.headers.get("location")).toBe("https://wrapped.test/bilet?eroare=invalid");
    }
  });
});
