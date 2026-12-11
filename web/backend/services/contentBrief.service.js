import mongoose from "mongoose";
import Blog from "../model/blog.model.js";
import Product from "../model/product.model.js";
import Author from "../model/author.model.js";
import {
  callResearchLlmJson,
  fetchSerperBundle,
  fetchOpenAlexStudies,
  fetchWikipediaSources,
  fetchGoogleNewsRss,
  resolveAndVerifyUrl,
  fetchAndExtractArticleEvidence,
  NUMERIC_SPEC_REGEX_SOURCE,
  isResearchLlmConfigured,
  isSerperConfigured,
} from "./researchGrounding.service.js";
import { refineSearchIntent } from "./keywordResearch.service.js";
import { logAiModelUsed } from "./geminiClient.service.js";

const VALID_INTENTS = ["Informational", "Commercial", "Transactional", "Navigational"];
const VALID_FUNNELS = ["TOFU", "MOFU", "BOFU"];
const VALID_CONTENT_TYPES = ["Informational", "Buyer's guide", "How-to", "FAQ"];
// Strictly aligned with WRITING_STYLES dropdown in Studio (AiStyleToneSettings.jsx)
const VALID_STYLES = [
  "Analytical",
  "Informative",
  "Instructive",
  "Persuasive",
  "Conversational",
  "Technical",
  "Expository",
];
// Strictly aligned with VOICE_TONES dropdown in Studio (AiStyleToneSettings.jsx)
const VALID_TONES = [
  "Authoritative",
  "Caring",
  "Friendly",
  "Informative",
  "Formal",
  "Conversational",
];
// Strictly aligned with COMPLEXITIES dropdown in Studio (AiStyleToneSettings.jsx)
const VALID_COMPLEXITIES = ["Default", "Simple", "Complex"];

const BRIEF_SYSTEM_INSTRUCTION = `You are a Principal SEO & GEO Content Strategist creating an actionable, Studio-ready Content Brief for a Shopify e-commerce blog, strictly aligned with Google Search Central (AI Optimization Guide, AI Features, Creating Helpful Content, SEO Starter Guide, Title Link, Snippet, Core Web Vitals, Scaled Content Abuse policy) and Princeton GEO research (arXiv:2311.09735).

Return ONLY valid JSON matching the exact schema.

CRITICAL QUALITY, SEO & GEO RULES:
1. ZERO FABRICATED STATS: NEVER invent percentages, sample sizes, battery specs, prices, clinical studies, or certifications from memory.
2. NO COMPETITOR PROMOTION: When extracting price ranges, specs, or benchmarks from third-party retailer/marketplace listings (e.g., Điện máy XANH, CellphoneS, FPT Shop, Shopee, Lazada, Amazon, BestBuy), frame them neutrally as general market reference ranges — NEVER write a talking point that promotes or tells readers to buy from a competitor store.
3. EXACT SOURCE BLOCK ATTRIBUTION: Inspect each delimited === [Sx] === block ("Extracted Real Article Content" and "Google Snippet"). Whenever a talking point states ANY real spec, number, model, benchmark, or factual finding from [Sx], set "evidence_type": "grounded_citation" and set "source_id" to that EXACT block ID (e.g. "S2"). Keep each "grounded_citation" bullet anchored to ONE single [Sx] block — NEVER merge numbers from two different [Sx] blocks into the same bullet, and double-check every figure literally appears inside THAT single [Sx] block. If a source lists multiple product models, strictly bind each spec ONLY to the exact product model named in that same source sentence — NEVER mix specs across models!
4. QUALITATIVE GUIDELINES WHEN STATS ARE ABSENT: If no source block supports a sub-point with concrete numbers, write crisp qualitative strategic guidance with "evidence_type": "expert_guideline" and "source_id": null (zero guessed numbers).
5. KEY TALKING POINTS (REQUIRED, NEVER EMPTY): Provide exactly 4 well-structured objects inside "key_talking_points": [{"point": "...", "evidence_type": "grounded_citation | expert_guideline", "source_id": "S1 | null"}] (prefer 2+ grounded citations when [Sx] contains real facts/specs, plus 1-2 practical E-E-A-T editorial strategy points).
6. GOOGLE TITLE LINK, SNIPPET, EXCERPT & VISUAL ASSETS ("seo_meta", "excerpt", "featured_image_prompt"):
   - "seo_title": 32-52 characters (strictly <= 52 chars so Shopify ' - StoreName' stays under 600px), primary keyword naturally placed early, zero keyword stuffing.
   - "h1_title": 35-65 characters (<= 70 max), aligned in topic/wording with "seo_title" so Google preserves the Title Link.
   - "meta_description": 120-158 characters, concise human-readable summary snippet (NEVER a comma-separated keyword list).
   - "url_slug": <= 100 chars lowercase ASCII hyphenated descriptive slug (e.g. "cach-chon-ao-khoac-chong-nuoc"), no accents, IDs, or underscores.
   - "image_alt_text": <= 125 chars, descriptive real-world scene alt text without keyword stuffing.
   - "excerpt": 90-180 chars, crisp 1-2 sentence editorial blog summary for Shopify article cards.
   - "featured_image_prompt": <= 180 chars in concise visual English describing a clean 16:9 photorealistic editorial hero image matching the topic, with NO text/watermarks/logos.
7. AUDIENCE, GEO STRUCTURE, PRINCETON SIGNALS & SXO ("target_audience", "geo_blueprint", "princeton_geo_signals", "suggested_cta" - arXiv:2311.09735 & Google AI Optimization Guide — ALL REQUIRED, NEVER EMPTY):
   - "target_audience": 1-2 concrete sentences describing the target reader/buyer persona (infer realistically from intent & topic when Target Customer is omitted).
   - "answer_block_focus": direct 40-60 word TL;DR summary question/takeaway tailored for the top of the article.
   - "comparison_table_idea": concrete structured comparison table / criteria matrix (with transparent selection criteria and current year/review context for Best/Top/Vs/Review topics).
   - "faq_questions": 2-4 natural reader-helpful questions phrased cleanly to double as Question-Style H2/H3 Headings and helpful FAQ accordion Q&A (helpful for readers, Bing, and Perplexity; note Google Search does not require FAQ markup for AI Search).
   - "domain_technical_terms": 4-6 accurate technical/domain terms or standards for fluent, authoritative prose (NEVER leave empty).
   - "expert_quote_or_verdict": 1 crisp authoritative insight or quoted takeaway grounded in [Sx] (or qualitative editorial verdict without invented stats, NEVER leave empty).
   - "suggested_cta": natural SXO next step connecting readers to relevant Shopify store collections or products without pushy spam (NEVER leave empty).
8. HELPFUL CONTENT, ORIGINALITY, MEDIA & FRESHNESS ("eeat_and_media_plan" - Google AI Optimization Guide, Creating Helpful Content, SEO Starter Guide):
   - "experience_angle": highlight concrete first-hand usage/testing criteria, honest trade-offs (Who/How/Why E-E-A-T), AND the unique non-rehashed angle/content gap missing from top SERP pages [S1..S7] (never write robotic AI filler clichés).
   - "media_recommendations": where to place crisp high-res photos (with descriptive alt text) or walkthrough videos near relevant paragraphs (supporting Core Web Vitals: lightweight HTML, explicit image dimensions, LCP <= 2.5s, INP < 200ms, CLS < 0.1).
   - "internal_link_topics": 2-3 specific crawlable internal link targets (use real Shopify store blog/product paths from SHOPIFY STORE CONTEXT when provided, otherwise descriptive anchor-text topic targets) plus reminder to use rel="nofollow" on untrusted external links.
   - "anti_cannibalization_note": confirm consolidating selected queries into one comprehensive pillar page (avoiding Google Scaled Content Abuse and duplicate meta titles/descriptions); if SHOPIFY STORE CONTEXT flags an overlapping existing post, advise updating/canonicalizing or differentiating clearly.
   - "freshness_update_note": note which specs, prices, or model versions should be checked/updated over time (supporting 90-day content freshness) and remind to keep spelling & grammar spotless.
9. ADAPTIVE INPUT HANDLING: Follow the Request Input Mode (single_keyword vs multi_keyword_cluster) and Context Availability directives in the user message.
10. STRICT ENUM ALIGNMENT: Pick strictly from allowed enums: "dominant_intent", "funnel_stage", "recommended_content_type", "recommended_style", "recommended_tone", "recommended_complexity".
11. LANGUAGE RULE: Keep prose fields strictly in the requested Target Output Language (except "url_slug" ASCII and "featured_image_prompt" clean visual English). When Target Output Language is Vietnamese, write pure natural Vietnamese — NEVER insert English buzzwords like "Expert", "Guide", or "Tips" into Vietnamese headings or titles.`;

