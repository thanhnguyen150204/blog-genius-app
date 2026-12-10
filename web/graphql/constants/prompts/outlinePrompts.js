export const GENERATE_OUTLINE_PROMPT = (brief = {}) => {
  const primaryKw = brief.primary_keyword || brief.keyword || "blog post";
  const postTitle = brief.title || brief.h1_title || "";
  const secondaryKws = Array.isArray(brief.secondary_keywords)
    ? brief.secondary_keywords.filter(Boolean)
    : [];
  const languageLabel = brief.language || "Match the language of the Primary Keyword";
  const isVi = String(languageLabel).toLowerCase().startsWith("vi");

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
    brief.comparison_table_idea
      ? `\n- Required Comparison Table Focus: ${brief.comparison_table_idea}`
      : ""
  }${
    brief.answer_block_focus
      ? `\n- Opening Direct Answer Focus: ${brief.answer_block_focus}`
      : ""
  }
${
    brief.referenceContext
      ? `\n=== 2. VERIFIED CONTENT BRIEF & E-E-A-T CONTEXT (MUST FOLLOW) ===\n${brief.referenceContext}\n`
      : ""
  }
=== 3. MODERN SEO + GEO + AEO OUTLINE ARCHITECTURE (STRICT RULES) ===
1. [NO H1 IN OUTLINE]: Output ONLY "h2" and "h3" items. NEVER output "h1".
2. [ALL H2 HEADINGS MUST BE NATURAL READER-INTENT QUESTIONS]:
   - Write EVERY SINGLE "h2" (100% of body H2s AND the final Q&A H2) as a natural, conversational question ending with "?" that mirrors how real users query Google, People Also Ask, ChatGPT, and Perplexity.
   - NEVER use dry, robotic, or textbook labels such as: "Introduction", "Overview", "Conclusion", "Key Takeaways", "Comparative Analysis", "Flights, trains, and buses by route...", "FAQ", "FAQs", "Frequently Asked Questions", or "Câu hỏi thường gặp (FAQ)".
   - Even for a comparison or budget section, frame it as a natural reader question (e.g., "${
     isVi
       ? "Nên so sánh các lựa chọn theo chi phí và trải nghiệm như thế nào?"
       : "How do the main options compare on quality, time, and budget?"
   }").
3. [BALANCED 5–6 H2 READER JOURNEY — NO OVERLAP, NO BLOAT]:
   - Create **4 to 5 distinct body "h2" questions** guiding the reader step-by-step from understanding → choosing/evaluating → avoiding mistakes → comparing options/budget, PLUS **1 final reader-Q&A "h2"** at the very end (**5 to 6 "h2" total**).
   - Every "h2" must cover a distinct angle with zero overlap and stay crisp (**<= 85 characters**).
4. [CRISP ACTIONABLE H3 SUBPOINTS UNDER BODY H2s]:
   - Under 2 to 4 of the body "h2" sections, add **2 concise, actionable "h3" subpoints** (4–10 words each, crisp imperative or concrete angle, NO question marks on body H3s — e.g., "${
     isVi ? "Kiểm tra chất liệu và độ hoàn thiện thực tế" : "Check materials and workmanship carefully"
   }").
   - Leave 1 to 2 body "h2" sections standalone (**0 H3s**, e.g., a focused "What mistakes should you avoid?" or "How much should you budget?" section) for clean visual rhythm.
   - Total body H3s across the article: **4 to 8 max**. NEVER place an "h3" before the first "h2".
5. [NATURAL FINAL Q&A SECTION — NEVER LITERALLY "FAQ" / "FREQUENTLY ASKED QUESTIONS"]:
   - The final "h2" MUST have \`"sectionType": "faq"\` AND a **natural, topic-specific question heading** tailored to the reader (e.g., "${
     isVi
       ? `Cần biết thêm gì trước khi chọn ${primaryKw}?`
       : `What should readers know before choosing ${primaryKw}?`
   }" or "${
     isVi
       ? `Người mua thường thắc mắc gì về ${primaryKw}?`
       : `What do shoppers commonly ask about ${primaryKw}?`
   }").
   - Immediately beneath that final "h2", include **3 to 4 hyper-specific, practical reader questions** as "h3" items ending with "?" (covering real edge cases like rules, sizing, shipping, hidden costs, timing, or compatibility — NEVER repeating the body H2s). Use the Content Brief's FAQ questions when provided in Section 2.
6. [CLEAN MINIMALIST OUTPUT]:
   - Do NOT write paragraph descriptions or word counts. Keep headings self-explanatory, specific to "${postTitle || primaryKw}", and strictly in ${languageLabel}.
7. [CONTENT BRIEF GROUNDING]: If Section 2 provides Verified Key Talking Points, Comparison Plan, FAQ Questions, or Store Products, weave them naturally into the H2/H3 structure.

=== 4. OUTPUT FORMAT (STRICT JSON ONLY) ===
Return ONLY a valid JSON array (no markdown \`\`\`json wrappers, no commentary):
[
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
  { "id": "sec-10", "level": "h2", "sectionType": "faq", "title": "${
    isVi
      ? "Cần biết thêm gì trước khi đưa ra quyết định cuối cùng?"
      : "What should shoppers know before making a final decision?"
  }" },
  { "id": "sec-11", "level": "h3", "title": "${
    isVi ? "Người mới bắt đầu nên ưu tiên tiêu chí nào đầu tiên?" : "Which feature matters most for first-time buyers?"
  }" },
  { "id": "sec-12", "level": "h3", "title": "${
    isVi ? "Thời gian sử dụng và bảo hành trung bình là bao lâu?" : "How long does a well-made option typically last?"
  }" },
  { "id": "sec-13", "level": "h3", "title": "${
    isVi ? "Có những chi phí phát sinh nào cần tính trước không?" : "Are there hidden costs or rules to watch out for?"
  }" }
]
`;
};
