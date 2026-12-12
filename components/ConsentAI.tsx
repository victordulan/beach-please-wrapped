"use client";

// Acordul pentru treapta 2 (Art. 9.5): apare doar cu NEXT_PUBLIC_AI_IMAGES=on. Implicit nebifat.
export default function ConsentAI({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 rounded-3xl bg-[#0B1B45] p-4 text-[15px] leading-snug">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-[#73F94C]"
      />
      <span>
        Trimit până la 24 de poze micșorate, cu fețele blurate, ca AI-ul să aleagă momentele. Nu se salvează nimic.
        <span className="mt-1 block text-sm text-white/55">Fără bifă, la AI pleacă doar statistici (ore, seturi), fără poze.</span>
      </span>
    </label>
  );
}
