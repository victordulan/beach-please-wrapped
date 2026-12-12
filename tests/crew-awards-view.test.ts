// Montarea în CrewView (cererea L2): <CrewAwards …/> randează pe server fără să arunce, pe DEMO42 și pe date ciudate.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrewAwards } from "@/components/awards/CrewAwards";
import type { CrewMember } from "@/lib/crew";
import { DEMO_NOMINEE, demoCrewData } from "@/lib/crewDemo";

const render = (members: CrewMember[], code = "DEMO42") =>
  renderToString(createElement(CrewAwards, { code, crewName: "Gașca", crewSetLine: null, members, onInvite: () => undefined }));

describe("<CrewAwards />", () => {
  it("DEMO42: secțiunea, butonul, nominalizatul, presale-ul, eticheta de date simulate", () => {
    const html = render(demoCrewData().members);
    expect(html).toContain('data-testid="crew-awards"');
    expect(html).toContain("Premiile găștii");
    expect(html).toContain("Dă premiile găștii");
    expect(html).toContain(DEMO_NOMINEE);
    expect(html).toContain("Premiu în așteptare");
    expect(html).toContain("Trimite-le invitația");
    expect(html).toContain('data-testid="crew-awards-presale"');
    expect(html).toContain("exemplu · date simulate");
  });

  it("alt crew: fără nominalizatul demo, fără eticheta demo", () => {
    const html = render(demoCrewData().members, "ABCDEF");
    expect(html).toContain("Dă premiile găștii");
    expect(html).not.toContain(DEMO_NOMINEE);
    expect(html).not.toContain("date simulate");
  });

  it("sub 2 membri cu Wrapped sau date stricate → nimic, fără excepție", () => {
    expect(render([])).toBe("");
    expect(render(demoCrewData().members.slice(0, 1))).toBe("");
    expect(() => render(null as unknown as CrewMember[])).not.toThrow();
    expect(() => render([{ nickname: "X", payload: { sets: "nu" }, updatedAt: null, isMe: false } as unknown as CrewMember])).not.toThrow();
  });
});
