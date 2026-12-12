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
      // proiectoarele spală negrul: noapte mai închisă decât pe telefon, fără halouri decorative
      style={{ background: "#000a26" }}
    >
      {sim !== null && <CrewBattle simulate={sim} />}
    </main>
  );
}
