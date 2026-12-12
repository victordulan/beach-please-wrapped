import type { Metadata, Viewport } from "next";
import { Archivo, Geist, Geist_Mono, Inter } from "next/font/google";
import { FESTIVAL_BRAND } from "@/lib/festival";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// AFTR (brand guide): Archivo 900 condensed (wdth 62–75) pentru cifre și titluri + Inter pentru text. Ambele cu ă â î ș ț.
const display = Archivo({ variable: "--font-display", subsets: ["latin", "latin-ext"], axes: ["wdth"] });
const text = Inter({ variable: "--font-text", subsets: ["latin", "latin-ext"] });

// Numele festivalului vine doar din data/festival.json (Art. 9.1): pentru „Demo Fest” se schimbă acolo.
const APP_NAME = `${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition} Wrapped`;

// Fără openGraph / twitter aici: app/opengraph-image.tsx dă imaginea, iar un `images` explicit ar suprascrie-o.
export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: `Wrapped-ul tău de la ${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition}, direct din galerie: concertele la care ai fost, cât ai stat, cea mai târzie poză și ce fel de festivalier ești. Plus Moshpit Meter live. Fără instalare.`,
  applicationName: APP_NAME,
  // "black", nu "black-translucent": landing-ul și ecranul de alegere nu țin distanța de bara de stare
  appleWebApp: { capable: true, title: `Wrapped ${FESTIVAL_BRAND.edition}`, statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

// viewport-fit=cover: conținutul intră sub notch / home indicator, iar ecranele țin distanța cu env(safe-area-inset-*).
export const viewport: Viewport = {
  themeColor: "#001030",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ro"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${text.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
