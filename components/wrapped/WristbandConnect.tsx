"use client";

// „Ai brățara? Conectează-o” (Task 9 Step 2). Codul demo BP26-DEMO încarcă date SIMULATE (data/wristband-demo.json).
import { useState } from "react";
import { haptic } from "@/components/wrapped/ui";
import { lookupWristband, type Wristband } from "@/lib/wristband";

export default function WristbandConnect({
  value,
  onChange,
}: {
  value: Wristband | null;
  onChange: (w: Wristband | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);

  if (value) {
    return (
      <div className="rise flex items-center gap-3 rounded-3xl bg-[#73F94C]/12 p-4 ring-1 ring-[#73F94C]/40">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#73F94C] text-lg font-black text-[#001030]">
          ✓
        </span>
        <span className="flex-1">
          <span className="block font-bold">Brățara e conectată</span>
          <span className="text-sm text-white/70">
            {value.entries} intrări · {value.topUps} reîncărcări · date demo
          </span>
        </span>
        <button
          onClick={() => {
            haptic();
            onChange(null);
            setCode("");
          }}
          className="press rounded-full px-3 py-2 text-sm text-white/70"
        >
          Scoate
        </button>
      </div>
    );
  }

  function connect() {
    const w = lookupWristband(code);
    if (w) {
      haptic("success");
      setError(false);
      onChange(w);
    } else {
      haptic("error");
      setError(true);
    }
  }

  return (
    <div className="overflow-hidden rounded-3xl bg-[#0B1B45]">
      <button
        onClick={() => {
          haptic();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className="press flex w-full items-center gap-3 p-4 text-left"
      >
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EE43DF]/20 text-xl">
          ◎
        </span>
        <span className="flex-1">
          <span className="block font-bold">Ai brățara? Conectează-o</span>
          <span className="text-sm text-white/60">Intrările și reîncărcările tale intră în Wrapped.</span>
        </span>
        <span aria-hidden className={`text-2xl text-white/50 transition-transform duration-200 ${open ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {open && (
        <form
          className="rise space-y-2 px-4 pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            connect();
          }}
        >
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(false);
              }}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              placeholder="Codul de pe brățară"
              aria-invalid={error}
              aria-describedby="wb-hint"
              className={`min-w-0 flex-1 rounded-2xl bg-[#001030] px-4 py-3 text-lg font-semibold tracking-wider uppercase outline-none placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-white/35 focus:ring-2 ${
                error ? "ring-2 ring-[#FD7FD2]" : "ring-[#EE43DF]"
              }`}
            />
            <button type="submit" disabled={!code.trim()} className="press rounded-2xl bg-[#D12696] px-5 font-bold disabled:opacity-40">
              Conectează
            </button>
          </div>
          <p id="wb-hint" role={error ? "alert" : undefined} className={`text-sm ${error ? "text-[#FD7FD2]" : "text-white/50"}`}>
            {error ? "Cod negăsit. Verifică codul de pe spatele brățării." : "Pentru demo: BP26-DEMO."}
          </p>
        </form>
      )}
    </div>
  );
}
