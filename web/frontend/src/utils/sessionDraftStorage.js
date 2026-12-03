/**
 * Safe browser session/local storage helpers for preserving workspace drafts across page reloads.
 */
export function loadSessionDraft(storageKey, fallback = null) {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveSessionDraft(storageKey, value, fallbackValue = null) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    if (fallbackValue !== null) {
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(fallbackValue));
      } catch {
        // Ignore storage quota or private-mode restrictions
      }
    }
  }
}

export function loadLocalSetting(key, fallback = "") {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
