// AFTR — sistemul vizual din brand guide (Brading/Brading AFTR - Hackstage-project: Paleta, Tipografie, Logo, Badges).
// Fonturile vin din app/layout.tsx ca variabile CSS (--font-display = Archivo, --font-text = Inter).

export const BRAND = {
  name: "AFTR",
  night: "#001030", // Noapte: bază, fundaluri
  night800: "#0B1B45", // carduri pe noapte
  plum: "#3A1260", // treapta din gradientul de apus
  magenta: "#EE43DF", // primară: logo, cifre mari
  pink: "#FD7FD2", // Roz NIBIRU: gradiente, highlight
  deep: "#D12696", // Roz adânc: butoane cu text alb
  lime: "#73F94C", // accent rar: presale, PEAK, badge-uri
  white: "#FFFFFF",
  mist: "#F3EEF6",
  gray300: "#A9A6C0",
  gray500: "#6B6584",
} as const;

// Scala de căldură a Moshpit Meter (rece → maxim), ca în Story 4 / MoshLive.
export const HEAT = ["#26357F", "#5A2E9E", "#9B2DB5", "#D12696", "#EE43DF", "#FD7FD2", "#73F94C"] as const;

export const FONT_DISPLAY = "var(--font-display), 'Arial Narrow', Impact, sans-serif";
export const FONT_TEXT = "var(--font-text), system-ui, -apple-system, sans-serif";

/** Stil de titlu Archivo 900 condensed. `w` = lățimea (62 = cifre uriașe, 75 = titluri). */
export const display = (size: number, w: 62 | 75 = 75) =>
  ({
    fontFamily: FONT_DISPLAY,
    fontWeight: 900,
    fontStretch: `${w}%`,
    fontVariationSettings: `"wdth" ${w}`,
    fontSize: size,
    lineHeight: 0.88,
    margin: 0,
  }) as const;

// ── design-v2 „Spotlight Keynote” (docs/design-v2/spec.md §2): doar adăugări ───────────────────────────────

/** Intermediarele OKLab dintre tokeni (spec §2.1), pentru ceruri și aure fără „kaki”. Lime nu intră în niciun gradient. */
export const MIX = {
  mp: "#F664D9", // magenta ↔ pink
  pm: "#FCB9E4", // pink ↔ mist
  np: "#1E1347", // night ↔ plum
  pd: "#82237B", // plum ↔ deep
  dm: "#DF36BA", // deep ↔ magenta
} as const;

/** Culoare cu alfa: alpha("#001030", .64) → „rgb(0 16 48 / 0.64)”. Pentru culori care nu sunt hex: color-mix. */
export function alpha(color: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
  const n = parseInt(m[1], 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${a})`;
}

/** Stilurile Inter din spec §2.2 (px de compoziție). Greutăți doar 600 și 700; sentence case, fără tracking pozitiv. */
export const TYPE = {
  statement: { fontFamily: FONT_TEXT, fontWeight: 600, fontSize: 64, lineHeight: 1.12, letterSpacing: "-0.015em", margin: 0 },
  lead: { fontFamily: FONT_TEXT, fontWeight: 600, fontSize: 56, lineHeight: 1.18, letterSpacing: "-0.012em", margin: 0 },
  body: { fontFamily: FONT_TEXT, fontWeight: 600, fontSize: 52, lineHeight: 1.25, letterSpacing: "-0.01em", margin: 0 },
  eyebrow: { fontFamily: FONT_TEXT, fontWeight: 700, fontSize: 40, lineHeight: 1.2, margin: 0 },
  meta: { fontFamily: FONT_TEXT, fontWeight: 600, fontSize: 40, lineHeight: 1.25, fontVariantNumeric: "tabular-nums", margin: 0 },
  floor: { fontFamily: FONT_TEXT, fontWeight: 600, fontSize: 38, lineHeight: 1.2, margin: 0 },
} as const;

/** D-NUM (spec §2.2): Archivo 900 wdth 62, line-height .80, tracking −0.04em, cifre tabulare și lining. */
export const dNum = (size: number) =>
  ({
    fontFamily: FONT_DISPLAY,
    fontWeight: 900,
    fontStretch: "62%",
    fontVariationSettings: '"wdth" 62',
    fontVariantNumeric: "tabular-nums lining-nums",
    fontSize: size,
    lineHeight: 0.8,
    letterSpacing: size >= 200 ? "-0.04em" : "-0.02em",
    margin: 0,
  }) as const;

/** D-NAME (spec §2.2): Archivo 900 wdth 75, MAJUSCULE, line-height .90, tracking −0.01em, rânduri echilibrate. */
export const dName = (size: number) =>
  ({
    fontFamily: FONT_DISPLAY,
    fontWeight: 900,
    fontStretch: "75%",
    fontVariationSettings: '"wdth" 75',
    fontSize: size,
    lineHeight: 0.9,
    letterSpacing: "-0.01em",
    textTransform: "uppercase",
    textWrap: "balance",
    margin: 0,
  }) as const;
