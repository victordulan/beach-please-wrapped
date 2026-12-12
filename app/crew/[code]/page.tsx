import type { Metadata } from "next";
import { Suspense } from "react";
import CrewView, { CrewLoading } from "../_ui/CrewView";

export const metadata: Metadata = { title: "Crew" };

// Next 16 + cacheComponents: params e runtime data → citit în Suspense, codul merge la componenta client.
export default function CrewPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<CrewLoading />}>
      {params.then(({ code }) => (
        <CrewView key={code} code={code} />
      ))}
    </Suspense>
  );
}
