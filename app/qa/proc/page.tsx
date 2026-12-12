"use client";

// QA (aruncabil): ecranul de procesare cu progres simulat. ?g = etapa textelor, ?p = pregătire iPhone.
import { useEffect, useState } from "react";
import ProcessingScreen from "@/components/wrapped/ProcessingScreen";
import type { Progress } from "@/lib/wrapped/flow";

export default function QaProc() {
  const [p, setP] = useState<Progress>({ phase: "times", done: 0, total: 48 });
  const [mode, setMode] = useState("");
  useEffect(() => {
    setMode(window.location.search);
    const t = window.setInterval(() => {
      setP((x) => {
        if (x.phase === "times") return x.done >= 48 ? { phase: "signals", done: 0, total: 48 } : { ...x, done: x.done + 3 };
        if (x.phase === "signals") return x.done >= 48 ? { phase: "videos", done: 0, total: 6 } : { ...x, done: x.done + 4 };
        if (x.phase === "videos") return x.done >= 6 ? x : { ...x, done: x.done + 1 };
        return x;
      });
    }, 160);
    return () => window.clearInterval(t);
  }, []);
  if (mode.includes("g")) return <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label="Îți scriem Wrapped-ul…" />;
  if (mode.includes("p")) return <ProcessingScreen progress={null} preparing />;
  return <ProcessingScreen progress={p} onCancel={() => {}} />;
}
