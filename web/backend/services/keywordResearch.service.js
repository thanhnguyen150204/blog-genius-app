import {
  fetchGoogleAutocomplete,
  callResearchLlmJson,
  isResearchLlmConfigured,
} from "./researchGrounding.service.js";
import { logAiModelUsed } from "./geminiClient.service.js";
import { recordAiUsage } from "./aiUsage.service.js";

const VALID_INTENTS = ["Informational", "Commercial", "Transactional", "Navigational"];
const VALID_TOPIC_MODES = ["single_focus", "intersection", "comparison", "multi_pillar"];

// Matches the exact SYSTEM_KW prompt used during QLoRA fine-tuning (ai_services/research_qlora/serve/serve.py & generate_dataset.py)
const FINETUNED_KEYWORD_SYSTEM_PROMPT = `You are an expert SEO & GEO (Generative Engine Optimization) analyst for Shopify e-commerce blogs aligned with Google Search Essentials (Helpful Content, SEO Starter Guide, Scaled Content Abuse policy) and Princeton GEO Query Fan-Out principles.
Given a niche or topic, language, and optional business context, return ONLY a JSON object (no markdown, no explanation) in this exact schema:
{
  "keywords": [
    { "keyword": "<string>", "intent": "Informational | Commercial | Transactional | Navigational" }
  ]
}
Rules:
- Return 6-9 distinct, complete keyword objects covering diverse search intents; avoid near-duplicate query permutations (prevent Scaled Content Abuse) and keyword stuffing.
- keyword: 2-7 words (3-100 chars), natural helpful search query style with accurate spelling and full diacritics. Never emit dangling incomplete phrases (e.g., ending with "cho", "với", "hay", "tại", "ở", or bare "giá") or third-party marketplace/forum tags (Shopee, Lazada, Tiki, Sendo, Facebook, TikTok, Voz, Reddit).
- Include 1-2 natural conversational question queries suitable for GEO Answer Blocks and Question Headings, plus 1-2 comparison or technical specification queries.
- intent must strictly follow these rules:
  * Transactional: explicit buying, ordering, pricing, authenticity, or deal intent (buy, order, price, deal, discount, mua, bán, giá, đặt mua, khuyến mãi, báo giá, chính hãng, ở đâu).
  * Commercial: comparing, reviewing, or researching products before buying (best, top, review, vs, compare, đánh giá, so sánh, tốt nhất, nên mua, loại nào tốt, product + audience/budget).
  * Informational: learning, how-to guides, tips, definitions, troubleshooting (how to, what is, why, tips, guide, cách, hướng dẫn, là gì, tại sao, kinh nghiệm, bảo quản).
  * Navigational: searching for a specific brand, official website, or store location (official store, website, login, cửa hàng, đại lý, showroom, trang chủ + brand name).
- No volume, KD, or CPC fields — only keyword + intent.
- Language of keywords must strictly match the Language parameter.`;

export function resolveFineTunedKeywordEndpoint() {
  const dedicatedUrl = process.env.AI_KEYWORD_API_URL?.trim();
  if (dedicatedUrl) return dedicatedUrl;
  // Share the team Colab/Ollama endpoint URL only when a keyword model repo is explicitly configured
  if (process.env.AI_KEYWORD_MODEL?.trim() && process.env.AI_TITLE_API_URL?.trim()) {
    return process.env.AI_TITLE_API_URL.trim();
  }
  return "";
}

export function resolveFineTunedKeywordModel() {
  return process.env.AI_KEYWORD_MODEL?.trim() || "";
}

export function isFineTunedKeywordConfigured() {
  return Boolean(resolveFineTunedKeywordEndpoint() && resolveFineTunedKeywordModel());
}

function buildFineTunedRationale(intent, isEn) {
  const map = isEn
    ? {
        Informational: "Educational search intent suited for helpful how-to guides and AI Answer Blocks.",
        Commercial: "Pre-purchase research intent ideal for product comparisons and buyer criteria.",
        Transactional: "High purchase intent aligned with pricing, deals, and direct product conversion.",
        Navigational: "Brand or official store lookup intent connecting shoppers directly to your catalog.",
      }
    : {
        Informational: "Ý định tìm kiếm thông tin, phù hợp triển khai bài hướng dẫn chi tiết và Answer Block.",
        Commercial: "Ý định tìm hiểu, đánh giá và so sánh sản phẩm trước khi đưa ra quyết định mua.",
        Transactional: "Ý định mua hàng hoặc tham khảo giá trực tiếp, có tỷ lệ chuyển đổi đơn cao.",
        Navigational: "Ý định tìm kiếm thương hiệu, cửa hàng chính hãng hoặc trang sản phẩm cụ thể.",
      };
  return map[intent] || map.Informational;
}

async function callFineTunedKeywordEndpoint({
  cleanNiche,
  isEn,
  business_desc,
  target_customer,
}) {
  const endpoint = resolveFineTunedKeywordEndpoint();
  const modelName = resolveFineTunedKeywordModel();
  if (!endpoint || !modelName) {
    throw new Error("AI_KEYWORD_API_URL or AI_KEYWORD_MODEL is not configured.");
  }

  const timeoutMs = Number(process.env.FINE_TUNED_TIMEOUT_MS) || 45000;
  const parts = [
    `Niche: ${cleanNiche}`,
    `Language: ${isEn ? "English (US)" : "Vietnamese"}`,
  ];
  if (business_desc?.trim()) {
    parts.push(`Business description: ${business_desc.trim()}`);
  }
  if (target_customer?.trim()) {
    parts.push(`Target customer: ${target_customer.trim()}`);
  }
  parts.push("Generate a keyword list for this niche.");

  const headers = {
    "Content-Type": "application/json",
    "ngrok-skip-browser-warning": "1",
  };
  if (process.env.AI_KEYWORD_API_KEY?.trim()) {
    headers.Authorization = `Bearer ${process.env.AI_KEYWORD_API_KEY.trim()}`;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: "system", content: FINETUNED_KEYWORD_SYSTEM_PROMPT },
        { role: "user", content: parts.join("\n") },
      ],
      temperature: 0.2,
      max_tokens: 420,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Fine-tuned keyword endpoint returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const rawContent = String(
    data.choices?.[0]?.message?.content || data.response || ""
  )
    .replace(/```(?:json)?|```/gi, "")
    .trim();
  const usage = data.usage || {};
  const estPrompt =
    usage.prompt_tokens ??
    Math.ceil((FINETUNED_KEYWORD_SYSTEM_PROMPT.length + parts.join("\n").length) / 4);
  const estComp = usage.completion_tokens ?? Math.ceil(rawContent.length / 4);
  recordAiUsage({
    provider: "qwen",
    promptTokens: estPrompt,
    completionTokens: estComp,
    totalTokens: usage.total_tokens ?? estPrompt + estComp,
  });
  const match = rawContent.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match ? match[0] : rawContent);

  if (!Array.isArray(parsed?.keywords) || parsed.keywords.length === 0) {
    throw new Error("Fine-tuned keyword endpoint returned no valid keywords array.");
  }

  return parsed.keywords;
}

