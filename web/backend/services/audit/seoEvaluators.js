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
    passed: Boolean(passed),
    bucket: effectiveBucket,
    rank,
    lostScore: passed ? 0 : Math.abs(lostScore),
    message: passed ? msgPass : msgFail,
    hint,
    ...(data ? { data } : {}),
  };
};

const checkBrokenLinks = async (links = [], { maxLinks = 25, concurrency = 6, timeoutMs = 3500 } = {}) => {
  const uniqueUrls = Array.from(
    new Set(links.map((l) => l.resolvedUrl).filter(Boolean))
  ).slice(0, maxLinks);

  if (uniqueUrls.length === 0) return { checked: 0, broken: [] };

  const broken = [];
  let cursor = 0;

  const worker = async () => {
    while (cursor < uniqueUrls.length) {
      const targetUrl = uniqueUrls[cursor++];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        let res = await fetch(targetUrl, {
          method: "HEAD",
          redirect: "follow",
          signal: controller.signal,
          headers: { "User-Agent": "BlogGeniusAuditBot/1.0" },
        });
        if (res.status === 405 || res.status === 403) {
          res = await fetch(targetUrl, {
            method: "GET",
            redirect: "follow",
            signal: controller.signal,
            headers: { "User-Agent": "BlogGeniusAuditBot/1.0" },
          });
        }
        if (res.status >= 400) {
          broken.push({ href: targetUrl, status: res.status });
        }
      } catch (err) {
        broken.push({ href: targetUrl, status: err.name === "AbortError" ? "timeout" : "error" });
      } finally {
        clearTimeout(timer);
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(concurrency, uniqueUrls.length) },
    () => worker()
  );
  await Promise.all(workers);

  return { checked: uniqueUrls.length, broken };
};