const CONTENT_BRIEF_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "primary_keyword",
    "secondary_keywords",
    "dominant_intent",
    "funnel_stage",
    "recommended_content_type",
    "recommended_style",
    "recommended_tone",
    "recommended_complexity",
    "target_audience",
    "excerpt",
    "featured_image_prompt",
    "seo_meta",
    "key_talking_points",
    "geo_blueprint",
    "princeton_geo_signals",
    "eeat_and_media_plan",
    "suggested_cta",
    "target_word_count",
  ],
  properties: {
    primary_keyword: { type: "string" },
    secondary_keywords: { type: "array", items: { type: "string" } },
    dominant_intent: { type: "string", enum: VALID_INTENTS },
    funnel_stage: { type: "string", enum: VALID_FUNNELS },
    recommended_content_type: { type: "string", enum: VALID_CONTENT_TYPES },
    recommended_style: { type: "string", enum: VALID_STYLES },
    recommended_tone: { type: "string", enum: VALID_TONES },
    recommended_complexity: { type: "string", enum: VALID_COMPLEXITIES },
    target_audience: { type: "string" },
    excerpt: { type: "string" },
    featured_image_prompt: { type: "string" },
    seo_meta: {
      type: "object",
      additionalProperties: false,
      required: [
        "seo_title",
        "h1_title",
        "meta_description",
        "url_slug",
        "image_alt_text",
      ],
      properties: {
        seo_title: { type: "string" },
        h1_title: { type: "string" },
        meta_description: { type: "string" },
        url_slug: { type: "string" },
        image_alt_text: { type: "string" },
      },
    },
    key_talking_points: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["point", "evidence_type", "source_id"],
        properties: {
          point: { type: "string" },
          evidence_type: {
            type: "string",
            enum: ["grounded_citation", "expert_guideline"],
          },
          source_id: { type: ["string", "null"] },
        },
      },
    },
    geo_blueprint: {
      type: "object",
      additionalProperties: false,
      required: ["answer_block_focus", "comparison_table_idea", "faq_questions"],
      properties: {
        answer_block_focus: { type: "string" },
        comparison_table_idea: { type: "string" },
        faq_questions: { type: "array", items: { type: "string" } },
      },
    },
    princeton_geo_signals: {
      type: "object",
      additionalProperties: false,
      required: ["domain_technical_terms", "expert_quote_or_verdict"],
      properties: {
        domain_technical_terms: { type: "array", items: { type: "string" } },
        expert_quote_or_verdict: { type: "string" },
      },
    },
    eeat_and_media_plan: {
      type: "object",
      additionalProperties: false,
      required: [
        "experience_angle",
        "media_recommendations",
        "internal_link_topics",
        "anti_cannibalization_note",
        "freshness_update_note",
      ],
      properties: {
        experience_angle: { type: "string" },
        media_recommendations: { type: "string" },
        internal_link_topics: { type: "array", items: { type: "string" } },
        anti_cannibalization_note: { type: "string" },
        freshness_update_note: { type: "string" },
      },
    },
    suggested_cta: { type: "string" },
    target_word_count: { type: "integer" },
  },
};

const QUERY_TRANSLATION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["query"],
  properties: {
    query: { type: "string" },
  },
};

export function toCleanUrlSlug(text = "", maxLen = 64) {
  const ascii = String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (ascii.length <= maxLen) return ascii;
  const trimmed = ascii.slice(0, maxLen).replace(/-[^-]*$/, "");
  return trimmed || ascii.slice(0, maxLen);
}

function clampTextLength(text = "", maxLen = 60) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced).trim();
}

function pickEnum(val, allowed, fallback) {
  const match = allowed.find(
    (item) => item.toLowerCase() === String(val || "").trim().toLowerCase()
  );
  return match || fallback;
}

function intentToDefaults(intent) {
  switch (intent) {
    case "Commercial":
      return {
        funnel_stage: "MOFU",
        recommended_content_type: "Buyer's guide",
        recommended_style: "Analytical",
        recommended_tone: "Authoritative",
        recommended_complexity: "Default",
      };
    case "Transactional":
      return {
        funnel_stage: "BOFU",
        recommended_content_type: "Buyer's guide",
        recommended_style: "Persuasive",
        recommended_tone: "Authoritative",
        recommended_complexity: "Simple",
      };
    case "Navigational":
      return {
        funnel_stage: "MOFU",
        recommended_content_type: "Informational",
        recommended_style: "Conversational",
        recommended_tone: "Friendly",
        recommended_complexity: "Simple",
      };
    default:
      return {
        funnel_stage: "TOFU",
        recommended_content_type: "Informational",
        recommended_style: "Informative",
        recommended_tone: "Friendly",
        recommended_complexity: "Default",
      };
  }
}

/**
 * Detect whether a talking point asserts numeric stats, percentages, unit specs,
 * certifications, or external studies that MUST map to a verified source URL.
 */
export function hasQuantitativeOrStudyClaim(text = "") {
  const s = String(text || "");
  return (
    /\b\d+(?:[.,]\d+)?\s*%/.test(s) ||
    new RegExp(NUMERIC_SPEC_REGEX_SOURCE, "i").test(s) ||
    /\b(?:nghiên cứu|báo cáo|khảo sát|thử nghiệm lâm sàng|tạp chí|chứng nhận|tiêu chuẩn|số liệu|thống kê)\b/i.test(
      s
    ) ||
    /\b(?:study|studies|research|clinical|journal|survey|report|certified|certification|standard|percent|laboratory|lab test|fda|iso|oeko-tex|gots)\b/i.test(
      s
    )
  );
}

