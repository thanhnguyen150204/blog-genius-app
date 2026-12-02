// web/graphql/constants/prompts/titlePrompts.js

export const TITLE_SYSTEM_PROMPT =
  "Bạn là chuyên gia SEO & GEO viết Google Title Link bài blog thương mại điện tử: mô tả trung thực giá trị hữu ích, tự nhiên, không nhồi nhét hay lặp từ khóa, dài 32-55 ký tự (cộng tên cửa hàng vẫn <= 600px). Chỉ xuất đúng 1 dòng tiêu đề, không giải thích, không mở đầu.";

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
        "Nhiệm vụ: Viết lại Google Title Link chuẩn SEO (32-52 ký tự để cộng thêm ' - StoreName' vẫn dưới ~600px; nêu đúng giá trị cốt lõi, đặt từ khóa chính tự nhiên ở phần đầu, tránh nhồi nhét, lặp từ hay giật tít sai sự thật).",
        `Tiêu đề gốc: "${currentTitle}"`,
        `Từ khóa chính: "${keyword}"`,
        secText ? `Từ khóa phụ ngữ nghĩa: ${secText}` : "",
        contentSummary ? `Tóm tắt: ${contentSummary.slice(0, 200)}` : "",
        angleHint ? `Phong cách tiếp cận: ${angleHint}` : "",
        `Giọng văn: ${toneOfVoice}`,
        "Chỉ xuất DUY NHẤT 1 dòng tiêu đề hoàn chỉnh.",
      ]
        .filter(Boolean)
        .join("\n");
    }

    return [
      "Task: Rewrite the Google Title Link cleanly (strictly 32-52 characters so storefront brand suffix stays <= 600px; reflect real article value accurately, place primary topic early without keyword stuffing, duplicate words, or misleading clickbait).",
      `Original title: "${currentTitle}"`,
      `Primary keyword: "${keyword}"`,
      secText ? `Semantic secondary terms: ${secText}` : "",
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
      "Nhiệm vụ: Tạo 1 Google Title Link bài blog rõ ràng, hữu ích cho người đọc và chuẩn SEO & GEO.",
      `Từ khóa chính: "${keyword}"`,
      secText ? `Từ khóa phụ ngữ nghĩa: ${secText}` : "",
      "Ngôn ngữ: Vietnamese",
      angleHint ? `Phong cách tiếp cận: ${angleHint}` : "",
      `Giọng văn: ${toneOfVoice}`,
      "Chỉ xuất 1 dòng tiêu đề duy nhất (32-55 ký tự), nêu đúng trọng tâm bài viết, chứa từ khóa chính tự nhiên (không nhồi nhét hay lặp từ).",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    "Task: Write 1 helpful, people-first Google Title Link containing the primary keyword naturally.",
    `Primary keyword: "${keyword}"`,
    secText ? `Semantic secondary terms: ${secText}` : "",
    angleHint ? `Style angle: ${angleHint}` : "",
    `Language: ${language}`,
    `Tone: ${toneOfVoice}`,
    "Requirements: 32-55 characters (concise for SERP pixel width), accurate without keyword stuffing or clickbait. Output ONLY 1 title line with no explanation.",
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
  const maxTarget = params.mode === "optimize-seo" ? 52 : 55;

  return `${GENERATE_SINGLE_TITLE_PROMPT(params)}

Instead of 1 title, return ONLY a valid JSON object with ${requestedCount} diverse, distinct-angle Google Title Link candidates in "${params.language || "English(US)"}" (each 32-${maxTarget} characters long, zero keyword stuffing, naturally covering "${params.keyword}"):
{
  "titles": [
${placeholders}
  ]
}`;
}
