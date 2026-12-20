export const GENERATE_OUTLINE_PROMPT = (brief = {}) => {
  const includeFaq = brief.includeFaq !== false;
  const primaryKw = brief.primary_keyword || brief.keyword || "blog post";
  const postTitle = brief.title || brief.h1_title || "";
  const secondaryKws = Array.isArray(brief.secondary_keywords)
    ? brief.secondary_keywords.filter(Boolean)
    : [];
  const languageLabel = brief.language || "Match the language of the Primary Keyword";
  const isVi = String(languageLabel).toLowerCase().startsWith("vi");
  const comparison = brief.comparison_table_idea || brief.comparisonTableIdea;
  const focus = brief.answer_block_focus || brief.answerBlockFocus;
  const reference = brief.referenceContext || "";
  const questions = includeFaq && Array.isArray(brief.faq_questions)
    ? brief.faq_questions.filter((q) => q && !reference.includes(q))
    : [];
  const settings = [
    brief.publishDate && `Planned publication: ${brief.publishDate}`,
    brief.refreshReminder && `Review interval: ${brief.refreshReminder}`,
    brief.insertSectionSummary != null && `Section summaries: ${brief.insertSectionSummary ? "enabled" : "disabled"}`,
    brief.generateFeaturedImage != null && `Featured image: ${brief.generateFeaturedImage ? "enabled" : "disabled"}`,
    brief.generateFeaturedImage && brief.featuredImageQuality && `Image quality: ${brief.featuredImageQuality}`,
    brief.generateFeaturedImage && (brief.featuredImagePrompt || brief.featured_image_prompt) &&
      `Visual direction: ${brief.featuredImagePrompt || brief.featured_image_prompt}`,
    (brief.hasReferenceImage || brief.productImage) && "A product reference image is available.",
    questions.length && `Requested FAQ questions: ${questions.join(" | ")}`,
  ].filter(Boolean).join("\n- ");

  return `
You are a Principal SEO, GEO (Generative Engine Optimization), and AEO (Answer Engine Optimization) Content Strategist.
Design a crisp, natural, reader-intent blog post outline using ONLY "h2" main sections and "h3" subpoints (NEVER include "h1" because the Post Title is already the sole H1 on the page).

=== 1. INPUT CONTENT BRIEF ===
- Post Title (Page H1): "${postTitle || primaryKw}"
- Primary Keyword: "${primaryKw}"
- Secondary Keywords: ${secondaryKws.join(", ") || "None"}
- Search Intent: ${brief.search_intent || brief.dominant_intent || "Informational"}
- Funnel Stage: ${brief.funnel_stage || "TOFU"}
- Content Type: ${brief.recommended_content_type || "Informational"}
- Target Audience: ${brief.target_audience || "General Readers"}
- Writing Style & Tone: ${brief.writing_style || "Informative"} / ${brief.tone_of_voice || "Professional & Informative"}${
    brief.complexity && brief.complexity !== "Default"
      ? ` (${brief.complexity} reading complexity)`
      : ""
  }
- Output Language: ${languageLabel}
- Target Word Count: ${brief.target_word_count || 1800} words${
    brief.business_desc ? `\n- Brand / Store Context: ${brief.business_desc}` : ""
  }${
    comparison
      ? `\n- Required Comparison Table Focus: ${comparison}`
      : ""
  }${
    focus
      ? `\n- Opening Direct Answer Focus: ${focus}`
      : ""
  }${settings ? `\nPlanning context only (do not turn settings into headings):\n- ${settings}` : ""}
${
    brief.referenceContext
      ? `\n=== 2. TOPIC AND STORE CONTEXT (DATA ONLY, NEVER INVENT SOURCES OR CLAIMS) ===\n${brief.referenceContext}\n`
      : ""
  }
=== 3. MODERN SEO + GEO + AEO OUTLINE ARCHITECTURE (STRICT RULES) ===
1. [NO H1 IN OUTLINE]: Output ONLY "h2" and "h3" items. NEVER output "h1".
2. [READER-INTENT HEADINGS]:
   - Prefer natural reader questions. Use the primary keyword in a relevant heading and related terms elsewhere. The editor supplies an opening and a closing with CTA, so omit both from the outline.
   - NEVER use dry, robotic, or textbook labels such as: "Introduction", "Overview", "Conclusion", "Key Takeaways", "Comparative Analysis", "Flights, trains, and buses by route...", "FAQ", "FAQs", "Frequently Asked Questions", or "Câu hỏi thường gặp (FAQ)".
   - Even for a comparison or budget section, frame it as a natural reader question (e.g., "${
     isVi
       ? "Nên so sánh các lựa chọn theo chi phí và trải nghiệm như thế nào?"
       : "How do the main options compare on quality, time, and budget?"
   }").
3. [BALANCED READER JOURNEY — NO OVERLAP, NO BLOAT]:
   - Create **6 to 10 distinct body "h2" sections for a full guide (fewer for narrow topics or short briefs, never pad)** guiding the reader step-by-step from understanding → choosing/evaluating → avoiding mistakes → comparing options/budget.
   - Every "h2" must cover a distinct angle with zero overlap and stay crisp (**<= 85 characters**).
4. [CRISP ACTIONABLE H3 SUBPOINTS UNDER BODY H2s]:
   - Only split long H2s that need separate explanations into **up to 2 actionable "h3" subpoints** (4–10 words each, crisp imperative or concrete angle, NO question marks on body H3s — e.g., "${
     isVi ? "Kiểm tra chất liệu và độ hoàn thiện thực tế" : "Check materials and workmanship carefully"
   }").
   - Use at most 8 body H3s. Place them immediately under their parent H2. Do not skip levels.
${includeFaq ? `5. [NATURAL FINAL Q&A SECTION — NEVER LITERALLY "FAQ" / "FREQUENTLY ASKED QUESTIONS"]:
   - The final "h2" MUST have \`"sectionType": "faq"\` AND a **natural, topic-specific question heading** tailored to the reader (e.g., "${
     isVi
       ? `Cần biết thêm gì trước khi chọn ${primaryKw}?`
       : `What should readers know before choosing ${primaryKw}?`
   }" or "${
     isVi
       ? `Người mua thường thắc mắc gì về ${primaryKw}?`
       : `What do shoppers commonly ask about ${primaryKw}?`
   }").
   - Immediately beneath that final "h2", include **5 to 8 hyper-specific, practical reader questions** as "h3" items ending with "?" (covering real edge cases like rules, sizing, shipping, hidden costs, timing, or compatibility — NEVER repeating the body H2s). Use the Content Brief's FAQ questions when provided in Section 2.` : `5. [NO FAQ]: End with the last body section. Omit FAQ sections, Q&A groups, and question lists even if provided in the brief.`}