const SEED_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["topic_mode", "anchor_topics", "context_strategy", "seeds"],
  properties: {
    topic_mode: {
      type: "string",
      enum: VALID_TOPIC_MODES,
    },
    anchor_topics: {
      type: "array",
      items: { type: "string" },
    },
    context_strategy: { type: "string" },
    seeds: {
      type: "array",
      items: { type: "string" },
    },
  },
};

const KEYWORD_CURATION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["keywords"],
  properties: {
    keywords: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["keyword", "intent", "from_real_pool", "rationale"],
        properties: {
          keyword: { type: "string" },
          intent: {
            type: "string",
            enum: VALID_INTENTS,
          },
          from_real_pool: { type: "boolean" },
          rationale: { type: "string" },
        },
      },
    },
  },
};

const SEED_SYSTEM_INSTRUCTION = `You are a Principal Search Query Strategist for Shopify e-commerce SEO/GEO aligned with Google Search Essentials (Helpful Content, Scaled Content Abuse policy) and Princeton GEO Query Fan-Out (arXiv:2311.09735).
Return ONLY valid JSON: {"topic_mode":"single_focus|intersection|comparison|multi_pillar","anchor_topics":["..."],"context_strategy":"<1 concise sentence>","seeds":["..."]}.

1. CLASSIFY "topic_mode" & "anchor_topics" (tags may be in ANY order):
- "single_focus": 1 topic -> anchor_topics = [that topic]; generate Requested Stems Count deep stems around it.
- "intersection": Product/service tag + NON-PRODUCT modifier tags (audience like "trẻ sơ sinh"/"newborn", place like "chung cư"/"apartment", symptom/spec like "đau gối"/"tiết kiệm điện"). Audiences & rooms are NEVER multi_pillar!
  -> Put ONLY the sellable product(s) in anchor_topics (never put audience or room tags in anchor_topics).
  -> EVERY single stem in seeds MUST contain the anchor product (e.g., "<anchor> cho...", "<anchor> chung cư"). NEVER emit modifier-only stems!
- "comparison": 2-3 competing options chosen BETWEEN ("in-ear" vs "over-ear") -> anchor_topics = all compared options; include 2+ cross-comparison stems ("so sánh...", "... hay ...") + stems for each option.
- "multi_pillar": 2-4 distinct sellable products or complementary catalog items ("tai nghe bluetooth", "loa di động", "sạc dự phòng", or "coffee dripper" + "kettle") -> anchor_topics = all products; split stems evenly across all.

2. ADAPT TO CONTEXT & MULTI-SEGMENT AUDIENCES:
- BOTH Business & Audience: align stems with store catalog AND buyer pain points/budget.
- BUSINESS ONLY / AUDIENCE ONLY / NONE: anchor strictly on what is provided without inventing unstated constraints.
- If Target Audience or Business Description mentions MULTIPLE user segments or scenarios (e.g., "gym & office workers"), spread stems across EACH mentioned segment — never leave one segment unrepresented.

3. STEM FORMAT:
- Follow the Requested Stems Count, Target Language, Allowed Characters, and Stem Examples specified in the user message.
- Keep every stem SHORT (2-5 words, max 6) ending mid-phrase so Google Autocomplete generates rich completions; span guides, specs/standards, comparisons, reviews, pricing/buying, and troubleshooting. Never include third-party forum/marketplace names (Shopee, Lazada, Tiki, Sendo, Facebook, TikTok, Voz, Reddit).`;

