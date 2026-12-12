import type { Metadata } from "next";

// /label e o pagină client (proiectorul de la casele de discuri); titlul tab-ului vine de aici. Nu se indexează.
export const metadata: Metadata = {
  title: "Song Heat pentru artiști",
  robots: { index: false, follow: false },
};

export default function LabelLayout({ children }: { children: React.ReactNode }) {
  return children;
}
