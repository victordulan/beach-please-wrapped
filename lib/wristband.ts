// Brățara demo (Task 9 Step 2): codul BP26-DEMO încarcă un set de date SIMULAT (data/wristband-demo.json).
// În versiunea reală, codul ar veni de pe brățara cashless și datele din sistemul organizatorului.
import demo from "@/data/wristband-demo.json";

export type Wristband = { entries: number; topUps: number; topSpend: string | null };

/** Codul brățării demo, din data/ (la trecerea pe „Demo Fest” se schimbă doar JSON-ul). */
export const DEMO_WRISTBAND_CODE: string = demo.code;

const CATEGORY: Record<string, string> = { food: "mâncare", drinks_non_alcoholic: "băuturi răcoritoare", merch: "merch" };
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function lookupWristband(code: string): Wristband | null {
  if (!code || norm(code) !== norm(demo.code)) return null;
  const top = Object.entries(demo.spendByCategory).sort((a, b) => b[1] - a[1])[0];
  return { entries: demo.entries.length, topUps: demo.topUps, topSpend: top ? (CATEGORY[top[0]] ?? top[0]) : null };
}
