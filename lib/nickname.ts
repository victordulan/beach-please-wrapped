// Nickname-urile apar pe proiector, în fața juriului: filtrăm vulgarul (RO + EN) înainte de afișare.
// Rădăcini fără sens nevinovat: le căutăm oriunde, și cu spațiile scoase („f u c k”, „xXfuckXx”).
const ANYWHERE = [
  // RO
  "pizd", "coaie", "sugipl", "sugima", "labagi", "poponar", "bulangiu", "tarfa", "pulamea", "muiep",
  // EN
  "fuck", "shit", "bitch", "nigg", "pussy", "whore", "hitler", "dickhead", "cocksuck", "pornhub", "rapist", "nazi",
];
// Cuvinte scurte care apar în cuvinte nevinovate („grape”, „cocktail”, „Dickens”, „future”):
// le prindem doar ca cuvânt întreg, cu cel mult 2 litere în plus la final (plural); „futu”/„fute” doar +1 („future”).
const WORDS: [string, number][] = [
  ["pula", 2], ["muie", 2], ["futu", 1], ["fute", 1], ["cacat", 2], ["curva", 2],
  ["dick", 2], ["cock", 2], ["cunt", 2], ["fag", 2], ["porn", 2], ["nazi", 2], ["rape", 2], ["slut", 2],
];
// Cuvinte nevinovate care conțin o rădăcină din ANYWHERE („therapist” ⊃ „rapist”): ca întregi, nu se verifică.
// Doar cuvântul întreg e sigur: „the rapist” (două cuvinte) rămâne blocat.
const SAFE = ["therapist", "therapists"];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[013457@$!]/g, (c) => LEET[c] ?? c);
}

/** „xXpulaXx” → „pula”: decorul de gamer cu x la capete. */
const undecorate = (w: string) => w.replace(/^x+/, "").replace(/x+$/, "");

function banned(n: string): boolean {
  const words = normalize(n)
    .split(/[^a-z]+/)
    .filter(Boolean)
    .filter((w) => !SAFE.includes(w) && !SAFE.includes(undecorate(w)));
  // și cu spațiile, cifrele și simbolurile scoase: „d i c k”, „p_u_l_a”, „nazi4life”
  const flat = words.join("");
  if (ANYWHERE.some((w) => flat.includes(w))) return true;
  const candidates = new Set([...words, flat].flatMap((w) => [w, undecorate(w)]).filter(Boolean));
  return [...candidates].some((x) => WORDS.some(([w, extra]) => x.startsWith(w) && x.length <= w.length + extra));
}

export function cleanNickname(raw: string, max = 16): string {
  const n = (raw ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  if (!n) return "Anonim";
  return banned(n) ? "Anonim" : n;
}
