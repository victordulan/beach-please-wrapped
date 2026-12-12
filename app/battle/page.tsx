"use client";

// Ecran de proiector pentru bătălia de crew: /battle (live) sau /battle?sim (simulare marcată, pentru repetiție).
import { useEffect, useState } from "react";
import CrewBattle from "@/components/CrewBattle";

export default function BattlePage() {
  const [sim, setSim] = useState<boolean | null>(null);
  useEffect(() => {
    setSim(new URLSearchParams(window.location.search).has("sim")); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  return (
    <main
      className="h-dvh w-full overflow-hidden"
      style={{ background: "radial-gradient(circle at 85% 8%, rgba(238,67,223,0.28) 0%, rgba(238,67,223,0) 45%), #001030" }}
    >
      {sim !== null && <CrewBattle simulate={sim} />}
    </main>
  );
}
