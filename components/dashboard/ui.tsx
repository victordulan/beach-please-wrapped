// Piese comune pentru /dashboard: stilul cifrelor, formatarea și eticheta „Simulat”.

export const DISPLAY = {
  fontFamily: "var(--font-display)",
  fontStretch: "62%",
} as const;

export const fmt = (n: number) => Math.round(n).toLocaleString("ro-RO");

const CHIP = {
  // lângă cifra-erou: se citește de la 5 m pe un proiector spălăcit (#28)
  lg: "px-3.5 py-1 text-[26px]",
  md: "px-3 py-0.5 text-[17px]",
  sm: "px-2 py-px text-[12px]",
} as const;

/**
 * „Simulat”: plin, alb pe noapte, text închis și gros. Fără chenar subțire sau gri,
 * pe care un proiector le spală, ca nicio cifră simulată să nu pară reală.
 */
export function SimChip({ size = "sm", className = "" }: { size?: keyof typeof CHIP; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full bg-white leading-tight font-extrabold text-[#001030] ${CHIP[size]} ${className}`}
    >
      Simulat
    </span>
  );
}