const TOPIC_STOP_WORDS = new Set([
  "cho", "của", "và", "với", "là", "gì", "nào", "tốt", "nhất", "hiện", "nay",
  "cách", "chọn", "mua", "giá", "loại", "bị", "tại", "sao", "nên", "có", "không",
  "dùng", "khi", "để", "các", "những", "về", "trong", "ngoài", "hay", "da", "đồ", "mẫu",
  "mùa", "đông", "hè", "thu", "xuân", "năm", "tháng", "ngày", "nhà", "đi", "làm",
  "việc", "học", "sinh", "người", "nam", "nữ", "bé", "trẻ", "em", "lớn", "tuổi",
  "mới", "cao", "cấp", "rẻ", "chính", "hãng", "uy", "tín", "sản", "phẩm",
  "the", "for", "and", "with", "best", "top", "how", "what", "why", "buy", "guide",
  "review", "reviews", "vs", "are", "is", "your", "online", "price", "winter",
  "summer", "spring", "autumn", "home", "indoor", "outdoor", "men", "women", "kids",
]);

function isSourceRelevantToTopic(src, primaryKeyword, niche, academicQuery = "") {
  if (!src) return false;
  if (src.origin === "serper_google_search") {
    return true;
  }

  const referenceText =
    src.origin === "openalex_academic" && academicQuery
      ? academicQuery
      : `${primaryKeyword || ""} ${niche || ""}`;

  const seedWords = referenceText
    .toLowerCase()
    .split(/[\s,]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ""))
    .filter((w) => w.length >= 2 && !TOPIC_STOP_WORDS.has(w));

  const uniqueTokens = Array.from(new Set(seedWords));
  if (uniqueTokens.length === 0) return true;

  const haystack = `${src.title || ""} ${src.snippet || ""}`.toLowerCase();

  const rawWords = String(
    src.origin === "openalex_academic" && academicQuery
      ? academicQuery
      : primaryKeyword || niche || ""
  )
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ""))
    .filter((w) => w.length >= 2);

  const bigrams = [];
  for (let i = 0; i < rawWords.length - 1; i++) {
    if (!TOPIC_STOP_WORDS.has(rawWords[i]) && !TOPIC_STOP_WORDS.has(rawWords[i + 1])) {
      bigrams.push(`${rawWords[i]} ${rawWords[i + 1]}`);
    }
  }
  if (bigrams.some((bg) => haystack.includes(bg))) {
    return true;
  }

  const hits = uniqueTokens.filter((t) => haystack.includes(t)).length;
  const requiredHits = uniqueTokens.length >= 2 ? 2 : 1;
  return hits >= requiredHits;
}

async function deriveEnglishResearchQuery(topicAnchor, isEn, preferredProvider = null) {
  const clean = String(topicAnchor || "").trim();
  if (!clean || isEn || !isResearchLlmConfigured()) return clean;
  try {
    const { parsed } = await callResearchLlmJson({
      prompt: `Translate this topic into a concise 2-4 word English academic search query: "${clean}".
Return JSON ONLY: { "query": "..." }`,
      temperature: 0.1,
      timeoutMs: 5000,
      preferredProvider,
      jsonSchema: QUERY_TRANSLATION_SCHEMA,
      schemaName: "academic_query_translation",
    });
    const q = String(parsed?.query || "").trim();
    return q || clean;
  } catch {
    return clean;
  }
}

/**
 * Optionally load store-level context (existing blogs, products, authors) from MongoDB
 * so Content Brief can suggest real internal links, detect keyword cannibalization,
 * and match E-E-A-T Author profiles without extra API calls.
 */
async function loadStoreContext(shopDomain, anchorKeyword = "") {
  const empty = {
    existingBlogs: [],
    cannibalizationMatches: [],
    storeProducts: [],
    authors: [],
  };
  if (!shopDomain || mongoose.connection.readyState !== 1) {
    return empty;
  }

  try {
    const kwTokens = String(anchorKeyword || "")
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ""))
      .filter((w) => w.length >= 2 && !TOPIC_STOP_WORDS.has(w));

    const [blogs, products, authors] = await Promise.all([
      Blog.find({ shopId: shopDomain })
        .select("title handle blogHandle status keywords liveUrl")
        .sort({ updatedAt: -1 })
        .limit(15)
        .lean(),
      Product.find({ shopDomain: shopDomain.toLowerCase() })
        .select("title handle price vendor")
        .sort({ syncedAt: -1 })
        .limit(12)
        .lean(),
      Author.find({ shopId: shopDomain, status: "active" })
        .select("name slug jobTitle knowsAbout")
        .sort({ isDefault: -1, updatedAt: -1 })
        .limit(6)
        .lean(),
    ]);

    const blogItems = (blogs || []).map((b) => ({
      title: b.title,
      url: b.liveUrl || `/blogs/${b.blogHandle || "news"}/${b.handle || ""}`,
      status: b.status || "draft",
      keywords: Array.isArray(b.keywords) ? b.keywords : [],
    }));

    const cannibalizationMatches = blogItems
      .filter((b) => {
        const hay = `${b.title} ${b.keywords.join(" ")}`.toLowerCase();
        const hits = kwTokens.filter((t) => hay.includes(t)).length;
        return kwTokens.length >= 2 ? hits >= 2 : hits >= 1;
      })
      .slice(0, 3);

    const storeProducts = (products || []).map((p) => ({
      title: p.title,
      handle: p.handle,
      url: `/products/${p.handle}`,
      price: p.price || "",
      vendor: p.vendor || "",
    }));

    return {
      existingBlogs: blogItems.slice(0, 6),
      cannibalizationMatches,
      storeProducts: storeProducts.slice(0, 6),
      authors: authors || [],
    };
  } catch (err) {
    console.warn("[ContentBrief] Store context load skipped:", err.message);
    return empty;
  }
}

/**
 * Step 1: Retrieve authoritative external sources (Serper Page-1 Google + Cheerio full article extraction
 * + relevant OpenAlex studies + Wikipedia) to ground the Content Brief strictly in real facts.
 */
