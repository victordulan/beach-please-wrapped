import type { Metadata } from "next";

// /crew și /crew/CODE sunt pagini client; titlul tab-ului vine de aici.
export const metadata: Metadata = { title: "Crew" };

export default function CrewLayout({ children }: LayoutProps<"/crew">) {
  return children;
}
