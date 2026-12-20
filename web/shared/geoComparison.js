export function findGeoComparison({ title = "", h1 = "", keyword = "" }) {
  const input = [title, h1, keyword].join(" ");
  const match = /\b(best|top|vs\.?|versus|compare|comparison|review|reviews|alternative|alternatives)\b/i.exec(input)
    || /(so\s+sánh|tốt\s+nhất|đánh\s+giá|nên\s+chọn|top\s+\d+)/i.exec(input);
  if (!match) return null;
  const field = match.index < title.length ? "title"
    : match.index < title.length + 1 + h1.length ? "h1" : "keyword";
  return { field, term: match[0].replace(/\s+/g, " ") };
}
