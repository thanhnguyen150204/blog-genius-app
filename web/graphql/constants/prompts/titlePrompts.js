// web/graphql/constants/prompts/titlePrompts.js

/**
 * Official Google Search Central reference for Title Links:
 * https://developers.google.com/search/docs/appearance/title-link
 */
export const GOOGLE_TITLE_LINK_DOC_URL =
  "https://developers.google.com/search/docs/appearance/title-link";

export const TITLE_SYSTEM_PROMPT = [
  "You are an expert e-commerce SEO Title specialist writing Google Title Links.",
  "Core rules:",
  "1) Be accurate and descriptive of the article's real content (avoid vague wording or misleading clickbait).",
  "2) Place the primary keyword naturally near the beginning; NEVER stuff keywords, repeat terms, or add generic boilerplate.",
  "3) Stay concise for SERP display (~600px max) and aligned with the main H1 so Google does not rewrite your title link.",
  "Output ONLY 1 complete title line in the requested Language—no quotes, no numbering, no explanation, and no URLs.",
].join(" ");

function normalizeOutputLanguage(language = "English(US)") {
  const raw = String(language || "").trim();
  const lower = raw.toLowerCase();
  if (!raw || lower === "en" || lower.startsWith("en-")) return "English(US)";
  if (lower === "vi" || lower.startsWith("vi-") || lower.includes("viet")) {
    return "Vietnamese";
  }
  return raw;
}

export function GENERATE_SINGLE_TITLE_PROMPT({
  keyword = "",
  secondaryKeywords = [],
  language = "English(US)",
  toneOfVoice = "Professional",
  mode = "create",
  currentTitle = "",
  contentSummary = "",
  angleHint = "",
} = {}) {
  const secText = Array.isArray(secondaryKeywords) && secondaryKeywords.length > 0
    ? secondaryKeywords.slice(0, 3).join(", ")
    : "";
  const outputLanguage = normalizeOutputLanguage(language);

  if (mode === "optimize-h1" && currentTitle) {
    return [
      "Task: Rewrite the article's main H1 headline per Google Title Link best practices: strictly 35-65 characters (<= 70 max), clear and specific, primary keyword placed naturally early, no keyword stuffing, repetition, or vague boilerplate.",
      `Original H1: "${currentTitle}"`,
      `Primary keyword: "${keyword}"`,
      secText ? `Related terms: ${secText}` : "",
      contentSummary ? `Summary: ${contentSummary.slice(0, 200)}` : "",
      angleHint ? `Style angle: ${angleHint}` : "",
      `Output language: ${outputLanguage}`,
      `Tone: ${toneOfVoice}`,
      `Output ONLY 1 complete H1 title line in ${outputLanguage} without quotes or commentary.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (mode === "optimize-seo" && currentTitle) {
    return [
      "Task: Rewrite the SEO <title> tag per Google Title Link guidelines: strictly 32-52 characters (leaving headroom for ' - StoreName' under ~600px), concise and descriptive, primary keyword placed naturally early without stuffing or repetition.",
      `Original title: "${currentTitle}"`,
      `Primary keyword: "${keyword}"`,
      secText ? `Related terms: ${secText}` : "",
      contentSummary ? `Summary: ${contentSummary.slice(0, 200)}` : "",
      angleHint ? `Style angle: ${angleHint}` : "",
      `Output language: ${outputLanguage}`,
      `Tone: ${toneOfVoice}`,
      `Output ONLY 1 complete SEO title line in ${outputLanguage} without quotes or commentary.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    "Task: Write 1 clear, engaging blog title following Google Title Link guidelines (descriptive, specific, primary keyword placed naturally early, zero keyword stuffing or boilerplate).",
    `Primary keyword: "${keyword}"`,
    secText ? `Related terms: ${secText}` : "",
    angleHint ? `Style angle: ${angleHint}` : "",
    `Output language: ${outputLanguage}`,
    `Tone: ${toneOfVoice}`,
    `Requirements: strictly 32-55 characters (~600px SERP-safe). Output ONLY 1 title line in ${outputLanguage} with no explanation.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function GENERATE_TITLES_CLOUD_JSON_PROMPT(params = {}) {
  const requestedCount = Math.max(1, Math.min(10, Number(params.count) || 5));
  const placeholders = Array.from({ length: requestedCount }, (_, i) => `    "Candidate title ${i + 1}"`).join(",\n");
  const outputLanguage = normalizeOutputLanguage(params.language);
  const isSeoMode = params.mode === "optimize-seo";
  const isH1Mode = params.mode === "optimize-h1";
  const maxTarget = isSeoMode ? 52 : isH1Mode ? 65 : 55;
  const budgetNote = isSeoMode
    ? "Leave room for Shopify ' - StoreName' suffix so rendered <title> stays <= 600px."
    : isH1Mode
    ? "Keep each H1 headline <= 65 chars (strict max 70) and consistent with <title>."
    : "Keep concise (32-55 chars) so Google displays the full Title Link without truncation.";

  return `${GENERATE_SINGLE_TITLE_PROMPT(params)}

Google Title Link Rules (${GOOGLE_TITLE_LINK_DOC_URL}):
- Descriptive & concise (~600px SERP limit); avoid vague text, repetitive boilerplate, or clickbait.
- Natural primary keyword placement early without keyword stuffing.
- Consistent with page topic/H1 so Google preserves the Title Link.
- ${budgetNote}

Instead of 1 title, return ONLY a valid JSON object with ${requestedCount} distinct-angle title candidates in "${outputLanguage}" (each 32-${maxTarget} characters long, zero URLs/markdown, naturally covering "${params.keyword}"):
{
  "titles": [
${placeholders}
  ]
}`;
}
