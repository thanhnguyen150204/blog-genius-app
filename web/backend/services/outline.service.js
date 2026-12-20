import { GENERATE_OUTLINE_PROMPT } from "../../graphql/constants/prompts/outlinePrompts.js";
import { generateAiContent, logAiModelUsed } from "./geminiClient.service.js";
import { isFaqSectionGroup } from "../../shared/faq.js";

export { isFaqHeadingTitle, isFaqSectionGroup } from "../../shared/faq.js";

export const MAX_BODY_H2_SECTIONS = 10;
export const MAX_H3_PER_BODY_H2 = 2;
export const MAX_TOTAL_BODY_H3 = 8;
export const MAX_FAQ_QUESTIONS = 8;

function clampCleanText(text = "", maxLen = 100) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,;:\-–—]+$/, "")
    .trim();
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

function buildDefaultFaqQuestions(brief = {}, isVi = false) {
  const topic = clampCleanText(
    brief.primary_keyword || brief.keyword || brief.title || (isVi ? "chủ đề này" : "this topic"),
    55
  );
  const briefFaqs = Array.isArray(brief.faq_questions)
    ? brief.faq_questions.map((q) => clampCleanText(q, 100)).filter(Boolean)
    : [];

  if (briefFaqs.length >= 5) {
    return briefFaqs.slice(0, MAX_FAQ_QUESTIONS).map((q) => (q.endsWith("?") ? q : `${q}?`));
  }

  const defaults = isVi
    ? [
        `Tiêu chí quan trọng nhất khi chọn ${topic} là gì?`,
        `Khi nào nên cân nhắc một lựa chọn khác?`,
        `Làm sao để kiểm tra lựa chọn có phù hợp với nhu cầu thực tế?`,
        `Người mới bắt đầu nên ưu tiên lựa chọn nào?`,
        `Có chi phí hoặc lưu ý nào cần kiểm tra trước khi quyết định?`,
      ]
    : [
        `What matters most when choosing ${topic}?`,
        `When should you consider an alternative?`,
        `How can you check that an option fits your needs?`,
        `Which option works best for first-time buyers?`,
        `Are there hidden costs or rules to check before deciding?`,
      ];

  const merged = [...briefFaqs];
  for (const d of defaults) {
    if (merged.length >= 5) break;
    if (!merged.some((m) => m.toLowerCase() === d.toLowerCase())) {
      merged.push(d);
    }
  }
  return merged.slice(0, MAX_FAQ_QUESTIONS).map((q) => (q.endsWith("?") ? q : `${q}?`));
}

export function normalizeOutlineSections(
  rawList = [],
  brief = {},
  { replaceGenericFaqHeading = false, preserveBodySections = false } = {}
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

  const strippedList = validRaw.filter((item, idx) => {
    if (idx === 0 && item.level === "h1") {
      return false;
    }
    if (item.level === "h1" && cleanPostTitle && item.title.toLowerCase() === cleanPostTitle) {
      return false;
    }
    return true;
  });

  const groups = [];
  for (const item of strippedList) {
    const level = item.level === "h1" ? "h2" : item.level;
    if (level === "h2" || groups.length === 0) {
      groups.push({
        title: item.title,
        description: item.description,
        isFaq: item.markedFaq,
        children: [],
      });
    } else {
      groups[groups.length - 1].children.push({
        title: item.title,
        description: item.description,
      });
    }
  }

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

  const trimmedBodyGroups = preserveBodySections ? bodyGroups : bodyGroups.slice(0, MAX_BODY_H2_SECTIONS);
  let bodyH3Total = 0;
  const finalSections = [];

  for (const g of trimmedBodyGroups) {
    finalSections.push({
      level: "h2",
      title: clampCleanText(g.title, 105),
      description: g.description,
    });

    const allowedHere = Math.min(MAX_H3_PER_BODY_H2, MAX_TOTAL_BODY_H3 - bodyH3Total);
    const keptChildren = preserveBodySections ? g.children : g.children.slice(0, Math.max(0, allowedHere));
    for (const child of keptChildren) {
      bodyH3Total += 1;
      finalSections.push({
        level: "h3",
        title: clampCleanText(child.title, 105),
        description: child.description,
      });
    }
  }

  if (brief.includeFaq !== false) {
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

export async function generateOutlineService(brief = {}, request = generateAiContent) {
  const startedAt = Date.now();
  const prompt = GENERATE_OUTLINE_PROMPT(brief);
  const { text: rawContent, provider, model } = await request({
    contents: prompt,
    systemInstruction:
      'Return only a JSON object with a non-empty "outline" array of sections.',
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

  if (!normalized.some((item) => item.level === "h2" && !item.isFaqSection)) {
    throw new Error(String(brief.language || "").toLowerCase().startsWith("vi")
      ? "AI chưa tạo được dàn ý có nội dung chính. Vui lòng thử lại."
      : "The generated outline has no body sections. Please try again.");
  }

  logAiModelUsed("Outline", {
    provider,
    model,
    elapsedMs: Date.now() - startedAt,
    extra: `sections=${normalized.length} (h2=${normalized.filter((s) => s.level === "h2").length}, h3=${normalized.filter((s) => s.level === "h3" && !s.isFaqQuestion).length}, faqQ=${normalized.filter((s) => s.isFaqQuestion).length})`,
  });

  return normalized;
}
