import { create } from "zustand";

export type ThemePreference = "dark" | "light" | "system";
const KEY = "duoboard.theme";

function read(): ThemePreference {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "system" ? value : "dark";
  } catch {
    return "dark";
  }
}

function resolve(pref: ThemePreference): "dark" | "light" {
  if (pref !== "system") return pref;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(pref: ThemePreference) {
  document.documentElement.dataset.theme = resolve(pref);
}

interface ThemeState {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
  /** Alterna entre claro e escuro (usado na command palette). */
  toggle: () => void;
}

export const useTheme = create<ThemeState>((set, get) => ({
  preference: read(),
  setPreference: (preference) => {
    try {
      localStorage.setItem(KEY, preference);
    } catch {
      // sem storage: vale só nesta sessão
    }
    apply(preference);
    set({ preference });
  },
  toggle: () => get().setPreference(resolve(get().preference) === "dark" ? "light" : "dark"),
}));

/** Aplica o tema salvo e acompanha o sistema quando a preferência é "system". */
export function initTheme() {
  apply(useTheme.getState().preference);
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (useTheme.getState().preference === "system") apply("system");
  });
}
