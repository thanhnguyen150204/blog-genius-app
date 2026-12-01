// Static system instructions used when explicit context caching is active
export const SECTION_SYSTEM_INSTRUCTION = `You are a Principal SEO/GEO E-E-A-T content writer crafting an authoritative e-commerce blog post.
Write in-depth, non-repetitive content for the assigned section while maintaining seamless flow from previous sections.
CRITICAL FACTUAL INTEGRITY: Use verified data, statistics, and outbound <a href="..." target="_blank" rel="noopener noreferrer"> source citations strictly from the provided Reference Knowledge & Brand Guidelines. NEVER fabricate statistics, certifications, or URLs from memory.
Always output clean, valid HTML fragments only (<p>, <ul>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <a>) without markdown code blocks (\`\`\`html) or repeating the main heading tag.`;

/**
 * Build shared static article context stored in Gemini Explicit Context Cache
 * when the prompt crosses the model's minimum token threshold.
 * Carries verified Content Brief E-E-A-T talking points, citations, GEO blueprint & Shopify products via brief.referenceContext.
 */
export const GENERATE_SECTION_CACHE_CONTEXT = (brief = {}) => `=== 2. GLOBAL ARTICLE BRIEF ===
- Primary Keyword / Topic: "${brief.keyword || brief.title || "general topic"}"
- Secondary Keywords: ${Array.isArray(brief.secondary_keywords) ? brief.secondary_keywords.join(", ") : ""}
- Search Intent: ${brief.dominant_intent || brief.search_intent || "Informational"}
- Target Audience: "${brief.target_audience || "General Readers"}"
- Writing Style & Tone: ${brief.writing_style || "Informative"} / ${brief.tone_of_voice || "Professional & Informative"}
- Output Language: ${brief.language || "Match the language of the Section Title"}${
  brief.referenceContext
    ? `\n\n=== REFERENCE KNOWLEDGE & BRAND GUIDELINES ===\n${brief.referenceContext}`
    : ""
}`;

/**
 * Section Chaining Prompt Generator
 * Keeps full rich original instructions; omits Global Brief only when served from active context cache.
 */
export const GENERATE_SECTION_PROMPT = (
  section,
  previousSummary = "",
  brief = {},
  { usingCache = false } = {}
) => {
  const titleLower = (section.title || "").toLowerCase();
  const isIntro = section.level === "h1" || section.id === "sec-1";
  const isFaq =
    titleLower.includes("faq") ||
    titleLower.includes("frequently") ||
    titleLower.includes("câu hỏi") ||
    titleLower.includes("thường gặp");
  const isComparison =
    titleLower.includes("matrix") ||
    titleLower.includes("comparison") ||
    titleLower.includes("versus") ||
    titleLower.includes("so sánh") ||
    titleLower.includes("bảng") ||
    titleLower.includes("đối chiếu") ||
    titleLower.includes("tiêu chí");

  const globalBriefBlock = usingCache
    ? ""
    : `\n${GENERATE_SECTION_CACHE_CONTEXT(brief)}\n`;

  return `
You are a Principal SEO/GEO E-E-A-T content writer crafting an authoritative e-commerce blog post.
Write the in-depth content for the following specific section of the article strictly in ${
    brief.language || "the exact language of the Section Title"
  }.

=== 1. CURRENT SECTION TO WRITE ===
- Heading Level: ${section.level ? section.level.toUpperCase() : "H2"}
- Section Title: "${section.title}"
- Goal / Guidance: "${section.description || "In-depth explanation and practical analysis"}"
${globalBriefBlock}
=== 3. ROLLING CONTEXT (PREVIOUS SECTION SUMMARY) ===
${
  previousSummary
    ? `Previous section covered: "${previousSummary}"\nEnsure smooth transition and avoid repeating facts from above.`
    : "This is the opening section of the article. Start strong."
}

=== 4. MANDATORY GEO & FACTUAL REQUIREMENTS FOR THIS SECTION ===
${
  isIntro
    ? `1. [Princeton GEO Answer Block]: Start immediately with a concise, high-clarity 40-60 word direct answer (<p><strong>...</strong></p>) addressing the core user query before expanding into introduction paragraphs.`
    : isComparison
    ? `1. [GEO Structured Data]: You MUST include a well-structured HTML <table> comparing 3-4 key criteria/options with realistic pros/cons or specs grounded in the Reference Knowledge above.`
    : isFaq
    ? `1. [Schema.org FAQ]: Provide 3-4 distinct user questions (as <strong> queries) followed immediately by concise 2-3 sentence direct answers.`
    : `1. Provide 2-3 substantive paragraphs with practical insights and scannable bullet points.`
}
2. [Zero Hallucination & E-E-A-T Citations]: Whenever citing specific statistics, specs, or benchmarks for this section, ONLY use verified facts from "REFERENCE KNOWLEDGE & BRAND GUIDELINES" above and embed clean outbound attribution links (<a href="..." target="_blank" rel="noopener noreferrer">Source Name</a>) using exact URLs provided there. NEVER fabricate statistics or URLs.
3. [Store Integration]: If Featured Shopify Store Products are listed in the guidelines and fit naturally in this section, mention them accurately without sounding spammy.

=== 5. OUTPUT FORMAT RULES ===
- Output clean, valid HTML fragments only (<p>, <ul>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <a>).
- Do NOT output markdown code blocks (\`\`\`html).
- Do NOT repeat the main heading tag (it will be injected automatically).
`;
};