const CURATION_SYSTEM_INSTRUCTION = `You are a Principal SEO & GEO Keyword Strategist for Shopify e-commerce blogs, aligned with Google Search Central (AI Optimization Guide, AI Features, SEO Starter Guide, Helpful Content, Scaled Content Abuse policy) and Princeton GEO research (arXiv:2311.09735).
Return ONLY valid JSON: {"keywords":[{"keyword":"...","intent":"Informational|Commercial|Transactional|Navigational","from_real_pool":true,"rationale":"<1 concise sentence in Target Language>"}]}.

STRATEGY RULES:
1. AIM FOR FULL COUNT WITH STRICT QUALITY: Aim to return the requested Target Count distinct, high-value keywords (3-100 chars, complete non-dangling phrasing) strictly in Target Language whenever Real Candidate Pool has enough clean, non-overlapping matches; ONLY return fewer (minimum 6) if the pool genuinely lacks valid audience-aligned candidates — NEVER pad with off-audience filler or duplicates.
2. GROUNDING & NOISE FILTER: Keep exact phrasing from Real Candidate Pool ("from_real_pool": true) whenever clean and aligned with suggest_rank/multi_seed signals. Discard third-party forum/social names (voz, reddit, tinhte, facebook, tiktok...), competitor marketplace tags (shopee, lazada, tiki, sendo...), dangling incomplete stems, and off-topic spam.
3. FOLLOW TOPIC & CONTEXT DIRECTIVES STRICTLY (provided in user message):
   - Respect the Topic Coverage Directive (single_focus, intersection, comparison, or multi_pillar parity).
   - Respect Context Directive + HARD REJECTION CHECK: NEVER select any query whose rationale would admit it conflicts with Target Customer or Business Description — exclude mismatches completely.
4. ANTI-DUPLICATION & ANGLE DIVERSITY: Google understands synonyms well, so NEVER waste two slots on near-duplicate queries, multiple size/number permutations (e.g., both "15m2" and "30m2"), or repeating the same sub-angle/template within one Intent. Spread picks across sizing/fit, specs/materials, multiple audience segments, comparisons, troubleshooting, and price tiers.
5. AI MODE QUERY FAN-OUT & PRINCETON GEO SIGNALS: Include 2-3 natural conversational question queries suitable for direct AI Overviews Answer Blocks and Question Headings ("from_real_pool": true if in pool, or false only when pool lacks questions/underserved target segments), PLUS 1-2 queries covering concrete technical criteria, specs, or transparent comparison trade-offs.
6. INTENT BALANCE & CONSISTENCY: Aim for ~35% Informational ("cách...", "hướng dẫn...", "...là gì", "tại sao...", "có nên...", "kinh nghiệm mua...", "how to..."), ~35% Commercial ("tốt nhất", "review", "đánh giá", "so sánh", "hãng nào tốt", "best...", "vs"), ~20% Transactional ("mua", "giá", "bao nhiêu", "giá rẻ", "chính hãng", "ở đâu", "buy", "price"), ~10% Navigational (specific brand/official store lookups WITHOUT "chính hãng", e.g., "cửa hàng <brand>", "website <brand>", "showroom <brand>"). Rationale MUST explain concrete SEO/GEO blog value matching the intent; NEVER invent volume/CPC/competition numbers.`;

/**
 * Deterministic intent guardrail preventing obvious misclassifications
 * (e.g., advisory "có nên mua ... cũ" -> Informational, "mua ... ở đâu" -> Transactional).
 */
export function refineSearchIntent(keyword = "", suggestedIntent = "Informational") {
  const kwLower = String(keyword || "").toLowerCase().trim();

  const informationalPrefixes = [
    "cách ",
    "hướng dẫn ",
    "kinh nghiệm ",
    "tại sao ",
    "vì sao ",
    "nên dùng ",
    "có nên dùng ",
    "phân biệt ",
    "bảo quản ",
    "vệ sinh ",
    "lỗi ",
    "how to ",
    "what is ",
    "why ",
    "tips ",
    "guide ",
  ];
  const isAdvisoryQuestion =
    /^(?:có\s+nên)\b/.test(kwLower) &&
    !/(loại\s+nào|hãng\s+nào|ở\s+đâu|tốt\s+nhất)/.test(kwLower);

  if (
    informationalPrefixes.some((p) => kwLower.startsWith(p)) ||
    isAdvisoryQuestion ||
    kwLower.endsWith(" là gì") ||
    kwLower.includes(" là gì ")
  ) {
    return "Informational";
  }

  const commercialPhrases = [
    "top ",
    "tốt nhất",
    "có tốt không",
    "loại nào tốt",
    "hãng nào tốt",
    "nên mua loại nào",
    "nên chọn loại nào",
    "của hãng nào",
    "best ",
    " vs ",
    " vs.",
    " versus ",
    "compare ",
    "comparison",
    "worth buying",
    "which is better",
  ];
  if (
    commercialPhrases.some((p) => kwLower.includes(p)) ||
    /(?:^|\s)(?:review|reviews|đánh\s+giá|so\s+sánh)(?:\s|$)/i.test(kwLower) ||
    /^(?:nên\s+(?:chọn|mua|dùng)|so\s+sánh)\b.+\bhay\b/.test(kwLower) ||
    (/nên\s+mua/.test(kwLower) && /(loại\s+nào|hãng\s+nào|nào\s+tốt|nào\b)/.test(kwLower))
  ) {
    return "Commercial";
  }

  const transactionalCues = [
    "mua ",
    "đặt mua",
    "báo giá",
    "bảng giá",
    "giá ",
    " giá",
    "giá bao nhiêu",
    "giá rẻ",
    "khuyến mãi",
    "mã giảm giá",
    "chính hãng",
    "ở đâu",
    "buy ",
    "order ",
    "for sale",
    "discount",
    "coupon",
    "price",
    "deal",
  ];
  if (transactionalCues.some((cue) => kwLower.includes(cue))) {
    return "Transactional";
  }

  const navigationalCues = [
    "cửa hàng ",
    "đại lý ",
    "trang chủ ",
    "website ",
    "showroom ",
    "official store",
    "official website",
  ];
  if (navigationalCues.some((cue) => kwLower.includes(cue))) {
    return "Navigational";
  }

  const matched = VALID_INTENTS.find(
    (v) => v.toLowerCase() === String(suggestedIntent || "").trim().toLowerCase()
  );

  // Never allow Transactional without explicit buying or pricing cues
  if (matched === "Transactional") {
    return "Commercial";
  }
  return matched || "Informational";
}

function shuffleArray(list = []) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function toShortCore(phrase = "") {
  const words = String(phrase || "").trim().split(/\s+/).filter(Boolean);
  return words.length > 4 ? words.slice(0, 4).join(" ") : words.join(" ");
}

function classifyContextAvailability(business_desc, target_customer) {
  const hasBiz = Boolean(business_desc && String(business_desc).trim());
  const hasAud = Boolean(target_customer && String(target_customer).trim());
  if (hasBiz && hasAud) return "both";
  if (hasBiz) return "business_only";
  if (hasAud) return "audience_only";
  return "none";
}

const NOISE_PLATFORM_TOKENS = [
  "voz",
  "reddit",
  "tinhte",
  "webtretho",
  "otofun",
  "facebook",
  "tiktok",
  "youtube",
  "pinterest",
  "quora",
  "shopee",
  "lazada",
  "tiki",
  "sendo",
  "amazon",
  "ebay",
  "chotot",
];

/**
 * Filter out Google Suggest candidates tainted by third-party forum/social/marketplace names
 * unless the merchant explicitly referenced that platform in niche or store context.
 */