async function retrieveGroundingEvidence({ primaryKeyword, niche, language, preferredProvider = null }) {
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  const topicAnchor = primaryKeyword || niche || "";
  const serperActive = isSerperConfigured();
  const academicQuery = await deriveEnglishResearchQuery(topicAnchor, isEn, preferredProvider);

  const [serperBundle, openAlexRes, wikiRes, newsRes] = await Promise.all([
    fetchSerperBundle(topicAnchor, language, 10),
    fetchOpenAlexStudies(academicQuery, 3),
    fetchWikipediaSources(niche || topicAnchor, language, 2),
    serperActive ? Promise.resolve([]) : fetchGoogleNewsRss(topicAnchor, language, 4),
  ]);

const LOW_AUTHORITY_HOST_REGEX = /(youtube\.com|youtu\.be|tiktok\.com|facebook\.com|instagram\.com|pinterest\.|voz\.vn|reddit\.com|quora\.com)/i;
const MARKETPLACE_HOST_REGEX = /(shopee\.vn|lazada\.vn|tiki\.vn|sendo\.vn|amazon\.com|ebay\.com|aliexpress\.com)/i;

  const serperSources = [
    ...(serperBundle.organic || []).slice(0, 8),
    ...(serperBundle.peopleAlsoAsk || [])
      .filter((p) => p?.url)
      .map((p) => ({
        title: p.title || p.question,
        url: p.url,
        snippet: p.snippet || p.question,
        origin: "serper_google_search",
      })),
  ];

  const relevantSources = [
    ...serperSources,
    ...newsRes,
    ...openAlexRes,
    ...wikiRes,
  ].filter(
    (src) =>
      src?.url &&
      !LOW_AUTHORITY_HOST_REGEX.test(String(src.url)) &&
      isSourceRelevantToTopic(src, primaryKeyword, niche, academicQuery)
  );

  // Prefer editorial/news/official/academic sources over raw marketplaces
  const editorialSources = relevantSources.filter((s) => !MARKETPLACE_HOST_REGEX.test(String(s.url)));
  const marketplaceSources = relevantSources.filter((s) => MARKETPLACE_HOST_REGEX.test(String(s.url)));
  const rawSources =
    editorialSources.length >= 2
      ? [...editorialSources, ...marketplaceSources.slice(0, 1)]
      : [...editorialSources, ...marketplaceSources.slice(0, 2)];

  // Keep up to 7 cleanest sources so the LLM never confuses source_id blocks
  const deduped = [];
  const seenUrls = new Set();
  for (const src of rawSources) {
    const u = String(src?.url || "").trim();
    if (!u || seenUrls.has(u)) continue;
    seenUrls.add(u);
    deduped.push(src);
    if (deduped.length >= 7) break;
  }

  let deepBudget = 5;
  const shouldDeepExtract = (src) => {
    if (deepBudget <= 0) return false;
    if (src.origin === "openalex_academic") return false;
    if (LOW_AUTHORITY_HOST_REGEX.test(String(src.url || ""))) return false;
    deepBudget -= 1;
    return true;
  };

  const verifiedSources = await Promise.all(
    deduped.map(async (src, idx) => {
      if (shouldDeepExtract(src)) {
        const deep = await fetchAndExtractArticleEvidence(
          src.url,
          [primaryKeyword, niche],
          4800
        );
        return {
          id: `S${idx + 1}`,
          title: src.title,
          raw_url: src.url,
          url: deep.resolvedUrl || src.url,
          domain: deep.domain,
          snippet: src.snippet || "",
          extracted_facts: deep.extractedFacts || [],
          extracted_text: deep.extractedText || "",
          deep_extracted: Boolean(deep.extractedFacts && deep.extractedFacts.length > 0),
          origin: src.origin,
          http_verified: deep.reachable,
          http_status: deep.httpStatus,
        };
      }

      const check = await resolveAndVerifyUrl(src.url, 3200);
      return {
        id: `S${idx + 1}`,
        title: src.title,
        raw_url: src.url,
        url: check.resolvedUrl || src.url,
        domain: check.domain,
        snippet: src.snippet || "",
        extracted_facts: [],
        extracted_text: "",
        deep_extracted: false,
        origin: src.origin,
        http_verified: check.reachable,
        http_status: check.httpStatus,
      };
    })
  );

  const canonicalSources = [];
  const seenResolved = new Set();
  for (const src of verifiedSources) {
    const key = src.url.toLowerCase();
    if (seenResolved.has(key)) continue;
    seenResolved.add(key);
    canonicalSources.push({
      ...src,
      id: `S${canonicalSources.length + 1}`,
    });
  }

  return {
    sources: canonicalSources,
    paaQuestions: (serperBundle.peopleAlsoAsk || []).map((p) => p.question).filter(Boolean),
    serperUsed: Boolean(serperBundle.available),
    deepExtractedCount: canonicalSources.filter((s) => s.deep_extracted).length,
  };
}

function buildSourceCorpus(src) {
  return `${src?.title || ""} ${src?.snippet || ""} ${src?.extracted_text || ""}`
    .toLowerCase()
    .replace(/,/g, ".");
}

function extractNumericClaims(pointText = "") {
  const pctClaims = Array.from(pointText.matchAll(/\b(\d+(?:[.,]\d+)?)\s*%/g)).map((m) =>
    m[1].replace(",", ".")
  );
  const specClaims = Array.from(
    pointText.matchAll(new RegExp(NUMERIC_SPEC_REGEX_SOURCE, "gi"))
  ).map((m) => m[1].replace(",", "."));

  return {
    pctClaims: Array.from(new Set(pctClaims)),
    allNumericClaims: Array.from(new Set([...pctClaims, ...specClaims])),
  };
}

/**
 * Step 3: Strict Source-Specific Deterministic Citation Guardrail.
 * - Verifies percentages AND unit specs strictly against the EXACT source_id cited (`citedCorpus`).
 * - Never validates S2 using text from S4 while leaving S2's URL attached.
 * - If S2 lacks the figures (or AI omitted source_id) and ONE unambiguous source Sx contains all cited figures,
 *   cleanly re-attributes the displayed link to Sx; otherwise flags `unverified` (Needs Review).
 */
