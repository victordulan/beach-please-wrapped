import type { Metadata, Viewport } from "next";
import { Archivo, Geist, Geist_Mono, Inter } from "next/font/google";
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

export const metadata: Metadata = {
  title: "AFTR",
  description: "Wrapped-ul tău de festival + Moshpit Meter",
};

export const viewport: Viewport = { themeColor: "#001030", width: "device-width", initialScale: 1, maximumScale: 1 };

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
