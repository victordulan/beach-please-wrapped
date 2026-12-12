import type { Metadata } from "next";
import type { ReactNode } from "react";

// Ecrane de QA pentru redesign (capturi deterministe), nu apar în meniu și nu se indexează.
export const metadata: Metadata = { title: "QA", robots: { index: false, follow: false } };

export default function QaLayout({ children }: { children: ReactNode }) {
  return children;
}