export function verifyBriefCitations(rawPoints = [], retrievedSources = [], language = "vi") {
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  const sourceById = new Map(retrievedSources.map((s) => [s.id.toUpperCase(), s]));
  const sourceByUrl = new Map();
  for (const s of retrievedSources) {
    sourceByUrl.set(s.url.toLowerCase(), s);
    if (s.raw_url) sourceByUrl.set(s.raw_url.toLowerCase(), s);
  }

  const verifiedPoints = [];
  let verifiedCount = 0;
  let guidelineCount = 0;
  let unverifiedCount = 0;

  for (const rawItem of Array.isArray(rawPoints) ? rawPoints : []) {
    const isObj = rawItem && typeof rawItem === "object";
    const pointText = isObj
      ? String(rawItem.point || rawItem.text || "").trim()
      : String(rawItem || "").trim();
    if (!pointText) continue;

    const requestedId = isObj ? String(rawItem.source_id || "").trim().toUpperCase() : "";
    const requestedUrl = isObj ? String(rawItem.source_url || "").trim().toLowerCase() : "";
    const rawEvidenceType = isObj ? String(rawItem.evidence_type || "").trim() : "expert_guideline";

    let matchedSource =
      sourceById.get(requestedId) || sourceByUrl.get(requestedUrl) || null;
    const hasClaim = hasQuantitativeOrStudyClaim(pointText);
    const { pctClaims, allNumericClaims } = extractNumericClaims(pointText);

    // Check strictly against the cited source's own text ONLY
    let citedSourceMismatch = false;
    if (matchedSource && allNumericClaims.length > 0) {
      const citedCorpus = buildSourceCorpus(matchedSource);
      const requiredNums = pctClaims.length > 0 ? pctClaims : allNumericClaims;
      const allFoundInCited = requiredNums.every((num) => citedCorpus.includes(num));
      if (!allFoundInCited) {
        citedSourceMismatch = true;
      }
    }

    // If AI mis-indexed source_id OR forgot source_id on a factual claim,
    // check whether an unambiguous source actually contains ALL required numeric claims.
    let reattributed = false;
    if ((citedSourceMismatch || (!matchedSource && hasClaim)) && allNumericClaims.length > 0) {
      const candidates = retrievedSources.filter((src) => {
        const corpus = buildSourceCorpus(src);
        return allNumericClaims.every((num) => corpus.includes(num));
      });

      if (candidates.length === 1) {
        matchedSource = candidates[0];
        citedSourceMismatch = false;
        reattributed = true;
      } else if (citedSourceMismatch) {
        // Cited source doesn't contain the figures and no unique replacement exists -> reject bad link
        matchedSource = null;
      }
    }

    if (matchedSource && !citedSourceMismatch) {
      verifiedCount++;
      verifiedPoints.push({
        point: pointText,
        evidence_type: "grounded_citation",
        verification_status: "verified",
        source_id: matchedSource.id,
        source_title: matchedSource.title,
        source_url: matchedSource.url,
        source_domain: matchedSource.domain,
        source_origin: matchedSource.origin,
        http_verified: matchedSource.http_verified,
        http_status: matchedSource.http_status,
        reattributed_source: reattributed,
        verification_note: isEn
          ? `Grounded via ${matchedSource.domain || matchedSource.origin}${
              matchedSource.http_verified ? " (HTTP Verified)" : ""
            }`
          : `Đối soát từ nguồn ${matchedSource.domain || matchedSource.origin}${
              matchedSource.http_verified ? " (Link hoạt động)" : ""
            }`,
      });
    } else if (hasClaim || citedSourceMismatch) {
      unverifiedCount++;
      verifiedPoints.push({
        point: pointText,
        evidence_type: rawEvidenceType || "unverified_claim",
        verification_status: "unverified",
        source_id: null,
        source_title: null,
        source_url: null,
        source_domain: null,
        source_origin: null,
        http_verified: false,
        http_status: null,
        verification_note: isEn
          ? citedSourceMismatch
            ? "Cited figures did not match the retrieved text of the attached source — review before publishing."
            : "Contains statistics or study claims without a verified source URL — review before publishing."
          : citedSourceMismatch
          ? "Số liệu chưa khớp với nội dung trích xuất từ chính nguồn đã gắn — cần kiểm tra lại."
          : "Có chứa số liệu/dẫn chứng nhưng chưa có URL nguồn xác thực — cần rà soát lại trước khi đăng.",
      });
    } else {
      guidelineCount++;
      verifiedPoints.push({
        point: pointText,
        evidence_type: "expert_guideline",
        verification_status: "guideline",
        source_id: null,
        source_title: null,
        source_url: null,
        source_domain: null,
        source_origin: null,
        http_verified: false,
        http_status: null,
        verification_note: isEn
          ? "Editorial E-E-A-T strategy direction (no external statistic claimed)."
          : "Định hướng triển khai nội dung chuyên môn (không bịa số liệu bên ngoài).",
      });
    }
  }

  return {
    key_talking_points: verifiedPoints,
    verification_summary: {
      total_points: verifiedPoints.length,
      verified_count: verifiedCount,
      guideline_count: guidelineCount,
      unverified_count: unverifiedCount,
      retrieved_sources_count: retrievedSources.length,
      checked_at: new Date().toISOString(),
    },
  };
}

