"use client";

// Acordul pentru treapta 2 (Art. 9.5): apare doar cu NEXT_PUBLIC_AI_IMAGES=on. Implicit nebifat.
export default function ConsentAI({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 rounded-2xl bg-zinc-900 p-4 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-5 w-5 accent-fuchsia-500"
      />
      <span>
        Trimit până la 24 de poze micșorate, cu fețele blurate, ca AI-ul să aleagă momentele. Nu se salvează nimic.
        <span className="block text-zinc-500">Fără bifă, la AI pleacă doar statistici (ore, seturi), fără poze.</span>
      </span>
    </label>
  );
}
