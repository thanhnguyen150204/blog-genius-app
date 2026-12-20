import { auditFetch, scanTimeout } from "./auditFetch.js";
import mongoose from "mongoose";
import Blog from "../../model/blog.model.js";

const GENERIC_ANCHOR_TEXTS = new Set([
  "click here",
  "here",
  "read more",
  "more",
  "learn more",
  "link",
  "this link",
  "xem thêm",
  "tại đây",
  "bấm vào đây",
]);

const makeSeoItem = ({
  key,
  label,
  passed,
  bucket = "other",
  lostScore = 0,
  targetType = "seo",
  evidenceTier = "google_official",
  msgPass,
  msgFail,
  hint,
  data = null,
}) => {
  const effectiveBucket = passed ? "good" : bucket;
  const rank = passed
    ? "good"
    : bucket === "common"
    ? "critical"
    : "need_improvement";
  return {
    key,
    label,
    targetType,
    evidenceTier,
    passed: Boolean(passed),
    bucket: effectiveBucket,
    rank,
    lostScore: passed ? 0 : Math.abs(lostScore),
    message: passed ? msgPass : msgFail,
    hint,
    ...(data ? { data } : {}),
  };
};

const SOCIAL_SHARE_HOST_REGEX =
  /(?:^|\.)(?:linkedin\.com\/(?:feed|sharing)|facebook\.com\/sharer|twitter\.com\/intent|x\.com\/intent|pinterest\.com\/pin\/create|t\.me\/share|instagram\.com\/?$|tiktok\.com\/?$)/i;

