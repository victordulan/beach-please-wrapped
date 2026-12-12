// /crew și /crew/CODE: intrarea cu un cod fără net (CR8) și un URL cu „%” stricat (CR9).
import { isValidElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { crewCodeFromParams, OFFLINE_CODE_MSG, openCrewCode } from "@/lib/crewRoute";
import { isCrewCode, normalizeCrewCode } from "@/lib/crew";

// CrewView trage după el Supabase și localStorage: aici contează doar ce cod primește.
vi.mock("@/app/crew/_ui/CrewView", () => ({ default: () => null, CrewLoading: () => null }));

describe("openCrewCode (CR8)", () => {
  it("cod bun și net → navighează la /crew/CODE", () => {
    expect(openCrewCode(" abc234 ", true)).toEqual({ go: "/crew/ABC234" });
  });
  it("fără net → mesaj în pagină, fără navigare (altfel Chrome arată dinozaurul)", () => {
    expect(openCrewCode("ABC234", false)).toEqual({ error: "offline" });
    expect(OFFLINE_CODE_MSG).toBe("Nu ai net acum. Încearcă din nou când ai semnal.");
  });
  it("cod greșit → eroarea de format, cu sau fără net", () => {
    expect(openCrewCode("AB", true)).toEqual({ error: "format" });
    expect(openCrewCode("AB", false)).toEqual({ error: "format" });
  });
});

describe("crewCodeFromParams (CR9)", () => {
  it("params rezolvat → codul, neatins", async () => {
    await expect(crewCodeFromParams(Promise.resolve({ code: "ABC234" }))).resolves.toBe("ABC234");
  });
  it("params respins (/crew/%E0) → \"\", care e un cod invalid, nu un spinner etern", async () => {
    const code = await crewCodeFromParams(Promise.reject(new URIError("URI malformed")));
    expect(code).toBe("");
    expect(isCrewCode(normalizeCrewCode(code))).toBe(false);
  });

  it("pagina /crew/[code]: un params respins tot ajunge la CrewView, cu cod gol", async () => {
    const { default: CrewPage } = await import("@/app/crew/[code]/page");
    const el = CrewPage({ params: Promise.reject(new URIError("URI malformed")) });
    const child = await (el.props as { children: Promise<unknown> }).children;
    expect(isValidElement(child)).toBe(true);
    expect((child as { props: { code: string } }).props.code).toBe("");
  });
});