function buildFallbackGroundedBrief({
  primaryKeyword,
  secondaryKeywords,
  intent,
  isEn,
  retrievedSources,
}) {
  const defaults = intentToDefaults(intent);
  const talkingPoints = [];

  for (const src of retrievedSources.slice(0, 2)) {
    const rawDetail =
      (Array.isArray(src.extracted_facts) && src.extracted_facts[0]) || src.snippet || "";
    const excerptClean = rawDetail ? ` — ${rawDetail.slice(0, 180)}` : "";
    talkingPoints.push({
      point: isEn
        ? `Reference verified source "${src.title}" when covering real specs and context for ${primaryKeyword}${excerptClean}`
        : `Tham chiếu nguồn thực tế "${src.title}" để dẫn thông số và bối cảnh chuẩn xác cho ${primaryKeyword}${excerptClean}`,
      evidence_type: "grounded_citation",
      source_id: src.id,
    });
  }

  talkingPoints.push({
    point: isEn
      ? `Outline practical buyer evaluation criteria, trade-offs, and common mistakes when choosing ${primaryKeyword}.`
      : `Phân tích tiêu chí lựa chọn thực tế, sự khác biệt giữa các phân khúc và các lỗi thường gặp khi dùng ${primaryKeyword}.`,
    evidence_type: "expert_guideline",
    source_id: null,
  });

  const baseTitle = isEn
    ? `${primaryKeyword}: Complete Buyer & Setup Guide`
    : `${primaryKeyword}: Kinh nghiệm chọn mua & sử dụng`;

  return {
    primary_keyword: primaryKeyword,
    secondary_keywords: secondaryKeywords,
    dominant_intent: intent,
    ...defaults,
    target_audience: isEn
      ? `Readers and shoppers researching reliable guidance and comparisons for ${primaryKeyword}.`
      : `Khách hàng và độc giả đang tìm hiểu thông tin đáng tin cậy để lựa chọn hoặc sử dụng ${primaryKeyword}.`,
    excerpt: clampTextLength(
      isEn
        ? `Practical buying criteria, real-world trade-offs, and verified specs to help you choose ${primaryKeyword}.`
        : `Tổng hợp tiêu chí chọn mua thực tế, thông số kiểm chứng và kinh nghiệm dùng ${primaryKeyword} hiệu quả.`,
      180
    ),
    featured_image_prompt: clampTextLength(
      `Photorealistic 16:9 editorial studio photograph showcasing ${primaryKeyword} in natural clean lighting, modern home or lifestyle backdrop, crisp detail, zero overlaid text`,
      180
    ),
    seo_meta: {
      seo_title: clampTextLength(baseTitle, 52),
      h1_title: clampTextLength(baseTitle, 65),
      meta_description: clampTextLength(
        isEn
          ? `Learn key criteria, real-world trade-offs, and practical recommendations for ${primaryKeyword} before you decide.`
          : `Tìm hiểu tiêu chí cốt lõi, ưu nhược điểm thực tế và kinh nghiệm chọn ${primaryKeyword} phù hợp nhất.`,
        158
      ),
      url_slug: toCleanUrlSlug(primaryKeyword, 60),
      image_alt_text: clampTextLength(
        isEn
          ? `Close-up comparison and practical setup of ${primaryKeyword}`
          : `Hình ảnh minh họa chi tiết và cách chọn ${primaryKeyword}`,
        125
      ),
    },
    key_talking_points: talkingPoints,
    geo_blueprint: {
      answer_block_focus: isEn
        ? `Concise 45-60 word direct summary covering core criteria, ideal use cases, and key trade-offs for ${primaryKeyword}.`
        : `Đoạn tóm tắt trực diện 45-60 từ nêu rõ tiêu chí cốt lõi, đối tượng phù hợp và lưu ý quan trọng về ${primaryKeyword}.`,
      comparison_table_idea: isEn
        ? `Side-by-side decision table comparing ${primaryKeyword} options across specs, durability, target use case, and budget.`
        : `Bảng so sánh đối chiếu các lựa chọn ${primaryKeyword} theo thông số cốt lõi, độ bền, nhu cầu thực tế và tầm giá.`,
      faq_questions: isEn
        ? [
            `What key factors matter most when choosing ${primaryKeyword}?`,
            `How do you avoid common mistakes when buying or using ${primaryKeyword}?`,
            `Which option of ${primaryKeyword} fits different budgets and needs?`,
          ]
        : [
            `Tiêu chí nào quan trọng nhất khi đánh giá ${primaryKeyword}?`,
            `Làm sao chọn ${primaryKeyword} phù hợp với nhu cầu sử dụng thực tế?`,
            `Cần lưu ý gì về thông số và độ bền khi chọn mua ${primaryKeyword}?`,
          ],
    },
    princeton_geo_signals: {
      domain_technical_terms: [],
      expert_quote_or_verdict: isEn
        ? `Evaluate real-world durability and verified specs side-by-side rather than relying on headline marketing claims.`
        : `Đánh giá độ bền thực tế và thông số kiểm chứng thay vì chỉ dựa vào mô tả quảng cáo chung chung.`,
    },
    eeat_and_media_plan: {
      experience_angle: isEn
        ? `Highlight hands-on testing observations, maintenance trade-offs, and who should skip certain options.`
        : `Chia sẻ góc nhìn sử dụng thực tế, ưu nhược điểm theo từng nhu cầu và trường hợp không nên chọn.`,
      media_recommendations: isEn
        ? `Include a crisp 16:9 product comparison photo near the criteria section with descriptive alt text, plus a short setup/usage clip if helpful.`
        : `Chèn ảnh sắc nét (có alt text mô tả) ngay cạnh phần tiêu chí đánh giá và cân nhắc video hướng dẫn ngắn nếu cần.`,
      internal_link_topics: isEn
        ? [`Related ${primaryKeyword} collection`, `Care & maintenance guide`]
        : [`Bộ sưu tập ${primaryKeyword} liên quan`, `Hướng dẫn bảo quản & sử dụng`],
      anti_cannibalization_note: isEn
        ? `Consolidate primary and secondary queries into this single authoritative pillar guide rather than creating thin separate pages.`
        : `Gộp toàn bộ nhóm từ khóa vào một bài trụ cột chuyên sâu thay vì tách thành nhiều trang mỏng lặp nội dung.`,
      freshness_update_note: isEn
        ? `Verify current-year specs, availability, and pricing before publishing, and refresh or remove outdated claims periodically.`
        : `Kiểm tra lại thông số, mẫu mã và mặt bằng giá hiện hành trước khi đăng; định kỳ cập nhật hoặc bỏ thông tin lỗi thời.`,
    },
    suggested_cta: isEn
      ? `Explore our curated ${primaryKeyword} collection to compare specs and find the best match.`
      : `Khám phá bộ sưu tập ${primaryKeyword} tại cửa hàng để xem chi tiết sản phẩm và nhận tư vấn phù hợp.`,
    target_word_count: 1800,
  };
}

/**
 * Generate a Web-Grounded SEO & GEO Content Brief using OpenAI GPT (Structured Outputs)
 * or @google/genai SDK fallback, backed by Serper Page-1 SERP + Cheerio article extraction
 * + OpenAlex/Wikipedia + optional store context + deterministic citation verification.
 */
