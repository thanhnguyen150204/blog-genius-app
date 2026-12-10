import { GENERATE_OUTLINE_PROMPT } from "../../graphql/constants/prompts/outlinePrompts.js";
import { generateAiContent, logAiModelUsed } from "./geminiClient.service.js";

export const MAX_BODY_H2_SECTIONS = 5;
export const MAX_H3_PER_BODY_H2 = 2;
export const MAX_TOTAL_BODY_H3 = 8;
export const MAX_FAQ_QUESTIONS = 4;

function clampCleanText(text = "", maxLen = 100) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,;:\-–—]+$/, "")
    .trim();
}

export function isFaqHeadingTitle(title = "") {
  const lower = String(title || "").toLowerCase().trim();
  return (
    /\bfaq\b/.test(lower) ||
    lower.includes("frequently asked") ||
    lower.includes("common questions") ||
    lower.includes("people also ask") ||
    /^what\s+(?:do|should)\s+[\w\s]{1,28}\s+(?:ask|know\s+before)\b/.test(lower) ||
    /^what\s+[\w\s]{1,24}\s+ask\b/.test(lower) ||
    lower.includes("questions about") ||
    lower.includes("câu hỏi thường gặp") ||
    lower.includes("câu hỏi phổ biến") ||
    lower.includes("giải đáp thắc mắc") ||
    lower.includes("thắc mắc thường gặp") ||
    lower.includes("thường thắc mắc gì") ||
    lower.includes("thường hỏi gì") ||
    lower.includes("cần biết thêm gì trước khi")
  );
}

