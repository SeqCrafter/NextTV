"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export const THEME_STORAGE_KEY = "nexttv-theme";
export const THEME_MODES = ["light", "dark", "system"];

export function getSystemTheme() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

let transitionTimer;

export function applyTheme(resolvedTheme, animate = false) {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  clearTimeout(transitionTimer);
  if (animate && !reduceMotion) {
    root.classList.add("theme-transition");
    transitionTimer = setTimeout(() => {
      root.classList.remove("theme-transition");
    }, 240);
  } else {
    root.classList.remove("theme-transition");
  }

  root.classList.toggle("dark", resolvedTheme === "dark");
  root.style.colorScheme = resolvedTheme;

  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute("content", resolvedTheme === "dark" ? "#17191c" : "#f5f4f0");
  }
}

export const useThemeStore = create(
  persist(
    (set) => ({
      mode: "system",
      resolvedTheme: "light",
      setMode: (mode) => {
        if (!THEME_MODES.includes(mode)) return;
        set({ mode });
      },
      setResolvedTheme: (resolvedTheme) => set({ resolvedTheme }),
    }),
    {
      name: THEME_STORAGE_KEY,
      partialize: (state) => ({ mode: state.mode }),
      merge: (persistedState, currentState) => {
        const mode = persistedState?.mode;
        return {
          ...currentState,
          mode: THEME_MODES.includes(mode) ? mode : "system",
        };
      },
    },
  ),
);
