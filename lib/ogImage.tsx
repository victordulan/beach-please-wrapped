// Imaginea de preview a link-ului (Open Graph / Twitter, #13): ce apare pe WhatsApp, Instagram DM, iMessage.
// Numele festivalului vine doar din data/festival.json (Art. 9.1). Fără poze, logo-uri sau artiști.

import { ImageResponse } from "next/og";
import { BRAND as B } from "@/lib/brand";
import { FESTIVAL_BRAND } from "@/lib/festival";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = `Wrapped-ul tău de la ${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition} e gata`;
const HEADLINE = ["WRAPPED-UL TĂU", "DE FESTIVAL", "E GATA."];
const SUB = "Fă-l în 30 de secunde, fără aplicație.";

/** Archivo Black (cu diacritice românești) de la Google Fonts, doar pentru literele folosite. Fără rețea: fontul implicit. */
async function loadFont(family: string, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function ogImage(): Promise<ImageResponse> {
  const chip = `${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition}`;
  const [black, bold] = await Promise.all([
    loadFont("Archivo+Black", HEADLINE.join("") + "AFTR"),
    loadFont("Inter:wght@700", SUB + chip + "WRAPPED · AFTR"),
  ]);
  const fonts = [
    ...(black ? [{ name: "Display", data: black, weight: 900 as const, style: "normal" as const }] : []),
    ...(bold ? [{ name: "Text", data: bold, weight: 700 as const, style: "normal" as const }] : []),
  ];
  const stripes = [0, 1, 2, 3];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: `radial-gradient(circle at 88% 4%, rgba(238,67,223,0.55) 0%, rgba(238,67,223,0) 46%), linear-gradient(180deg, ${B.night} 0%, ${B.plum} 100%)`,
          color: B.white,
          fontFamily: "Text",
          overflow: "hidden",
        }}
      >
        {/* soarele cu dungi care apune, dreapta jos */}
        <div style={{ position: "absolute", right: -60, bottom: -250, width: 560, height: 560, borderRadius: 280, overflow: "hidden", background: `linear-gradient(180deg, ${B.pink} 0%, ${B.magenta} 55%, ${B.deep} 100%)`, display: "flex" }}>
          {stripes.map((k) => (
            <div key={k} style={{ position: "absolute", left: 0, top: 70 + k * 62, width: 560, height: 12 + k * 7, background: B.night, opacity: 0.75, display: "flex" }} />
          ))}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 70, background: B.night, display: "flex" }} />

        <div style={{ display: "flex", flexDirection: "column", padding: "56px 72px", width: "100%", height: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ fontFamily: "Display", fontSize: 34, letterSpacing: 2, color: B.magenta, display: "flex" }}>AFTR</div>
            <div style={{ fontSize: 24, padding: "8px 20px", borderRadius: 999, border: `2px solid rgba(255,255,255,0.6)`, display: "flex" }}>{chip}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 34 }}>
            {HEADLINE.map((l, k) => (
              <div key={l} style={{ fontFamily: "Display", fontSize: 104, lineHeight: 0.96, color: k === 2 ? B.lime : B.white, textShadow: `6px 6px 0 ${B.magenta}`, display: "flex" }}>
                {l}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", marginTop: 30 }}>
            <div style={{ fontSize: 34, padding: "14px 30px", borderRadius: 999, background: B.white, color: B.night, display: "flex" }}>{SUB}</div>
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined },
  );
}
