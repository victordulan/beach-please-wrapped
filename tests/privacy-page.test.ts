// F11: /privacy se randează static, fără browser, și spune ce trebuie (verificare de fum pentru Q&A).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import { FESTIVAL_BRAND } from "@/lib/festival";

describe("/privacy", () => {
  it("harta datelor, linia despre poze la AI, lista și ștergerea", () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    for (const t of ["Ce date folosim", "Claude", "Supabase", "7 zile", "Șterge datele mele", "Trimiterea de poze la AI", "Vezi ce a plecat în sesiunea asta"])
      expect(html).toContain(t);
    expect(html).not.toContain(FESTIVAL_BRAND.name);
    expect(html).not.toContain("Da, șterge"); // confirmarea apare doar după primul tap
  });
});
