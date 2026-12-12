// Culorile pe slide; le folosesc și SlideView (DOM), și drawSlide (canvas), ca exportul să arate la fel.
export const SLIDE_THEME: Record<string, { from: string; to: string; ink: string }> = {
  intro: { from: "#ff2d95", to: "#ff8a00", ink: "#ffffff" },
  sets: { from: "#5b2bff", to: "#00c2ff", ink: "#ffffff" },
  night: { from: "#0b1033", to: "#3b1d7a", ink: "#ffffff" },
  mosh: { from: "#ff3b30", to: "#7a00ff", ink: "#ffffff" },
  wristband: { from: "#00b894", to: "#0066ff", ink: "#ffffff" },
  moments: { from: "#111111", to: "#333333", ink: "#ffffff" },
  persona: { from: "#ffd400", to: "#ff2d95", ink: "#111111" },
  outro: { from: "#00c2ff", to: "#ff2d95", ink: "#ffffff" },
};
const FALLBACK = { from: "#222", to: "#000", ink: "#fff" };

export const slideTheme = (key: string) => SLIDE_THEME[key] ?? FALLBACK;
