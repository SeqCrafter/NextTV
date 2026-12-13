"use client";

import { useEffect, useRef } from "react";
import {
  applyTheme,
  getSystemTheme,
  useThemeStore,
} from "@/store/useThemeStore";

const themeInitScript = `(function(){try{var saved=JSON.parse(localStorage.getItem("nexttv-theme"));var mode=saved&&saved.state&&saved.state.mode;if(["light","dark","system"].indexOf(mode)===-1)mode="system";var dark=mode==="dark"||(mode==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",dark);document.documentElement.style.colorScheme=dark?"dark":"light";}catch(e){var systemDark=window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",systemDark);document.documentElement.style.colorScheme=systemDark?"dark":"light";}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />;
}

export function ThemeSync() {
  const mode = useThemeStore((state) => state.mode);
  const initialSync = useRef(true);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const sync = (animate = false) => {
      const resolvedTheme = mode === "system" ? getSystemTheme() : mode;
      applyTheme(resolvedTheme, animate);
      useThemeStore.getState().setResolvedTheme(resolvedTheme);
    };

    sync(!initialSync.current);
    initialSync.current = false;

    const handleSystemChange = () => {
      if (useThemeStore.getState().mode === "system") sync(true);
    };

    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [mode]);

  return null;
}
