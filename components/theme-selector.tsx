"use client";

import { useTheme } from "@/components/theme-provider";

export function ThemeSelector({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme, persistenceError } = useTheme();

  function chooseTheme(value: string) {
    if (value === "light" || value === "dark" || value === "hacker") {
      setTheme(value);
    }
  }

  return (
    <label className={`theme-selector${compact ? " theme-selector-compact" : ""}`}>
      <span className="theme-selector-label">Theme</span>
      <select
        aria-label="Choose theme"
        onChange={(event) => chooseTheme(event.currentTarget.value)}
        value={theme}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="hacker">Hacker</option>
      </select>
      {persistenceError && (
        <span aria-live="polite" className="theme-persistence-error">
          {persistenceError}
        </span>
      )}
    </label>
  );
}
