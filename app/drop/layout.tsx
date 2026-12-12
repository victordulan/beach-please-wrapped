import type { Metadata } from "next";
import type { ReactNode } from "react";

// THE DROP (F1): ecranul operatorului + proiectorul. Nu apare în meniu și nu se indexează.
export const metadata: Metadata = { title: "Drop", robots: { index: false, follow: false } };

export default function DropLayout({ children }: { children: ReactNode }) {
  return children;
}
