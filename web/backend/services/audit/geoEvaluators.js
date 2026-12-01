export const CORE6_GEO_WEIGHTS = {
  aiCrawlers: 30,
  articleSchema: 20,
  faqSchema: 20,
  postRefreshed: 10,
  geoContentTypes: 10,
  summaryBlock: 10,
};

export const FULL13_GEO_WEIGHTS = {
  aiCrawlers: 25,
  ssr_html_readability: 5,
  ai_meta_directives: 0,
  articleSchema: 15,
  faqSchema: 15,
  org_entity_schema: 5,
  summaryBlock: 10,
  geoContentTypes: 5,
  question_headings: 3,
  fact_citation_density: 2,
  postRefreshed: 5,
  author_eeat_signals: 10,
  comparison_transparency: 5,
};

const makeGeoItem = ({
  key,
  label,
  passed,
  bucket = "other",
  weight = 0,
  targetType = "geo",
  msgPass,
  msgFail,
  hint,
  actionType = null,
  actionText = null,
}) => ({
  key,
  title: label,
  label,
  targetType,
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
  const llmsInfo = domainSignals?.llms;

  const aiPass = !robotsInfo || robotsInfo.aiCrawlersUnblocked;
  const blockedBots = robotsInfo?.blockedAiBots || [];

  const llmsPass = !llmsInfo || llmsInfo.exists;

  const rawWords = rawHtmlStats?.wordCount ?? signals.wordCount;
  const rawHasH1 = rawHtmlStats?.hasH1 ?? signals.h1List.length > 0;
  const ssrPass = rawWords >= 200 && rawHasH1;

  const combinedRobots = [...signals.metaRobots, signals.xRobotsTag].join(" ");
  const hasAiBlockDirective = /\b(noai|noimageai|nosnippet|noindex)\b/i.test(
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

  const titleAndKw = `${signals.titles?.[0] || ""} ${signals.h1List?.[0] || ""} ${options?.focusKeyword || ""}`;
  const isComparisonPost =
    /\b(best|top|vs\.?|versus|compare|comparison|review|reviews|alternative|alternatives)\b/i.test(
      titleAndKw
    );
  const hasComparisonTransparency =
    hasGeoTypes && (mode === "draft" ? true : isFresh);

  const criteriaList = [
    makeGeoItem({
      key: "aiCrawlers",
      label: "AI Crawlers Access",
      targetType: "both",
      passed: aiPass,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.aiCrawlers,
      msgPass: "robots.txt allows AI search crawlers (GPTBot, ClaudeBot, PerplexityBot)",
      msgFail: `robots.txt blocks AI crawlers (${blockedBots.join(", ")})`,
      hint: "Allow GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, and Google-Extended in robots.txt.",
    }),
    makeGeoItem({
      key: "ssr_html_readability",
      label: "Raw HTML / SSR Readability",
      passed: ssrPass,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.ssr_html_readability,
      msgPass: `Content readable in raw HTML (${rawWords} words, H1 present)`,
      msgFail: "Insufficient readable content in raw HTML (possible client-side-only rendering)",
      hint: "Serve main content and H1 in initial SSR HTML so AI crawlers that skip JS can parse it.",
    }),
    makeGeoItem({
      key: "ai_meta_directives",
      label: "AI Snippet & Access Gate",
      passed: aiMetaGatePass,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.ai_meta_directives,
      msgPass: "No noai/nosnippet directives or paywall blocking AI retrieval",
      msgFail: fetchMeta.isBlocked
        ? fetchMeta.blockReason || "Page access blocked"
        : "Page contains noai, nosnippet, or noindex directive",
      hint: "Ensure public articles do not set noai/nosnippet/noindex or block crawler access.",
    }),
    makeGeoItem({
      key: "articleSchema",
      label: "Article Schema",
      targetType: "both",
      passed: hasPrimarySchema,
      bucket: "common",
      weight: FULL13_GEO_WEIGHTS.articleSchema,
      msgPass: "Article structured data (JSON-LD) included with metadata",
      msgFail: "Missing or incomplete Article structured data (JSON-LD)",
      hint: "Include BlogPosting/Article JSON-LD with headline, datePublished, dateModified, and author.",
    }),
    ...(!isAboutOrCompany || hasFaqSchema
      ? [
          makeGeoItem({
            key: "faqSchema",
            label: "FAQ Schema",
            passed: hasFaqSchema,
            bucket: "common",
            weight: FULL13_GEO_WEIGHTS.faqSchema,
            msgPass: "FAQPage structured data included for AI extraction",
            msgFail: "Missing FAQ structured data (FAQPage JSON-LD)",
            hint: "Add an FAQ accordion block or FAQPage JSON-LD so AI engines can extract direct Q&A answers.",
            actionType: "ADD_FAQ_BLOCK",
            actionText: "Add FAQ Block",
          }),
        ]
      : []),
    makeGeoItem({
      key: "org_entity_schema",
      label: "Brand & Author Entity (sameAs)",
      targetType: "both",
      passed: hasOrgEntity,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.org_entity_schema,
      msgPass: "Organization / Author schema includes sameAs entity links",
      msgFail: "Missing Organization/Author entity schema with sameAs profiles",
      hint: "Add Organization JSON-LD with logo, url, and sameAs links (LinkedIn, Wikipedia, social profiles).",
    }),
    ...(!isAboutOrCompany || hasSummary
      ? [
          makeGeoItem({
            key: "summaryBlock",
            label: "Summary / Answer Block",
            passed: hasSummary,
            bucket: "other",
            weight: FULL13_GEO_WEIGHTS.summaryBlock,
            msgPass: "Direct summary / TL;DR block included near top of post",
            msgFail: "Missing a summary block for direct AI retrieval",
            hint: "Add a 2–3 sentence Answer/Summary block near the top of your post for AI overviews.",
            actionType: "ADD_SUMMARY_BLOCK",
            actionText: "Add Summary Block",
          }),
        ]
      : []),
    makeGeoItem({
      key: "geoContentTypes",
      label: "GEO Content Types (Tables & Lists)",
      passed: hasGeoTypes,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.geoContentTypes,
      msgPass: "Structured tables or lists present for AI parsing",
      msgFail: "Missing structured tables or bulleted/numbered lists",
      hint: "Include comparison tables, bulleted lists, or step-by-step lists so LLMs can cite facts cleanly.",
    }),
    makeGeoItem({
      key: "question_headings",
      label: "Question-Driven Headings",
      passed: hasQuestionHeadings,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.question_headings,
      msgPass: `${signals.questionHeadings.length} question-style H2/H3 heading(s) found`,
      msgFail: "No question-based H2/H3 headings detected",
      hint: "Format key subheadings as natural user questions (e.g., \"What is...?\", \"How to...?\").",
    }),
    makeGeoItem({
      key: "fact_citation_density",
      label: "Facts, Stats & Outbound Citations",
      passed: hasFactsOrCitations,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.fact_citation_density,
      msgPass: `Quantitative facts (${signals.numericFactCount}) and citations (${signals.articleOutboundCitations}) detected`,
      msgFail: "Low fact density — missing concrete statistics or authoritative citations",
      hint: "Include verifiable numbers, percentages, years, and links to authoritative external sources.",
    }),
    makeGeoItem({
      key: "postRefreshed",
      label: "Content Freshness",
      passed: mode === "draft" ? true : isFresh,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.postRefreshed,
      msgPass: "Content fresh (updated within last 90 days)",
      msgFail: "Content overdue for refresh (not updated in 90+ days or missing dateModified)",
      hint: "Update article content and dateModified within every 90 days to maintain AI search freshness.",
    }),
    makeGeoItem({
      key: "author_eeat_signals",
      label: "Author E-E-A-T Attribution",
      passed: hasAuthorEeat,
      bucket: "other",
      weight: FULL13_GEO_WEIGHTS.author_eeat_signals,
      msgPass: `Verified author credited (${resolvedAuthorName})`,
      msgFail: isGenericAuthor && resolvedAuthorName
        ? `Generic author name "${resolvedAuthorName}" hurts E-E-A-T trust`
        : "Missing verified real author attribution",
      hint: "Use a real named author with bio & Person schema (never generic names like \"Admin\", \"Editorial Team\", or \"Store Default\").",
    }),
    ...(isComparisonPost
      ? [
          makeGeoItem({
            key: "comparison_transparency",
            label: "Comparison Transparency",
            passed: hasComparisonTransparency,
            bucket: "other",
            weight: FULL13_GEO_WEIGHTS.comparison_transparency,
            msgPass: "Comparison article includes structured tables/lists and fresh date signals",
            msgFail: "Comparison/review post missing structured comparison table or fresh criteria",
            hint: "On comparison/best-of posts, include a clear comparison table, evaluation criteria, and updated date for higher AI citation odds.",
          }),
        ]
      : []),
  ];

  const fullScore = computeWeightedScore(criteriaList, FULL13_GEO_WEIGHTS);
  const core6Score = computeWeightedScore(criteriaList, CORE6_GEO_WEIGHTS);
  const rawScore = scoringMode === "core6" ? core6Score : fullScore;
  const score = aiMetaGatePass ? rawScore : Math.min(rawScore, 20);
  const rank = score >= 80 ? "good" : score >= 50 ? "need_improve" : "bad";

  return {
    score,
    core6Score,
    fullScore,
    rank,
    checklist: {
      common: criteriaList.filter((c) => !c.passed && c.bucket === "common"),
      other: criteriaList.filter((c) => !c.passed && c.bucket === "other"),
      good: criteriaList.filter((c) => c.passed),
    },
    criteriaList,
  };
};

