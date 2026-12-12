// CR9, partea a doua: la /crew/%E0 Next 16.5 aruncă DecodeError încă din router (route-matcher), înainte de pagină,
// deci catch-ul din crewCodeFromParams nu prinde, iar pe Vercel rămâne doar shell-ul static, fără hidratare.
// Paza e un script inline din app/crew/[code]/layout.tsx: e în shell și rulează cât se parsează HTML-ul.
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { isCrewCode, normalizeCrewCode } from "@/lib/crew";
import { isMalformedPath, MALFORMED_CREW_TARGET, malformedPathGuard } from "@/lib/crewRoute";

const MALFORMED = ["/crew/%E0", "/crew/%", "/crew/%E0%A4"];
const WELL_FORMED = ["/crew/DEMO42", "/crew/ABC%20", "/crew/ABC234", "/crew/%C3%A9"];

/** Rulează scriptul ca în browser, cu un `location` fals: pathname + replace spionat. */
function runGuard(script: string, pathname: string) {
  const replace = vi.fn();
  new Function("location", script)({ pathname, replace });
  return replace;
}

describe("isMalformedPath (CR9)", () => {
  it("un „%” stricat → true: /crew/%E0, /crew/%, /crew/%E0%A4 (UTF-8 tăiat)", () => {
    expect(isMalformedPath("/crew/%E0")).toBe(true);
    expect(isMalformedPath("/crew/%")).toBe(true);
    expect(isMalformedPath("/crew/%E0%A4")).toBe(true);
  });
  it("URL-uri bune → false: /crew/DEMO42, /crew/ABC%20", () => {
    expect(isMalformedPath("/crew/DEMO42")).toBe(false);
    expect(isMalformedPath("/crew/ABC%20")).toBe(false);
    expect(isMalformedPath("/crew/%C3%A9")).toBe(false); // „é” codat corect
  });
});

describe("malformedPathGuard (CR9)", () => {
  const guard = malformedPathGuard(MALFORMED_CREW_TARGET);

  it("URL stricat → location.replace(ținta), o singură dată", () => {
    for (const p of MALFORMED) {
      const replace = runGuard(guard, p);
      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith(MALFORMED_CREW_TARGET);
    }
  });
  it("URL bun → nu atinge pagina", () => {
    for (const p of WELL_FORMED) expect(runGuard(guard, p)).not.toHaveBeenCalled();
  });
  it("aceeași regulă ca isMalformedPath", () => {
    for (const p of [...MALFORMED, ...WELL_FORMED]) {
      expect(runGuard(guard, p).mock.calls.length > 0).toBe(isMalformedPath(p));
    }
  });
  it("ținta nu poate închide tag-ul <script> și ajunge neschimbată", () => {
    const evil = "/crew/x</script><img src=x onerror=alert(1)>";
    const g = malformedPathGuard(evil);
    expect(g).not.toContain("<");
    expect(runGuard(g, "/crew/%E0")).toHaveBeenCalledWith(evil);
  });
});

describe("ținta pazei (CR9)", () => {
  it("e bine formată: pe ea paza nu mai redirecționează (fără buclă)", () => {
    expect(isMalformedPath(MALFORMED_CREW_TARGET)).toBe(false);
    expect(runGuard(malformedPathGuard(MALFORMED_CREW_TARGET), MALFORMED_CREW_TARGET)).not.toHaveBeenCalled();
  });
  it("e /crew/<segment> care nu e niciodată un cod: CrewView arată „Crew-ul ăsta nu există”, ca la params respins", () => {
    const m = /^\/crew\/([^/?#]+)$/.exec(MALFORMED_CREW_TARGET);
    expect(m).not.toBeNull();
    const code = normalizeCrewCode(decodeURIComponent(m![1])); // ce calculează CrewView din param
    expect(code).toBe(""); // „Codul ăsta nu e bun…”, la fel ca crewCodeFromParams → ""
    expect(isCrewCode(code)).toBe(false);
  });
});

describe("app/crew/[code]/layout.tsx (CR9)", () => {
  const load = async () => (await import("@/app/crew/[code]/layout")).default;

  it("pune paza în HTML-ul de pe server, neescapată, lângă pagină", async () => {
    const Layout = await load();
    const html = renderToStaticMarkup(Layout({ children: createElement("p", null, "pagina") }));
    expect(html).toContain(`<script>${malformedPathGuard(MALFORMED_CREW_TARGET)}</script>`);
    expect(html).toContain("<p>pagina</p>");
  });

  it("nu schimbă markup-ul paginii: fără wrapper, fără Suspense, un singur script", async () => {
    const Layout = await load();
    const tag = `<script>${malformedPathGuard(MALFORMED_CREW_TARGET)}</script>`;
    // renderToString păstrează markerii <!--$--> ai unui <Suspense> (renderToStaticMarkup îi ascunde)
    const html = renderToString(Layout({ children: createElement("p", null, "pagina") }));
    expect(html).toContain(tag);
    expect(html.replace(tag, "")).toBe("<p>pagina</p>");
  });

  it("scriptul din HTML, rulat ca în browser: /crew/%E0 → ținta, /crew/DEMO42 rămâne", async () => {
    const Layout = await load();
    const html = renderToStaticMarkup(Layout({ children: null }));
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
    expect(runGuard(script, "/crew/%E0")).toHaveBeenCalledWith(MALFORMED_CREW_TARGET);
    expect(runGuard(script, "/crew/DEMO42")).not.toHaveBeenCalled();
  });

  it("nu citește params: rămâne în shell-ul static (PPR), deci ajunge în browser chiar dacă router-ul aruncă", async () => {
    const Layout = await load();
    const props: { children: ReactNode } = { children: null };
    Object.defineProperty(props, "params", {
      enumerable: true,
      get: () => {
        throw new Error("layout-ul a citit params");
      },
    });
    expect(() => renderToStaticMarkup(Layout(props))).not.toThrow();
  });
});
