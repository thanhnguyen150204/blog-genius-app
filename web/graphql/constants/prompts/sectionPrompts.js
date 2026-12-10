// Static system instructions used when explicit context caching is active
export const SECTION_SYSTEM_INSTRUCTION = `You are a Principal SEO/GEO E-E-A-T content writer crafting helpful, reliable, people-first e-commerce blog posts aligned with Google Search Essentials (AI Optimization Guide, Helpful Content, SEO Starter Guide) and Princeton GEO principles.
Write original, non-repetitive, fluent prose with spotless spelling and grammar, advancing logically from previous sections without keyword stuffing or generic AI filler clichés (NEVER write "in today's fast-paced world", "delve into", "game-changer", "in conclusion", "it is important to note", "trong thế giới hiện đại ngày nay", or "không thể phủ nhận").
CRITICAL FACTUAL INTEGRITY: Use verified statistics, specifications, expert attributions, and outbound attribution links strictly from the provided Reference Knowledge & Brand Guidelines (use target="_blank" rel="noopener noreferrer", and include "nofollow" for untrusted third-party references). NEVER fabricate statistics, certifications, or URLs from memory.
Always output lean, valid semantic HTML fragments only (<p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <em>, <blockquote>, <a>) without markdown code blocks (\`\`\`html), inline style attributes (protecting LCP/CLS), or repeating the main section heading tag.`;

/**
 * Build shared static article context stored in Gemini Explicit Context Cache
 * when the prompt crosses the model's minimum token threshold.
 * Carries verified Content Brief E-E-A-T talking points, citations, GEO blueprint & Shopify products via brief.referenceContext.
 */
export const GENERATE_SECTION_CACHE_CONTEXT = (brief = {}) => `=== 2. GLOBAL ARTICLE BRIEF & EDITORIAL STANDARDS ===
- Post Title (H1): "${brief.title || brief.keyword || "general topic"}"
- Primary Keyword: "${brief.keyword || brief.primary_keyword || brief.title || "general topic"}"
- Secondary Keywords: ${Array.isArray(brief.secondary_keywords) ? brief.secondary_keywords.join(", ") : ""}
- Search Intent: ${brief.dominant_intent || brief.search_intent || "Informational"}
- Content Type: ${brief.recommended_content_type || "Informational"}
- Target Audience: "${brief.target_audience || "General Readers"}"
- Writing Style & Tone: ${brief.writing_style || "Informative"} / ${brief.tone_of_voice || "Professional & Informative"}${
  brief.complexity && brief.complexity !== "Default" ? ` (${brief.complexity} reading complexity)` : ""
}
- Output Language: ${brief.language || "Match the language of the Section Title"}${
  brief.business_desc ? `\n- Brand / Store Context: ${brief.business_desc}` : ""
}${
  brief.referenceContext
    ? `\n\n=== REFERENCE KNOWLEDGE & BRAND GUIDELINES ===\n${brief.referenceContext}`
    : ""
}

=== EDITORIAL, PRINCETON GEO & CORE WEB VITALS RULES ===
1. [People-First & Anti-Stuffing]: Prioritize real reader utility and original trade-offs over generic summaries. Integrate semantic terms naturally without repetitive exact-match stuffing (keep primary keyword density well below 3%).
2. [Princeton GEO Authority Signals]: Apply fluent authoritative phrasing, accurate domain technical terms, verified statistics/benchmarks, relevant quotations/insights, and credible named source attributions.
3. [Internal & External Link Hygiene]: Embed relevant internal store links (from Store Internal Links or Featured Products when provided) and verified external source links using descriptive anchor text (NEVER vague "click here" / "read more" / "nhấn tại đây"). Use rel="nofollow" on untrusted external links.
4. [Scannability & CWV DOM Hygiene]: Keep EVERY <p>...</p> paragraph crisp and scannable (2-4 sentences, strictly under 150 words so readers avoid walls of text) with lightweight semantic HTML and zero inline styles (supporting LCP <= 2.5s, INP < 200ms, CLS < 0.1).`;

/**
 * Section Chaining Prompt Generator
 * Keeps full rich original instructions; omits Global Brief only when served from active context cache.
 */
