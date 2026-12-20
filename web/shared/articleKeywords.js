// The editor accepts comma-separated keywords. Older blogs sometimes stored the
// entire editor string as the first element of the keywords array.
export function articleKeywords(value) {
  const list = Array.isArray(value) ? value : [value];
  return [...new Set(list.flatMap((item) => typeof item === "string" ? item.split(",") : [])
    .map((item) => item.trim()).filter(Boolean))];
}

export const primaryKeywordOf = (value) => articleKeywords(value)[0] || "";

export function selectArticleTitle({ title, seoTitle, keyword }) {
  const focus = primaryKeywordOf(keyword).toLowerCase();
  const candidates = [seoTitle, title].map((item) => String(item || "").trim());
  return candidates.find((item) => item.length >= 30 && item.length <= 70 &&
    item.toLowerCase().includes(focus)) || "";
}
