import {
  callGeminiJson,
  fetchSerperBundle,
  fetchOpenAlexStudies,
  fetchWikipediaSources,
  fetchGoogleNewsRss,
  resolveAndVerifyUrl,
  fetchAndExtractArticleEvidence,
  isGeminiConfigured,
  isSerperConfigured,
} from "./researchGrounding.service.js";
import { refineSearchIntent } from "./keywordResearch.service.js";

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
      };
    case "Transactional":
      return {
        funnel_stage: "BOFU",
        recommended_content_type: "Buyer's guide",
        recommended_style: "Persuasive",
        recommended_tone: "Authoritative",
      };
    case "Navigational":
      return {
        funnel_stage: "MOFU",
        recommended_content_type: "Informational",
        recommended_style: "Conversational",
        recommended_tone: "Friendly",
      };
    default:
      return {
        funnel_stage: "TOFU",
        recommended_content_type: "Informational",
        recommended_style: "Informative",
        recommended_tone: "Friendly",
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
    /\b\d+(?:[.,]\d+)?\s*(?:x|lần|times|giờ|ngày|tháng|năm|tuần|phút|giây|mah|dpi|hz|gram|g\b|kg|mm|cm|mg|ml|spf|nút|buttons?|hours?|days?|months?|years?|triệu|nghìn|đồng|vnđ|k\b)/i.test(
      s
    ) ||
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

async function deriveEnglishResearchQuery(topicAnchor, isEn) {
  const clean = String(topicAnchor || "").trim();
  if (!clean || isEn || !isGeminiConfigured()) return clean;
  try {
    const { parsed } = await callGeminiJson({
      prompt: `Translate this topic into a concise 2-4 word English academic search query: "${clean}".
Return JSON ONLY: { "query": "..." }`,
      temperature: 0.1,
      timeoutMs: 5000,
    });
    const q = String(parsed?.query || "").trim();
    return q || clean;
  } catch {
    return clean;
  }
}

/**
 * Step 1: Retrieve authoritative external sources (Serper Page-1 Google + Cheerio full article extraction
 * + relevant OpenAlex studies + Wikipedia) to ground the Content Brief strictly in real facts.
 */
async function retrieveGroundingEvidence({ primaryKeyword, niche, language }) {
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  const topicAnchor = primaryKeyword || niche || "";
  const serperActive = isSerperConfigured();
  const academicQuery = await deriveEnglishResearchQuery(topicAnchor, isEn);

  const [serperBundle, openAlexRes, wikiRes, newsRes] = await Promise.all([
    fetchSerperBundle(topicAnchor, language, 10),
    fetchOpenAlexStudies(academicQuery, 3),
    fetchWikipediaSources(niche || topicAnchor, language, 2),
    serperActive ? Promise.resolve([]) : fetchGoogleNewsRss(topicAnchor, language, 4),
  ]);

  const serperSources = [
    ...(serperBundle.organic || []).slice(0, 7),
    ...(serperBundle.peopleAlsoAsk || [])
      .filter((p) => p?.url)
      .map((p) => ({
        title: p.title || p.question,
        url: p.url,
        snippet: p.snippet || p.question,
        origin: "serper_google_search",
      })),
  ];

  const rawSources = [
    ...serperSources,
    ...newsRes,
    ...openAlexRes,
    ...wikiRes,
  ].filter((src) => isSourceRelevantToTopic(src, primaryKeyword, niche, academicQuery));

  // Keep up to 7 cleanest sources so Gemini never confuses source_id blocks
  const deduped = [];
  const seenUrls = new Set();
  for (const src of rawSources) {
    const u = String(src?.url || "").trim();
    if (!u || seenUrls.has(u)) continue;
    seenUrls.add(u);
    deduped.push(src);
    if (deduped.length >= 7) break;
  }

  const nonArticleHosts = /(youtube\.com|youtu\.be|tiktok\.com|facebook\.com|instagram\.com)/i;
  let deepBudget = 5;
  const shouldDeepExtract = (src) => {
    if (deepBudget <= 0) return false;
    if (src.origin === "openalex_academic") return false;
    if (nonArticleHosts.test(String(src.url || ""))) return false;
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
    pointText.matchAll(
      /\b(\d+(?:[.,]\d+)?)\s*(?:x|lần|times|giờ|ngày|tháng|năm|tuần|phút|giây|mah|dpi|hz|gram|g\b|kg|mm|cm|mg|ml|spf|nút|buttons?|hours?|days?|months?|years?|triệu|nghìn|đồng|vnđ|k\b)/gi
    )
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

  return {
    primary_keyword: primaryKeyword,
    secondary_keywords: secondaryKeywords,
    dominant_intent: intent,
    ...defaults,
    target_audience: isEn
      ? `Readers and shoppers researching reliable guidance and comparisons for ${primaryKeyword}.`
      : `Khách hàng và độc giả đang tìm hiểu thông tin đáng tin cậy để lựa chọn hoặc sử dụng ${primaryKeyword}.`,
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
    suggested_cta: isEn
      ? `Explore our curated ${primaryKeyword} collection to compare specs and find the best match.`
      : `Khám phá bộ sưu tập ${primaryKeyword} tại cửa hàng để xem chi tiết sản phẩm và nhận tư vấn phù hợp.`,
    target_word_count: 1800,
  };
}

/**
 * Generate a Web-Grounded SEO & GEO Content Brief using @google/genai (Hydrogen first)
 * backed by Serper Page-1 SERP + Cheerio article extraction + deterministic citation verification.
 */
export async function generateGroundedContentBrief({
  primary_keyword = null,
  selected_keywords = null,
  niche = null,
  known_intent = null,
  language = "vi",
  business_desc = null,
  target_customer = null,
}) {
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

  // Step 1: Gather Serper + Cheerio extracted article body + OpenAlex/Wikipedia
  const evidence = await retrieveGroundingEvidence({
    primaryKeyword: anchorKw,
    niche,
    language,
  });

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

  // Step 2: Synthesize strategic brief strictly grounded in extracted article evidence
  if (isGeminiConfigured()) {
    try {
      const targetLangLabel = isEn
        ? "English (US)"
        : "Vietnamese (natural, accurate full diacritics)";

      const sysInstruction = `You are a Principal SEO & GEO Content Strategist creating an actionable, Studio-ready Content Brief for an e-commerce blog.
Return ONLY valid JSON matching this exact schema:
{
  "primary_keyword": "<string>",
  "secondary_keywords": ["<string>"],
  "dominant_intent": "Informational | Commercial | Transactional | Navigational",
  "funnel_stage": "TOFU | MOFU | BOFU",
  "recommended_content_type": "Informational | Buyer's guide | How-to | FAQ",
  "recommended_style": "Analytical | Informative | Instructive | Persuasive | Conversational | Technical | Expository",
  "recommended_tone": "Authoritative | Caring | Friendly | Informative | Formal | Conversational",
  "target_audience": "<concise persona description>",
  "key_talking_points": [
    {
      "point": "<concise actionable brief point in ${targetLangLabel}>",
      "evidence_type": "grounded_citation | expert_guideline",
      "source_id": "<exact S1..S7 block ID if backed by Retrieved Grounding Sources, otherwise null>"
    }
  ],
  "geo_blueprint": {
    "answer_block_focus": "<40-60 word guidance for direct AI snippet summary>",
    "comparison_table_idea": "<structured table column & criteria plan>",
    "faq_questions": ["<question 1>", "<question 2>", "<question 3>"]
  },
  "suggested_cta": "<natural store CTA>",
  "target_word_count": 1800
}

STRICT ANTI-HALLUCINATION & E-E-A-T RULES:
1. ZERO FABRICATED STATS: NEVER invent percentages, sample sizes, battery specs, prices, clinical studies, or certifications from memory.
2. EXACT SOURCE BLOCK ATTRIBUTION: Inspect each delimited === [Sx] === block below ("Extracted Real Article Content" and "Google Snippet"). Whenever a talking point states ANY real spec, number, model, benchmark, or factual finding from [Sx], set "evidence_type": "grounded_citation" and set "source_id" to that EXACT block ID (e.g. "S2"). Keep each "grounded_citation" bullet anchored to ONE single [Sx] block — NEVER merge numbers from two different [Sx] blocks into the same bullet, and double-check every figure literally appears inside THAT single [Sx] block.
3. QUALITATIVE GUIDELINES WHEN STATS ARE ABSENT: If no source block supports a needed sub-point with concrete numbers, write crisp qualitative strategic guidance with "evidence_type": "expert_guideline" and "source_id": null (zero guessed numbers).
4. Provide 3-4 well-structured "key_talking_points" (prefer at least 2 grounded citations when sources contain real facts/specs, plus 1-2 practical editorial strategy points). Keep each point concise so it acts as a clear roadmap for the article writer.
5. ${
        isMulti
          ? `Choose the broadest core keyword from Selected keywords as "primary_keyword", and keep the rest in "secondary_keywords".`
          : `Keep "${anchorKw}" as "primary_keyword", suggest 3 semantically complementary "secondary_keywords"${
              known_intent ? `, and keep "dominant_intent" as "${resolvedIntent}"` : ""
            }.`
      }
6. STRICT ENUM ALIGNMENT: "recommended_style" and "recommended_tone" MUST strictly pick one of the listed English enum words (do NOT output unlisted words like "Educational").
7. All prose content ("target_audience", "key_talking_points[].point", "geo_blueprint", "suggested_cta", and keywords) MUST be in ${targetLangLabel}.`;

      const selectionSection = isMulti
        ? `Selected keywords:\n${selected
            .map((s) => `- ${s.keyword}${s.intent ? ` (${s.intent})` : ""}`)
            .join("\n")}`
        : `Primary keyword: ${anchorKw}${known_intent ? `\nKnown intent: ${resolvedIntent}` : ""}`;

      const paaText =
        evidence.paaQuestions?.length > 0
          ? `\n=== GOOGLE PEOPLE ALSO ASK (PREFER FOR FAQ_QUESTIONS) ===\n${evidence.paaQuestions
              .map((q) => `- ${q}`)
              .join("\n")}`
          : "";

      const userPrompt = `${selectionSection}
${niche ? `Niche / Topic Context: ${niche}` : ""}
Language: ${isEn ? "English (US)" : "Vietnamese"}
${business_desc ? `Business Description: ${business_desc}` : ""}
${target_customer ? `Target Customer: ${target_customer}` : ""}

=== RETRIEVED GROUNDING SOURCES (STRICT WHITELIST) ===
${sourcesText}
${paaText}`;

      const { parsed, modelUsed } = await callGeminiJson({
        prompt: userPrompt,
        systemInstruction: sysInstruction,
        temperature: 0.2,
        timeoutMs: 25000,
      });

      if (parsed && parsed.primary_keyword && parsed.geo_blueprint) {
        synthesized = parsed;
        briefProvider = evidence.serperUsed
          ? `${modelUsed}+serper_cheerio_grounding`
          : `${modelUsed}+open_grounding`;
      }
    } catch (err) {
      console.warn("[ContentBrief] Gemini synthesis failed, using grounded fallback:", err.message);
    }
  }

  if (!synthesized) {
    const fallbackSec = isMulti
      ? selected
          .map((s) => s.keyword.trim())
          .filter((k) => k.toLowerCase() !== anchorKw.toLowerCase())
      : isEn
      ? [`how to choose ${anchorKw}`, `${anchorKw} comparison guide`, `${anchorKw} buyer checklist`]
      : [`kinh nghiệm chọn ${anchorKw}`, `so sánh các loại ${anchorKw}`, `tiêu chí mua ${anchorKw}`];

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

  // Step 3: Strict Source-Specific Deterministic Verification
  const verification = verifyBriefCitations(
    synthesized.key_talking_points,
    evidence.sources,
    language
  );

  const geoBp = synthesized.geo_blueprint || {};

  return {
    primary_keyword: String(synthesized.primary_keyword || anchorKw).trim(),
    secondary_keywords: Array.isArray(synthesized.secondary_keywords)
      ? synthesized.secondary_keywords.map((s) => String(s || "").trim()).filter(Boolean)
      : [],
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
    target_audience: String(synthesized.target_audience || "").trim(),
    key_talking_points: verification.key_talking_points,
    geo_blueprint: {
      answer_block_focus: String(geoBp.answer_block_focus || "").trim(),
      comparison_table_idea: String(geoBp.comparison_table_idea || "").trim(),
      faq_questions: Array.isArray(geoBp.faq_questions)
        ? geoBp.faq_questions.map((q) => String(q || "").trim()).filter(Boolean)
        : [],
    },
    suggested_cta: String(synthesized.suggested_cta || "").trim(),
    target_word_count: Number(synthesized.target_word_count) || 1800,
    source: "grounded_gemini_pipeline",
    grounding_provider: briefProvider,
    verification_summary: {
      ...verification.verification_summary,
      deep_extracted_sources_count: evidence.deepExtractedCount || 0,
    },
  };
}
