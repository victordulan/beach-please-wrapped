import { Suspense } from "react";
import { crewCodeFromParams } from "@/lib/crewRoute";
import CrewView, { CrewLoading } from "../_ui/CrewView";

// Next 16 + cacheComponents: params e runtime data → citit în Suspense, codul merge la componenta client.
// Un „%” stricat în URL respinge params: atunci CrewView primește "" și arată „cod invalid”, nu un spinner etern (CR9).
export default function CrewPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<CrewLoading />}>
      {crewCodeFromParams(params).then((code) => (
        <CrewView key={code} code={code} />
      ))}
    </Suspense>
  );
}
