import { describe, expect, it } from "vitest";
import { firstOpenOfTicket, ticketHref } from "@/lib/ticketSession";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("firstOpenOfTicket", () => {
  it("o dată per cartonaș și sesiune", () => {
    const s = mem();
    expect(firstOpenOfTicket("BP26-J1", s)).toBe(true);
    expect(firstOpenOfTicket("BP26-J1", s)).toBe(false);
    expect(firstOpenOfTicket("BP26-J2", s)).toBe(true);
  });
  it("fără storage sau cu storage care aruncă: numără, nu aruncă", () => {
    expect(firstOpenOfTicket("BP26-J1", null)).toBe(true);
    const bad = { getItem: () => { throw new Error("blocat"); }, setItem: () => { throw new Error("blocat"); } };
    expect(() => firstOpenOfTicket("BP26-J1", bad)).not.toThrow();
  });
});

describe("ticketHref", () => {
  it("pune codul, scoate eroarea, păstrează restul", () => {
    expect(ticketHref("https://x.test/bilet?eroare=expired&qa", "BP26-J1")).toBe("/bilet?qa=&cod=BP26-J1");
    expect(ticketHref("https://x.test/bilet", "BP26-T10")).toBe("/bilet?cod=BP26-T10");
  });
});
