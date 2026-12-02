import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import enUSCommon from "@/i18n/locales/en-US/common.json";
import ptBRCommon from "@/i18n/locales/pt-BR/common.json";

export type SupportedLanguage = "pt-BR" | "en-US";

export const DEFAULT_LANGUAGE: SupportedLanguage = "pt-BR";
export const SUPPORTED_LANGUAGES: readonly SupportedLanguage[] = [
  "pt-BR",
  "en-US",
];

const UI_LANGUAGE_STORAGE_KEY = "extraiframe.uiLanguage";

function readInitialLanguage(): SupportedLanguage {
  if (typeof window === "undefined") {
    return DEFAULT_LANGUAGE;
  }
  try {
    const stored = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    if (stored === "pt-BR" || stored === "en-US") {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  return DEFAULT_LANGUAGE;
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      "pt-BR": { common: ptBRCommon },
      "en-US": { common: enUSCommon },
    },
    lng: readInitialLanguage(),
    fallbackLng: DEFAULT_LANGUAGE,
    defaultNS: "common",
    ns: ["common"],
    interpolation: {
      escapeValue: false,
    },
  });
}

export function setInterfaceLanguage(lang: SupportedLanguage): Promise<unknown> {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage access errors.
    }
    document.documentElement.lang = lang;
  }
  return i18n.changeLanguage(lang);
}

export default i18n;
