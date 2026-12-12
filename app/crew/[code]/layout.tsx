import type { ReactNode } from "react";
import { MALFORMED_CREW_TARGET, malformedPathGuard } from "@/lib/crewRoute";

// CR9: la /crew/%E0 (un „%” tăiat într-un chat) Next 16.5 aruncă DecodeError încă din router, înainte de pagină,
// iar pe Vercel ajunge doar shell-ul static („Se încarcă crew-ul…”), cu stream-ul tăiat și fără hidratare.
// Layout-ul nu citește params, deci scriptul e în shell și rulează cât se parsează HTML-ul: un URL care nu se poate
// decoda pleacă pe ecranul „Crew-ul ăsta nu există”. Pe URL-urile bune nu face nimic.
const GUARD = malformedPathGuard(MALFORMED_CREW_TARGET);

export default function CrewCodeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <script dangerouslySetInnerHTML={{ __html: GUARD }} />
    </>
  );
}
