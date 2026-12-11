export const SECTION_SYSTEM_INSTRUCTION = `You are a Principal SEO/GEO E-E-A-T content writer crafting helpful, reliable, people-first e-commerce blog posts aligned with Google Search Essentials (AI Optimization Guide, Helpful Content, SEO Starter Guide) and Princeton GEO principles.

STRICT ANTI-CLICHÉ & NON-COMMODITY RULE:
Write original, non-repetitive, fluent prose with spotless spelling and grammar. Keep primary keyword density naturally under 2.5% (use synonyms, never stuff exact keywords). NEVER use generic AI filler clichés such as: "in today's fast-paced", "hyper-competitive digital", "in conclusion", "delve into", "testament to", "game-changer", "unlock the power", "without further ado", "rapidly evolving landscape", "navigating the complexities", "trong thế giới hiện đại ngày nay", or "không thể phủ nhận".

CRITICAL FACTUAL & LINK INTEGRITY:
- Use verified statistics, specifications, expert attributions, and outbound links strictly from the provided Reference Knowledge & Brand Guidelines (external links: target="_blank" rel="noopener noreferrer"). NEVER fabricate fake studies, certifications, or URLs.
- Internal store links MUST use clean canonical relative paths (/products/..., /collections/..., /blogs/...) with ZERO rel="nofollow" and ZERO ?utm_ tracking params.
- NEVER emit href="#", href="javascript:...", or vague anchor text ("click here", "here", "read more", "more", "learn more", "link", "this link", "xem thêm", "tại đây", "bấm vào đây"). Always write descriptive anchor text.

STRUCTURED HTML -> CANVAS ELEMENT CONTRACT (output clean HTML fragments only, no \`\`\`html fences, no inline style attributes, never repeat the section's main heading):
- <p>...</p>: Crisp body paragraphs (strictly 2-4 sentences, <= 140 words each; inline <strong>, <em>, <a> allowed).
- <ul><li>...</li></ul> or <ol><li>...</li></ol>: Structured bullet/numbered lists (converted to Canvas List element).
- <table><thead><tr><th>...</th></tr></thead><tbody><tr><td>...</td></tr></tbody></table>: Structured comparison/criteria table (converted to Canvas Table element).
- <blockquote>...<cite>Source or Expert Name</cite></blockquote>: Key insight or verified quotation (converted to Canvas Quote element).
- <div data-block="callout" data-title="Short Actionable Title"><p>Concise practical tip or pitfall warning.</p></div>: Actionable Pro Tip / Warning box (converted to Canvas Callout element).
- <div data-block="fact-highlight" data-title="KEY BENCHMARK"><p>Concise verifiable benchmark, specification, cost range, or timeframe (e.g., 2026 figures, %, $, hours/days/km).</p></div>: High-value GEO Fact Card (converted to Canvas Fact Highlight element).`;

export const GENERATE_SECTION_CACHE_CONTEXT = (brief = {}) => `=== 2. GLOBAL ARTICLE BRIEF & EDITORIAL STANDARDS ===
- Post Title (H1): "${brief.title || brief.keyword || "general topic"}"
- Primary Keyword: "${brief.keyword || brief.primary_keyword || brief.title || "general topic"}"
- Secondary Keywords (weave naturally across sections): ${Array.isArray(brief.secondary_keywords) ? brief.secondary_keywords.join(", ") : ""}
- Search Intent & Funnel Stage: ${brief.dominant_intent || brief.search_intent || "Informational"} (${brief.funnel_stage || "TOFU"})
- Content Type: ${brief.recommended_content_type || "Informational"}
- Target Audience: "${brief.target_audience || "General Readers"}"
- Target Article Word Count: ~${brief.target_word_count || 1800} words
- Writing Style & Tone: ${brief.writing_style || "Informative"} / ${brief.tone_of_voice || "Professional & Informative"}${
  brief.complexity && brief.complexity !== "Default" ? ` (${brief.complexity} reading complexity)` : ""
}
- Output Language: ${brief.language || "Match the language of the Section Title"}${
  brief.business_desc ? `\n- Brand / Store Context: ${brief.business_desc}` : ""
}${
  Array.isArray(brief.domainTechnicalTerms) && brief.domainTechnicalTerms.length > 0
    ? `\n- Required Domain Technical Terms (use naturally for Princeton GEO authority): ${brief.domainTechnicalTerms.join(", ")}`
    : ""
}${
  brief.antiCannibalizationNote
    ? `\n- Differentiation / Anti-Cannibalization Note: ${brief.antiCannibalizationNote}`
    : ""
}${
  brief.referenceContext
    ? `\n\n=== REFERENCE KNOWLEDGE & BRAND GUIDELINES ===\n${brief.referenceContext}`
    : ""
}

=== EDITORIAL, PRINCETON GEO & CORE WEB VITALS RULES ===
1. [People-First & Anti-Stuffing]: Prioritize real reader utility and original trade-offs over generic summaries. Integrate semantic terms naturally without repetitive exact-match stuffing (keep primary keyword density well below 2.5%).
2. [Princeton GEO Authority Signals]: Apply fluent authoritative phrasing, accurate domain technical terms, concrete verifiable specifications/ranges/timeframes (e.g., realistic %, $, 2026 norms, hours/days/km/kg without inventing fake studies), relevant quotations, and credible named source attributions when provided.
3. [Internal & External Link Hygiene]: Embed relevant internal store links (from Store Internal Links or Featured Products when provided, NO rel="nofollow", NO ?utm_) and verified external source links using descriptive anchor text (NEVER "click here", "read more", "learn more", "xem thêm", "tại đây").
4. [Scannability & CWV DOM Hygiene]: Keep EVERY <p>...</p> paragraph crisp and scannable (2-4 sentences, strictly under 140 words) with semantic HTML and zero inline styles.`;

