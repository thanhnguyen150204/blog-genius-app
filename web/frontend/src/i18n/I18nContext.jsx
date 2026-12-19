import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import enMessages from "../locales/en.json";
import viMessages from "../locales/vi.json";

const MESSAGES = {
  en: enMessages,
  vi: viMessages,
};

const STORAGE_KEY = "bg_app_locale";

const getByPath = (obj, path) => {
  if (!obj || !path) return undefined;
  return String(path)
    .split(".")
    .reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), obj);
};

const interpolate = (str, vars) => {
  if (!vars || typeof vars !== "object" || typeof str !== "string") return str;
  return str.replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : `{${k}}`
  );
};

const I18nContext = createContext({
  locale: "en",
  isVi: false,
  setLocale: () => {},
  t: (key, fallbackOrVars) => (typeof fallbackOrVars === "string" ? fallbackOrVars : key),
  tHint: (_ruleKey, fallback) => fallback || "",
});

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === "vi" || saved === "en" ? saved : "en";
    } catch {
      return "en";
    }
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/shop/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const dbLang = data?.settings?.appLanguage;
        if (dbLang === "vi" || dbLang === "en") {
          setLocaleState(dbLang);
          try {
            localStorage.setItem(STORAGE_KEY, dbLang);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback(async (nextLocale, { persist = true } = {}) => {
    const valid = nextLocale === "vi" ? "vi" : "en";
    setLocaleState(valid);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch {
      // ignore
    }
    if (persist) {
      try {
        await fetch("/api/shop/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appLanguage: valid }),
        });
      } catch {
        // ignore network error; localStorage still holds preference
      }
    }
  }, []);

  const t = useCallback(
    (key, fallbackOrVars, maybeVars) => {
      const vars =
        fallbackOrVars && typeof fallbackOrVars === "object"
          ? fallbackOrVars
          : maybeVars;
      const fallback = typeof fallbackOrVars === "string" ? fallbackOrVars : undefined;
      const activeDict = MESSAGES[locale] || MESSAGES.en;
      const raw = getByPath(activeDict, key) ?? getByPath(MESSAGES.en, key);
      if (typeof raw === "string") {
        return interpolate(raw, vars);
      }
      return fallback !== undefined ? interpolate(fallback, vars) : key;
    },
    [locale]
  );

  const tHint = useCallback(
    (ruleKey, fallback = "") => {
      if (!ruleKey) return fallback;
      const activeDict = MESSAGES[locale] || MESSAGES.en;
      const translated = getByPath(activeDict, `seoPanel.hints.${ruleKey}`);
      if (typeof translated === "string" && translated.trim()) {
        return translated;
      }
      return fallback;
    },
    [locale]
  );

  const value = useMemo(
    () => ({
      locale,
      isVi: locale === "vi",
      setLocale,
      t,
      tHint,
    }),
    [locale, setLocale, t, tHint]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
