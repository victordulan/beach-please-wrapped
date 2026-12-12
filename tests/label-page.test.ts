// F4: /label se randează pe server fără browser (fără window, Date.now() sau localStorage la randare) și arată, din
// prima, etichetele care contează pe proiector: datele reale, simularea marcată și butonul de raport.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LabelPage from "@/app/label/page";
import { ARTISTS, FEATURED_ARTIST_ID } from "@/lib/artists";

describe("/label", () => {
  it("randare inițială: clasament „date reale”, carduri simulate marcate, raportul și nota de anonimat", () => {
    const html = renderToStaticMarkup(createElement(LabelPage));
    for (const t of ["Song Heat", "date reale, din sală", "Simulat pentru demo", "Raport pentru artist", "doar cifre", "Se încarcă"])
      expect(html).toContain(t);
    const featured = ARTISTS.find((a) => a.slotId === FEATURED_ARTIST_ID);
    if (featured) expect(html).toContain(featured.artist); // numele vin din data/, nu din cod
    expect(html).not.toContain("Generat cu AI"); // nimic AI până nu există un raport AI
  });
});
