"use client";

// Pentru cine sari (bătălia de crew pe /battle): o listă cu rânduri despărțite de hairline, bifa lime pe cel ales.
import { Check, haptic } from "@/components/wrapped/ui";
import type { CrewTag } from "@/lib/types";

export function CrewPicker({ crews, value, onChange }: { crews: CrewTag[]; value: string; onChange: (code: string) => void }) {
  const options = [{ code: "", name: "Doar pentru mine" }, ...crews];
  return (
    <fieldset>
      <legend className="label mb-2">Pentru cine sari</legend>
      <div className="edge overflow-hidden rounded-[20px] bg-white/[0.03]">
        {options.map((c) => {
          const on = value === c.code;
          return (
            <button
              key={c.code || "solo"}
              type="button"
              aria-pressed={on}
              onClick={() => {
                haptic();
                onChange(c.code);
              }}
              // rând într-o listă: la apăsare se luminează fundalul, nu se micșorează rândul
              className="flex min-h-[52px] w-full touch-manipulation items-center gap-3 px-4 text-left text-[17px] font-semibold tracking-[-0.01em] transition-colors duration-[120ms] outline-none [-webkit-tap-highlight-color:transparent] [&+&]:border-t [&+&]:border-white/[0.09] focus-visible:shadow-[inset_0_0_0_2px_#73F94C] active:bg-white/[0.06]"
            >
              <span className={`min-w-0 flex-1 truncate ${on ? "text-white" : "text-white/80"}`}>{c.name}</span>
              <Check on={on} />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