function isLiteralGenericFaqTitle(title = "") {
  const lower = String(title || "")
    .toLowerCase()
    .replace(/[():\-–—?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (
    lower === "faq" ||
    lower === "faqs" ||
    lower === "frequently asked questions" ||
    lower === "frequently asked questions faq" ||
    lower === "câu hỏi thường gặp" ||
    lower === "câu hỏi thường gặp faq"
  );
}

function buildNaturalFaqHeading(brief = {}, isVi = false) {
  const topic = clampCleanText(
    brief.primary_keyword || brief.keyword || brief.title || (isVi ? "chủ đề này" : "this topic"),
    52
  );
  return isVi
    ? `Cần biết thêm gì trước khi chọn ${topic}?`
    : `What should you know before choosing ${topic}?`;
}

/**
 * Detect whether a grouped H2 + children represents the final Q&A / FAQ block:
 * - Explicit AI marker (`sectionType === "faq"` or `isFaqSection`)
 * - Natural or standard Q&A heading match (`isFaqHeadingTitle`)
 * - Structural signature: >= 2 children where >= 70% end with "?"
 */
export function isFaqSectionGroup(group = {}) {
  if (!group) return false;
  if (group.isFaq) return true;
  if (isFaqHeadingTitle(group.title)) return true;
  const kids = Array.isArray(group.children) ? group.children : [];
  if (kids.length >= 2) {
    const qCount = kids.filter((c) => String(c.title || c || "").trim().endsWith("?")).length;
    if (qCount >= 2 && qCount / kids.length >= 0.7) {
      return true;
    }
  }
  return false;
}

function buildDefaultFaqQuestions(brief = {}, isVi = false) {
  const topic = clampCleanText(
    brief.primary_keyword || brief.keyword || brief.title || (isVi ? "chủ đề này" : "this topic"),
    55
  );
  const briefFaqs = Array.isArray(brief.faq_questions)
    ? brief.faq_questions.map((q) => clampCleanText(q, 100)).filter(Boolean)
    : [];

  if (briefFaqs.length >= 3) {
    return briefFaqs.slice(0, MAX_FAQ_QUESTIONS).map((q) => (q.endsWith("?") ? q : `${q}?`));
  }

  const defaults = isVi
    ? [
        `Tiêu chí quan trọng nhất khi chọn ${topic} là gì?`,
        `Người mới bắt đầu nên ưu tiên lựa chọn nào?`,
        `Có chi phí hoặc lưu ý nào cần kiểm tra trước khi quyết định?`,
      ]
    : [
        `What matters most when choosing ${topic}?`,
        `Which option works best for first-time buyers?`,
        `Are there hidden costs or rules to check before deciding?`,
      ];

  const merged = [...briefFaqs];
  for (const d of defaults) {
    if (merged.length >= 3) break;
    if (!merged.some((m) => m.toLowerCase() === d.toLowerCase())) {
      merged.push(d);
    }
  }
  return merged.slice(0, MAX_FAQ_QUESTIONS).map((q) => (q.endsWith("?") ? q : `${q}?`));
}

/**
 * Enforce strict, balanced SEO/GEO/AEO heading rules on any outline array:
 * - No H1 inside outline (Post Title is the single H1 on page & Shopify theme)
 * - No skipped levels (H3 cannot appear before an H2)
 * - Balanced heading budget: <= 5 body H2s + 1 final Q&A H2 (= 5–6 H2 total), <= 2 H3s per body H2 (<= 8 body H3s total)
 * - Guaranteed natural Q&A (FAQ) H2 at the very end with 3–4 concise question H3s
 * - Optional replacement of dry literal "Frequently Asked Questions" / "FAQ" titles during AI generation
 */
export function normalizeOutlineSections(
  rawList = [],
  brief = {},
  { replaceGenericFaqHeading = false } = {}
) {
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const cleanPostTitle = String(brief.title || brief.h1_title || "").trim().toLowerCase();

  const validRaw = (Array.isArray(rawList) ? rawList : [])
    .filter((item) => item && String(item.title || item.text || "").trim())
    .map((item) => {
      const rawLevel = String(item.level || "h2").toLowerCase().trim();
      const level = ["h1", "h2", "h3"].includes(rawLevel) ? rawLevel : "h2";
      const rawTitle = String(item.title || item.text || "")
        .replace(/^(?:h[1-3]\s*[:\-]\s*|heading\s*[1-3]\s*[:\-]\s*|#{1,3}\s+)/i, "")
        .replace(/\s+/g, " ")
        .trim();
      const description = String(item.description || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\(\s*\d+\s*[-–]?\s*\d*\s*(?:words?|từ)\s*\)\.?\s*/gi, "")
        .replace(/\s+/g, " ")
        .trim();
      const markedFaq = Boolean(
        item.isFaqSection ||
          String(item.sectionType || "").toLowerCase() === "faq"
      );
      return {
        level,
        title: clampCleanText(rawTitle, 105),
        description: clampCleanText(description, 180),
        markedFaq,
      };
    })
    .filter((item) => item.title.length > 0);

  // Drop a leading H1 if it simply repeats the Post Title (Post Title is already H1)
  const strippedList = validRaw.filter((item, idx) => {
    if (idx === 0 && item.level === "h1") {
      return false;
    }
    if (item.level === "h1" && cleanPostTitle && item.title.toLowerCase() === cleanPostTitle) {
      return false;
    }
    return true;
  });

  // Group into H2 buckets (converting stray H1 to H2, promoting orphan leading H3 to H2)
  const groups = [];
  for (const item of strippedList) {
    const level = item.level === "h1" ? "h2" : item.level;
    if (level === "h2" || groups.length === 0) {
      groups.push({
        title: item.title,
        description: item.description,
        isFaq: Boolean(item.markedFaq || isFaqHeadingTitle(item.title)),
        children: [],
      });
    } else {
      groups[groups.length - 1].children.push({
        title: item.title,
        description: item.description,
      });
    }
  }

  // Re-evaluate structural Q&A detection now that children are attached
  const bodyGroups = [];
  let faqGroup = null;
  for (const g of groups) {
    if (isFaqSectionGroup(g)) {
      if (!faqGroup) {
        faqGroup = g;
      } else {
        faqGroup.children.push(...g.children);
      }
    } else {
      bodyGroups.push(g);
    }
  }

  // Enforce balanced budget on body groups (<= 5 body H2s, <= 2 H3s per H2, <= 8 body H3s total)
  const trimmedBodyGroups = bodyGroups.slice(0, MAX_BODY_H2_SECTIONS);
  let bodyH3Total = 0;
  const finalSections = [];

  for (const g of trimmedBodyGroups) {
    finalSections.push({
      level: "h2",
      title: clampCleanText(g.title, 105),
      description: g.description,
    });

    const allowedHere = Math.min(MAX_H3_PER_BODY_H2, MAX_TOTAL_BODY_H3 - bodyH3Total);
    const keptChildren = g.children.slice(0, Math.max(0, allowedHere));
    for (const child of keptChildren) {
      bodyH3Total += 1;
      finalSections.push({
        level: "h3",
        title: clampCleanText(child.title, 105),
        description: child.description,
      });
    }
  }

  // Always guarantee a natural topic-specific Q&A H2 section at the bottom with 3–4 concise question H3s
  let faqHeadingTitle = faqGroup?.title ? clampCleanText(faqGroup.title, 105) : "";
  if (!faqHeadingTitle || (replaceGenericFaqHeading && isLiteralGenericFaqTitle(faqHeadingTitle))) {
    faqHeadingTitle = buildNaturalFaqHeading(brief, isVi);
  }

  let faqChildren = (faqGroup?.children || [])
    .map((c) => clampCleanText(c.title, 105))
    .filter(Boolean)
    .slice(0, MAX_FAQ_QUESTIONS);

  if (faqChildren.length === 0 && faqGroup?.description) {
    faqChildren = faqGroup.description
      .split("|")
      .map((q) => clampCleanText(q, 105))
      .filter((q) => q.length >= 6)
      .slice(0, MAX_FAQ_QUESTIONS);
  }

  if (faqChildren.length === 0) {
    faqChildren = buildDefaultFaqQuestions(brief, isVi);
  }

  finalSections.push({
    level: "h2",
    title: faqHeadingTitle,
    description: faqChildren.join(" | "),
    isFaqSection: true,
  });

  for (const q of faqChildren) {
    finalSections.push({
      level: "h3",
      title: q.endsWith("?") ? q : `${q}?`,
      description: "",
      isFaqQuestion: true,
    });
  }

  return finalSections.map((sec, idx) => ({
    id: `sec-${idx + 1}`,
    level: sec.level,
    title: sec.title,
    description: sec.description || "",
    ...(sec.isFaqSection ? { isFaqSection: true } : {}),
    ...(sec.isFaqQuestion ? { isFaqQuestion: true } : {}),
  }));
}

/**
 * Generate structured question-driven blog outline (4–5 body H2 + 1 natural Q&A H2 at bottom)
 */
export async function generateOutlineService(brief = {}) {
  const startedAt = Date.now();
  const prompt = GENERATE_OUTLINE_PROMPT(brief);
  const { text: rawContent, provider, model } = await generateAiContent({
    contents: prompt,
    systemInstruction:
      'Return ONLY valid JSON. If returning a JSON object, wrap the array of sections under the "outline" key.',
    responseMimeType: "application/json",
    temperature: 0.55,
    timeoutMs: 35000,
  });

  let outlineArray = [];
  try {
    const cleaned = String(rawContent || "[]")
      .replace(/```(?:json)?|```/gi, "")
      .trim();
    const parsed = JSON.parse(cleaned || "[]");
    outlineArray = Array.isArray(parsed)
      ? parsed
      : parsed.outline || parsed.sections || Object.values(parsed)[0] || [];
  } catch (parseErr) {
    throw new Error("Failed to parse outline JSON: " + parseErr.message);
  }

  const normalized = normalizeOutlineSections(outlineArray, brief, {
    replaceGenericFaqHeading: true,
  });

  logAiModelUsed("Outline", {
    provider,
    model,
    elapsedMs: Date.now() - startedAt,
    extra: `sections=${normalized.length} (h2=${normalized.filter((s) => s.level === "h2").length}, h3=${normalized.filter((s) => s.level === "h3" && !s.isFaqQuestion).length}, faqQ=${normalized.filter((s) => s.isFaqQuestion).length})`,
  });

  return normalized;
}
