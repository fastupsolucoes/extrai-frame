import { createContext, useContext } from "react";
import type { SupportedLanguage } from "@/i18n";

export type ThemeMode = "light" | "dark" | "system";

export interface UserPreferences {
  theme: ThemeMode;
  uiLanguage: SupportedLanguage;
  exportLanguage: SupportedLanguage;
  customFfmpegPath: string;
  customFfprobePath: string;
}

export interface PreferencesContextValue {
  preferences: UserPreferences;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemeMode) => void;
  toggleLightDark: () => void;
  setUiLanguage: (lang: SupportedLanguage) => void;
  setExportLanguage: (lang: SupportedLanguage) => void;
  setCustomMediaPaths: (ffmpegPath: string, ffprobePath: string) => void;
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(
  null
);

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return ctx;
}