export async function generateGroundedContentBrief({
  primary_keyword = null,
  selected_keywords = null,
  niche = null,
  known_intent = null,
  language = "vi",
  business_desc = null,
  target_customer = null,
  shopDomain = null,
  provider: preferredProvider = null,
}) {
  const startedAt = Date.now();
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  const selected = Array.isArray(selected_keywords)
    ? selected_keywords.filter((s) => s?.keyword && String(s.keyword).trim())
    : [];
  const isMulti = selected.length >= 2;

  const anchorKw = isMulti
    ? (
        selected.find((s) =>
          ["commercial", "informational"].includes(String(s.intent || "").toLowerCase())
        ) || selected[0]
      ).keyword.trim()
    : String(primary_keyword || selected[0]?.keyword || "").trim();

  if (!anchorKw) {
    throw new Error("Either primary_keyword or selected_keywords is required.");
  }

  const resolvedIntent = refineSearchIntent(
    anchorKw,
    known_intent || (isMulti ? selected[0]?.intent : null) || "Commercial"
  );

  // Step 1: Gather Serper + Cheerio extracted article body + OpenAlex/Wikipedia + optional store context
  const [evidence, storeContext] = await Promise.all([
    retrieveGroundingEvidence({
      primaryKeyword: anchorKw,
      niche,
      language,
      preferredProvider,
    }),
    loadStoreContext(shopDomain, anchorKw),
  ]);

  const sourcesText =
    evidence.sources.length > 0
      ? evidence.sources
          .map((s) => {
            const factsBlock =
              Array.isArray(s.extracted_facts) && s.extracted_facts.length > 0
                ? `\n  Extracted Real Article Content:\n${s.extracted_facts
                    .map((f) => `    • ${f}`)
                    .join("\n")}`
                : "";
            return `=== [${s.id}] ===\n  Title: ${s.title}\n  URL: ${s.url}\n  Domain: ${
              s.domain || "web"
            } | Origin: ${s.origin}\n  Google Snippet: ${
              s.snippet || "(See source title)"
            }${factsBlock}\n=== [/${s.id}] ===`;
          })
          .join("\n\n")
      : "(No external sources retrieved — write qualitative editorial directions ONLY without inventing statistics)";

  let synthesized = null;
  let briefProvider = "grounded_fallback";
  let llmProviderTag = "fallback";
  let usedBriefModel = "deterministic";

  // Step 2: Synthesize strategic brief strictly grounded in extracted article evidence
  if (isResearchLlmConfigured()) {
    try {
      const targetLangLabel = isEn
        ? "English (US)"
        : "Vietnamese (natural, accurate full diacritics)";

      const storeContextLines = [];
      if (storeContext.storeProducts.length > 0) {
        storeContextLines.push(
          `Available Store Products (for natural SXO internal links/CTA):\n${storeContext.storeProducts
            .map((p) => `- ${p.title} (${p.url})`)
            .join("\n")}`
        );
      }
      if (storeContext.existingBlogs.length > 0) {
        storeContextLines.push(
          `Existing Store Blog Posts (for internal linking & avoiding duplicate topics):\n${storeContext.existingBlogs
            .map((b) => `- ${b.title} (${b.url})`)
            .join("\n")}`
        );
      }
      if (storeContext.cannibalizationMatches.length > 0) {
        storeContextLines.push(
          `POTENTIAL KEYWORD CANNIBALIZATION DETECTED:\n${storeContext.cannibalizationMatches
            .map((m) => `- Existing ${m.status} post: "${m.title}" (${m.url})`)
            .join("\n")}`
        );
      }
      const storeContextBlock =
        storeContextLines.length > 0
          ? `\n=== SHOPIFY STORE CONTEXT ===\n${storeContextLines.join("\n\n")}\n`
          : "";

      const hasBiz = Boolean(String(business_desc || "").trim());
      const hasAud = Boolean(String(target_customer || "").trim());
      const contextMode =
        hasBiz && hasAud
          ? "both_provided"
          : hasBiz
          ? "business_only"
          : hasAud
          ? "audience_only"
          : "none_provided";

      const keywordDirective = isMulti
        ? `Input Mode: MULTI-KEYWORD CLUSTER (${selected.length} keywords selected). Choose the broadest core keyword from Selected Keywords as "primary_keyword", keep all other selected keywords in "secondary_keywords", and unify them into one cohesive pillar brief.`
        : `Input Mode: SINGLE KEYWORD. Keep "${anchorKw}" as "primary_keyword"${
            known_intent ? ` and keep "dominant_intent" as "${resolvedIntent}"` : ""
          }. Generate 3 distinct "secondary_keywords" representing Query Fan-Out sub-angles (criteria, specs, comparison, care) without near-duplicate grammatical variants.`;

      const selectionSection = isMulti
        ? `Selected Keywords:\n${selected
            .map((s) => `- ${s.keyword}${s.intent ? ` (${s.intent})` : ""}`)
            .join("\n")}`
        : `Primary Keyword: ${anchorKw}${known_intent ? `\nKnown Intent: ${resolvedIntent}` : ""}`;

      const paaText =
        evidence.paaQuestions?.length > 0
          ? `\n=== GOOGLE PEOPLE ALSO ASK (PREFER FOR FAQ_QUESTIONS) ===\n${evidence.paaQuestions
              .map((q) => `- ${q}`)
              .join("\n")}`
          : "";

      const userPrompt = `Target Output Language: ${targetLangLabel}
${keywordDirective}
Context Availability: ${contextMode}${
        !hasBiz && !hasAud
          ? " (infer the ideal reader persona and store-agnostic expert angle directly from search intent and [Sx] sources)"
          : ""
      }

${selectionSection}
${niche ? `Niche / Topic Context: ${niche}` : ""}
${hasBiz ? `Business Description: ${String(business_desc).trim()}` : ""}
${hasAud ? `Target Customer: ${String(target_customer).trim()}` : ""}
${storeContextBlock}
=== RETRIEVED GROUNDING SOURCES (STRICT WHITELIST) ===
${sourcesText}
${paaText}`;

      const { parsed, modelUsed, provider } = await callResearchLlmJson({
        prompt: userPrompt,
        systemInstruction: BRIEF_SYSTEM_INSTRUCTION,
        temperature: 0.2,
        timeoutMs: 90000,
        preferredProvider,
        jsonSchema: CONTENT_BRIEF_JSON_SCHEMA,
        schemaName: "seo_geo_content_brief",
      });

      if (parsed && parsed.primary_keyword && parsed.geo_blueprint) {
        synthesized = parsed;
        llmProviderTag = provider || "llm";
        usedBriefModel = modelUsed || llmProviderTag;
        briefProvider = evidence.serperUsed
          ? `${modelUsed}+serper_cheerio_grounding`
          : `${modelUsed}+open_grounding`;
      }
    } catch (err) {
      console.warn("[ContentBrief] LLM synthesis failed, using grounded fallback:", err.message);
    }
  }

  const fallbackSec = isMulti
    ? selected
        .map((s) => s.keyword.trim())
        .filter((k) => k.toLowerCase() !== anchorKw.toLowerCase())
    : isEn
    ? [`how to choose ${anchorKw}`, `${anchorKw} comparison`, `${anchorKw} buying criteria`]
    : [`kinh nghiệm chọn ${anchorKw}`, `so sánh các loại ${anchorKw}`, `tiêu chí mua ${anchorKw}`];

  if (!synthesized) {
    synthesized = buildFallbackGroundedBrief({
      primaryKeyword: anchorKw,
      secondaryKeywords: fallbackSec,
      intent: resolvedIntent,
      isEn,
      retrievedSources: evidence.sources,
    });
  }

  const dominantIntent =
    known_intent && !isMulti
      ? resolvedIntent
      : pickEnum(synthesized.dominant_intent, VALID_INTENTS, resolvedIntent);
  const defaults = intentToDefaults(dominantIntent);

  // Step 3: Strict Source-Specific Deterministic Verification (with complete field-level fallbacks)
  const cleanSecondaryKws = Array.isArray(synthesized.secondary_keywords)
    ? synthesized.secondary_keywords.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  const resolvedSecondaryKws = cleanSecondaryKws.length > 0 ? cleanSecondaryKws : fallbackSec;

  const groundedFallback = buildFallbackGroundedBrief({
    primaryKeyword: anchorKw,
    secondaryKeywords: resolvedSecondaryKws,
    intent: dominantIntent,
    isEn,
    retrievedSources: evidence.sources,
  });

  const rawTalkingPoints = Array.isArray(synthesized.key_talking_points)
    ? synthesized.key_talking_points.filter((item) =>
        typeof item === "string" ? item.trim() : String(item?.point || item?.text || "").trim()
      )
    : [];
  const mergedTalkingPoints =
    rawTalkingPoints.length >= 2
      ? rawTalkingPoints
      : [
          ...rawTalkingPoints,
          ...groundedFallback.key_talking_points.slice(
            0,
            Math.max(0, 3 - rawTalkingPoints.length)
          ),
        ];

  let verification = verifyBriefCitations(
    mergedTalkingPoints,
    evidence.sources,
    language
  );
  if (verification.key_talking_points.length === 0) {
    verification = verifyBriefCitations(
      groundedFallback.key_talking_points,
      evidence.sources,
      language
    );
  }

  const primaryKwFinal = String(synthesized.primary_keyword || anchorKw).trim();
  const geoBp = synthesized.geo_blueprint || {};
  const rawSeoMeta = synthesized.seo_meta || {};
  const rawPrinceton = synthesized.princeton_geo_signals || {};
  const rawEeatPlan = synthesized.eeat_and_media_plan || {};

  const fallbackSeoTitle = clampTextLength(primaryKwFinal, 52);
  const fallbackH1 = clampTextLength(rawSeoMeta.h1_title || rawSeoMeta.seo_title || primaryKwFinal, 65);
  const seoMeta = {
    seo_title: clampTextLength(rawSeoMeta.seo_title || fallbackSeoTitle, 52),
    h1_title: clampTextLength(rawSeoMeta.h1_title || fallbackH1, 68),
    meta_description: clampTextLength(
      rawSeoMeta.meta_description ||
        (isEn
          ? `Discover practical criteria, verified specs, and honest comparisons for ${primaryKwFinal}.`
          : `Tìm hiểu tiêu chí đánh giá, thông số thực tế và kinh nghiệm chọn ${primaryKwFinal} hiệu quả.`),
      158
    ),
    url_slug: toCleanUrlSlug(rawSeoMeta.url_slug || primaryKwFinal, 64),
    image_alt_text: clampTextLength(
      rawSeoMeta.image_alt_text ||
        (isEn
          ? `Practical guide and key features of ${primaryKwFinal}`
          : `Hình ảnh minh họa chi tiết về ${primaryKwFinal}`),
      125
    ),
  };

  // Match best-fit Author from Store Authors (E-E-A-T)
  const bestAuthor =
    storeContext.authors.find((a) => {
      const expertise = Array.isArray(a.knowsAbout) ? a.knowsAbout.join(" ").toLowerCase() : "";
      return anchorKw
        .toLowerCase()
        .split(/\s+/)
        .some((tok) => tok.length >= 3 && expertise.includes(tok));
    }) ||
    storeContext.authors[0] ||
    null;

  const storeInternalLinks = [
    ...storeContext.existingBlogs.slice(0, 2).map((b) => `${b.title} (${b.url})`),
    ...storeContext.storeProducts.slice(0, 2).map((p) => `${p.title} (${p.url})`),
  ];

  const internalLinkTopics =
    Array.isArray(rawEeatPlan.internal_link_topics) && rawEeatPlan.internal_link_topics.length > 0
      ? rawEeatPlan.internal_link_topics.map((t) => String(t || "").trim()).filter(Boolean)
      : storeInternalLinks;

  const cleanDomainTerms = Array.isArray(rawPrinceton.domain_technical_terms)
    ? rawPrinceton.domain_technical_terms.map((t) => String(t || "").trim()).filter(Boolean)
    : [];

  const resolvedAudience =
    String(synthesized.target_audience || "").trim() ||
    String(target_customer || "").trim() ||
    groundedFallback.target_audience;

  const resolvedCta =
    String(synthesized.suggested_cta || "").trim() ||
    (storeContext.storeProducts[0]
      ? isEn
        ? `Explore ${storeContext.storeProducts[0].title} (${storeContext.storeProducts[0].url}) to compare specs and find the right option.`
        : `Tham khảo sản phẩm ${storeContext.storeProducts[0].title} (${storeContext.storeProducts[0].url}) để đối chiếu thông số và lựa chọn phù hợp.`
      : groundedFallback.suggested_cta);

  const resolvedExpertVerdict =
    String(rawPrinceton.expert_quote_or_verdict || "").trim() ||
    groundedFallback.princeton_geo_signals.expert_quote_or_verdict;

  const cleanFaqQuestions = Array.isArray(geoBp.faq_questions)
    ? geoBp.faq_questions.map((q) => String(q || "").trim()).filter(Boolean)
    : [];

  const briefResult = {
    primary_keyword: primaryKwFinal,
    secondary_keywords: resolvedSecondaryKws,
    dominant_intent: dominantIntent,
    funnel_stage: pickEnum(synthesized.funnel_stage, VALID_FUNNELS, defaults.funnel_stage),
    recommended_content_type: pickEnum(
      synthesized.recommended_content_type,
      VALID_CONTENT_TYPES,
      defaults.recommended_content_type
    ),
    recommended_style: pickEnum(
      synthesized.recommended_style,
      VALID_STYLES,
      defaults.recommended_style
    ),
    recommended_tone: pickEnum(
      synthesized.recommended_tone,
      VALID_TONES,
      defaults.recommended_tone
    ),
    recommended_complexity: pickEnum(
      synthesized.recommended_complexity,
      VALID_COMPLEXITIES,
      defaults.recommended_complexity
    ),
    target_audience: resolvedAudience,
    excerpt: clampTextLength(synthesized.excerpt || seoMeta.meta_description, 190),
    featured_image_prompt: clampTextLength(
      synthesized.featured_image_prompt ||
        `Photorealistic 16:9 editorial photo representing ${primaryKwFinal}, clean studio lighting, no text overlay`,
      180
    ),
    seo_meta: seoMeta,
    key_talking_points: verification.key_talking_points,
    geo_blueprint: {
      answer_block_focus:
        String(geoBp.answer_block_focus || "").trim() ||
        groundedFallback.geo_blueprint.answer_block_focus,
      comparison_table_idea:
        String(geoBp.comparison_table_idea || "").trim() ||
        groundedFallback.geo_blueprint.comparison_table_idea,
      faq_questions:
        cleanFaqQuestions.length > 0
          ? cleanFaqQuestions
          : groundedFallback.geo_blueprint.faq_questions,
    },
    princeton_geo_signals: {
      domain_technical_terms:
        cleanDomainTerms.length > 0
          ? cleanDomainTerms
          : isEn
          ? [primaryKwFinal, "material durability", "safety certification", "buying criteria"]
          : [primaryKwFinal, "tiêu chuẩn chất lượng", "chứng nhận an toàn", "thông số kỹ thuật"],
      expert_quote_or_verdict: resolvedExpertVerdict,
    },
    eeat_and_media_plan: {
      experience_angle:
        String(rawEeatPlan.experience_angle || "").trim() ||
        groundedFallback.eeat_and_media_plan.experience_angle,
      media_recommendations:
        String(rawEeatPlan.media_recommendations || "").trim() ||
        groundedFallback.eeat_and_media_plan.media_recommendations,
      internal_link_topics: internalLinkTopics,
      anti_cannibalization_note:
        String(rawEeatPlan.anti_cannibalization_note || "").trim() ||
        groundedFallback.eeat_and_media_plan.anti_cannibalization_note,
      freshness_update_note:
        String(rawEeatPlan.freshness_update_note || "").trim() ||
        groundedFallback.eeat_and_media_plan.freshness_update_note,
      cannibalization_matches: storeContext.cannibalizationMatches,
      recommended_author: bestAuthor
        ? {
            id: String(bestAuthor._id || bestAuthor.id || ""),
            name: bestAuthor.name,
            jobTitle: bestAuthor.jobTitle || "",
          }
        : null,
      store_internal_links: storeContext.existingBlogs.slice(0, 3),
      store_products: storeContext.storeProducts.slice(0, 3),
    },
    suggested_cta: resolvedCta,
    target_word_count: Number(synthesized.target_word_count) || 1800,
    source:
      llmProviderTag === "openai"
        ? "grounded_openai_pipeline"
        : llmProviderTag === "gemini"
        ? "grounded_gemini_pipeline"
        : "deterministic_grounded_fallback",
    grounding_provider: briefProvider,
    verification_summary: {
      ...verification.verification_summary,
      deep_extracted_sources_count: evidence.deepExtractedCount || 0,
    },
  };
  logAiModelUsed("ContentBrief", {
    provider: llmProviderTag,
    model: usedBriefModel,
    elapsedMs: Date.now() - startedAt,
  });
  return briefResult;
}
