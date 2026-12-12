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
