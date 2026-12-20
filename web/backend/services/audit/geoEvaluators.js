import { findGeoComparison } from "../../../shared/geoComparison.js";

export const CORE6_GEO_WEIGHTS = {
  aiCrawlers: 25,
  non_commodity_depth: 20,
  fact_citation_density: 15,
  author_eeat_signals: 15,
  ssr_html_readability: 15,
  postRefreshed: 10,
};

export const FULL_GEO_WEIGHTS = {
  aiCrawlers: 18,
  ai_meta_directives: 4,
  ssr_html_readability: 7,
  internal_link_discovery: 5,
  multimedia_support: 4,
  non_commodity_depth: 15,
  fact_citation_density: 12,
  author_eeat_signals: 10,
  postRefreshed: 5,
  articleSchema: 4,
  org_entity_schema: 4,
  sxo_cta_product_link: 4,
  geoContentTypes: 3,
  summaryBlock: 2,
  faqSchema: 2,
  question_headings: 1,
  comparison_transparency: 5,
};

// Backwards-compatible alias for existing imports
export const FULL13_GEO_WEIGHTS = FULL_GEO_WEIGHTS;

const makeGeoItem = ({
  key,
  label,
  passed,
  bucket = "other",
  weight = 0,
  targetType = "geo",
  evidenceTier = "google_official",
  msgPass,
  msgFail,
  hint,
  actionType = null,
  actionText = null,
  data = null,
}) => ({
  key,
  title: label,
  label,
  targetType,
  evidenceTier,
  passed: Boolean(passed),
  bucket: passed ? "good" : bucket,
  rank: passed
    ? "good"
    : bucket === "common"
    ? "critical"
    : "need_improvement",
  weight,
  message: passed ? msgPass : msgFail,
  msgPass,
  msgFail,
  hint,
  actionType,
  actionText,
  ...(data ? { data } : {}),
});

const computeWeightedScore = (criteriaList, weightMap) => {
  let maxWeight = 0;
  let achievedWeight = 0;
  for (const item of criteriaList) {
    const w = weightMap[item.key];
    if (typeof w !== "number" || w <= 0) continue;
    maxWeight += w;
    if (item.passed) achievedWeight += w;
  }
  return maxWeight > 0 ? Math.round((achievedWeight / maxWeight) * 100) : 100;
};

