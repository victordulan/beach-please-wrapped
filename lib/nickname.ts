// Nickname-urile apar pe proiector, în fața juriului: filtrăm vulgarul (RO + EN) înainte de afișare.
const BANNED = [
  // RO
  "pula", "pizd", "muie", "futu", "fute", "coaie", "coaiel", "curva", "tarfa", "sugipl", "sugima", "labagi", "poponar", "bulangiu", "cacat",
  // EN
  "fuck", "shit", "cunt", "dick", "cock", "bitch", "nigg", "fag", "porn", "pussy", "whore", "slut", "nazi", "hitler", "rape",
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[013457@$!]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, "");
}

export function cleanNickname(raw: string, max = 16): string {
  const n = (raw ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  if (!n) return "Anonim";
  const flat = normalize(n);
  return BANNED.some((w) => flat.includes(w)) ? "Anonim" : n;
}
