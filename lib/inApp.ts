// Browserele din aplicații (Instagram, TikTok, Facebook, Threads, LinkedIn, Snapchat): acolo foaia de share
// nu primește fișiere, deci story-ul nu se poate salva/distribui. Le detectăm la începutul /wrapped (W3),
// înainte ca omul să aleagă și să proceseze pozele.

export const IN_APP_RE = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat|Barcelona|LinkedInApp/i;

export const isInAppBrowser = (ua: string | undefined | null) => IN_APP_RE.test(ua ?? "");

type NavLike = {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  share?: unknown;
  canShare?: (d: { files: File[] }) => boolean;
};

/** În aplicație ȘI fără share de fișiere: atunci îi spunem omului să deschidă pagina în Safari/Chrome. */
export function inAppBlocksSharing(nav: NavLike | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  if (!nav || !isInAppBrowser(nav.userAgent)) return false;
  if (!nav.share) return true;
  try {
    return !!nav.canShare && !nav.canShare({ files: [new File([new Uint8Array([0])], "x.png", { type: "image/png" })] });
  } catch {
    return true;
  }
}

/** iPhone/iPad (și iPad în modul „desktop”). */
export function isIOSDevice(nav: NavLike | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  if (!nav) return false;
  return /iP(hone|ad|od)/.test(nav.userAgent ?? "") || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
}