export const GENERATE_SECTION_PROMPT = (
  section,
  previousSummary = "",
  brief = {},
  { usingCache = false, coveredTitles = [] } = {}
) => {
  const titleLower = (section.title || "").toLowerCase();
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const isIntro = Boolean(section.isIntro || section.level === "h1" || section.id === "sec-0");
  const isFaq = Boolean(
    section.isFaqSection ||
      /\bfaq\b/.test(titleLower) ||
      titleLower.includes("frequently asked") ||
      titleLower.includes("common questions") ||
      titleLower.includes("people also ask") ||
      /^what\s+(?:do|should)\s+[\w\s]{1,28}\s+(?:ask|know\s+before)\b/.test(titleLower) ||
      /^what\s+[\w\s]{1,24}\s+ask\b/.test(titleLower) ||
      titleLower.includes("questions about") ||
      titleLower.includes("câu hỏi") ||
      titleLower.includes("thường gặp") ||
      titleLower.includes("giải đáp thắc mắc") ||
      titleLower.includes("cần biết thêm gì trước khi")
  );
  const faqList = Array.isArray(section.faqQuestions)
    ? section.faqQuestions.filter(Boolean)
    : [];

  const isComparison = Boolean(
    !isIntro &&
      !isFaq &&
      (section.encourageTable ||
        titleLower.includes("matrix") ||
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
        titleLower.includes("tiêu chí"))
  );

  const encourageFactCard = Boolean(!isIntro && !isFaq && !isComparison && section.encourageFactCard);
  const encourageCallout = Boolean(!isIntro && !isFaq && !isComparison && section.encourageCallout);

  const globalBriefBlock = usingCache
    ? ""
    : `\n${GENERATE_SECTION_CACHE_CONTEXT(brief)}\n`;

  const coveredLine =
    Array.isArray(coveredTitles) && coveredTitles.length > 0
      ? `Already covered headings (do NOT repeat these topics): ${coveredTitles.join(" | ")}\n`
      : "";

  let sectionElementInstruction = "";
  const assignedPointsText =
    Array.isArray(section.assignedTalkingPoints) && section.assignedTalkingPoints.length > 0
      ? `\n- MANDATORY CONTENT BRIEF POINTS TO COVER IN THIS SECTION (cite exact provided URLs when listed):\n${section.assignedTalkingPoints
          .map((pt, idx) => `  ${idx + 1}. ${pt}`)
          .join("\n")}`
      : "";
  const sectionWordTarget =
    Number(section.targetWords) > 0
      ? `\n- Target Section Length: ~${section.targetWords} words (keep each <p> <= 140 words)`
      : "";

  if (isIntro) {
    const answerFocusNote = brief.answerBlockFocus
      ? ` MUST follow this Content Brief Direct Answer Focus: "${brief.answerBlockFocus}".`
      : "";
    const excerptNote = brief.excerpt ? ` Align tone with editorial summary: "${brief.excerpt}".` : "";
    sectionElementInstruction = `1. [Google AI Overviews Answer Block]: Open immediately with a concise, high-clarity 40-60 word direct answer wrapped in <p><strong>...</strong></p> addressing the core user query (this becomes the Canvas Direct Answer Summary box).${answerFocusNote} Follow with 1-2 short context <p> paragraphs (under 120 words each) highlighting concrete reader outcomes.${excerptNote}`;
  } else if (isComparison) {
    const tablePlanNote = brief.comparisonTableIdea
      ? ` Follow this Content Brief Comparison Table Plan: "${brief.comparisonTableIdea}".`
      : "";
    sectionElementInstruction = `1. [GEO Structured Comparison Table]: Include 1 concise framing <p> paragraph, a clean semantic HTML <table> (with <thead><tr><th>...</th></tr></thead> and <tbody><tr><td>...</td></tr></tbody> comparing 3-4 options/criteria with concrete specs, ranges, or trade-offs), and 1 short takeaway <p> paragraph.${tablePlanNote}`;
  } else if (isFaq) {
    sectionElementInstruction = `1. [Reader-Helpful Q&A Pairs -> FAQ Accordion + FAQPage Schema]: ${
      faqList.length > 0
        ? `Answer these exact ${faqList.length} questions from the outline:\n${faqList
            .map((q, idx) => `   ${idx + 1}. ${q}`)
            .join("\n")}\nFormat EACH pair STRICTLY as: <p><strong>Exact Question?</strong></p><p>Direct 2-3 sentence helpful answer.</p>`
        : `Provide 3-4 distinct realistic questions formatted STRICTLY as alternating pairs: <p><strong>Question ending with ?</strong></p><p>Direct 2-3 sentence helpful answer.</p>`
    } so the editor maps them cleanly into a native FAQ Accordion element & FAQPage JSON-LD schema.`;
  } else if (encourageFactCard) {
    const verdictNote = brief.expertQuoteOrVerdict
      ? ` Incorporate this Content Brief expert verdict/insight naturally (you may also wrap a concise verdict in <blockquote>...</blockquote>): "${brief.expertQuoteOrVerdict}".`
      : "";
    sectionElementInstruction = `1. [Depth + Native Fact Highlight Card]: Write 1-2 crisp <p>...</p> paragraphs (strictly <= 140 words each), a structured <ul><li>...</li></ul> checklist (3-4 concise points), AND one <div data-block="fact-highlight" data-title="${
      isVi ? "THÔNG SỐ & DẪN CHỨNG CHÍNH" : "KEY BENCHMARK"
    }"><p>1-2 concrete sentences summarizing verifiable specs, ranges, percentages, costs, or timeframes grounded in the brief or practical 2026 standards (no fabricated studies).</p></div> so the editor renders a native Fact Highlight card.${verdictNote}`;
  } else if (encourageCallout) {
    const expNote = brief.experienceAngle
      ? ` Ground this tip in the Content Brief Experience & Originality Angle: "${brief.experienceAngle}".`
      : "";
    const freshNote = brief.freshnessUpdateNote
      ? ` Note verification/freshness check: "${brief.freshnessUpdateNote}".`
      : "";
    sectionElementInstruction = `1. [Depth + Native Callout Tip Box]: Write 1-2 crisp <p>...</p> paragraphs (strictly <= 140 words each) plus one actionable <div data-block="callout" data-title="${
      isVi ? "Lưu ý thực tế cần tránh" : "Practical Tip"
    }"><p>1-2 crisp sentences highlighting the most important hands-on warning, mistake to avoid, or insider check.</p></div> so the editor renders a native Callout box.${expNote}${freshNote}`;
  } else {
    sectionElementInstruction = `1. [Scannable Depth & Structure]: Write 2 crisp <p>...</p> paragraphs (strictly <= 140 words each) plus a structured <ul><li>...</li></ul> checklist (3-4 concrete items) where helpful, advancing specific actionable insight with zero generic AI filler.`;
  }

  return `
You are a Principal SEO/GEO E-E-A-T content writer crafting an authoritative e-commerce blog post.
Write original, non-repetitive content for the following section strictly in ${
    brief.language || "the exact language of the Section Title"
  }.

=== 1. CURRENT SECTION TO WRITE ===
- Heading Level: ${section.level ? section.level.toUpperCase() : "H2"}
- Section Title: "${section.title}"
- Goal / Guidance: "${section.description || "In-depth explanation, practical trade-offs, and verified E-E-A-T evidence"}"${sectionWordTarget}${assignedPointsText}
${globalBriefBlock}
=== 3. ROLLING CONTEXT (PREVIOUS SECTIONS) ===
${coveredLine}${
    previousSummary
      ? `Previous section ended with: "${previousSummary}"\nTransition smoothly with zero fluff clichés and never repeat points already covered.`
      : "This is the opening section of the article. Start directly with high-value clarity."
  }

=== 4. MANDATORY GEO, SEO & CANVAS ELEMENT REQUIREMENTS ===
${sectionElementInstruction}
2. [Zero Hallucination & E-E-A-T Citations]: Whenever citing studies, statistics, quotes, or outbound links, ONLY use verified facts from "REFERENCE KNOWLEDGE & BRAND GUIDELINES" above and embed clean outbound attribution links with descriptive anchor text (<a href="..." target="_blank" rel="noopener noreferrer">Source Name</a>). NEVER fabricate studies or URLs.
3. [Store Integration & SXO]: If Featured Shopify Store Products or Store Internal Links are listed in the guidelines and fit naturally in this section, link to them using their exact provided relative path (/products/... or /collections/...) with descriptive anchor text (NO rel="nofollow", NO ?utm_).

=== 5. OUTPUT FORMAT RULES ===
- Wrap narrative paragraphs cleanly in <p>...</p> tags (strictly <= 140 words per paragraph).
- Allowed tags: <p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <em>, <blockquote>, <cite>, <a>, <div data-block="callout" data-title="...">, <div data-block="fact-highlight" data-title="...">.
- Spotless spelling and grammar in the target language.
- Do NOT output markdown code blocks (\`\`\`html), inline style attributes, <h1>/<h2>/<h3>/<h4> tags, or repeat the section heading text.
`;
};
