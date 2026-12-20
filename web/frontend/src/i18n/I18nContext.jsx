import { createContext, useContext, useRef, useState, useEffect, useCallback, useMemo } from "react";
import { Spinner } from "@shopify/polaris";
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

function readLocale() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "vi" ? "vi" : "en";
  } catch {
    return "en";
  }
}

function createTranslations(locale) {
  const messages = MESSAGES[locale];
  return {
    locale,
    isVi: locale === "vi",
    t(key, fallbackOrVars, maybeVars) {
      const vars = typeof fallbackOrVars === "object" && fallbackOrVars ? fallbackOrVars : maybeVars;
      const raw = getByPath(messages, key) ?? getByPath(MESSAGES.en, key);
      if (typeof raw === "string") return interpolate(raw, vars);
      return typeof fallbackOrVars === "string" ? interpolate(fallbackOrVars, vars) : key;
    },
    tHint(ruleKey, fallback = "") {
      if (!ruleKey) return fallback;
      const translated = getByPath(messages, `seoPanel.hints.${ruleKey}`);
      return typeof translated === "string" && translated.trim() ? translated : fallback;
    },
  };
}

const I18nContext = createContext(null);

export function I18nProvider({ children, embedded = false }) {
  const [locale, setLocaleState] = useState(readLocale);
  const [ready, setReady] = useState(false);
  const pending = useRef(null);

  const setLocale = useCallback(async (nextLocale, { persist = true } = {}) => {
    if (persist) pending.current?.abort();
    const valid = nextLocale === "vi" ? "vi" : "en";
    setLocaleState(valid);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch {
      // Storage may be unavailable inside an iframe.
    }
    if (persist) {
      try {
        await fetch("/api/shop/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appLanguage: valid }),
        });
      } catch {
        // Keep the local preference if saving fails.
      }
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => setReady(true), 2000);
    const loadStoreLanguage = async () => {
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      const { signal } = controller;
      try {
        const headers = {};
        if (embedded && typeof window.shopify?.idToken === "function") {
          try {
            const token = await window.shopify.idToken();
            if (token) headers.Authorization = `Bearer ${token}`;
          } catch {
            // App Bridge can also authenticate the same-origin fetch.
          }
        }
        if (signal.aborted) return;
        const res = await fetch("/api/shop/settings", { signal, headers });
        const data = res.ok ? await res.json() : null;
        const language = data?.settings?.appLanguage;
        if (!signal.aborted && (language === "vi" || language === "en")) {
          setLocale(language, { persist: false });
        }
      } catch {
        // Keep the saved locale when store settings are unavailable.
      } finally {
        if (!signal.aborted) {
          window.clearTimeout(timeout);
          setReady(true);
        }
      }
    };
    loadStoreLanguage();
    window.addEventListener("bloggenius:shop-updated", loadStoreLanguage);
    return () => {
      pending.current?.abort();
      window.clearTimeout(timeout);
      window.removeEventListener("bloggenius:shop-updated", loadStoreLanguage);
    };
  }, [embedded, setLocale]);

  const value = useMemo(() => ({ ...createTranslations(locale), setLocale }), [locale, setLocale]);

  if (!ready) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <Spinner accessibilityLabel={value.t("common.loading")} />
      </div>
    );
  }

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  return context ?? { ...createTranslations(readLocale()), setLocale: () => {} };
}