const isSocialShareIntentUrl = (url = "") => {
  const clean = String(url || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  return SOCIAL_SHARE_HOST_REGEX.test(clean);
};

const checkBrokenLinks = async (links = [], { maxLinks = 25, concurrency = 6, timeoutMs = 3500, signal } = {}) => {
  const uniqueUrls = Array.from(
    new Set(
      links
        .filter((link) => !link.rawHref?.startsWith("#"))
        .map((link) => link.resolvedUrl?.split("#")[0])
        .filter((u) => Boolean(u) && !isSocialShareIntentUrl(u))
    )
  ).slice(0, maxLinks);

  let unavailable = 0;

  const broken = [];
  let cursor = 0;

  const worker = async () => {
    while (cursor < uniqueUrls.length && !signal?.aborted) {
      const targetUrl = uniqueUrls[cursor++];
      const linkSignal = scanTimeout(signal, timeoutMs);
      try {
        const request = (method) => auditFetch(targetUrl, {
          method,
          signal: linkSignal,
          headers: { "User-Agent": "BlogGeniusAuditBot/1.0" },
        });
        let res = await request("HEAD");
        if (res.status === 405 || res.status === 501) {
          await res.body?.cancel();
          res = await request("GET");
        }
        await res.body?.cancel();
        if ([401, 403, 408, 429, 503].includes(res.status)) {
          unavailable++;
        } else if (res.status >= 400) {
          broken.push({ href: targetUrl, status: res.status });
        }
      } catch {
        unavailable++;
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(concurrency, uniqueUrls.length) },
    () => worker()
  );
  await Promise.all(workers);

  return { checked: uniqueUrls.length - unavailable, broken, unavailable };
};

const fetchCoreWebVitals = async (targetUrl, signal) => {
  const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY || process.env.PSI_API_KEY;
  const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  endpoint.searchParams.set("url", targetUrl);
  endpoint.searchParams.set("strategy", "mobile");
  endpoint.searchParams.set("category", "performance");
  if (apiKey) endpoint.searchParams.set("key", apiKey);

  try {
    const res = await fetch(endpoint.toString(), { signal: scanTimeout(signal, 15000) });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const json = await res.json();
    const lh = json?.lighthouseResult;
    if (!Number.isFinite(lh?.categories?.performance?.score) || lh.runtimeError?.code) return null;
    if (lh.audits?.["http-status-code"]?.score === 0) return null;
    const perfScore = Math.round((lh.categories?.performance?.score || 0) * 100);
    const audits = lh.audits || {};
    const fieldInpMs =
      json?.loadingExperience?.metrics?.INTERACTION_TO_NEXT_PAINT_MS?.percentile ??
      audits["interaction-to-next-paint"]?.numericValue ??
      null;
    return {
      performanceScore: perfScore,
      lcpMs: audits["largest-contentful-paint"]?.numericValue ?? null,
      inpMs: fieldInpMs,
      cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
      tbtMs: audits["total-blocking-time"]?.numericValue ?? null,
      fcpMs: audits["first-contentful-paint"]?.numericValue ?? null,
    };
  } catch {
    return null;
  }
};

const checkDuplicatesInDb = async ({ shopDomain, blogId, title, description }) => {
  if (!shopDomain || mongoose.connection.readyState !== 1) {
    return { checked: false, duplicateTitles: [], duplicateDescriptions: [] };
  }
  try {
    const baseFilter = { shopId: shopDomain };
    if (blogId && /^[0-9a-fA-F]{24}$/.test(String(blogId))) {
      baseFilter._id = { $ne: blogId };
    }
    const [dupTitleDocs, dupDescDocs] = await Promise.all([
      title
        ? Blog.find({ ...baseFilter, $or: [{ metaTitle: title }, { title }] })
            .select("title slug")
            .limit(5)
            .lean()
        : [],
      description
        ? Blog.find({ ...baseFilter, metaDescription: description })
            .select("title slug")
            .limit(5)
            .lean()
        : [],
    ]);
    return {
      checked: true,
      duplicateTitles: dupTitleDocs.map((d) => d.slug || d.title),
      duplicateDescriptions: dupDescDocs.map((d) => d.slug || d.title),
    };
  } catch {
    return { checked: false, duplicateTitles: [], duplicateDescriptions: [] };
  }
};

export const evaluateSeoCriteria = async ({
  signals,
  domainSignals,
  fetchMeta = {},
  options = {},
}) => {
  const {
    mode = "url",
    focusKeyword = "",
    pageType = "blog",
    shopDomain = "",
    blogId = null,
    includeBrokenLinks = true,
    includeCwv = false,
  } = options;

  const isLiveUrl = mode === "url";
  const httpStatus = fetchMeta.httpStatus ?? 200;
  const redirectChain = fetchMeta.redirectChain || [];
  const redirectLoop = Boolean(fetchMeta.redirectLoop);

  const [brokenResult, dupResult, cwvResult] = await Promise.all([
    isLiveUrl && includeBrokenLinks
      ? checkBrokenLinks(signals.links, { signal: options.signal })
      : Promise.resolve({ checked: false, broken: [] }),
    checkDuplicatesInDb({
      shopDomain,
      blogId,
      title: signals.titles[0] || "",
      description: signals.descriptions[0] || "",
    }),
    isLiveUrl && includeCwv
      ? fetchCoreWebVitals(signals.finalUrl, options.signal)
      : Promise.resolve(null),
  ]);

  const criteria = [];
  criteria.push(
    makeSeoItem({
      key: "http_status",
      label: "HTTP Status Code",
      passed: !isLiveUrl || (httpStatus >= 200 && httpStatus < 300),
      bucket: "common",
      lostScore: 30,
      msgPass: isLiveUrl
        ? `Page returned HTTP ${httpStatus}`
        : "Draft content ready (HTTP check applies after publishing)",
      msgFail: `Page returned HTTP ${httpStatus} error`,
      hint: "Ensure the target URL responds with HTTP 200 OK so search engines can crawl and index it.",
      data: { dataType: "array", tagType: "httpStatus", value: [httpStatus] },
    })
  );

  const redirectOk = !isLiveUrl || (!redirectLoop && redirectChain.length <= 1);
  criteria.push(
    makeSeoItem({
      key: "page_redirect",
      label: "Redirects",
      passed: redirectOk,
      bucket: "other",
      lostScore: 5,
      msgPass:
        redirectChain.length === 0
          ? "No unnecessary redirects"
          : "Single redirect hop detected",
      msgFail: redirectLoop
        ? "Redirect loop detected"
        : `Too many redirects (${redirectChain.length} hops)`,
      hint: "Keep redirect chains to at most 1 hop (301 permanent redirect) to avoid crawl budget waste.",
      data:
        redirectChain.length > 0
          ? { dataType: "array", tagType: "redirect", value: redirectChain }
          : null,
    })
  );

  const hasMixed = signals.mixedContentAssets.length > 0;
  criteria.push(
    makeSeoItem({
      key: "https_ssl",
      label: "HTTPS & Mixed Content",
      passed: signals.isHttps && !hasMixed,
      bucket: "common",
      lostScore: 10,
      msgPass: "Page and assets are served securely over HTTPS",
      msgFail: !signals.isHttps
        ? "Page is not served over HTTPS"
        : `Mixed content found (${signals.mixedContentAssets.length} HTTP assets)`,
      hint: "Serve the page and all images/scripts/stylesheets over HTTPS.",
      data: hasMixed
        ? { dataType: "array", tagType: "link", value: signals.mixedContentAssets.slice(0, 10) }
        : null,
    })
  );

  const robotsDirectives = [
    ...signals.metaRobots,
    signals.xRobotsTag,
  ]
    .filter(Boolean)
    .join(", ");
  const hasNoindex = /\bnoindex\b/i.test(robotsDirectives);
  const hasNofollowMeta = /\bnofollow\b/i.test(robotsDirectives);
  criteria.push(
    makeSeoItem({
      key: "page_meta_robot",
      label: "Index status",
      passed: !hasNoindex && !hasNofollowMeta,
      bucket: "common",
      lostScore: 25,
      msgPass: "Page is indexable by search engines",
      msgFail: hasNoindex
        ? "Meta robots or X-Robots-Tag blocks indexing (noindex)"
        : "Meta robots tag contains nofollow",
      hint: "Remove noindex/nofollow directives unless you intentionally want to exclude this URL from Google.",
      data: robotsDirectives
        ? { dataType: "text", tagType: "metaRobot", value: robotsDirectives }
        : null,
    })
  );
  const canonicalCount = signals.canonicals.length;
  const canonicalVal = signals.canonicals[0] || "";
  const canonicalValid =
    canonicalCount === 1 && /^https?:\/\/.+/i.test(canonicalVal);
  criteria.push(
    makeSeoItem({
      key: "page_canonical_link",
      label: "Canonical tag",
      passed: canonicalValid,
      bucket: "common",
      lostScore: 8,
      msgPass: "Valid single canonical link tag found",
      msgFail:
        canonicalCount === 0
          ? "Missing canonical tag"
          : canonicalCount > 1
          ? `Multiple canonical tags (${canonicalCount})`
          : "Canonical tag must be an absolute http(s) URL",
      hint: "Include exactly one <link rel=\"canonical\" href=\"https://...\"> pointing to the preferred URL.",
      data: canonicalCount
        ? { dataType: "array", tagType: "canonicalLink", value: signals.canonicals }
        : null,
    })
  );

  const robotsInfo = domainSignals?.robots;
  const robotsSearchPass =
    !robotsInfo || (robotsInfo.exists && robotsInfo.searchBotsUnblocked);
  criteria.push(
    makeSeoItem({
      key: "robots_txt",
      label: "robots.txt (Search Bots)",
      passed: robotsSearchPass,
      bucket: "common",
      lostScore: 10,
      msgPass: robotsInfo?.exists
        ? "robots.txt exists and allows search crawlers"
        : "Domain robots.txt check skipped (draft mode)",
      msgFail: !robotsInfo?.exists
        ? "Missing or unreadable /robots.txt"
        : `robots.txt blocks search crawlers (${robotsInfo.blockedSearchBots.join(", ")})`,
      hint: "Ensure /robots.txt returns 200 text/plain, allows Googlebot, and references your XML sitemap.",
    })
  );

  const aiPass = !robotsInfo || robotsInfo.aiCrawlersUnblocked;
  criteria.push(
    makeSeoItem({
      key: "aiCrawlers",
      label: "AI Crawlers Access",
      targetType: "both",
      passed: aiPass,
      bucket: "other",
      lostScore: 5,
      msgPass: "robots.txt allows AI search crawlers (GPTBot, ClaudeBot, PerplexityBot)",
      msgFail: `robots.txt blocks AI crawlers (${(robotsInfo?.blockedAiBots || []).join(", ")})`,
      hint: "Allow GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, and Google-Extended in robots.txt.",
    })
  );

  const viewportValid = signals.viewports.some((v) =>
    /width\s*=\s*device-width/i.test(v)
  );
  criteria.push(
    makeSeoItem({
      key: "page_viewport",
      label: "Viewport meta tag",
      passed: viewportValid,
      bucket: "common",
      lostScore: 8,
      msgPass: "Mobile-friendly viewport meta tag configured",
      msgFail: "Missing or invalid viewport meta tag",
      hint: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> in <head>.",
      data: signals.viewports.length
        ? { dataType: "array", tagType: "viewport", value: signals.viewports }
        : null,
    })
  );

  const favInfo = domainSignals?.favicon;
  const favPass = !favInfo || (favInfo.found && favInfo.meetsGoogleSize);
  criteria.push(
    makeSeoItem({
      key: "favicon",
      label: "Favicon",
      passed: favPass,
      bucket: "other",
      lostScore: 2,
      msgPass: "Valid favicon detected",
      msgFail: !favInfo?.found
        ? "Missing favicon"
        : `Wrong favicon size (${favInfo.dimensions?.width}x${favInfo.dimensions?.height}px < 48x48px)`,
      hint: "Provide a favicon at least 48x48px (PNG/ICO/SVG) so Google can display it in mobile SERPs.",
    })
  );

  const hreflangInvalid = signals.hreflangs.filter(
    (h) => !/^[a-z]{2}(-[a-z0-9]{2,4})?$|^x-default$/i.test(h.hreflang) || !h.href
  );
  const hreflangPass =
    signals.hreflangs.length === 0 || hreflangInvalid.length === 0;
  criteria.push(
    makeSeoItem({
      key: "hreflang",
      label: "Hreflang alternate tags",
      passed: hreflangPass,
      bucket: "other",
      lostScore: 3,
      msgPass:
        signals.hreflangs.length > 0
          ? `Valid hreflang tags (${signals.hreflangs.length})`
          : "No hreflang conflicts detected",
      msgFail: `Invalid hreflang tags (${hreflangInvalid.length})`,
      hint: "Use valid ISO language-region codes and include a self-referencing hreflang tag for multilingual pages.",
    })
  );

  const titleCount = signals.titles.length;
  const titleVal = signals.titles[0] || "";
  const titleLen = titleVal.length;
  const estimateTitlePixelWidth = (str = "") => {
    let px = 0;
    for (const ch of String(str)) {
      if ("ijlftI1|!.,:'\" ".includes(ch)) px += 4.8;
      else if (ch === "-") px += 5.5;
      else if ("MWGQO@".includes(ch)) px += 14.8;
      else if (ch >= "A" && ch <= "Z") px += 12.2;
      else if (ch >= "0" && ch <= "9") px += 9.0;
      else if (ch.charCodeAt(0) > 127) px += 10.5;
      else px += 8.6;
    }
    return Math.round(px);
  };
  const brandSuffixMatch = titleVal.match(/\s+(?:[-–—|•·:])\s+([^-–—|•·:]{2,35})$/);
  const coreTitleVal = brandSuffixMatch
    ? titleVal.slice(0, titleVal.length - brandSuffixMatch[0].length).trim()
    : titleVal;
  const coreTitleLen = coreTitleVal.length;
  const hasBrandSuffix = Boolean(brandSuffixMatch && coreTitleLen >= 18);
  const titlePixelWidth = estimateTitlePixelWidth(titleVal);
  const cleanKw = (focusKeyword || "").trim().toLowerCase();
  const hasKwInTitle = !cleanKw || titleVal.toLowerCase().includes(cleanKw);
  const kwNearFront =
    !cleanKw || titleVal.toLowerCase().indexOf(cleanKw) <= 35;
  const titleLengthPass = hasBrandSuffix
    ? coreTitleLen >= 25 &&
      coreTitleLen <= 70 &&
      (titleLen <= 85 || titlePixelWidth <= 720)
    : (titleLen >= 30 && titleLen <= 70) ||
      (titleLen >= 30 && titleLen <= 72 && titlePixelWidth <= 680);
  const titleTooShort = hasBrandSuffix ? coreTitleLen < 25 : titleLen < 30;
  const titlePass = titleCount === 1 && titleLengthPass && hasKwInTitle;
  criteria.push(
    makeSeoItem({
      key: "page_title",
      label: "Meta title",
      passed: titlePass,
      bucket: "common",
      lostScore: 12,
      msgPass:
        cleanKw && kwNearFront
          ? hasBrandSuffix
            ? `Optimal meta title (${coreTitleLen} chars + store suffix = ${titleLen} chars, ~${titlePixelWidth}px, keyword near front)`
            : `Optimal meta title (${titleLen} chars, ~${titlePixelWidth}px, keyword near front)`
          : hasBrandSuffix
          ? `Optimal meta title length (${coreTitleLen} chars + store suffix = ${titleLen} chars, ~${titlePixelWidth}px)`
          : `Optimal meta title length (${titleLen} chars, ~${titlePixelWidth}px)`,
      msgFail:
        titleCount === 0
          ? "Missing meta title"
          : titleCount > 1
          ? `Multiple meta titles (${titleCount})`
          : titleTooShort
          ? `Too short meta title (${hasBrandSuffix ? coreTitleLen : titleLen} chars, min 30)`
          : !titleLengthPass
          ? `Too long meta title (${hasBrandSuffix ? coreTitleLen : titleLen} chars, ~${titlePixelWidth}px, max 70)`
          : `Focus keyword "${focusKeyword}" missing from meta title`,
      hint: "Keep one <title> tag with SEO Title between 30–70 chars.",
      data: titleCount
        ? { dataType: "array", tagType: "title", value: signals.titles }
        : null,
    })
  );

  const descCount = signals.descriptions.length;
  const descVal = signals.descriptions[0] || "";
  const descLen = descVal.length;
  const isKeywordListDesc =
    descVal.length > 0 &&
    descVal.split(",").length >= 5 &&
    !/[.!?]/.test(descVal);
  const descPass =
    descCount === 1 && descLen >= 50 && descLen <= 165 && !isKeywordListDesc;
  criteria.push(
    makeSeoItem({
      key: "page_description",
      label: "Meta description",
      passed: descPass,
      bucket: "common",
      lostScore: 8,
      msgPass: `Descriptive summary meta description (${descLen} chars)`,
      msgFail:
        descCount === 0
          ? "Missing meta description"
          : descCount > 1
          ? `Multiple meta descriptions (${descCount})`
          : isKeywordListDesc
          ? "Meta description reads like a keyword list (Google skips keyword-only strings)"
          : descLen < 50
          ? `Too short meta description (${descLen} chars, aim for concise summary)`
          : `Long meta description (${descLen} chars — likely truncated on mobile/desktop SERPs)`,
      hint: "Google does not enforce a strict character limit, but snippets truncate by display width (~155–160 chars). Write a unique, human-readable summary rather than a string of keywords.",
      data: descCount
        ? { dataType: "array", tagType: "description", value: signals.descriptions }
        : null,
    })
  );

  criteria.push(
    makeSeoItem({
      key: "duplicate_meta_title",
      label: "Duplicate meta titles",
      passed: dupResult.duplicateTitles.length === 0,
      bucket: "common",
      lostScore: 6,
      msgPass: dupResult.checked
        ? "Meta title is unique across saved store articles"
        : "No duplicate meta titles detected",
      msgFail: `Duplicate meta title matches ${dupResult.duplicateTitles.length} other article(s)`,
      hint: "Ensure every page and blog article has a distinct meta title.",
      data: dupResult.duplicateTitles.length
        ? { dataType: "array", tagType: "title", value: dupResult.duplicateTitles }
        : null,
    })
  );

  criteria.push(
    makeSeoItem({
      key: "duplicate_meta_description",
      label: "Duplicate meta descriptions",
      passed: dupResult.duplicateDescriptions.length === 0,
      bucket: "common",
      lostScore: 5,
      msgPass: dupResult.checked
        ? "Meta description is unique across saved store articles"
        : "No duplicate meta descriptions detected",
      msgFail: `Duplicate meta description matches ${dupResult.duplicateDescriptions.length} other article(s)`,
      hint: "Write a unique meta description for each article to prevent cannibalization.",
      data: dupResult.duplicateDescriptions.length
        ? { dataType: "array", tagType: "description", value: dupResult.duplicateDescriptions }
        : null,
    })
  );

  const hasRandomIdSlug = /\/(?:[a-f0-9]{16,}|\d{8,})(?:\/|$)/i.test(
    signals.pathname
  );
  const cleanSlugOk =
    signals.pathname.length <= 100 &&
    !/[A-Z_]|%20/.test(signals.pathname) &&
    !hasRandomIdSlug &&
    !signals.search;
  criteria.push(
    makeSeoItem({
      key: "page_url",
      label: "URL structure & descriptive words",
      passed: cleanSlugOk,
      bucket: "other",
      lostScore: 4,
      msgPass: "Clean, human-readable URL slug suitable for breadcrumbs",
      msgFail: hasRandomIdSlug
        ? "URL contains random ID/hash strings instead of descriptive words"
        : signals.pathname.length > 100
        ? `URL path is too long (${signals.pathname.length} chars)`
        : "URL contains uppercase letters, underscores, or query parameters",
      hint: "Google recommends descriptive words in URLs (shown in Search breadcrumbs) rather than opaque IDs or tracking query parameters.",
    })
  );

  const ogKeys = new Set(signals.ogTags.map((t) => (t.property || t.name || "").toLowerCase()));
  const hasCoreOg =
    ogKeys.has("og:title") &&
    ogKeys.has("og:description") &&
    ogKeys.has("og:image") &&
    ogKeys.has("og:url");
  criteria.push(
    makeSeoItem({
      key: "page_meta_og",
      label: "Open Graph meta tags",
      passed: hasCoreOg,
      bucket: "other",
      lostScore: 3,
      msgPass: "Open Graph tags (title, description, image, url) configured",
      msgFail: "Missing core Open Graph meta tags (og:title, og:description, og:image, og:url)",
      hint: "Add Open Graph and Twitter Card tags so links display rich previews when shared.",
      data: signals.ogTags.length
        ? { dataType: "array", tagType: "metaOg", value: signals.ogTags }
        : null,
    })
  );

  const h1Count = signals.h1List.length;
  const h1Val = signals.h1List[0] || "";
  const h1Pass = h1Count === 1 && h1Val.length > 0 && h1Val.length <= 70;
  criteria.push(
    makeSeoItem({
      key: "page_h1",
      label: "H1 heading",
      passed: h1Pass,
      bucket: "common",
      lostScore: 10,
      msgPass: `Valid single H1 heading (${h1Val.length} chars)`,
      msgFail:
        h1Count === 0
          ? "Missing H1 heading"
          : h1Count > 1
          ? `Multiple H1 headings found (${h1Count})`
          : h1Val.length === 0
          ? "H1 heading is empty"
          : `H1 heading is too long (${h1Val.length} chars, recommended <= 70)`,
      hint: "Include exactly one non-empty H1 heading summarizing the page topic.",
      data: h1Count
        ? { dataType: "array", tagType: "h1", value: signals.h1List }
        : null,
    })
  );

  const normalizeWords = (str = "") =>
    String(str || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3);
  const titleTokens = normalizeWords(coreTitleVal || titleVal);
  const h1Tokens = new Set(normalizeWords(h1Val));
  const sharedTitleH1Count = titleTokens.filter((w) => h1Tokens.has(w)).length;
  const titleH1MatchRatio =
    titleTokens.length > 0 ? sharedTitleH1Count / titleTokens.length : 1;
  const titleH1Pass =
    !titleVal || !h1Val || titleH1MatchRatio >= 0.4 || sharedTitleH1Count >= 2;
  criteria.push(
    makeSeoItem({
      key: "title_h1_consistency",
      label: "Title & H1 consistency",
      passed: Boolean(titleVal && h1Val && titleH1Pass),
      bucket: "other",
      lostScore: 4,
      msgPass: "Page <title> and H1 headline are aligned on topic",
      msgFail:
        !titleVal || !h1Val
          ? "Missing either <title> or main H1 to align title link signals"
          : "Page <title> and visible H1 diverge — Google may rewrite your title link",
      hint: "Google Search generates title links from both <title> and your prominent H1 heading. Keep them consistent and concise.",
    })
  );

  const outOfOrderHeadings = signals.headings.filter((h) => !h.isSequence);
  const flaggedHeadings = signals.headings.filter((h) => !h.isSequence || h.beforeH1);
  const orderedHeadingEvidence =
    flaggedHeadings.length > 0
      ? [
          ...flaggedHeadings,
          ...signals.headings.filter((h) => h.isSequence && !h.beforeH1),
        ]
      : signals.headings;
  const headingOrderPass =
    signals.headings.length > 0 && outOfOrderHeadings.length === 0;
  criteria.push(
    makeSeoItem({
      key: "page_heading",
      label: "Heading structure (Accessibility)",
      passed: headingOrderPass,
      bucket: "other",
      lostScore: 2,
      msgPass: "Headings follow clean H1 -> H2 -> H3 navigation hierarchy",
      msgFail:
        signals.headings.length === 0
          ? "No headings found to organize the article"
          : `Heading levels skip order (${outOfOrderHeadings.length} skipped levels)`,
      hint: "Google Search does not enforce strict heading order, but sequential H1 -> H2 -> H3 structure helps screen readers and reader navigation (SEO Starter Guide).",
      data: orderedHeadingEvidence.length
        ? { dataType: "array", tagType: "heading", value: orderedHeadingEvidence }
        : null,
    })
  );

  const longHeadings = signals.headings.filter((h) => h.text.length > 120);
  criteria.push(
    makeSeoItem({
      key: "page_heading_length",
      label: "Heading length",
      passed: longHeadings.length === 0,
      bucket: "other",
      lostScore: 2,
      msgPass: "All headings are concise (<= 120 chars)",
      msgFail: `${longHeadings.length} heading(s) exceed 120 characters`,
      hint: "Keep headings brief and scannable; avoid wrapping entire paragraphs inside heading tags.",
      data: longHeadings.length
        ? { dataType: "array", tagType: "heading", value: longHeadings }
        : null,
    })
  );

  const hasSubstantiveBody = signals.wordCount >= 80;
  criteria.push(
    makeSeoItem({
      key: "wordCount",
      label: "Substantive content",
      passed: hasSubstantiveBody,
      bucket: "other",
      lostScore: 5,
      msgPass: `Readable main content present (${signals.wordCount} words)`,
      msgFail: `Very thin or stub article (${signals.wordCount} words)`,
      hint: "Google Search has no minimum word-count rule, but helpful articles need enough concrete detail to answer reader intent cleanly.",
      data: { dataType: "text", tagType: "wordCount", value: signals.wordCount },
    })
  );

  const hasOrganizedParagraphs =
    (signals.paragraphCount || 0) >= 2 && (signals.longParagraphCount || 0) === 0;
  criteria.push(
    makeSeoItem({
      key: "paragraph_readability",
      label: "Paragraph readability & scannability",
      passed: hasOrganizedParagraphs,
      bucket: "other",
      lostScore: 4,
      msgPass: `Well-organized into ${signals.paragraphCount || 1} digestible paragraphs`,
      msgFail:
        (signals.longParagraphCount || 0) > 0
          ? `${signals.longParagraphCount} long wall-of-text paragraph(s) (> 180 words)`
          : "Break content into clear, scannable paragraphs & sections",
      hint: "Google's SEO Starter Guide emphasizes well-organized text broken into clear paragraphs and headings so readers can scan effortlessly.",
    })
  );

  if (focusKeyword && focusKeyword.trim()) {
    const kw = focusKeyword.trim().toLowerCase();
    const inTitle = titleVal.toLowerCase().includes(kw);
    const inH1 = h1Val.toLowerCase().includes(kw);
    const matches = signals.mainText.toLowerCase().split(kw).length - 1;
    const kwWords = kw.split(/\s+/).length;
    const density =
      signals.wordCount > 0 ? ((matches * kwWords) / signals.wordCount) * 100 : 0;
    const notStuffing = density <= 3.5;
    const topicAligned = inTitle || inH1 || matches >= 1;
    const kwPass = notStuffing && topicAligned;

    criteria.push(
      makeSeoItem({
        key: "keyword_optimization",
        label: "Topic alignment & anti-stuffing",
        passed: kwPass,
        bucket: notStuffing ? "other" : "common",
        lostScore: notStuffing ? 4 : 10,
        msgPass: `Topic "${focusKeyword}" reflected naturally without stuffing (${density.toFixed(1)}%)`,
        msgFail: !notStuffing
          ? `Keyword stuffing risk (${density.toFixed(1)}% > 3.5% violates Google spam policies)`
          : `Topic "${focusKeyword}" missing from title, H1, and main body`,
        hint: "Google understands natural synonyms and variations — focus on how readers search rather than forcing exact-match repetition (which can trigger spam penalties).",
      })
    );
  }

  const missingAltImages = signals.images.filter((img) => {
    if (img.isDecorative) return false;
    if (!img.hasAltAttr) return true;
    return img.location === "article" && img.alt === "";
  });
  const missingAltArticleCount = missingAltImages.filter((i) => i.location === "article").length;
  const missingAltThemeCount = missingAltImages.length - missingAltArticleCount;
  const altWhereText =
    missingAltThemeCount > 0 && missingAltArticleCount > 0
      ? ` (${missingAltArticleCount} in article, ${missingAltThemeCount} in theme)`
      : missingAltThemeCount > 0
      ? " (in Shopify theme)"
      : missingAltArticleCount > 0
      ? " (in article)"
      : "";
  criteria.push(
    makeSeoItem({
      key: "page_image",
      label: "Image alt attributes",
      passed: missingAltImages.length === 0,
      bucket: "common",
      lostScore: 6,
      msgPass:
        signals.images.length > 0
          ? `All ${signals.images.length} images have alt text`
          : "No missing image alt attributes",
      msgFail: `${missingAltImages.length} image(s) missing alt text${altWhereText}`,
      hint: "Add descriptive alt attributes to all content images for accessibility and image SEO.",
      data: missingAltImages.length
        ? {
            dataType: "array",
            tagType: "img",
            value: missingAltImages.slice(0, 15),
          }
        : null,
    })
  );

  // The cover is separate from the article body. Only the live theme renders its dimensions.
  const imagesWithoutDims = signals.images.filter(
    (img) => !(mode === "draft" && img.draftCover) && (!img.width || !img.height)
  );
  const articleDimCount = imagesWithoutDims.filter(
    (img) => img.location === "article"
  ).length;
  const themeDimCount = imagesWithoutDims.length - articleDimCount;
  const dimWhereText =
    themeDimCount > 0 && articleDimCount > 0
      ? ` (${articleDimCount} in article, ${themeDimCount} in theme)`
      : themeDimCount > 0
      ? " (in Shopify theme)"
      : articleDimCount > 0
      ? " (in article)"
      : "";
  criteria.push(
    makeSeoItem({
      key: "image_technical",
      label: "Image dimensions & CLS",
      passed: signals.images.length === 0 || imagesWithoutDims.length === 0,
      bucket: "other",
      lostScore: 3,
      msgPass: mode === "draft" ? "No missing image dimensions in the article body. Check the cover on the live page." : "Images specify width and height attributes",
      msgFail: `${imagesWithoutDims.length} image(s) missing explicit width/height attributes${dimWhereText}`,
      hint: "Set explicit width and height attributes on every <img> tag (in theme Liquid files and article content) to prevent layout shift (CLS).",
      data: imagesWithoutDims.length
        ? {
            dataType: "array",
            tagType: "imgDim",
            value: imagesWithoutDims.slice(0, 15),
          }
        : null,
    })
  );

  criteria.push(
    makeSeoItem({
      key: "page_link_status",
      label: "Broken links",
      passed: brokenResult.broken.length === 0,
      bucket: "common",
      lostScore: 10,
      msgPass: brokenResult.checked
        ? `Checked ${brokenResult.checked} links — no broken links found`
        : "Link status check skipped in draft mode",
      msgFail: `${brokenResult.broken.length} broken link(s) detected (4xx/5xx)`,
      hint: "Update or remove broken links returning HTTP 4xx/5xx errors.",
      data: brokenResult.broken.length
        ? { dataType: "array", tagType: "httpStatus", value: brokenResult.broken }
        : null,
    })
  );

  const internalLinks = signals.links.filter(
    (l) => l.isInternal && l.inArticleContent !== false && !l.isUtilityLink
  );
  const nofollowInternal = internalLinks.filter((l) => l.isNofollow);
  const utmInternal = internalLinks.filter((l) =>
    /[?&]utm_/i.test(l.resolvedUrl || l.href || "")
  );
  const commercialInternal = internalLinks.filter((l) =>
    /\/(products|collections)\//i.test(l.resolvedUrl || l.href || "")
  );
  const internalPass =
    internalLinks.length >= 1 &&
    nofollowInternal.length === 0 &&
    utmInternal.length === 0;
  criteria.push(
    makeSeoItem({
      key: "page_internal_link",
      label: "Internal links",
      passed: internalPass,
      bucket: "other",
      lostScore: 5,
      msgPass:
        commercialInternal.length > 0
          ? `${internalLinks.length} dofollow internal link(s) found (${commercialInternal.length} to products/collections)`
          : `${internalLinks.length} dofollow internal link(s) found`,
      msgFail:
        internalLinks.length === 0
          ? "No internal links found on page"
          : nofollowInternal.length > 0
          ? `${nofollowInternal.length} internal link(s) marked nofollow`
          : `${utmInternal.length} internal link(s) contain ?utm_ parameters`,
      hint: "Link to relevant Shopify products/collections and related posts using clean canonical URLs without rel=\"nofollow\" or ?utm_ parameters.",
      data:
        nofollowInternal.length || utmInternal.length
          ? {
              dataType: "array",
              tagType: "link",
              value: [...nofollowInternal, ...utmInternal].map((l) => ({
                href: l.resolvedUrl,
                text: l.text,
              })),
            }
          : null,
    })
  );

  const externalLinks = signals.links.filter((l) => l.isExternal);
  const tooManyExternal = externalLinks.length >= 100;
  criteria.push(
    makeSeoItem({
      key: "page_external_link",
      label: "External links",
      passed: !tooManyExternal,
      bucket: "other",
      lostScore: 3,
      msgPass: `${externalLinks.length} external link(s) within healthy range`,
      msgFail: `Too many external links (${externalLinks.length} >= 100)`,
      hint: "Keep outbound links focused and authoritative (< 100 links per page), and add rel=\"nofollow\" for untrusted or sponsored destinations.",
    })
  );

  const nonDescriptiveLinks = signals.links.filter((l) => {
    if (l.isNonHttpScheme || !l.isCrawlable) return false;
    const lbl = (l.effectiveLabel || "").toLowerCase().trim();
    return !lbl || GENERIC_ANCHOR_TEXTS.has(lbl);
  });
  criteria.push(
    makeSeoItem({
      key: "page_link_descriptive_text",
      label: "Descriptive anchor text",
      passed: nonDescriptiveLinks.length === 0,
      bucket: "other",
      lostScore: 3,
      msgPass: "All links use descriptive anchor text",
      msgFail: `${nonDescriptiveLinks.length} link(s) use generic or empty anchor text`,
      hint: "Replace generic text like \"click here\" or \"read more\" with descriptive anchor text.",
      data: nonDescriptiveLinks.length
        ? {
            dataType: "array",
            tagType: "link",
            value: nonDescriptiveLinks.slice(0, 10).map((l) => ({
              href: l.rawHref,
              text: l.effectiveLabel || "(empty)",
            })),
          }
        : null,
    })
  );

  const uncrawlableLinks = signals.links.filter(
    (l) => !l.isCrawlable && !l.isNonHttpScheme
  );
  criteria.push(
    makeSeoItem({
      key: "page_link_links_crawlable",
      label: "Crawlable links",
      passed: uncrawlableLinks.length === 0,
      bucket: "other",
      lostScore: 4,
      msgPass: "All anchor tags use valid crawlable href URLs",
      msgFail: `${uncrawlableLinks.length} uncrawlable link(s) found (href="#" or javascript:)`,
      hint: "Use standard <a href=\"https://...\"> or relative paths instead of # or javascript:void(0).",
    })
  );

  const primarySchemaNode =
    pageType === "product"
      ? signals.productNode
      : signals.articleNode || signals.jsonLdNodes[0];
  const primarySchemaPass =
    Boolean(primarySchemaNode) && signals.jsonLdErrors.length === 0;
  criteria.push(
    makeSeoItem({
      key: "page_schema",
      label: "Primary Structured Data",
      targetType: "both",
      passed: primarySchemaPass,
      bucket: "common",
      lostScore: 8,
      msgPass: `Valid JSON-LD structured data found (${primarySchemaNode?.["@type"]})`,
      msgFail:
        signals.jsonLdErrors.length > 0
          ? "Invalid JSON-LD syntax error detected"
          : "Missing Article / Page structured data (JSON-LD)",
      hint: "Add valid JSON-LD structured data matching the page type (BlogPosting/Article or Product).",
      data: signals.jsonLdNodes.length
        ? { dataType: "array", tagType: "schemaJson", value: signals.jsonLdNodes }
        : null,
    })
  );

  const articleSchemas = Array.isArray(signals.articleNodes)
    ? signals.articleNodes
    : [];
  const articleSources = Array.isArray(signals.articleSchemaSources)
    ? signals.articleSchemaSources
    : [];
  const hasBlogGeniusArticle = articleSources.some((s) => s.source === "blog-genius");
  const hasThemeArticle = articleSources.some((s) => s.source !== "blog-genius");
  const noDuplicateArticle = articleSchemas.length <= 1;
  criteria.push(
    makeSeoItem({
      key: "duplicate_article_schema",
      label: "Duplicate Article schema",
      targetType: "both",
      passed: noDuplicateArticle,
      bucket: "other",
      lostScore: 3,
      msgPass:
        articleSchemas.length === 1
          ? "Single Article/BlogPosting JSON-LD schema (no duplicates)"
          : "No duplicate Article schema detected",
      msgFail:
        hasBlogGeniusArticle && hasThemeArticle
          ? `Duplicate Article schemas found (${articleSchemas.length}: Shopify Theme Article + BlogGenius BlogPosting)`
          : `Multiple Article/BlogPosting JSON-LD schemas detected (${articleSchemas.length})`,
      hint: "Keep a single Article/BlogPosting JSON-LD per post: either disable BlogGenius Article Schema when your theme already outputs Article JSON-LD, or remove the duplicate script from sections/main-article.liquid.",
      data:
        articleSchemas.length > 1
          ? { dataType: "array", tagType: "schemaJson", value: articleSchemas }
          : null,
    })
  );

  const breadcrumbPass =
    Boolean(signals.breadcrumbNode) &&
    Array.isArray(signals.breadcrumbNode.itemListElement) &&
    signals.breadcrumbNode.itemListElement.length >= 1;
  criteria.push(
    makeSeoItem({
      key: "breadcrumb",
      label: "Breadcrumb structured data",
      passed: breadcrumbPass,
      bucket: "common",
      lostScore: 4,
      msgPass: "BreadcrumbList JSON-LD schema present",
      msgFail: "Missing Breadcrumb structured data",
      hint: "Add BreadcrumbList JSON-LD structured data to clarify site hierarchy in Google Search.",
      data: signals.breadcrumbNode
        ? { dataType: "array", tagType: "schemaJson", value: [signals.breadcrumbNode] }
        : null,
    })
  );

  const siteNamePass = Boolean(
    signals.websiteNode && signals.websiteNode.name
  );
  criteria.push(
    makeSeoItem({
      key: "site_name",
      label: "Site name structured data",
      passed: siteNamePass,
      bucket: "common",
      lostScore: 3,
      msgPass: "WebSite structured data present",
      msgFail: "Missing Site name structured data",
      hint: "Include a WebSite JSON-LD schema with name and url on your storefront.",
      data: signals.websiteNode
        ? { dataType: "array", tagType: "schemaJson", value: [signals.websiteNode] }
        : null,
    })
  );

  const orgPass = Boolean(signals.orgNode && signals.orgNode.name);
  criteria.push(
    makeSeoItem({
      key: "org_schema",
      label: "Organization structured data",
      targetType: "both",
      passed: orgPass,
      bucket: "common",
      lostScore: 4,
      msgPass: "Organization JSON-LD schema present",
      msgFail: "Missing Organization structured data",
      hint: "Add Organization JSON-LD schema with brand name, url, logo, and sameAs links.",
      data: signals.orgNode
        ? { dataType: "array", tagType: "schemaJson", value: [signals.orgNode] }
        : null,
    })
  );

  criteria.push(
    makeSeoItem({
      key: "missing_blog_article",
      label: "Blog presence on domain",
      passed: signals.hasBlogLink || signals.pathname.includes("/blog"),
      bucket: "other",
      lostScore: 3,
      msgPass: "Blog navigation or article paths detected",
      msgFail: "No blog links detected in site navigation",
      hint: "Link your blog section in header/footer navigation to improve discoverability.",
    })
  );

  criteria.push(
    makeSeoItem({
      key: "non_standard_policy_pages",
      label: "Standard policy pages",
      passed: (signals.hasPrivacyPolicy && signals.hasTermsPolicy),
      bucket: "other",
      lostScore: 2,
      msgPass: "Privacy and Terms policy links detected",
      msgFail: "Non-standard policy pages (missing Privacy or Terms link in nav/footer)",
      hint: "Ensure Privacy Policy and Terms of Service pages are linked in your site footer.",
    })
  );

  if (cwvResult) {
    const lcpOk = cwvResult.lcpMs == null || cwvResult.lcpMs <= 2500;
    const inpOk = cwvResult.inpMs == null || cwvResult.inpMs <= 200;
    const clsOk = cwvResult.cls == null || cwvResult.cls <= 0.1;
    const cwvPass = cwvResult.performanceScore >= 80 && lcpOk && inpOk && clsOk;
    criteria.push(
      makeSeoItem({
        key: "core_web_vitals",
        label: "Core Web Vitals (Mobile CrUX/PSI)",
        passed: cwvPass,
        bucket: "other",
        lostScore: 5,
        msgPass: `Performance ${cwvResult.performanceScore}/100 (LCP <= 2.5s${cwvResult.inpMs != null ? `, INP ${Math.round(cwvResult.inpMs)}ms` : ""}, CLS <= 0.1)`,
        msgFail: `Low CWV / Performance (${cwvResult.performanceScore}/100${!lcpOk ? `, LCP ${(cwvResult.lcpMs / 1000).toFixed(1)}s > 2.5s` : ""}${!inpOk ? `, INP ${Math.round(cwvResult.inpMs)}ms > 200ms` : ""}${!clsOk ? `, CLS ${cwvResult.cls} > 0.1` : ""})`,
        hint: "Google evaluates Core Web Vitals at the 75th percentile of real users: LCP <= 2.5s, INP <= 200ms, CLS <= 0.1.",
      })
    );
  }

  const skipped = new Set();
  if (mode === "html") {
    for (const key of ["http_status", "page_redirect", "https_ssl", "robots_txt", "aiCrawlers", "favicon"]) {
      skipped.add(key);
    }
  }
  if (mode === "draft") {
    for (const key of ["http_status", "page_redirect", "https_ssl", "missing_blog_article", "non_standard_policy_pages"]) {
      skipped.add(key);
    }
  }
  if (!dupResult.checked) {
    skipped.add("duplicate_meta_title");
    skipped.add("duplicate_meta_description");
  }
  if (!brokenResult.checked) skipped.add("page_link_status");
  if (!robotsInfo) {
    skipped.add("robots_txt");
    skipped.add("aiCrawlers");
  }
  if (!favInfo) skipped.add("favicon");
  const evaluated = criteria.filter((item) => !skipped.has(item.key));
  const totalLost = evaluated.reduce((sum, item) => sum + (item.lostScore || 0), 0);
  const score = Math.max(0, Math.min(100, 100 - totalLost));
  const rank = score >= 90 ? "good" : score >= 50 ? "need_improve" : "bad";

  return {
    score,
    rank,
    checklist: {
      common: evaluated.filter((c) => !c.passed && c.bucket === "common"),
      other: evaluated.filter((c) => !c.passed && c.bucket === "other"),
      good: evaluated.filter((c) => c.passed),
    },
    criteriaList: evaluated,
    linkCheck: isLiveUrl && includeBrokenLinks
      ? { checked: brokenResult.checked, unavailable: brokenResult.unavailable, broken: brokenResult.broken.length }
      : null,
    cwv: cwvResult,
  };
};

