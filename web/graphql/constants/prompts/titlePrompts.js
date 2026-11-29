// web/graphql/constants/prompts/titlePrompts.js

export const TITLE_SYSTEM_PROMPT =
  "Bạn là chuyên gia SEO & GEO viết tiêu đề bài blog thương mại điện tử tối ưu CTR và chuẩn độ dài Google SERP (30-65 ký tự). Chỉ xuất đúng 1 dòng tiêu đề, không giải thích, không mở đầu.";

function isVietnameseLanguage(language = "") {
  const lower = String(language || "").toLowerCase();
  return lower === "vi" || lower.includes("viet");
}

/**
 * Build single-title prompt for the fine-tuned model (or single-shot inference).
 */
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
  const isVi = isVietnameseLanguage(language);

  if (mode === "optimize-seo" && currentTitle) {
    if (isVi) {
      return [
        "Nhiệm vụ: Viết lại tiêu đề chuẩn SEO (30-65 ký tự, chứa từ khóa chính ngay phần đầu nếu hợp lý).",
        `Tiêu đề gốc: "${currentTitle}"`,
        `Từ khóa chính: "${keyword}"`,
        secText ? `Từ khóa phụ: ${secText}` : "",
        contentSummary ? `Tóm tắt: ${contentSummary.slice(0, 200)}` : "",
        angleHint ? `Phong cách tiếp cận: ${angleHint}` : "",
        `Giọng văn: ${toneOfVoice}`,
        "Chỉ xuất DUY NHẤT 1 dòng tiêu đề hoàn chỉnh.",
      ]
        .filter(Boolean)
        .join("\n");
    }

    return [
      "Task: Rewrite the blog post title to improve SEO Title score (strictly 30-65 characters, include primary keyword early).",
      `Original title: "${currentTitle}"`,
      `Primary keyword: "${keyword}"`,
      secText ? `Secondary keywords: ${secText}` : "",
      contentSummary ? `Summary: ${contentSummary.slice(0, 200)}` : "",
      angleHint ? `Style angle: ${angleHint}` : "",
      `Language: ${language}`,
      `Tone: ${toneOfVoice}`,
      "Output ONLY 1 complete title line without quotes or commentary.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (isVi) {
    return [
      "Nhiệm vụ: Tạo 1 tiêu đề bài blog hấp dẫn, chuẩn SEO & GEO.",
      `Từ khóa chính: "${keyword}"`,
      secText ? `Từ khóa phụ: ${secText}` : "",
      "Ngôn ngữ: Vietnamese",
      angleHint ? `Phong cách tiếp cận: ${angleHint}` : "",
      `Giọng văn: ${toneOfVoice}`,
      "Chỉ xuất 1 dòng tiêu đề duy nhất (35-65 ký tự), chứa từ khóa chính.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    "Task: Write 1 SEO blog post title containing the primary keyword.",
    `Primary keyword: "${keyword}"`,
    secText ? `Secondary keywords: ${secText}` : "",
    angleHint ? `Style angle: ${angleHint}` : "",
    `Language: ${language}`,
    `Tone: ${toneOfVoice}`,
    "Output ONLY 1 concise title line (35-65 characters), no explanation.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Structured JSON prompt for Cloud LLM fallback (returns diverse SEO candidates).
 */
export function GENERATE_TITLES_CLOUD_JSON_PROMPT(params = {}) {
  const requestedCount = Math.max(1, Math.min(10, Number(params.count) || 5));
  const placeholders = Array.from({ length: requestedCount }, (_, i) => `    "Candidate title ${i + 1}"`).join(",\n");

  return `${GENERATE_SINGLE_TITLE_PROMPT(params)}

Instead of 1 title, return ONLY a valid JSON object with ${requestedCount} diverse SEO-optimized title candidates in "${params.language || "English(US)"}" (each strictly 30-65 characters long and containing the primary keyword "${params.keyword}"):
{
  "titles": [
${placeholders}
  ]
}`;
}
