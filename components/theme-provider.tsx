"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type ThemeName = "light" | "dark" | "hacker";

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  persistenceError: string;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  setTheme: () => undefined,
  persistenceError: "",
});

const THEME_STORAGE_KEY = "stillframe-theme";
const THEME_CHANGE_EVENT = "stillframe-theme-change";

function subscribeToThemeChanges(callback: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => window.removeEventListener(THEME_CHANGE_EVENT, callback);
}

function getThemeSnapshot(): ThemeName {
  const theme = document.documentElement.dataset.theme;
  return theme === "light" || theme === "dark" || theme === "hacker"
    ? theme
    : "dark";
}

function getServerThemeSnapshot(): ThemeName {
  return "dark";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeToThemeChanges,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const [persistenceError, setPersistenceError] = useState("");

  const setTheme = useCallback((nextTheme: ThemeName) => {
    document.documentElement.dataset.theme = nextTheme;
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      setPersistenceError("");
    } catch {
      setPersistenceError("Your theme changed, but your browser blocked saving it.");
    }
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, persistenceError }),
    [theme, setTheme, persistenceError],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
