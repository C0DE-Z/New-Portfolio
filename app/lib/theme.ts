export const THEME_KEY = "site-theme";
const STARTUP_SOUND = "https://www.myinstants.com/media/sounds/microsoft-windows-98-startup-soundmp3_160k.mp3";

const ENABLE: Record<string, string> = {
  windows: "win98",
  windows98: "win98",
  win98: "win98",
  "windows 98": "win98",
};
const DISABLE = ["default", "normal", "reset", "shutdown", "shut down"];

const normalize = (code: string) => code.trim().toLowerCase().replace(/[!.\s]+$/g, "");

// Returns the theme to apply, null to clear it, or undefined if the code isn't a theme word.
export function themeForCode(code: string): string | null | undefined {
  const word = normalize(code);
  if (ENABLE[word]) return ENABLE[word];
  if (DISABLE.includes(word)) return null;
  return undefined;
}

export function applyTheme(theme: string | null) {
  const root = document.documentElement;
  if (theme) root.dataset.theme = theme;
  else delete root.dataset.theme;
  try {
    if (theme) localStorage.setItem(THEME_KEY, theme);
    else localStorage.removeItem(THEME_KEY);
  } catch {}
  window.dispatchEvent(new Event("site-theme"));
  if (theme === "win98") {
    new Audio(STARTUP_SOUND).play().catch(() => {});
  }
}

export function subscribeTheme(cb: () => void) {
  window.addEventListener("site-theme", cb);
  return () => window.removeEventListener("site-theme", cb);
}
export const getTheme = () => document.documentElement.dataset.theme ?? null;
export const getServerTheme = () => null;

// Runs before hydration to avoid a flash of the default theme.
export const themeBootScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t)document.documentElement.dataset.theme=t}catch(e){}`;