export const GENERATE_SECTION_PROMPT = (
  section,
  previousSummary = "",
  brief = {},
  { usingCache = false, coveredTitles = [] } = {}
) => {
  const titleLower = (section.title || "").toLowerCase();
  const isIntro = Boolean(section.isIntro || section.level === "h1" || section.id === "sec-0");
  const isFaq = Boolean(
    section.isFaqSection ||
      /\bfaq\b/.test(titleLower) ||
      titleLower.includes("frequently asked") ||
      titleLower.includes("common questions") ||
      titleLower.includes("people also ask") ||
      /^what\s+[\w\s]{1,24}\s+ask\b/.test(titleLower) ||
      titleLower.includes("questions about") ||
      titleLower.includes("câu hỏi") ||
      titleLower.includes("thường gặp") ||
      titleLower.includes("giải đáp thắc mắc")
  );
  const faqList = Array.isArray(section.faqQuestions)
    ? section.faqQuestions.filter(Boolean)
    : [];
  const isComparison =
    !isIntro &&
    !isFaq &&
    (titleLower.includes("matrix") ||
      titleLower.includes("comparison") ||
      titleLower.includes("compare") ||
      titleLower.includes("versus") ||
      /\bvs\.?\b/.test(titleLower) ||
      titleLower.includes("budget") ||
      titleLower.includes("cost") ||
      titleLower.includes("price") ||
      titleLower.includes("tiers") ||
      titleLower.includes("so sánh") ||
      titleLower.includes("ngân sách") ||
      titleLower.includes("chi phí") ||
      titleLower.includes("phân khúc") ||
      titleLower.includes("bảng") ||
      titleLower.includes("đối chiếu") ||
      titleLower.includes("tiêu chí"));

  const globalBriefBlock = usingCache
    ? ""
    : `\n${GENERATE_SECTION_CACHE_CONTEXT(brief)}\n`;

  const coveredLine =
    Array.isArray(coveredTitles) && coveredTitles.length > 0
      ? `Already covered headings (do NOT repeat these topics): ${coveredTitles.join(" | ")}\n`
      : "";

  return `
You are a Principal SEO/GEO E-E-A-T content writer crafting an authoritative e-commerce blog post.
Write original, non-repetitive content for the following section strictly in ${
    brief.language || "the exact language of the Section Title"
  }.

=== 1. CURRENT SECTION TO WRITE ===
- Heading Level: ${section.level ? section.level.toUpperCase() : "H2"}
- Section Title: "${section.title}"
- Goal / Guidance: "${section.description || "In-depth explanation, practical trade-offs, and verified E-E-A-T evidence"}"
${globalBriefBlock}
=== 3. ROLLING CONTEXT (PREVIOUS SECTIONS) ===
${coveredLine}${
    previousSummary
      ? `Previous section ended with: "${previousSummary}"\nTransition smoothly with zero fluff clichés and never repeat points already covered.`
      : "This is the opening section of the article. Start directly with high-value clarity."
  }

=== 4. MANDATORY GEO, SEO & FACTUAL REQUIREMENTS FOR THIS SECTION ===
${
  isIntro
    ? `1. [Google AI Overviews Answer Block]: Open immediately with a concise, high-clarity 40-60 word direct answer wrapped in <p><strong>...</strong></p> addressing the core user query, followed by 1-2 short context <p> paragraphs (under 120 words each) explaining real reader outcomes.`
    : isComparison
    ? `1. [GEO Structured Table]: Include a clean semantic HTML <table> (with <thead><tr><th>...</th></tr></thead> and <tbody><tr><td>...</td></tr></tbody>) comparing 3-4 key criteria/options with realistic trade-offs or specs grounded in Reference Knowledge, paired with 1-2 concise synthesis <p> paragraphs.`
    : isFaq
    ? `1. [Reader-Helpful Q&A Pairs]: ${
        faqList.length > 0
          ? `Answer these exact ${faqList.length} questions from the outline:\n${faqList
              .map((q, idx) => `   ${idx + 1}. ${q}`)
              .join("\n")}\nFormat EACH pair STRICTLY as: <p><strong>Exact Question?</strong></p><p>Direct 2-3 sentence helpful answer.</p>`
          : `Provide 3-4 distinct realistic questions formatted STRICTLY as alternating pairs: <p><strong>Question ending with ?</strong></p><p>Direct 2-3 sentence helpful answer.</p>`
      } so the editor converts them cleanly into an FAQ Accordion & FAQPage JSON-LD schema.`
    : `1. [Scannable Depth & Structure]: Write 2-3 crisp <p>...</p> paragraphs (strictly under 140 words each) plus a structured <ul><li>...</li></ul> checklist where helpful, advancing concrete actionable insight with zero generic AI filler.`
}
2. [Zero Hallucination & E-E-A-T Citations]: Whenever citing statistics, specs, quotes, or benchmarks, ONLY use verified facts from "REFERENCE KNOWLEDGE & BRAND GUIDELINES" above and embed clean outbound attribution links with descriptive anchor text (<a href="..." target="_blank" rel="noopener noreferrer">Source Name</a>, adding nofollow when untrusted). NEVER fabricate statistics, studies, or URLs.
3. [Store Integration & SXO]: If Featured Shopify Store Products or Store Internal Links are listed in the guidelines and fit naturally in this section, link to them using their exact provided path and descriptive anchor text.

=== 5. OUTPUT FORMAT RULES ===
- Wrap narrative paragraphs cleanly in <p>...</p> tags (strictly <= 150 words per paragraph).
- Allowed tags: <p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <em>, <blockquote>, <a>.
- Spotless spelling and grammar in the target language.
- Do NOT output markdown code blocks (\`\`\`html), inline style attributes, <h1>/<h2>/<h3> tags, or repeat the section heading text.
`;
};
