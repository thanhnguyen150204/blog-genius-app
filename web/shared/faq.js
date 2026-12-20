export function isFaqHeadingTitle(title = "") {
  const lower = String(title || "").toLowerCase().trim();
  return (
    /\bfaqs?\b/.test(lower) ||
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

export function getFaqItems(block, htmlToText) {
  if (block?.type !== "faq" && block?.type !== "faq-accordion") return [];
  const items = Array.isArray(block.items) ? block.items : [block];
  const fieldText = (item, field) => {
    const html = item?.[field + "Html"];
    return String(html ? htmlToText(html) : item?.[field] ?? "").replace(/\s+/g, " ").trim();
  };
  return items
    .map((item) => ({
      question: fieldText(item, "question"),
      answer: fieldText(item, "answer"),
      questionHtml: item?.questionHtml,
      answerHtml: item?.answerHtml,
    }))
    .filter(({ question, answer }) => question && answer);
}

export function buildFaqSchema(items) {
  if (!items.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}