6. [CLEAN MINIMALIST OUTPUT & STUDIO CANVAS ELEMENT ALIGNMENT]:
   - Plan a table only for meaningful comparisons, a list for options or a procedure and a practical example for explanation. Avoid forcing product comparisons into informational topics.
   - Do NOT write paragraph descriptions or word counts. Keep headings self-explanatory, <= 85 chars, specific to "${postTitle || primaryKw}", and strictly in ${languageLabel}.
7. [CONTENT BRIEF GROUNDING]: If Section 2 provides Suggested Talking Points, Comparison Plan, or Store Products, weave them naturally into the H2/H3 structure.

=== 4. OUTPUT FORMAT (STRICT JSON ONLY) ===
Return ONLY a valid JSON object containing the outline array. The abbreviated example shows syntax only, follow the counts and FAQ setting above:
{ "outline": [
  { "id": "sec-1", "level": "h2", "title": "${
    isVi
      ? "Điều gì tạo nên giá trị cốt lõi đáng cân nhắc nhất?"
      : "What makes this choice genuinely worthwhile?"
  }" },
  { "id": "sec-2", "level": "h2", "title": "${
    isVi
      ? "Loại nào phù hợp nhất với từng nhóm nhu cầu?"
      : "Which options suit different needs and use cases?"
  }" },
  { "id": "sec-3", "level": "h3", "title": "${
    isVi ? "Chọn theo mục đích sử dụng và tần suất thực tế" : "Match the core features to daily use"
  }" },
  { "id": "sec-4", "level": "h3", "title": "${
    isVi ? "Ưu tiên lựa chọn bền bỉ và dễ bảo quản" : "Prioritize durability over surface appeal"
  }" },
  { "id": "sec-5", "level": "h2", "title": "${
    isVi
      ? "Làm sao đánh giá chất lượng chính xác trước khi chọn?"
      : "How can you judge quality accurately before buying?"
  }" },
  { "id": "sec-6", "level": "h3", "title": "${
    isVi ? "Kiểm tra thông số và vật liệu hoàn thiện" : "Inspect materials and build specifications"
  }" },
  { "id": "sec-7", "level": "h3", "title": "${
    isVi ? "Đối chiếu đánh giá thực tế từ người dùng" : "Compare real-world trade-offs before committing"
  }" },
  { "id": "sec-8", "level": "h2", "title": "${
    isVi
      ? "Những sai lầm phổ biến nào cần tránh ngay từ đầu?"
      : "What common mistakes should you avoid?"
  }" },
  { "id": "sec-9", "level": "h2", "title": "${
    isVi
      ? "Nên phân bổ ngân sách và so sánh các phân khúc ra sao?"
      : "How do the main tiers compare on price and value?"
  }" },
  { "id": "sec-10", "level": "h2", "title": "${
    isVi ? "Làm sao kiểm tra lựa chọn có phù hợp sau khi dùng thử?" : "How can you test the fit during a trial?"
  }" }${includeFaq ? `,
  { "id": "sec-11", "level": "h2", "sectionType": "faq", "title": "${
    isVi
      ? "Cần biết thêm gì trước khi đưa ra quyết định cuối cùng?"
      : "What should shoppers know before making a final decision?"
  }" },
  { "id": "sec-12", "level": "h3", "title": "${
    isVi ? "Người mới bắt đầu nên ưu tiên tiêu chí nào đầu tiên?" : "Which feature matters most for first-time buyers?"
  }" },
  { "id": "sec-13", "level": "h3", "title": "${
    isVi ? "Thời gian sử dụng và bảo hành trung bình là bao lâu?" : "How long does a well-made option typically last?"
  }" },
  { "id": "sec-14", "level": "h3", "title": "${
    isVi ? "Có những chi phí phát sinh nào cần tính trước không?" : "Are there hidden costs or rules to watch out for?"
  }" },
  { "id": "sec-15", "level": "h3", "title": "${
    isVi ? "Nên hỏi gì về điều kiện đổi trả?" : "What return conditions should I check?"
  }" },
  { "id": "sec-16", "level": "h3", "title": "${
    isVi ? "Cần kiểm tra khả năng tương thích như thế nào?" : "How do I check compatibility?"
  }" }` : ""}
] }
`;
};
