import {
  fetchGoogleAutocomplete,
  callGeminiJson,
  isGeminiConfigured,
} from "./researchGrounding.service.js";

const VALID_INTENTS = ["Informational", "Commercial", "Transactional", "Navigational"];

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
    "đánh giá ",
    "review ",
    "so sánh ",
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
    " versus ",
    "compare ",
    "comparison",
    "worth buying",
  ];
  if (
    commercialPhrases.some((p) => kwLower.includes(p)) ||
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

function buildFallbackDiverseSeeds(topics = [], isEn = false) {
  const primary = topics[0] || "";
  const seeds = [...topics];

  if (primary) {
    const words = primary.split(/\s+/).filter(Boolean);
    const shortCore = words.length > 4 ? words.slice(0, 4).join(" ") : primary;
    if (shortCore !== primary) {
      seeds.push(shortCore);
    }

    let hash = 0;
    for (let i = 0; i < shortCore.length; i += 1) {
      hash = (hash * 31 + shortCore.charCodeAt(i)) >>> 0;
    }

    const enPools = [
      `how to choose ${shortCore}`,
      `${shortCore} for `,
      `why ${shortCore} `,
      `best ${shortCore} `,
      `${shortCore} vs `,
      `buy ${shortCore} `,
      `${shortCore} price `,
      `is ${shortCore} `,
    ];
    const viPools = [
      `cách ${shortCore} `,
      `${shortCore} cho `,
      `${shortCore} có tốt không`,
      `tại sao ${shortCore} `,
      `${shortCore} hãng nào `,
      `${shortCore} giá `,
      `mua ${shortCore} `,
      `kinh nghiệm ${shortCore}`,
    ];

    // Cover Informational + Commercial + Transactional seeds cleanly
    const pool = isEn ? enPools : viPools;
    const pickedIndices = [0, (hash % 2) + 1, 3, (hash % 2) + 4, (hash % 2) + 5, 6];
    for (const idx of pickedIndices) {
      seeds.push(pool[idx % pool.length]);
    }
  }

  return Array.from(new Set(seeds.map((s) => s.trim()).filter(Boolean))).slice(0, 8);
}

/**
 * Generate diverse, industry-specific 2-4 word search stems via Gemini (Hydrogen first)
 * tailored to Topic, Business Description, and Target Customer across all 4 Search Intents.
 */
async function buildAdaptiveAutocompleteSeeds({
  topics = [],
  cleanNiche,
  isEn = false,
  business_desc = null,
  target_customer = null,
  geminiEnabled = false,
}) {
  const fallbackSeeds = buildFallbackDiverseSeeds(topics, isEn);
  if (!geminiEnabled || !topics.length) {
    return { seeds: fallbackSeeds, mode: "deterministic_diverse" };
  }

  const primary = topics[0];
  const words = primary.split(/\s+/).filter(Boolean);
  const shortCore = words.length > 4 ? words.slice(0, 4).join(" ") : primary;

  try {
    const sysInstruction = `You are a Principal Search Query Strategist.
Return ONLY valid JSON: { "seeds": ["...", "..."] } with 6 short search stems tailored to the user's industry and audience.`;

    const prompt = `Topic(s): "${cleanNiche}"
Language: ${isEn ? "English (US)" : "Vietnamese (full accurate diacritics)"}
${business_desc ? `Business Description: ${business_desc}` : ""}
${target_customer ? `Target Audience: ${target_customer}` : ""}

Generate 6 SHORT, natural Google Autocomplete partial search stems around "${shortCore}".
Constraints:
- Each stem MUST be SHORT (2 to 4 words, ending mid-phrase so Google Autocomplete generates rich completions, e.g. "${shortCore} cho ", "cách ${shortCore}", "${shortCore} hãng nào", "${shortCore} giá"). Never write 6+ word complete sentences.
- Strictly use clean ${isEn ? "English ASCII" : "Vietnamese Latin + diacritics"} characters ONLY.
- Span DIFFERENT search intents tailored specifically to this niche:
  1) Informational guide / sizing / care / problem stem ("cách...", "tại sao...", "... bị")
  2) Target audience or technical attribute stem
  3) Commercial comparison / review / top brands stem ("... hãng nào", "... so sánh")
  4) Transactional pricing / buying stem ("... giá", "mua ...")
  5) Specific brand or product-line discovery stem`;

    const { parsed } = await callGeminiJson({
      prompt,
      systemInstruction: sysInstruction,
      temperature: 0.45,
      timeoutMs: 8000,
    });

    const aiSeeds = Array.isArray(parsed?.seeds)
      ? parsed.seeds
          .map((s) =>
            String(s || "")
              .replace(/[^\p{Script=Latin}\p{N}\s-]/gu, "")
              .replace(/\s+/g, " ")
              .trim()
          )
          .filter((s) => {
            const wc = s.split(" ").filter(Boolean).length;
            return s.length >= 3 && s.length <= 45 && wc <= 5;
          })
      : [];

    if (aiSeeds.length >= 2) {
      const merged = Array.from(
        new Set([
          ...topics,
          ...(shortCore !== primary ? [shortCore] : []),
          ...aiSeeds,
          ...fallbackSeeds,
        ])
      ).slice(0, 8);
      return { seeds: merged, mode: "gemini_adaptive" };
    }
  } catch (err) {
    console.warn("[KeywordResearch] Adaptive seed fallback:", err.message);
  }

  return { seeds: fallbackSeeds, mode: "deterministic_diverse" };
}

function resolveSignalSource(poolInfo, item) {
  if (item?.offline_fallback) return "offline_template";
  if (!poolInfo) return item?.from_real_pool ? "google_autocomplete" : "gemini_curated";
  if (poolInfo.in_autocomplete) return "google_autocomplete";
  return "gemini_curated";
}

function computeOpportunityTier({ signal_source, autocomplete_rank }) {
  if (typeof autocomplete_rank === "number" && autocomplete_rank <= 3) return "High Search Intent";
  if (signal_source === "google_autocomplete") return "Google Suggest";
  return "GEO Long-tail";
}

/**
 * Free Grounded Keyword Research Pipeline:
 * 1) Uses ONLY Topic, Business Description, and Target Customer (0 Serper credits).
 * 2) Expands diverse 2-4 word industry stems -> Google Autocomplete (unlimited real queries).
 * 3) Curates, filters noise, balances 4 Search Intents & writes rationale via @google/genai (Hydrogen first).
 */
export async function generateGroundedKeywords({
  niche,
  seed_keyword = null,
  language = "vi",
  count = 12,
  business_desc = null,
  target_customer = null,
}) {
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  const cleanNiche = String(niche || "").trim();
  const topics = cleanNiche
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const primarySeed = (seed_keyword || topics[0] || cleanNiche).trim();

  const geminiEnabled = isGeminiConfigured();

  // Step 1A: Adaptive industry seeds tailored to topic, business description & target audience
  const seedResult = await buildAdaptiveAutocompleteSeeds({
    topics,
    cleanNiche,
    isEn,
    business_desc,
    target_customer,
    geminiEnabled,
  });

  // Step 1B: Query real user suggestions from Google Autocomplete
  const autoRes = await fetchGoogleAutocomplete(seedResult.seeds, language);

  // Step 2: Deduplicate candidates & keep highest primary autocomplete rank
  const candidateMap = new Map();
  for (const item of autoRes || []) {
    const clean = String(item.keyword || "").trim();
    if (!clean || clean.length < 3 || clean.length > 100) continue;
    const key = clean.toLowerCase();
    const acRank = item.seedIndex === 0 ? item.rank : null;
    const prev = candidateMap.get(key);

    if (!prev) {
      candidateMap.set(key, {
        keyword: clean,
        in_autocomplete: true,
        autocomplete_rank: acRank,
      });
    } else {
      const nextAcRank =
        prev.autocomplete_rank !== null && acRank !== null
          ? Math.min(prev.autocomplete_rank, acRank)
          : prev.autocomplete_rank ?? acRank ?? null;
      candidateMap.set(key, {
        ...prev,
        keyword: prev.keyword.length >= clean.length ? prev.keyword : clean,
        autocomplete_rank: nextAcRank,
      });
    }
  }

  const sortedPool = Array.from(candidateMap.values()).sort((a, b) => {
    const score = (c) => (c.autocomplete_rank ? Math.max(1, 20 - c.autocomplete_rank) : 0);
    return score(b) - score(a);
  });

  const rawPool = sortedPool.slice(0, 50);
  const targetCount = Math.min(Math.max(Number(count) || 12, 6), 15);
  let curatedKeywords = [];
  let curationProvider = "deterministic_signals";

  // Step 3: Gemini Curation & Intent Classification
  if (geminiEnabled) {
    try {
      const poolText =
        rawPool.length > 0
          ? rawPool
              .map((c, i) => {
                const tag = c.autocomplete_rank ? `ac_rank=#${c.autocomplete_rank}` : "google_suggest";
                return `${i + 1}. "${c.keyword}" [${tag}]`;
              })
              .join("\n")
          : "(No Google Autocomplete candidates retrieved)";

      const targetLangLabel = isEn
        ? "English (US)"
        : "Vietnamese (natural phrasing with full accurate diacritics)";

      const sysInstruction = `You are a Principal SEO & GEO Keyword Strategist for Shopify e-commerce blogs.
Output strictly valid JSON matching this schema:
{
  "keywords": [
    {
      "keyword": "<string>",
      "intent": "Informational | Commercial | Transactional | Navigational",
      "from_real_pool": true,
      "rationale": "<concise 1-sentence strategic explanation in ${targetLangLabel}>"
    }
  ]
}

CRITICAL STRATEGY RULES:
1. Select exactly ${targetCount} high-value keywords strictly in ${targetLangLabel}.
2. Keep exact phrasing from the Real Candidate Pool ("from_real_pool": true) whenever clean and aligned with Business Description and Target Audience. Discard irrelevant spam or off-topic brands that conflict with the store context.
3. Include 2-3 natural conversational GEO question queries ("from_real_pool": true if present in pool, or "from_real_pool": false only if pool lacks questions).
4. Keep phrasing DIVERSE — never output multiple rows repeating the exact same starter template.
5. BALANCE across all 4 Search Intents (DO NOT cluster >50% into Commercial):
   - ~35% Informational: how-to, sizing/care guides, troubleshooting, explanations, pros/cons questions ("cách...", "hướng dẫn...", "...là gì", "tại sao...", "có nên mua ... cũ", "cách chọn...", "how to...").
   - ~35% Commercial: brand/model comparison, reviews, top lists, evaluation before buying ("tốt nhất", "top...", "review", "đánh giá", "so sánh", "có tốt không", "loại nào tốt", "hãng nào tốt").
   - ~20% Transactional: explicit buying, pricing, discount, authenticity, or purchase location ("mua", "giá", "bao nhiêu", "giá rẻ", "báo giá", "khuyến mãi", "chính hãng", "ở đâu", "buy", "price", "discount").
   - ~10% Navigational: specific brand line or retailer lookups (e.g., "<product> decathlon", "<product> logitech", official store queries) when available in the pool.
6. CONSISTENCY: The "intent" label MUST strictly align with your "rationale" (never describe a query as educational guidance while labeling it Commercial).
7. NEVER invent or include search_volume, CPC, or competition numbers.`;

      const userPrompt = `Niche / Topic(s): ${cleanNiche}
Language: ${isEn ? "English (US)" : "Vietnamese"}
${business_desc ? `Business Description: ${business_desc}` : "Business Description: (Not specified — infer broad store fit for the topic)"}
${target_customer ? `Target Customer: ${target_customer}` : "Target Customer: (Not specified — cover realistic shopper segments)"}

Real Candidate Pool (Google Autocomplete):
${poolText}`;

      const { parsed, modelUsed } = await callGeminiJson({
        prompt: userPrompt,
        systemInstruction: sysInstruction,
        temperature: 0.25,
        timeoutMs: 18000,
      });

      if (Array.isArray(parsed?.keywords) && parsed.keywords.length > 0) {
        curatedKeywords = parsed.keywords;
        curationProvider = modelUsed;
      }
    } catch (err) {
      console.warn("[KeywordResearch] Gemini curation fallback to signal ranking:", err.message);
    }
  }

  // Fallback curation if Gemini is unavailable
  if (curatedKeywords.length === 0 && rawPool.length > 0) {
    const topicTokens = Array.from(
      new Set(
        cleanNiche
          .toLowerCase()
          .split(/[\s,]+/)
          .filter((t) => t.length >= 2)
      )
    );
    const rankedPool = [...rawPool].sort((a, b) => {
      const scoreItem = (c) => {
        const kwL = c.keyword.toLowerCase();
        const tokenHits = topicTokens.filter((t) => kwL.includes(t)).length;
        const acBonus = c.autocomplete_rank ? Math.max(0, 12 - c.autocomplete_rank) : 0;
        return tokenHits * 25 + acBonus;
      };
      return scoreItem(b) - scoreItem(a);
    });

    curatedKeywords = rankedPool.slice(0, targetCount).map((c) => ({
      keyword: c.keyword,
      intent: refineSearchIntent(c.keyword, "Informational"),
      from_real_pool: true,
      rationale: isEn
        ? "Real user search query retrieved from Google Autocomplete."
        : "Truy vấn tìm kiếm thực tế của người dùng từ Google Autocomplete.",
    }));
  }

  // Last-resort offline fallback
  if (curatedKeywords.length === 0) {
    curatedKeywords = (isEn
      ? [
          { keyword: `what is ${primarySeed}`, intent: "Informational" },
          { keyword: `how to choose ${primarySeed}`, intent: "Informational" },
          { keyword: `best ${primarySeed} reviews`, intent: "Commercial" },
          { keyword: `compare ${primarySeed} options`, intent: "Commercial" },
          { keyword: `buy ${primarySeed} online`, intent: "Transactional" },
          { keyword: `${primarySeed} price guide`, intent: "Transactional" },
        ]
      : [
          { keyword: `${primarySeed} là gì`, intent: "Informational" },
          { keyword: `cách chọn ${primarySeed} phù hợp`, intent: "Informational" },
          { keyword: `đánh giá ${primarySeed} tốt nhất`, intent: "Commercial" },
          { keyword: `so sánh các loại ${primarySeed}`, intent: "Commercial" },
          { keyword: `mua ${primarySeed} chính hãng`, intent: "Transactional" },
          { keyword: `bảng giá ${primarySeed} mới nhất`, intent: "Transactional" },
        ]
    ).map((item) => ({ ...item, from_real_pool: false, offline_fallback: true }));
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
    const signalSource = resolveSignalSource(poolInfo, item);
    const autocompleteRank = poolInfo?.autocomplete_rank ?? null;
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

  return {
    keywords: finalKeywords,
    niche: cleanNiche,
    source: "autocomplete_pipeline",
    pipeline_meta: {
      seed_generation_mode: seedResult.mode,
      autocomplete_seeds_used: seedResult.seeds,
      autocomplete_candidates: autoRes.length,
      serper_used: false,
      curation_model: curationProvider,
    },
  };
}