export const evaluateGeoCriteria = ({
  signals,
  domainSignals,
  fetchMeta = {},
  rawHtmlStats = null,
  options = {},
}) => {
  const {
    mode = "url",
    pageType = "blog",
    scoringMode = "full",
  } = options;

  const isAboutOrCompany = ["about", "company", "trust", "contact"].includes(
    String(pageType || "").toLowerCase()
  );

  const robotsInfo = domainSignals?.robots;
  const aiPass = !robotsInfo || robotsInfo.aiCrawlersUnblocked;
  const blockedBots = robotsInfo?.blockedAiBots || [];

  const rawWords = rawHtmlStats?.wordCount ?? signals.wordCount;
  const rawHasH1 = rawHtmlStats?.hasH1 ?? signals.h1List.length > 0;
  const ssrPass = rawWords >= 150 && rawHasH1;

  const combinedRobots = [...signals.metaRobots, signals.xRobotsTag].join(" ");
  const hasAiBlockDirective = /\b(noai|noimageai|nosnippet|max-snippet:\s*0|noindex)\b/i.test(
    combinedRobots
  );
  const aiMetaGatePass = !fetchMeta.isBlocked && !hasAiBlockDirective;

  const hasPrimarySchema =
    pageType === "product"
      ? Boolean(signals.productNode)
      : Boolean(
          signals.articleNode &&
            (signals.articleNode.headline || signals.articleNode.name) &&
            (signals.articleNode.datePublished || signals.articleNode.dateModified)
        );

  const hasFaqSchema = Boolean(
    signals.faqNode &&
      Array.isArray(signals.faqNode.mainEntity) &&
      signals.faqNode.mainEntity.some(
        (q) => q?.name && (q?.acceptedAnswer?.text || q?.acceptedAnswer)
      )
  );

  const hasOrgEntity = Boolean(
    (signals.orgNode && signals.orgNode.name && signals.hasSameAs) ||
      (signals.articleNode?.publisher?.name && signals.hasSameAs)
  );

  const hasSummary = signals.hasSummaryBlock;
  const hasGeoTypes = signals.hasStructuredTable || signals.hasStructuredList;
  const hasQuestionHeadings = signals.questionHeadings.length >= 1;

  const hasFactsOrCitations =
    signals.numericFactCount >= 2 || signals.articleOutboundCitations >= 1;

  const internalLinks = Array.isArray(signals.links)
    ? signals.links.filter(
        (l) =>
          l.isInternal &&
          l.isCrawlable &&
          l.inArticleContent !== false &&
          !l.isUtilityLink
      )
    : [];
  const hasInternalDiscovery = internalLinks.length >= 1;

  const validAltImages = Array.isArray(signals.images)
    ? signals.images.filter((img) => img.hasAltAttr && img.alt && img.alt.trim().length > 0)
    : [];
  const hasMultimedia =
    validAltImages.length >= 1 || (signals.videoCount || 0) >= 1;

  const aiFillerHits = signals.aiFillerHits || 0;
  const subheadingCount = Array.isArray(signals.headings)
    ? signals.headings.filter((h) => h.level >= 2).length
    : 0;
  const hasNonCommoditySignals =
    aiFillerHits <= 1 &&
    (signals.wordCount >= 250 ||
      hasGeoTypes ||
      signals.articleOutboundCitations >= 1 ||
      signals.numericFactCount >= 2) &&
    (subheadingCount >= 1 || (signals.paragraphCount || 0) >= 3);

  const hasProductCta = Boolean(signals.hasProductCta);

  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  const isFresh =
    typeof signals.freshnessTimestamp === "number" &&
    Date.now() - signals.freshnessTimestamp <= ninetyDaysMs;

  const resolvedAuthorName = (
    typeof signals.authorName === "string"
      ? signals.authorName
      : signals.authorName?.name || ""
  ).trim();
  const GENERIC_AUTHOR_NAMES = new Set([
    "admin",
    "administrator",
    "editorial",
    "editorial team",
    "nhóm biên tập",
    "team",
    "store default",
    "default",
    "default (store default)",
    "bloggenius",
    "staff",
    "guest",
    "author",
  ]);
  const isGenericAuthor =
    !resolvedAuthorName ||
    GENERIC_AUTHOR_NAMES.has(resolvedAuthorName.toLowerCase());
  const hasAuthorEeat = Boolean(resolvedAuthorName && !isGenericAuthor);

  const comparisonMatch = findGeoComparison({
    title: signals.titles?.[0],
    h1: signals.h1List?.[0],
    keyword: options.focusKeyword,
  });
  const hasComparisonTransparency =
    hasGeoTypes && (mode === "draft" ? true : isFresh);

  const criteria = [
    makeGeoItem({
      key: "aiCrawlers",
      label: "Search & AI Crawlers Access",
      targetType: "both",
      evidenceTier: "google_official",
      passed: aiPass,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.aiCrawlers,
      msgPass: "robots.txt allows Googlebot & AI crawlers (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot)",
      msgFail: `robots.txt blocks AI crawlers (${blockedBots.join(", ")})`,
      hint: "Google's AI features rely on standard Search indexing and crawlability. Allow Googlebot, Google-Extended, GPTBot, OAI-SearchBot, ClaudeBot, and PerplexityBot in robots.txt.",
    }),
    makeGeoItem({
      key: "ai_meta_directives",
      label: "Snippet & AI Access Eligibility",
      targetType: "both",
      evidenceTier: "google_official",
      passed: aiMetaGatePass,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.ai_meta_directives,
      msgPass: "Page is indexable and eligible for AI/Search snippets (no noai/nosnippet)",
      msgFail: fetchMeta.isBlocked
        ? fetchMeta.blockReason || "Page access blocked"
        : "Page sets noai, nosnippet, max-snippet:0, or noindex blocking AI citations",
      hint: "Google's AI Optimization Guide states a page must be indexable and eligible to show snippets to be cited in AI Overviews / AI Mode.",
    }),
    makeGeoItem({
      key: "ssr_html_readability",
      label: "Initial HTML Readability & Headings",
      targetType: "both",
      evidenceTier: "google_official",
      passed: ssrPass,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.ssr_html_readability,
      msgPass: `Content and H1 readable in initial HTML (${rawWords} words)`,
      msgFail: "Insufficient readable content in initial HTML (or missing H1)",
      hint: "Serve clear semantic HTML with H1 and main text in initial response so crawlers don't depend on client JS execution.",
    }),
    makeGeoItem({
      key: "internal_link_discovery",
      label: "Internal Links for Discovery",
      targetType: "both",
      evidenceTier: "google_official",
      passed: hasInternalDiscovery,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.internal_link_discovery,
      msgPass: `${internalLinks.length} crawlable internal link(s) connecting site context`,
      msgFail: "No internal links connecting this article to store collections or related posts",
      hint: "Google's AI Optimization Guide recommends internal links to help crawlers and AI systems discover content and topical context.",
    }),
    makeGeoItem({
      key: "multimedia_support",
      label: "Quality Supporting Media (Images/Video)",
      targetType: "both",
      evidenceTier: "google_official",
      passed: hasMultimedia,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.multimedia_support,
      msgPass: `Supporting visual media present (${validAltImages.length} image(s) with alt, ${signals.videoCount || 0} video(s))`,
      msgFail: "Missing descriptive images (with alt text) or video to support explanations",
      hint: "Google recommends pairing well-structured text with high-quality images (with alt text) or video when helpful.",
    }),

    makeGeoItem({
      key: "non_commodity_depth",
      label: "Non-Commodity People-First Value",
      evidenceTier: "google_official",
      passed: hasNonCommoditySignals,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.non_commodity_depth,
      msgPass: "Original structure and concrete detail (low generic AI filler)",
      msgFail:
        aiFillerHits > 1
          ? `Detected ${aiFillerHits} generic AI-filler clichés — strengthen unique human perspective`
          : "Content appears generic/commodity — add specific takeaways, real use-cases, or structured detail",
      hint: "Google's AI Optimization Guide stresses creating original, non-commodity content with unique insight or first-hand experience rather than summarizing generic info AI models already know.",
    }),
    makeGeoItem({
      key: "fact_citation_density",
      label: "Statistics & Authoritative Citations",
      evidenceTier: "academic_research",
      passed: hasFactsOrCitations,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.fact_citation_density,
      msgPass: `Verifiable facts (${signals.numericFactCount}) and outbound citations (${signals.articleOutboundCitations}) detected`,
      msgFail: "Missing verifiable statistics or authoritative source citations",
      hint: "Academic GEO research (Princeton / IIT Delhi, KDD 2024) found adding credible outbound citations and concrete statistics can lift AI citation visibility by over 40%.",
    }),
    makeGeoItem({
      key: "author_eeat_signals",
      label: "Author Attribution (Who & Why)",
      evidenceTier: "google_official",
      passed: hasAuthorEeat,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.author_eeat_signals,
      msgPass: `Real named author credited (${resolvedAuthorName})`,
      msgFail: isGenericAuthor && resolvedAuthorName
        ? `Generic author name "${resolvedAuthorName}" weakens E-E-A-T clarity`
        : "Missing named real author attribution",
      hint: "Google's Helpful Content guidance encourages clearly showing Who created the content and Why, using a real named author rather than 'Admin' or 'Store Default'.",
    }),
    makeGeoItem({
      key: "postRefreshed",
      label: "Content Freshness (dateModified)",
      evidenceTier: "google_official",
      passed:
        typeof signals.freshnessTimestamp === "number"
          ? isFresh
          : mode === "draft",
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.postRefreshed,
      msgPass: "Content fresh (updated within last 90 days)",
      msgFail: "Content overdue for refresh (90+ days old or missing dateModified)",
      hint: "Keep content accurate and update dateModified when refreshing guides; RAG retrieval favors fresh sources on evolving topics.",
    }),
    makeGeoItem({
      key: "articleSchema",
      label: "Article Structured Data (Context)",
      targetType: "both",
      evidenceTier: "google_official",
      passed: hasPrimarySchema,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.articleSchema,
      msgPass: "BlogPosting/Article JSON-LD included with metadata",
      msgFail: "Missing or incomplete BlogPosting/Article JSON-LD",
      hint: "Google states structured data is optional for AI Search (not a special AI ranking requirement), though valid BlogPosting JSON-LD clarifies headline, author, and dates.",
      data: signals.articleNode
        ? { dataType: "array", tagType: "schemaJson", value: [signals.articleNode] }
        : null,
    }),
    makeGeoItem({
      key: "org_entity_schema",
      label: "Brand Entity Identity (sameAs)",
      targetType: "both",
      evidenceTier: "google_official",
      passed: hasOrgEntity,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.org_entity_schema,
      msgPass: "Organization / Brand schema includes verified sameAs links",
      msgFail: "Missing Organization entity schema with official social/profile sameAs links",
      hint: "Connect your brand site cleanly to verified official profiles (LinkedIn, social channels) via Organization JSON-LD sameAs.",
      data: signals.orgNode
        ? { dataType: "array", tagType: "schemaJson", value: [signals.orgNode] }
        : null,
    }),

    makeGeoItem({
      key: "sxo_cta_product_link",
      label: "Shopify SXO (Product / CTA Path)",
      evidenceTier: "sxo_ux",
      passed: hasProductCta,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.sxo_cta_product_link,
      msgPass: "Article connects readers to relevant Shopify products, collections, or CTAs",
      msgFail: "No product card, collection link, or CTA button detected (missed SXO conversion path)",
      hint: "SXO combines search visibility with user experience: connect informational guides cleanly to relevant /products/ or /collections/ pages or CTA blocks.",
    }),
    makeGeoItem({
      key: "geoContentTypes",
      label: "Structured Lists & Tables",
      evidenceTier: "academic_research",
      passed: hasGeoTypes,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.geoContentTypes,
      msgPass: "Structured tables or lists improve human & LLM scannability",
      msgFail: "Consider adding a structured comparison table or bulleted list",
      hint: "Structured lists and tables improve readability for visitors and make factual takeaways easier for LLMs to parse.",
    }),
    ...(!isAboutOrCompany || hasSummary
      ? [
          makeGeoItem({
            key: "summaryBlock",
            label: "Summary / TL;DR Box",
            evidenceTier: "aeo_optional",
            passed: hasSummary,
            bucket: "other",
            weight: FULL13_GEO_WEIGHTS.summaryBlock,
            msgPass: "Concise Summary / Direct Answer block included below featured image",
            msgFail: "Optional: Add a concise 2–3 sentence Summary block near top of post",
            hint: "AEO readability practice (unconfirmed by Google as a ranking signal; Google notes manual 'chunking' isn't required): helps human skimmers and external AI bots grasp key points quickly.",
            actionType: "ADD_SUMMARY_BLOCK",
            actionText: "Add Summary Block",
          }),
        ]
      : []),
    ...(!isAboutOrCompany || hasFaqSchema
      ? [
          makeGeoItem({
            key: "faqSchema",
            label: "FAQ Accordion & Markup (Optional AEO)",
            evidenceTier: "aeo_optional",
            passed: hasFaqSchema,
            bucket: "other",
            weight: FULL13_GEO_WEIGHTS.faqSchema,
            msgPass: "FAQ Accordion & FAQPage JSON-LD included (helpful for readers & Bing/Perplexity)",
            msgFail: "Optional: No FAQ section / FAQPage JSON-LD detected",
            hint: "Note: Google dropped FAQ rich results from Search on May 7, 2026 and doesn't require FAQ markup for AI Search. Keep FAQ sections only when genuinely helpful for readers and third-party AI engines.",
            actionType: "ADD_FAQ_BLOCK",
            actionText: "Add FAQ Block",
            data: signals.faqNode
              ? { dataType: "array", tagType: "schemaJson", value: [signals.faqNode] }
              : null,
          }),
        ]
      : []),
    makeGeoItem({
      key: "question_headings",
      label: "Question-Style Headings",
      evidenceTier: "aeo_optional",
      passed: hasQuestionHeadings,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.question_headings,
      msgPass: `${signals.questionHeadings.length} question-style H2/H3 heading(s) found`,
      msgFail: "Optional: No question-based subheadings detected",
      hint: "AEO formatting suggestion (unconfirmed officially by Google Search Central): conversational H2/H3 headings help frame common reader questions cleanly.",
    }),
    ...(comparisonMatch
      ? [
          makeGeoItem({
            key: "comparison_transparency",
            label: "Comparison Transparency",
            evidenceTier: "academic_research",
            passed: hasComparisonTransparency,
            bucket: "other",
            weight: FULL13_GEO_WEIGHTS.comparison_transparency,
            msgPass: "Comparison article includes structured tables/lists and fresh date signals",
            msgFail: "Comparison/review post missing structured comparison table or fresh criteria",
            hint: "On comparison/best-of posts, provide transparent side-by-side criteria tables and current review dates.",
          }),
        ]
      : []),
  ];

  const criteriaList = criteria.filter(({ key }) => {
    if (!robotsInfo && key === "aiCrawlers") return false;
    if (mode === "html" && key === "ssr_html_readability") return false;
    return true;
  });
  const activeCriteriaList =
    scoringMode === "core6"
      ? criteriaList.filter((item) =>
          Object.prototype.hasOwnProperty.call(CORE6_GEO_WEIGHTS, item.key)
        )
      : criteriaList;

  const fullScore = computeWeightedScore(criteriaList, FULL13_GEO_WEIGHTS);
  const core6Score = computeWeightedScore(criteriaList, CORE6_GEO_WEIGHTS);
  const rawScore = scoringMode === "core6" ? core6Score : fullScore;
  const score = aiMetaGatePass ? rawScore : Math.min(rawScore, 20);
  const rank = score >= 80 ? "good" : score >= 50 ? "need_improve" : "bad";

  return {
    score,
    core6Score,
    fullScore,
    comparisonMatch,
    scoreCapped: score < rawScore,
    rank,
    checklist: {
      common: activeCriteriaList.filter((c) => !c.passed && c.bucket === "common"),
      other: activeCriteriaList.filter((c) => !c.passed && c.bucket === "other"),
      good: activeCriteriaList.filter((c) => c.passed),
    },
    criteriaList: activeCriteriaList,
  };
};
