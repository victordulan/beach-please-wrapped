import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wrapped din bilet",
  robots: { index: false, follow: false },
};

export default function TicketLayout({ children }: { children: React.ReactNode }) {
  return children;
}
