export const MAX_AUDIT_HTML_BYTES = 3 * 1024 * 1024;

export function normalizeInputUrl(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > 4096 || /[\r\n\t\\]/.test(raw)) return null;
  if (/^[a-z][\w+.-]*:\/\//i.test(raw) && !/^https?:\/\//i.test(raw)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        (!url.hostname.includes(".") && !url.hostname.startsWith("[")) ||
        url.hostname.endsWith(".local") || url.hostname.endsWith(".localhost")) return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

export function isAuditHtml(value) {
  if (typeof value !== "string" || !/<(?:html|head|body|main|article|h1|p)(?:\s|>)/i.test(value)) return false;
  return !/<title[^>]*>\s*(?:just a moment|verify you are human|access denied)\b/i.test(value.slice(0, 4000));
}
