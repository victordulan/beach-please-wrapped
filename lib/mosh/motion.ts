// Ce eveniment `devicemotion` vine de la un senzor adevărat.
// Chrome pe desktop/laptop trimite un eveniment cu toate valorile null: fără filtrul ăsta, /mosh credea că are
// senzor și omul rămânea la scorul 0 pentru totdeauna, în loc să vadă mesajul „no-sensor”.

type Vec = { x: number | null; y: number | null; z: number | null } | null | undefined;

const num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
const full = (v: Vec) => !!v && num(v.x) && num(v.y) && num(v.z);

/** true dacă `acceleration` sau `accelerationIncludingGravity` are x, y și z numerice. */
export function isRealMotion(e: { acceleration?: Vec; accelerationIncludingGravity?: Vec }): boolean {
  return full(e.acceleration) || full(e.accelerationIncludingGravity);
}
