"use client";

// „Ai brățara? Conectează-o” (Task 9 Step 2). Codul demo (DEMO_WRISTBAND_CODE, din data/) încarcă date SIMULATE.
import { useEffect, useRef, useState } from "react";
import { ErrorDot, haptic } from "@/components/wrapped/ui";
import { DEMO_WRISTBAND_CODE, lookupWristband, type Wristband } from "@/lib/wristband";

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
  const form = useRef<HTMLFormElement>(null);

  // la deschidere, câmpul ar ajunge sub bara de jos: îl aducem în mijlocul ecranului
  useEffect(() => {
    if (!open) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    form.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [open]);

  if (value) {
    return (
      <div className="rise flex items-center gap-3 rounded-[20px] bg-[#0B1B45] py-3 pr-2 pl-4 shadow-[inset_0_0_0_1px_rgb(115_249_76/0.35)]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#73F94C] text-lg font-black text-[#001030]">
          ✓
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold tracking-[-0.01em]">Brățara e conectată</span>
          <span className="text-[14px] text-white/65 tabular-nums">
            {value.entries} intrări · {value.topUps} reîncărcări · date demo
          </span>
        </span>
        <button
          onClick={() => {
            haptic();
            onChange(null);
            setCode("");
          }}
          className="press flex min-h-11 items-center rounded-full px-3 text-[15px] font-semibold text-white/65"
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
    <div className="edge overflow-hidden rounded-[20px] bg-[#0B1B45]">
      <button
        onClick={() => {
          haptic();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className="press flex w-full items-center gap-3 rounded-[20px] p-4 text-left"
      >
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EE43DF]/20 text-xl text-[#FD7FD2]">
          ◎
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold tracking-[-0.01em]">Ai brățara? Conectează-o</span>
          <span className="text-[14px] leading-snug text-white/65">Intrările și reîncărcările tale intră în Wrapped.</span>
        </span>
        <span aria-hidden className={`ease-ui text-2xl text-white/48 transition-transform ${open ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {open && (
        <form
          ref={form}
          className="rise space-y-2.5 px-4 pb-4"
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
              className="field min-w-0 flex-1 bg-[#001030]/60 font-semibold tracking-wider uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case"
            />
            <button type="submit" disabled={!code.trim()} className="press btn btn-quiet h-14 w-auto shrink-0 rounded-xl px-4">
              Conectează
            </button>
          </div>
          <p
            id="wb-hint"
            role={error ? "alert" : undefined}
            className={`flex gap-2 text-[14px] leading-snug ${error ? "text-[#FD7FD2]" : "text-white/48"}`}
          >
            {error && <ErrorDot />}
            <span>{error ? "Cod negăsit. Verifică codul de pe spatele brățării." : `Pentru demo: ${DEMO_WRISTBAND_CODE}.`}</span>
          </p>
        </form>
      )}
    </div>
  );
}