function isNoisyThirdPartyPlatformQuery(keyword = "", userContextText = "") {
  const kwLower = String(keyword || "").toLowerCase();
  const ctxLower = String(userContextText || "").toLowerCase();
  return NOISE_PLATFORM_TOKENS.some((tok) => {
    if (ctxLower.includes(tok)) return false;
    return new RegExp(`(^|\\s)${tok}($|\\s)`, "i").test(kwLower);
  });
}

function buildIntentTemplatesForTopic(shortCore, isEn) {
  return isEn
    ? {
        informational: [
          `how to choose ${shortCore}`,
          `${shortCore} for `,
          `${shortCore} guide `,
        ],
        commercial: [
          `best ${shortCore} `,
          `${shortCore} vs `,
          `${shortCore} review `,
        ],
        transactional: [`buy ${shortCore} `, `${shortCore} price `],
      }
    : {
        informational: [
          `cách chọn ${shortCore} `,
          `${shortCore} cho `,
          `kinh nghiệm mua ${shortCore}`,
        ],
        commercial: [
          `${shortCore} loại nào tốt`,
          `${shortCore} hãng nào `,
          `so sánh ${shortCore} `,
        ],
        transactional: [`${shortCore} giá `, `mua ${shortCore} `],
      };
}

function sanitizeStemCandidate(raw = "", maxWords = 6) {
  const clean = String(raw || "")
    .replace(/[^\p{Script=Latin}\p{N}\s-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  const wc = clean.split(" ").filter(Boolean).length;
  return clean.length >= 3 && clean.length <= 55 && wc <= maxWords ? clean : "";
}

const ANCHOR_STOP_WORDS = new Set([
  "cho", "của", "và", "với", "là", "tại", "trong", "ngoài", "trên", "dưới", "ở",
  "the", "for", "and", "with", "of", "in", "on", "to", "a", "an",
]);

function matchesAnchorTopics(text = "", anchorTopics = []) {
  const hay = String(text || "").toLowerCase();
  if (!hay || !Array.isArray(anchorTopics) || anchorTopics.length === 0) return true;
  return anchorTopics.some((anchor) => {
    const tokens = String(anchor || "")
      .toLowerCase()
      .split(/[\s,]+/)
      .map((t) => t.replace(/[^\p{L}\p{N}-]/gu, ""))
      .filter((t) => t.length >= 2 && !ANCHOR_STOP_WORDS.has(t));
    if (tokens.length === 0) return true;
    const requiredHits = tokens.length >= 2 ? 2 : 1;
    const hits = tokens.filter((tok) => hay.includes(tok)).length;
    return hits >= requiredHits;
  });
}

function buildFallbackDiverseSeeds(topics = [], isEn = false) {
  const activeTopics = (Array.isArray(topics) ? topics : [])
    .map((t) => String(t || "").trim())
    .filter(Boolean)
    .slice(0, 4);
  if (activeTopics.length === 0) return [];

  const isMultiTopic = activeTopics.length >= 2;
  const maxSeeds = isMultiTopic ? 12 : 8;
  const seeds = [...activeTopics];

  if (activeTopics.length === 2) {
    const a = toShortCore(activeTopics[0]);
    const b = toShortCore(activeTopics[1]);
    seeds.push(isEn ? `${a} vs ${b}` : `so sánh ${a} và ${b}`);
  }

  for (const topic of activeTopics) {
    const shortCore = toShortCore(topic);
    if (shortCore && shortCore !== topic) {
      seeds.push(shortCore);
    }
    const buckets = buildIntentTemplatesForTopic(shortCore, isEn);
    const perBucket = isMultiTopic ? 1 : 2;
    const picked = shuffleArray([
      ...shuffleArray(buckets.informational).slice(0, perBucket),
      ...shuffleArray(buckets.commercial).slice(0, perBucket),
      ...shuffleArray(buckets.transactional).slice(0, perBucket),
    ]);
    seeds.push(...picked);
  }

  return Array.from(new Set(seeds.map((s) => s.trim()).filter(Boolean))).slice(0, maxSeeds);
}

/**
 * Generate diverse, industry-specific 2-4 word search stems via Research LLM (OpenAI GPT / Gemini)
 * automatically detecting core anchor_topics vs modifiers, topic_mode, and context availability.
 */
async function buildAdaptiveAutocompleteSeeds({
  topics = [],
  cleanNiche,
  isEn = false,
  business_desc = null,
  target_customer = null,
  llmEnabled = false,
  preferredProvider = null,
}) {
  const isMultiTopic = topics.length >= 2;
  const fallbackTopicMode = isMultiTopic ? "multi_pillar" : "single_focus";
  const contextAvailability = classifyContextAvailability(business_desc, target_customer);
  const activeTopics = topics.slice(0, 4);
  const shortCores = activeTopics.map(toShortCore).filter(Boolean);
  const fallbackSeeds = buildFallbackDiverseSeeds(activeTopics, isEn);

  if (!llmEnabled || !activeTopics.length) {
    return {
      seeds: fallbackSeeds,
      anchor_topics: activeTopics.slice(0, 4),
      mode: "deterministic_diverse",
      topic_mode: fallbackTopicMode,
      context_strategy: `Fallback (${fallbackTopicMode}, context=${contextAvailability})`,
    };
  }

  const requestedStemCount = activeTopics.length >= 3 ? 9 : activeTopics.length === 2 ? 8 : 6;
  const maxMergedSeeds = isMultiTopic ? 14 : 8;

  try {
    const targetLangLabel = isEn
      ? "English (US)"
      : "Vietnamese (natural phrasing with full accurate diacritics)";
    const charRule = isEn
      ? "English ASCII letters, numbers, hyphens, and spaces ONLY"
      : "Vietnamese Latin + accurate diacritics, numbers, hyphens, and spaces ONLY";
    const stemExamples = isEn
      ? `"how to choose <core>", "<core> for", "best <core>", "<core> price"`
      : `"cách chọn <core>", "<core> cho", "<core> hãng nào", "<core> giá"`;

    const topicListText = activeTopics.map((t, i) => `  ${i + 1}. "${t}"`).join("\n");
    const contextCaseLabel =
      contextAvailability === "both"
        ? "BOTH Business Description and Target Audience provided"
        : contextAvailability === "business_only"
        ? "ONLY Business Description provided (no Target Audience)"
        : contextAvailability === "audience_only"
        ? "ONLY Target Audience provided (no Business Description)"
        : "NONE provided (Topics ONLY)";

    const prompt = `Topic Count: ${topics.length} (evaluating ${activeTopics.length})
Topics (order may vary):
${topicListText}
Target Language: ${targetLangLabel}
Allowed Characters: ${charRule}
Stem Examples: ${stemExamples}
Context Availability: ${contextCaseLabel}
Business Description: ${business_desc || "(Not provided)"}
Target Audience: ${target_customer || "(Not provided)"}
Requested Stems Count: ${requestedStemCount}`;

    const { parsed, provider } = await callResearchLlmJson({
      prompt,
      systemInstruction: SEED_SYSTEM_INSTRUCTION,
      temperature: 0.2,
      timeoutMs: 15000,
      preferredProvider,
      jsonSchema: SEED_JSON_SCHEMA,
      schemaName: "autocomplete_seeds",
    });

    const detectedTopicMode = VALID_TOPIC_MODES.includes(parsed?.topic_mode)
      ? parsed.topic_mode
      : fallbackTopicMode;
    const contextStrategy = String(parsed?.context_strategy || "").trim();

    const rawAnchors = Array.isArray(parsed?.anchor_topics)
      ? parsed.anchor_topics.map((a) => sanitizeStemCandidate(a, 6)).filter(Boolean)
      : [];
    const resolvedAnchors =
      rawAnchors.length > 0
        ? detectedTopicMode === "intersection"
          ? rawAnchors.slice(0, 2)
          : Array.from(new Set([...rawAnchors, ...activeTopics])).slice(0, 4)
        : detectedTopicMode === "intersection"
        ? [activeTopics[0]]
        : activeTopics;

    const rawAiSeeds = Array.isArray(parsed?.seeds)
      ? parsed.seeds.map((s) => sanitizeStemCandidate(s, 6)).filter(Boolean)
      : [];

    // In intersection mode, drop any seed that omits the core anchor product/service
    const aiSeeds =
      detectedTopicMode === "intersection"
        ? rawAiSeeds.filter((s) => matchesAnchorTopics(s, resolvedAnchors))
        : rawAiSeeds;

    // When AI returned healthy stems (>= 4), do NOT mix hardcoded fallback templates
    if (aiSeeds.length >= 2 || (detectedTopicMode === "intersection" && resolvedAnchors.length > 0)) {
      const anchorSeeds =
        detectedTopicMode === "intersection"
          ? resolvedAnchors
          : Array.from(new Set([...activeTopics, ...resolvedAnchors]));
      const anchorShortCores = anchorSeeds
        .map(toShortCore)
        .filter((c, i) => c && c !== anchorSeeds[i]);

      const supplement =
        aiSeeds.length >= 4
          ? []
          : detectedTopicMode === "intersection"
          ? buildFallbackDiverseSeeds(resolvedAnchors.slice(0, 1), isEn)
          : fallbackSeeds;

      const merged = Array.from(
        new Set([...anchorSeeds, ...anchorShortCores, ...aiSeeds, ...supplement])
      ).slice(0, maxMergedSeeds);

      return {
        seeds: merged,
        anchor_topics: resolvedAnchors,
        mode: `${provider || "llm"}_adaptive`,
        topic_mode: detectedTopicMode,
        context_strategy: contextStrategy,
      };
    }
  } catch (err) {
    console.warn("[KeywordResearch] Adaptive seed fallback:", err.message);
  }

  return {
    seeds: fallbackSeeds,
    anchor_topics: activeTopics,
    mode: "deterministic_diverse",
    topic_mode: fallbackTopicMode,
    context_strategy: `Deterministic fallback (${fallbackTopicMode}, context=${contextAvailability})`,
  };
}

function resolveSignalSource(poolInfo, item, llmProvider = "openai") {
  if (item?.offline_fallback) return "offline_template";
  const curatedTag =
    llmProvider === "openai"
      ? "openai_curated"
      : llmProvider === "finetuned-qwen-qlora"
      ? "finetuned_qlora"
      : "gemini_curated";
  if (!poolInfo) return item?.from_real_pool ? "google_autocomplete" : curatedTag;
  if (poolInfo.in_autocomplete) return "google_autocomplete";
  return curatedTag;
}

/**
 * Deterministically score and rank Google Autocomplete candidates by topic overlap and rank.
 */
function rankDeterministicPool({
  rawPool = [],
  cleanNiche,
  seedResult,
  targetCount,
  isEn,
}) {
  if (!Array.isArray(rawPool) || rawPool.length === 0) return [];

  const anchorSource =
    seedResult.topic_mode === "intersection" && seedResult.anchor_topics?.length
      ? seedResult.anchor_topics.join(" ")
      : cleanNiche;
  const topicTokens = Array.from(
    new Set(
      anchorSource
        .toLowerCase()
        .split(/[\s,;]+/)
        .filter((t) => t.length >= 2)
    )
  );

  const rankedPool = [...rawPool].sort((a, b) => {
    const scoreItem = (c) => {
      const kwL = c.keyword.toLowerCase();
      const tokenHits = topicTokens.filter((t) => kwL.includes(t)).length;
      const acBonus = c.best_rank ? Math.max(0, 12 - c.best_rank) : 0;
      const multiBonus = (c.seed_hits || 1) > 1 ? 8 * (c.seed_hits - 1) : 0;
      return tokenHits * 25 + acBonus + multiBonus;
    };
    return scoreItem(b) - scoreItem(a);
  });

  return rankedPool.slice(0, targetCount).map((c) => {
    const inferredIntent = refineSearchIntent(c.keyword, "Informational");
    return {
      keyword: c.keyword,
      intent: inferredIntent,
      from_real_pool: true,
      rationale: isEn
        ? "Real user search query retrieved from Google Autocomplete."
        : "Truy vấn tìm kiếm thực tế của người dùng từ Google Autocomplete.",
    };
  });
}

function computeOpportunityTier({ signal_source, autocomplete_rank }) {
  if (typeof autocomplete_rank === "number" && autocomplete_rank <= 3) return "High Search Intent";
  if (signal_source === "google_autocomplete") return "Google Suggest";
  return "GEO Long-tail";
}

function isDanglingIncompleteStem(keyword = "") {
  const clean = String(keyword || "").trim().toLowerCase();
  if (!clean) return true;
  if (/(?:\s+(?:cho|với|hay|hoặc|tại|ở|và|vs|for|with|and|or))$/i.test(clean)) {
    return true;
  }
  if (/\s+giá$/i.test(clean) && !/\b(?:bảng|báo|đánh|giảm|mức)\s+giá$/i.test(clean)) {
    return true;
  }
  return false;
}

/**
 * Grounded Keyword Research Pipeline:
 * 1) Uses Topic(s), Business Description, and Target Customer (0 Serper credits).
 * 2) Automatically analyzes topic relationship (single / intersection / comparison / multi-pillar)
 *    & context availability -> expands Google Autocomplete stems across free parallel requests.
 * 3) Curates, filters scaled-content duplicates, balances 4 Search Intents & aligns with Google SEO/GEO + Princeton GEO.
 */
export async function generateGroundedKeywords({
  niche,
  seed_keyword = null,
  language = "vi",
  count = 12,
  business_desc = null,
  target_customer = null,
  provider: preferredProvider = null,
}) {
  const startedAt = Date.now();
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  const cleanNiche = String(niche || "").trim();
  const seenTopics = new Set();
  const topics = cleanNiche
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter((t) => {
      if (!t) return false;
      const lower = t.toLowerCase();
      if (seenTopics.has(lower)) return false;
      seenTopics.add(lower);
      return true;
    });
  const primarySeed = (seed_keyword || topics[0] || cleanNiche).trim();
  const isMultiTopic = topics.length >= 2;
  const contextAvailability = classifyContextAvailability(business_desc, target_customer);

  const normalizedProvider = String(preferredProvider || "").trim().toLowerCase();
  const isExplicitFineTuned = ["finetuned", "qlora", "ollama"].includes(normalizedProvider);
  const llmEnabled = isResearchLlmConfigured();

  // Step 1A: Adaptive industry seeds tailored to topic relationship + business & audience context
  // When explicitly testing Tier 3 fine-tuned mode, bypass Cloud Tier 1/2 and start cleanly from deterministic diverse seeds.
  const seedResult = await buildAdaptiveAutocompleteSeeds({
    topics,
    cleanNiche,
    isEn,
    business_desc,
    target_customer,
    llmEnabled: llmEnabled && !isExplicitFineTuned,
    preferredProvider,
  });

  // Step 1B: Query real user suggestions from Google Autocomplete (raw per-seed list for single-pass dedupe)
  const autoRes = await fetchGoogleAutocomplete(seedResult.seeds, language, {
    maxSeeds: isMultiTopic ? 14 : 8,
    dedupe: false,
  });

  // Step 2: Single-pass deduplication across all seeds, synchronizing best_seed_index with best_rank
  const userContextForNoiseCheck = `${cleanNiche} ${business_desc || ""} ${target_customer || ""}`;
  const enforceAnchorMatch =
    seedResult.topic_mode === "intersection" &&
    Array.isArray(seedResult.anchor_topics) &&
    seedResult.anchor_topics.length > 0;
  const candidateMap = new Map();
  for (const item of autoRes || []) {
    const clean = String(item.keyword || "").trim();
    if (!clean || clean.length < 3 || clean.length > 100) continue;
    if (isDanglingIncompleteStem(clean)) continue;
    if (isNoisyThirdPartyPlatformQuery(clean, userContextForNoiseCheck)) continue;
    if (enforceAnchorMatch && !matchesAnchorTopics(clean, seedResult.anchor_topics)) continue;
    const key = clean.toLowerCase();
    const itemRank = typeof item.rank === "number" ? item.rank : null;
    const itemSeedIdx = typeof item.seedIndex === "number" ? item.seedIndex : 99;
    const prev = candidateMap.get(key);

    if (!prev) {
      candidateMap.set(key, {
        keyword: clean,
        in_autocomplete: true,
        best_rank: itemRank,
        best_seed_index: itemSeedIdx,
        seed_indices: new Set([itemSeedIdx]),
        from_primary_seed: itemSeedIdx === 0,
      });
    } else {
      prev.seed_indices.add(itemSeedIdx);
      const prevRankVal = prev.best_rank ?? Infinity;
      const itemRankVal = itemRank ?? Infinity;
      const isBetterCandidate =
        itemRankVal < prevRankVal ||
        (itemRankVal === prevRankVal && itemSeedIdx < prev.best_seed_index);
      candidateMap.set(key, {
        ...prev,
        keyword: prev.keyword.length >= clean.length ? prev.keyword : clean,
        best_rank: isBetterCandidate ? itemRank : prev.best_rank,
        best_seed_index: isBetterCandidate ? itemSeedIdx : prev.best_seed_index,
        from_primary_seed: prev.from_primary_seed || itemSeedIdx === 0,
      });
    }
  }

  // Round-robin interleave by best_seed_index & best_rank so every topic & intent bucket gets fair exposure
  const rawPoolLimit = isMultiTopic ? 75 : 50;
  const bySeed = new Map();
  for (const c of candidateMap.values()) {
    const bucket = bySeed.get(c.best_seed_index) || [];
    bucket.push({ ...c, seed_hits: c.seed_indices.size });
    bySeed.set(c.best_seed_index, bucket);
  }
  const seedKeys = Array.from(bySeed.keys()).sort((a, b) => a - b);
  for (const sk of seedKeys) {
    bySeed.get(sk).sort((a, b) => (a.best_rank ?? 99) - (b.best_rank ?? 99));
  }

  const interleavedPool = [];
  let round = 0;
  let addedInRound = true;
  while (addedInRound && interleavedPool.length < rawPoolLimit) {
    addedInRound = false;
    for (const sk of seedKeys) {
      const bucket = bySeed.get(sk);
      if (round < bucket.length) {
        interleavedPool.push(bucket[round]);
        addedInRound = true;
        if (interleavedPool.length >= rawPoolLimit) break;
      }
    }
    round += 1;
  }

  const rawPool = interleavedPool.slice(0, rawPoolLimit);
  const targetCount = Math.min(Math.max(Number(count) || 12, 6), 15);
  let curatedKeywords = [];
  let curationModel = "deterministic_signals";
  let curationProvider = "deterministic";

  // Step 3 (Tier 1 OpenAI GPT -> Tier 2 Gemini SDK): LLM Curation & Intent Classification
  if (llmEnabled && !isExplicitFineTuned) {
    try {
      const poolText =
        rawPool.length > 0
          ? rawPool
              .map((c, i) => {
                const rankPart = c.best_rank ? `suggest_rank=#${c.best_rank}` : "google_suggest";
                const hitsPart = c.seed_hits > 1 ? `, multi_seed=${c.seed_hits}` : "";
                return `${i + 1}. "${c.keyword}" [${rankPart}${hitsPart}]`;
              })
              .join("\n")
          : "(No Google Autocomplete candidates retrieved)";

      const targetLangLabel = isEn
        ? "English (US)"
        : "Vietnamese (natural phrasing with full accurate diacritics)";

      const anchorList =
        Array.isArray(seedResult.anchor_topics) && seedResult.anchor_topics.length > 0
          ? seedResult.anchor_topics
          : [topics[0] || cleanNiche];
      const modifierList = topics.filter(
        (t) => !anchorList.some((a) => a.toLowerCase() === t.toLowerCase())
      );

      const topicCoverageRule =
        seedResult.topic_mode === "intersection"
          ? `TOPIC MODE = INTERSECTION (CRITICAL FOCUS): Core Product/Service Anchor = [${anchorList.join(", ")}]${
              modifierList.length ? ` | Context Modifiers = [${modifierList.join(", ")}]` : ""
            }. EVERY selected keyword MUST focus directly on "${anchorList.join(" / ")}" (ideally intersecting with [${
              modifierList.join(", ") || cleanNiche
            }]). STRICTLY REJECT standalone modifier queries (such as medical/parenting/lifestyle questions about [${modifierList.join(
              ", "
            )}] that do NOT address "${anchorList[0]}").`
          : seedResult.topic_mode === "comparison"
          ? `TOPIC MODE = COMPARISON: Anchor Options = [${anchorList.join(" vs ")}]. Include head-to-head comparison/decision queries across ALL options PLUS high-value selection/pricing queries balanced across each option.`
          : isMultiTopic
          ? `TOPIC MODE = MULTI-PILLAR (${topics.length} topics): Distribute selections fairly across ALL topics ([${topics.join(" | ")}]) — do NOT let any single topic dominate >50% of slots.`
          : `TOPIC MODE = SINGLE FOCUS: Go deep across sub-angles and user journey stages for "${anchorList[0]}".`;

      const contextGuidance =
        contextAvailability === "both"
          ? "CONTEXT = STORE + AUDIENCE: Strictly align every keyword with BOTH the store's Business Description and Target Customer's needs/budget; reject conflicting niches or unrelated user personas."
          : contextAvailability === "business_only"
          ? "CONTEXT = STORE ONLY: Align selections with the store's catalog, positioning, and price tier; cover realistic shopper intents for those offerings."
          : contextAvailability === "audience_only"
          ? "CONTEXT = AUDIENCE ONLY: Align selections with the Target Customer's exact pain points, use cases, and decision criteria; reject mismatched personas (e.g., do NOT pick pro-singer or esports gaming queries when the Target Customer is gym & office users)."
          : "CONTEXT = TOPIC(S) ONLY: Rely strongly on top-ranked & multi-seed Google Autocomplete demand across general shopper segments without assuming narrow unstated store constraints.";

      const userPrompt = `Topics (${topics.length}): ${topics.join(" | ") || cleanNiche}
Core Anchor Topic(s): ${anchorList.join(" | ")}
Detected Topic Relationship: ${seedResult.topic_mode}${seedResult.context_strategy ? ` (${seedResult.context_strategy})` : ""}
Target Language: ${targetLangLabel}
Target Count: ${targetCount} keywords (aim for all ${targetCount} distinct keywords when the pool has enough clean matches; return 6-${targetCount - 1} ONLY if fewer valid matches exist)
Topic Coverage Directive: ${topicCoverageRule}
Context Directive: ${contextGuidance}
Business Description: ${business_desc || "(Not specified)"}
Target Customer: ${target_customer || "(Not specified)"}

Real Candidate Pool (Google Autocomplete):
${poolText}`;

      const { parsed, modelUsed, provider } = await callResearchLlmJson({
        prompt: userPrompt,
        systemInstruction: CURATION_SYSTEM_INSTRUCTION,
        temperature: 0.25,
        timeoutMs: 22000,
        preferredProvider,
        jsonSchema: KEYWORD_CURATION_JSON_SCHEMA,
        schemaName: "keyword_curation",
      });

      if (Array.isArray(parsed?.keywords) && parsed.keywords.length > 0) {
        curatedKeywords = parsed.keywords;
        curationModel = modelUsed;
        curationProvider = provider || "llm";
      }
    } catch (err) {
      console.warn("[KeywordResearch] LLM curation fallback to signal ranking:", err.message);
    }
  }

  // Tier 3 Fallback: Fine-tuned Qwen2.5-1.5B-QLoRA endpoint (Hugging Face + Ollama via ngrok)
  // Runs when Tier 1 (OpenAI) & Tier 2 (Gemini) both fail/unconfigured, OR when provider="finetuned"
  if (curatedKeywords.length === 0 && isFineTunedKeywordConfigured()) {
    try {
      const fineTunedRaw = await callFineTunedKeywordEndpoint({
        cleanNiche,
        isEn,
        business_desc,
        target_customer,
      });

      const ftSeen = new Set();
      const ftCleaned = [];
      for (const item of fineTunedRaw) {
        const kw = String(item?.keyword || item || "").trim();
        if (!kw || kw.length < 3 || kw.length > 100) continue;
        if (isDanglingIncompleteStem(kw)) continue;
        if (isNoisyThirdPartyPlatformQuery(kw, userContextForNoiseCheck)) continue;
        const lower = kw.toLowerCase();
        if (ftSeen.has(lower)) continue;
        ftSeen.add(lower);

        const resolvedIntent = refineSearchIntent(kw, item?.intent || "Informational");
        ftCleaned.push({
          keyword: kw,
          intent: resolvedIntent,
          from_real_pool: candidateMap.has(lower),
          rationale: buildFineTunedRationale(resolvedIntent, isEn),
        });
      }

      if (ftCleaned.length > 0) {
        curatedKeywords = ftCleaned;
        curationProvider = "finetuned-qwen-qlora";
        curationModel = resolveFineTunedKeywordModel();

        // Top up cleanly from verified Google Autocomplete pool if QLoRA returned fewer than targetCount
        if (curatedKeywords.length < targetCount && rawPool.length > 0) {
          const poolTopUp = rankDeterministicPool({
            rawPool,
            cleanNiche,
            seedResult,
            targetCount: targetCount * 2,
            isEn,
          });
          for (const extra of poolTopUp) {
            const lower = extra.keyword.toLowerCase();
            if (ftSeen.has(lower)) continue;
            if (enforceAnchorMatch && !matchesAnchorTopics(extra.keyword, seedResult.anchor_topics)) {
              continue;
            }
            ftSeen.add(lower);
            curatedKeywords.push(extra);
            if (curatedKeywords.length >= targetCount) break;
          }
        }
      }
    } catch (err) {
      console.warn("[KeywordResearch] Tier 3 QLoRA fallback failed:", err.message);
    }
  }

  // Tier 4 Fallback: Deterministic pool ranking if Cloud LLMs and Tier 3 QLoRA are unavailable
  if (curatedKeywords.length === 0 && rawPool.length > 0) {
    curatedKeywords = rankDeterministicPool({
      rawPool,
      cleanNiche,
      seedResult,
      targetCount,
      isEn,
    });
  }

  // Last-resort offline fallback (rotates cleanly across anchor topics)
  if (curatedKeywords.length === 0) {
    const fallbackTopics =
      seedResult.topic_mode === "intersection" && seedResult.anchor_topics?.length
        ? seedResult.anchor_topics.slice(0, 2)
        : topics.length > 0
        ? topics.slice(0, 4)
        : [primarySeed];
    const templateBuilders = isEn
      ? [
          (t) => ({ keyword: `what is ${t}`, intent: "Informational" }),
          (t) => ({ keyword: `how to choose ${t}`, intent: "Informational" }),
          (t) => ({ keyword: `best ${t} reviews`, intent: "Commercial" }),
          (t) => ({ keyword: `compare ${t} options`, intent: "Commercial" }),
          (t) => ({ keyword: `buy ${t} online`, intent: "Transactional" }),
          (t) => ({ keyword: `${t} price guide`, intent: "Transactional" }),
        ]
      : [
          (t) => ({ keyword: `${t} là gì`, intent: "Informational" }),
          (t) => ({ keyword: `cách chọn ${t} phù hợp`, intent: "Informational" }),
          (t) => ({ keyword: `đánh giá ${t} tốt nhất`, intent: "Commercial" }),
          (t) => ({ keyword: `so sánh các loại ${t}`, intent: "Commercial" }),
          (t) => ({ keyword: `mua ${t} chính hãng`, intent: "Transactional" }),
          (t) => ({ keyword: `bảng giá ${t} mới nhất`, intent: "Transactional" }),
        ];

    const offlineItems = [];
    for (let i = 0; i < Math.min(targetCount, 8); i++) {
      const topicForSlot = fallbackTopics[i % fallbackTopics.length];
      const builder = templateBuilders[i % templateBuilders.length];
      offlineItems.push({ ...builder(topicForSlot), from_real_pool: false, offline_fallback: true });
    }
    curatedKeywords = offlineItems;
  }

  const seenFinal = new Set();
  const finalKeywords = [];

  for (const item of curatedKeywords) {
    const kwStr = String(item?.keyword || "").trim();
    if (!kwStr) continue;
    const key = kwStr.toLowerCase();
    if (seenFinal.has(key)) continue;
    seenFinal.add(key);

    const poolInfo = candidateMap.get(key);
    const signalSource = resolveSignalSource(poolInfo, item, curationProvider);
    const autocompleteRank = poolInfo?.best_rank ?? null;
    const intent = refineSearchIntent(kwStr, item.intent || "Informational");

    finalKeywords.push({
      keyword: kwStr,
      intent,
      signal_source: signalSource,
      autocomplete_rank: autocompleteRank,
      opportunity_tier: computeOpportunityTier({
        signal_source: signalSource,
        autocomplete_rank: autocompleteRank,
      }),
      rationale: item.rationale || null,
    });

    if (finalKeywords.length >= targetCount) break;
  }

  logAiModelUsed("Keywords", {
    provider: curationProvider,
    model: curationModel || "deterministic",
    elapsedMs: Date.now() - startedAt,
    extra: `count=${finalKeywords.length}`,
  });

  return {
    keywords: finalKeywords,
    niche: cleanNiche,
    source: "autocomplete_pipeline",
    pipeline_meta: {
      seed_generation_mode: seedResult.mode,
      topic_mode: seedResult.topic_mode,
      anchor_topics: seedResult.anchor_topics,
      context_availability: contextAvailability,
      context_strategy: seedResult.context_strategy,
      autocomplete_seeds_used: seedResult.seeds,
      autocomplete_candidates: candidateMap.size,
      serper_used: false,
      llm_provider: curationProvider,
      curation_model: curationModel,
    },
  };
}
