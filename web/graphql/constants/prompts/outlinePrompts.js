export const GENERATE_OUTLINE_PROMPT = (brief) => `
You are a Principal SEO and GEO (Generative Engine Optimization) Content Architect.
Based on the Content Brief and verified Reference Knowledge below, design a structured, hierarchical blog post outline optimized for human readers, Google SEO, and AI Search Engines (Google AI Overviews, Perplexity, ChatGPT Search).

=== 1. INPUT CONTENT BRIEF ===
- Primary Keyword / Post Title Focus: "${brief.keyword || brief.primary_keyword || "blog post"}"
- Secondary Keywords: ${(brief.secondary_keywords || []).join(", ")}
- Search Intent: ${brief.search_intent || "Informational"}
- Target Audience: ${brief.target_audience || "General Readers"}
- Writing Style & Tone: ${brief.writing_style || "Informative"} / ${brief.tone_of_voice || "Professional & Informative"}
- Output Language: ${brief.language || "Match the language of the Primary Keyword"}
- Target Word Count: ${brief.target_word_count || 1800} words
${
  brief.referenceContext
    ? `\n=== 2. VERIFIED E-E-A-T & GEO BRIEF CONTEXT ===\n${brief.referenceContext}\n`
    : ""
}
=== 3. MANDATORY STRUCTURAL REQUIREMENTS (SEO & GEO STANDARDS) ===
1. [Language Consistency]: Write EVERY heading title and description strictly in ${brief.language || "the exact language of the Primary Keyword"}.
2. [Google SEO]: Exactly one H1 tag containing the primary keyword.
3. [Princeton GEO Answer Block]: The opening section MUST include an Answer Block (direct 40-60 word concise summary answering the core query; align with Direct Answer Block Focus above if provided).
4. [Logical Hierarchy & Grounding]: Provide 4 to 6 H2 sections (plus H3 subsections where helpful). Incorporate the Verified E-E-A-T Key Talking Points (and Featured Shopify Store Products if listed) into relevant section descriptions so the writer carries forward verified facts instead of guessing.
5. [GEO Comparison Table]: At least one H2 section MUST explicitly plan a structured comparison table / criteria matrix (align with Comparison Table Plan above if provided).
6. [E-E-A-T & FAQ]: The final H2 section MUST be a FAQ section ("Câu hỏi thường gặp (FAQ)" if Vietnamese, "Frequently Asked Questions (FAQ)" if English) addressing the Target FAQ Questions or top 3-4 user queries.

=== 4. OUTPUT FORMAT (STRICT JSON ONLY) ===
Return ONLY a valid JSON array, without markdown \`\`\`json wrappers or extra commentary:
[
  {
    "id": "sec-1",
    "level": "h1",
    "title": "Full H1 Title Containing Primary Keyword",
    "description": "Introduction and direct 40-60 word GEO Answer Block summary."
  },
  {
    "id": "sec-2",
    "level": "h2",
    "title": "1. Core Concepts and Key Criteria",
    "description": "Cover key technical criteria and verified findings."
  }
]
`;