const fetchCoreWebVitals = async (targetUrl) => {
  const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY || process.env.PSI_API_KEY;
  const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  endpoint.searchParams.set("url", targetUrl);
  endpoint.searchParams.set("strategy", "mobile");
  endpoint.searchParams.set("category", "performance");
  if (apiKey) endpoint.searchParams.set("key", apiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(endpoint.toString(), { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    const lh = json?.lighthouseResult;
    if (!lh) return null;
    const perfScore = Math.round((lh.categories?.performance?.score || 0) * 100);
    const audits = lh.audits || {};
    return {
      performanceScore: perfScore,
      lcpMs: audits["largest-contentful-paint"]?.numericValue ?? null,
      cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
      tbtMs: audits["total-blocking-time"]?.numericValue ?? null,
      fcpMs: audits["first-contentful-paint"]?.numericValue ?? null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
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
      ? checkBrokenLinks(signals.links)
      : Promise.resolve({ checked: false, broken: [] }),
    checkDuplicatesInDb({
      shopDomain,
      blogId,
      title: signals.titles[0] || "",
      description: signals.descriptions[0] || "",
    }),
    isLiveUrl && includeCwv
      ? fetchCoreWebVitals(signals.finalUrl)
      : Promise.resolve(null),
  ]);

  const criteria = [];

  // 1. http_status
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

  // 2. page_redirect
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

  // 3. https_ssl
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

  // 4. page_meta_robot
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

  // 5. page_canonical_link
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

  // 6. robots_txt (search bots)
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

  // 7. aiCrawlers (Shared SEO & GEO)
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

  // 8. (llms.txt removed from SEO scoring per modern Google guidelines)

  // 9. page_viewport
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

  // 10. favicon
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

  // 11. hreflang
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

  // 12. page_title
  const titleCount = signals.titles.length;
  const titleVal = signals.titles[0] || "";
  const titleLen = titleVal.length;
  const cleanKw = (focusKeyword || "").trim().toLowerCase();
  const hasKwInTitle = !cleanKw || titleVal.toLowerCase().includes(cleanKw);
  const kwNearFront =
    !cleanKw || titleVal.toLowerCase().indexOf(cleanKw) <= 35;
  const titlePass =
    titleCount === 1 && titleLen >= 30 && titleLen <= 60 && hasKwInTitle;
  criteria.push(
    makeSeoItem({
      key: "page_title",
      label: "Meta title",
      passed: titlePass,
      bucket: "common",
      lostScore: 12,
      msgPass:
        cleanKw && kwNearFront
          ? `Optimal meta title (${titleLen} chars, keyword near front)`
          : `Optimal meta title length (${titleLen} chars)`,
      msgFail:
        titleCount === 0
          ? "Missing meta title"
          : titleCount > 1
          ? `Multiple meta titles (${titleCount})`
          : titleLen < 30
          ? `Too short meta title (${titleLen} chars, min 30)`
          : titleLen > 60
          ? `Too long meta title (${titleLen} chars, max 60 / ~600px)`
          : `Focus keyword "${focusKeyword}" missing from meta title`,
      hint: "Keep one <title> tag between 30–60 chars (~600px max) with your primary keyword placed near the beginning.",
      data: titleCount
        ? { dataType: "array", tagType: "title", value: signals.titles }
        : null,
    })
  );

  // 13. page_description
  const descCount = signals.descriptions.length;
  const descVal = signals.descriptions[0] || "";
  const descLen = descVal.length;
  const descPass = descCount === 1 && descLen >= 70 && descLen <= 160;
  criteria.push(
    makeSeoItem({
      key: "page_description",
      label: "Meta description",
      passed: descPass,
      bucket: "common",
      lostScore: 8,
      msgPass: `Optimal meta description length (${descLen} chars)`,
      msgFail:
        descCount === 0
          ? "Missing meta description"
          : descCount > 1
          ? `Multiple meta descriptions (${descCount})`
          : descLen < 70
          ? `Too short meta description (${descLen} chars, min 70)`
          : `Too long meta description (${descLen} chars, max 160)`,
      hint: "Write a compelling unique meta description between 70 and 160 characters.",
      data: descCount
        ? { dataType: "array", tagType: "description", value: signals.descriptions }
        : null,
    })
  );

  // 14. duplicate_meta_title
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

  // 15. duplicate_meta_description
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

  // 16. page_url
  const cleanSlugOk =
    signals.pathname.length <= 100 &&
    !/[A-Z_]|%20/.test(signals.pathname) &&
    !signals.search;
  criteria.push(
    makeSeoItem({
      key: "page_url",
      label: "URL structure",
      passed: cleanSlugOk,
      bucket: "other",
      lostScore: 4,
      msgPass: "Clean, SEO-friendly URL slug",
      msgFail:
        signals.pathname.length > 100
          ? `URL path is too long (${signals.pathname.length} chars)`
          : "URL contains uppercase letters, underscores, or query parameters",
      hint: "Use short, lowercase, hyphen-separated URLs (< 100 chars) without special characters.",
    })
  );

  // 17. page_meta_og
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

  // 18. page_h1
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

  // 19. page_heading (hierarchy order)
  const outOfOrderHeadings = signals.headings.filter((h) => !h.isSequence);
  const headingOrderPass =
    signals.headings.length > 0 && outOfOrderHeadings.length === 0;
  criteria.push(
    makeSeoItem({
      key: "page_heading",
      label: "Heading hierarchy",
      passed: headingOrderPass,
      bucket: "other",
      lostScore: 5,
      msgPass: "Headings follow sequential H1 -> H2 -> H3 order",
      msgFail:
        signals.headings.length === 0
          ? "No headings found on page"
          : `Incorrect heading hierarchy (${outOfOrderHeadings.length} skipped levels)`,
      hint: "Avoid skipping heading levels (e.g., jumping from H1 directly to H3 or H4).",
      data: signals.headings.length
        ? { dataType: "array", tagType: "heading", value: signals.headings }
        : null,
    })
  );

  // 20. page_heading_length
  const longHeadings = signals.headings.filter((h) => h.text.length > 120);
  criteria.push(
    makeSeoItem({
      key: "page_heading_length",
      label: "Heading length",
      passed: longHeadings.length === 0,
      bucket: "other",
      lostScore: 3,
      msgPass: "All headings are concise (<= 120 chars)",
      msgFail: `${longHeadings.length} heading(s) exceed 120 characters`,
      hint: "Keep headings brief and scannable; avoid wrapping entire paragraphs inside heading tags.",
      data: longHeadings.length
        ? { dataType: "array", tagType: "heading", value: longHeadings }
        : null,
    })
  );

  // 21. wordCount
  const minWords = pageType === "product" ? 150 : 300;
  criteria.push(
    makeSeoItem({
      key: "wordCount",
      label: "Word count",
      passed: signals.wordCount >= minWords,
      bucket: "other",
      lostScore: 7,
      msgPass: `Sufficient content depth (${signals.wordCount} words)`,
      msgFail: `Thin content detected (${signals.wordCount} words, minimum ${minWords})`,
      hint: "Aim for at least 300 words (600+ words for blog guides) of helpful main content.",
      data: { dataType: "text", tagType: "wordCount", value: signals.wordCount },
    })
  );

  // 22. keyword_optimization (only penalizes if focusKeyword provided)
  if (focusKeyword && focusKeyword.trim()) {
    const kw = focusKeyword.trim().toLowerCase();
    const inTitle = titleVal.toLowerCase().includes(kw);
    const inH1 = h1Val.toLowerCase().includes(kw);
    const inDesc = descVal.toLowerCase().includes(kw);
    const first100 = signals.mainText.split(/\s+/).slice(0, 100).join(" ").toLowerCase();
    const inIntro = first100.includes(kw);
    const matches = signals.mainText.toLowerCase().split(kw).length - 1;
    const kwWords = kw.split(/\s+/).length;
    const density =
      signals.wordCount > 0 ? ((matches * kwWords) / signals.wordCount) * 100 : 0;
    const kwPass = inTitle && inH1 && (inDesc || inIntro) && density <= 3.5;

    criteria.push(
      makeSeoItem({
        key: "keyword_optimization",
        label: "Keyword placement",
        passed: kwPass,
        bucket: "other",
        lostScore: 5,
        msgPass: `Target keyword "${focusKeyword}" placed well (density ${density.toFixed(1)}%)`,
        msgFail:
          density > 3.5
            ? `Keyword density too high (${density.toFixed(1)}% — risk of stuffing)`
            : `Target keyword "${focusKeyword}" missing in key placements (Title: ${inTitle}, H1: ${inH1}, Intro: ${inIntro})`,
        hint: "Include your target keyword naturally in Title, H1, Meta Description, and the opening paragraph.",
      })
    );
  }

  // 23. page_image (Alt text)
  const missingAltImages = signals.images.filter(
    (img) => !img.hasAltAttr || img.alt === ""
  );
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
      msgFail: `${missingAltImages.length} image(s) missing alt text`,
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

  // 24. image_technical (dimensions / modern format)
  const imagesWithoutDims = signals.images.filter(
    (img) => !img.width || !img.height
  );
  criteria.push(
    makeSeoItem({
      key: "image_technical",
      label: "Image dimensions & CLS",
      passed: signals.images.length === 0 || imagesWithoutDims.length === 0,
      bucket: "other",
      lostScore: 3,
      msgPass: "Images specify width and height attributes",
      msgFail: `${imagesWithoutDims.length} image(s) missing explicit width/height attributes`,
      hint: "Set width/height attributes and serve compressed WebP/AVIF images to prevent layout shift (CLS).",
    })
  );

  // 25. page_link_status (broken links)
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

  // 26. page_internal_link
  const internalLinks = signals.links.filter((l) => l.isInternal);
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

  // 27. page_external_link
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
      hint: "Keep outbound links focused and authoritative (< 100 links per page).",
    })
  );

  // 28. page_link_descriptive_text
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

  // 29. page_link_links_crawlable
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

  // 30. page_schema (Shared SEO & GEO)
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
        ? { dataType: "array", tagType: "schema", value: signals.jsonLdNodes }
        : null,
    })
  );

  // 31. breadcrumb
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
    })
  );

  // 32. site_name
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
    })
  );

  // 33. org_schema (Shared SEO & GEO)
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
    })
  );

  // 34. missing_blog_article (Domain/Site signal)
  criteria.push(
    makeSeoItem({
      key: "missing_blog_article",
      label: "Blog presence on domain",
      passed: !isLiveUrl || signals.hasBlogLink || signals.pathname.includes("/blog"),
      bucket: "other",
      lostScore: 3,
      msgPass: "Blog navigation or article paths detected",
      msgFail: "No blog links detected in site navigation",
      hint: "Link your blog section in header/footer navigation to improve discoverability.",
    })
  );

  // 35. non_standard_policy_pages
  criteria.push(
    makeSeoItem({
      key: "non_standard_policy_pages",
      label: "Standard policy pages",
      passed: !isLiveUrl || (signals.hasPrivacyPolicy && signals.hasTermsPolicy),
      bucket: "other",
      lostScore: 2,
      msgPass: "Privacy and Terms policy links detected",
      msgFail: "Non-standard policy pages (missing Privacy or Terms link in nav/footer)",
      hint: "Ensure Privacy Policy and Terms of Service pages are linked in your site footer.",
    })
  );

  // 36. core_web_vitals (Optional PSI)
  if (cwvResult) {
    const cwvPass = cwvResult.performanceScore >= 80;
    criteria.push(
      makeSeoItem({
        key: "core_web_vitals",
        label: "Core Web Vitals (Mobile)",
        passed: cwvPass,
        bucket: "other",
        lostScore: 5,
        msgPass: `Mobile Performance score ${cwvResult.performanceScore}/100`,
        msgFail: `Low Mobile Performance score (${cwvResult.performanceScore}/100)`,
        hint: "Optimize LCP (<= 2.5s), CLS (<= 0.1), and TBT (<= 200ms) for better Core Web Vitals.",
      })
    );
  }

  const totalLost = criteria.reduce((sum, item) => sum + (item.lostScore || 0), 0);
  const score = Math.max(0, Math.min(100, 100 - totalLost));
  const rank = score >= 90 ? "good" : score >= 50 ? "need_improve" : "bad";

  return {
    score,
    rank,
    checklist: {
      common: criteria.filter((c) => !c.passed && c.bucket === "common"),
      other: criteria.filter((c) => !c.passed && c.bucket === "other"),
      good: criteria.filter((c) => c.passed),
    },
    criteriaList: criteria,
    cwv: cwvResult,
  };
};

