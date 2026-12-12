// F11: /privacy se randează static, fără browser, și spune ce trebuie (verificare de fum pentru Q&A).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import { MAX_IMAGES } from "@/lib/ai/guards";
import { plural } from "@/lib/crew";
import { FESTIVAL_BRAND } from "@/lib/festival";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Pagina cu NEXT_PUBLIC_AI_IMAGES dat (în build, Next îl scrie direct în cod; aici, modulele se reîncarcă). */
async function renderWith(flag: string): Promise<string> {
  vi.stubEnv("NEXT_PUBLIC_AI_IMAGES", flag);
  vi.resetModules();
  const { default: Page } = await import("@/app/privacy/page");
  return renderToStaticMarkup(createElement(Page));
}

describe("/privacy", () => {
  it("harta datelor, linia despre poze la AI, lista și ștergerea", () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    for (const t of ["Ce date folosim", "Claude", "Supabase", "7 zile", "Șterge datele mele", "Trimiterea de poze la AI", "Vezi ce a plecat în sesiunea asta"])
      expect(html).toContain(t);
    expect(html).not.toContain(FESTIVAL_BRAND.name);
    expect(html).not.toContain("Da, șterge"); // confirmarea apare doar după primul tap
  });

  it("trimiterea pozelor oprită: pozele nu pleacă de pe telefon; premiile, crainicul și contoarele sunt pe hartă", async () => {
    const html = await renderWith("");
    expect(html).toContain("pozele nu pleacă de pe telefon");
    expect(html).toContain("oprită");
    for (const t of ["Premiile găștii", "Crainicul", "rate_hits"]) expect(html).toContain(t);
  });

  it("trimiterea pozelor pornită: pagina spune exact ce pleacă și nu mai pretinde că pozele nu pleacă", async () => {
    const html = await renderWith("on");
    expect(html).not.toContain("pozele nu pleacă de pe telefon");
    expect(html).not.toContain("Nu pleacă de pe telefon, deci");
    expect(html).toContain(`cel mult ${plural(MAX_IMAGES, "poză", "poze")}`);
    expect(html).toContain("pornită (doar cu bifa ta)");
  });
});
