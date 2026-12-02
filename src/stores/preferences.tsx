import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_LANGUAGE,
  setInterfaceLanguage,
  type SupportedLanguage,
} from "@/i18n";
import {
  PreferencesContext,
  type PreferencesContextValue,
  type ThemeMode,
  type UserPreferences,
} from "@/stores/preferences-context";

const STORAGE_KEY = "extraiframe.preferences.v1";

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "dark",
  uiLanguage: DEFAULT_LANGUAGE,
  exportLanguage: DEFAULT_LANGUAGE,
  customFfmpegPath: "",
  customFfprobePath: "",
};

function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === "pt-BR" || value === "en-US";
}

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

function loadPreferences(): UserPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PREFERENCES;
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: isThemeMode(parsed.theme) ? parsed.theme : DEFAULT_PREFERENCES.theme,
      uiLanguage: isSupportedLanguage(parsed.uiLanguage)
        ? parsed.uiLanguage
        : DEFAULT_PREFERENCES.uiLanguage,
      exportLanguage: isSupportedLanguage(parsed.exportLanguage)
        ? parsed.exportLanguage
        : DEFAULT_PREFERENCES.exportLanguage,
      customFfmpegPath:
        typeof parsed.customFfmpegPath === "string"
          ? parsed.customFfmpegPath
          : "",
      customFfprobePath:
        typeof parsed.customFfprobePath === "string"
          ? parsed.customFfprobePath
          : "",
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function resolveDarkClass(theme: ThemeMode): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    resolveDarkClass("system")
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    mediaQuery.addEventListener("change", listener);
    return () => mediaQuery.removeEventListener("change", listener);
  }, []);

  const resolvedTheme: "light" | "dark" =
    preferences.theme === "system"
      ? systemPrefersDark
        ? "dark"
        : "light"
      : preferences.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolvedTheme === "dark");
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    void setInterfaceLanguage(preferences.uiLanguage);
  }, [preferences.uiLanguage]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage write failures in restricted environments.
    }
  }, [preferences]);

  const setTheme = useCallback((theme: ThemeMode) => {
    setPreferences((prev) => ({ ...prev, theme }));
  }, []);

  const toggleLightDark = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      theme:
        (prev.theme === "system"
          ? systemPrefersDark
            ? "dark"
            : "light"
          : prev.theme) === "dark"
          ? "light"
          : "dark",
    }));
  }, [systemPrefersDark]);

  const setUiLanguage = useCallback((uiLanguage: SupportedLanguage) => {
    setPreferences((prev) => ({ ...prev, uiLanguage }));
  }, []);

  const setExportLanguage = useCallback((exportLanguage: SupportedLanguage) => {
    setPreferences((prev) => ({ ...prev, exportLanguage }));
  }, []);

  const setCustomMediaPaths = useCallback(
    (customFfmpegPath: string, customFfprobePath: string) => {
      setPreferences((prev) => ({
        ...prev,
        customFfmpegPath: customFfmpegPath.trim(),
        customFfprobePath: customFfprobePath.trim(),
      }));
    },
    []
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      resolvedTheme,
      setTheme,
      toggleLightDark,
      setUiLanguage,
      setExportLanguage,
      setCustomMediaPaths,
    }),
    [
      preferences,
      resolvedTheme,
      setTheme,
      toggleLightDark,
      setUiLanguage,
      setExportLanguage,
      setCustomMediaPaths,
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}
