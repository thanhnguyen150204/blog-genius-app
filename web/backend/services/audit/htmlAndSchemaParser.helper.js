import { normalizeInputUrl } from "../../../shared/auditInput.js";
import { auditFetch, readAuditBody, scanTimeout } from "./auditFetch.js";
import * as cheerio from "cheerio";
import { buildFaqSchema } from "../../../shared/faq.js";
import { compileBlocksForStorefront } from "./storefrontHtmlCompiler.helper.js";

export { normalizeInputUrl };

const BLOCKED_STATUS_CODES = new Set([401, 403, 429]);

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const authenticateStorefrontPassword = async (origin, password, { timeoutMs = 10000, signal } = {}) => {
  if (!origin || !password) return "";
  try {
    const body = new URLSearchParams({
      form_type: "storefront_password",
      utf8: "✓",
      password: String(password),
    });
    const response = await auditFetch(`${origin.replace(/\/$/, "")}/password`, {
      method: "POST",
      redirect: "manual",
      signal: scanTimeout(signal, timeoutMs),
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent":
          "Mozilla/5.0 (compatible; BlogGeniusAuditBot/1.0; +https://blog-genius.local)",
      },
      body: body.toString(),
    });

    await response.body?.cancel();
    const getSetCookie =
      typeof response.headers?.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [];
    const fallbackCookie = response.headers?.get("set-cookie");
    const rawCookies =
      getSetCookie.length > 0
        ? getSetCookie
        : fallbackCookie
        ? [fallbackCookie]
        : [];

    const pairs = rawCookies
      .map((line) => String(line).split(";")[0].trim())
      .filter(Boolean);
    const location = response.headers?.get("location") || "";
    if (location.includes("/password") || pairs.length === 0) {
      return "";
    }
    return pairs.join("; ");
  } catch {
    return "";
  }
};

export const fetchUrlWithRedirects = async (
  rawUrl,
  { maxHops = 5, timeoutMs = 10000, cookieHeader = "", signal: parent } = {}
) => {
  const startUrl = normalizeInputUrl(rawUrl);
  if (!startUrl) {
    throw new Error("Invalid URL format. Please provide a valid http(s) URL.");
  }

  let currentUrl = startUrl;
  const redirectChain = [];
  const visited = new Set([currentUrl]);
  const signal = scanTimeout(parent, timeoutMs);

  for (let hop = 0; hop <= maxHops; hop++) {
    const headers = {
      "User-Agent": "BlogGeniusAuditBot/1.0",
      Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
    };
    if (cookieHeader && new URL(currentUrl).origin === new URL(startUrl).origin) {
      headers.Cookie = cookieHeader;
    }
    const response = await auditFetch(currentUrl, { redirect: "manual", signal, headers });
    const status = response.status;
    const location = response.headers.get("location");

    if (status >= 300 && status < 400 && location) {
      await response.body?.cancel();
      const nextUrl = normalizeInputUrl(new URL(location, currentUrl).href);
      if (!nextUrl) throw new Error("Invalid redirect");
      redirectChain.push({ from: currentUrl, to: nextUrl, status });
      if (visited.has(nextUrl)) {
        return {
          startUrl,
          finalUrl: nextUrl,
          httpStatus: status,
          redirectChain,
          redirectLoop: true,
          headers: {},
          html: "",
          isBlocked: false,
          blockReason: "Redirect loop detected",
        };
      }
      visited.add(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    const headersObj = {
      contentType: (response.headers.get("content-type") || "").toLowerCase(),
      xRobotsTag: (response.headers.get("x-robots-tag") || "").toLowerCase(),
      lastModified: response.headers.get("last-modified") || null,
    };

    const html = (await readAuditBody(response, 6 * 1024 * 1024)).toString("utf8");
    const lowerHtml = html.slice(0, 4000).toLowerCase();
    const isPasswordPage =
      new URL(currentUrl).pathname === "/password" ||
      lowerHtml.includes('id="login_form"') ||
      lowerHtml.includes("storefront-password") ||
      lowerHtml.includes("enter store using password");
    const isCaptchaChallenge =
      response.headers.get("cf-mitigated") === "challenge" ||
      /<title[^>]*>\s*(just a moment|verify you are human)\b/i.test(lowerHtml) ||
      (status === 200 && /<title[^>]*>\s*access denied\b/i.test(lowerHtml)) ||
      (BLOCKED_STATUS_CODES.has(status) || status === 503) &&
      (lowerHtml.includes("cf-browser-verification") ||
        lowerHtml.includes("just a moment") ||
        lowerHtml.includes("verify you are human") ||
        lowerHtml.includes("g-recaptcha") ||
        lowerHtml.includes("hcaptcha"));

    const isBlocked =
      BLOCKED_STATUS_CODES.has(status) || isPasswordPage || isCaptchaChallenge;

    return {
      startUrl,
      finalUrl: currentUrl,
      httpStatus: status,
      redirectChain,
      redirectLoop: false,
      headers: headersObj,
      html,
      isBlocked,
      blockReason: isPasswordPage
        ? "Storefront is password-protected"
        : isCaptchaChallenge
        ? "Blocked by anti-bot / CAPTCHA challenge"
        : BLOCKED_STATUS_CODES.has(status)
        ? `Access blocked with HTTP ${status}`
        : null,
    };
  }

  return {
    startUrl,
    finalUrl: currentUrl,
    httpStatus: 310,
    redirectChain,
    redirectLoop: true,
    headers: {},
    html: "",
    isBlocked: false,
    blockReason: `Exceeded maximum ${maxHops} redirects`,
  };
};

export const compileDraftToHtml = ({
  postData = {},
  blocks = [],
  shopDomain = "",
  authorProfile = null,
} = {}) => {
  const title = postData.seoTitle || postData.title || "";
  const articleTitle = postData.title || title;
  const metaDesc = postData.metaDescription || postData.excerpt || "";
  const handle = postData.handle || postData.slug || "";
  const blogCategory = (postData.blogCategory || "news")
    .toLowerCase()
    .replace(/\s+/g, "-");
  const cleanHost = shopDomain
    ? String(shopDomain)
        .replace(/^https?:\/\//i, "")
        .replace(/\/.*$/, "")
        .trim()
    : "example.myshopify.com";
  const syntheticUrl =
    postData.liveUrl ||
    `https://${cleanHost}/blogs/${blogCategory}/${handle || "draft-post"}`;

  const compiledBlocks = Array.isArray(blocks) && blocks.length > 0
    ? compileBlocksForStorefront({
        postData,
        blocks,
        cleanHost,
        syntheticUrl,
      })
    : { compiledBodyHtml: "", faqItems: [], tocHeadings: [] };

  const faqItems = compiledBlocks.faqItems;
  const compiledFromBlocks = compiledBlocks.compiledBodyHtml;

  const nowIso = new Date().toISOString();
  const profileSource =
    authorProfile && typeof authorProfile === "object"
      ? authorProfile
      : postData.authorProfile && typeof postData.authorProfile === "object"
      ? postData.authorProfile
      : {};
  const rawAuthorName = String(
    profileSource.name || postData.author || ""
  ).trim();
  const hasRealAuthor = Boolean(
    rawAuthorName &&
      rawAuthorName !== "Default (Store Default)" &&
      !["admin", "administrator", "staff", "guest", "default", "store default", "editorial", "editorial team", "team", "author"].includes(
        rawAuthorName.toLowerCase()
      )
  );

  const rawProfileUrl = String(
    profileSource.profileUrl || profileSource.url || ""
  ).trim();
  const resolvedAuthorUrl = /^https?:\/\//i.test(rawProfileUrl)
    ? rawProfileUrl
    : rawProfileUrl.startsWith("/")
    ? `https://${cleanHost}${rawProfileUrl}`
    : "";
  const resolvedAuthorSameAs = Array.isArray(profileSource.sameAs)
    ? profileSource.sameAs
        .map((u) => String(u || "").trim())
        .filter((u) => /^https?:\/\//i.test(u))
    : [];
  const resolvedKnowsAbout = Array.isArray(profileSource.knowsAbout)
    ? profileSource.knowsAbout
        .map((t) => String(t || "").trim())
        .filter(Boolean)
    : [];

  const personAuthorNode = hasRealAuthor
    ? {
        "@type": "Person",
        name: rawAuthorName,
        ...(String(profileSource.jobTitle || "").trim()
          ? { jobTitle: String(profileSource.jobTitle).trim() }
          : {}),
        ...(resolvedAuthorUrl ? { url: resolvedAuthorUrl } : {}),
        ...(String(profileSource.avatarUrl || profileSource.image || "").trim() &&
        /^https?:\/\//i.test(
          String(profileSource.avatarUrl || profileSource.image).trim()
        )
          ? {
              image: String(
                profileSource.avatarUrl || profileSource.image
              ).trim(),
            }
          : {}),
        ...(String(
          profileSource.shortBio || profileSource.description || ""
        ).trim()
          ? {
              description: String(
                profileSource.shortBio || profileSource.description
              ).trim(),
            }
          : {}),
        ...(resolvedKnowsAbout.length > 0
          ? { knowsAbout: resolvedKnowsAbout }
          : {}),
        ...(String(profileSource.alumniOf || "").trim()
          ? {
              alumniOf: {
                "@type": "EducationalOrganization",
                name: String(profileSource.alumniOf).trim(),
              },
            }
          : {}),
        ...(resolvedAuthorSameAs.length > 0
          ? { sameAs: resolvedAuthorSameAs }
          : {}),
      }
    : null;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: articleTitle,
    description: metaDesc,
    datePublished: postData.createdAt || nowIso,
    dateModified: postData.updatedAt || postData.createdAt || nowIso,
    ...(personAuthorNode ? { author: personAuthorNode } : {}),
    publisher: {
      "@type": "Organization",
      name: cleanHost.replace(/\.myshopify\.com$/i, "") || cleanHost,
      url: `https://${cleanHost}`,
    },
  };

  const scripts = [];
  const wrapSchemaScript = (payload) =>
    `<script type="application/ld+json" author="blog-genus">\n${JSON.stringify(
      payload,
      null,
      2
    ).replace(/</g, "\\u003c")}\n</script>`;

  if (postData.enableArticleSchema !== false) {
    scripts.push(wrapSchemaScript(articleJsonLd));
  }

  if (postData.enableBreadcrumbSchema) {
    scripts.push(
      wrapSchemaScript({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `https://${cleanHost}` },
          {
            "@type": "ListItem",
            position: 2,
            name: postData.blogCategory || "Blog",
            item: `https://${cleanHost}/blogs/${blogCategory}`,
          },
          { "@type": "ListItem", position: 3, name: articleTitle || "Article", item: syntheticUrl },
        ],
      })
    );
  }

  if (postData.enableSiteNameSchema) {
    scripts.push(
      wrapSchemaScript({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: cleanHost.replace(/\.myshopify\.com$/i, ""),
        url: `https://${cleanHost}`,
      })
    );
  }

  const shouldEmbedOrg =
    postData.embedOrgSchema === false
      ? false
      : Boolean(postData.enableOrgSchema || postData.embedOrgSchema);
  if (shouldEmbedOrg) {
    const customSameAs = Array.isArray(postData.sameAs)
      ? postData.sameAs.map((s) => String(s || "").trim()).filter(Boolean)
      : [];
    scripts.push(
      wrapSchemaScript({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: cleanHost.replace(/\.myshopify\.com$/i, ""),
        url: `https://${cleanHost}`,
        ...(customSameAs.length > 0 ? { sameAs: customSameAs } : {}),
      })
    );
  }

  const faqSchema = buildFaqSchema(faqItems);
  if (faqSchema) scripts.push(wrapSchemaScript(faqSchema));

  const rawBodyHtml =
    Array.isArray(blocks) && blocks.length > 0
      ? compiledFromBlocks
      : postData.bodyHtml || postData.content || "";
  const cleanBodyHtml = rawBodyHtml
    .replace(/<!--\s*bloggenius-schema-start\s*-->[\s\S]*?<!--\s*bloggenius-schema-end\s*-->/gi, "")
    .trim();
  const schemaBlock = scripts.length
    ? `<!-- bloggenius-schema-start -->\n${scripts.join("\n")}\n<!-- bloggenius-schema-end -->`
    : "";
  const articleBodyWithSchemas = schemaBlock
    ? `${cleanBodyHtml}\n${schemaBlock}`.trim()
    : cleanBodyHtml;
  const featuredImageAuditHtml =
    postData.featuredImage &&
    !cleanBodyHtml.includes(String(postData.featuredImage))
      ? `<img data-draft-cover src="${escapeHtml(postData.featuredImage)}" alt="${escapeHtml(
          postData.imageAlt || ""
        )}" />`
      : "";
  const bodyHtml = [featuredImageAuditHtml, cleanBodyHtml]
    .filter(Boolean)
    .join("\n");

  const html = `<!doctype html>
<html lang="${escapeHtml(postData.language || "en")}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${title ? `<title>${escapeHtml(title)}</title>` : ""}
  ${
    metaDesc
      ? `<meta name="description" content="${escapeHtml(metaDesc)}" />`
      : ""
  }
  ${
    hasRealAuthor
      ? `<meta name="author" content="${escapeHtml(rawAuthorName)}" />`
      : ""
  }
  ${
    handle
      ? `<link rel="canonical" href="${escapeHtml(syntheticUrl)}" />`
      : ""
  }
  ${
    postData.featuredImage || postData.enableOgTags
      ? `<meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(metaDesc)}" />
  ${postData.featuredImage ? `<meta property="og:image" content="${escapeHtml(postData.featuredImage)}" />` : ""}
  <meta property="og:url" content="${escapeHtml(syntheticUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />`
      : ""
  }
  ${scripts.join("\n  ")}
</head>
<body>
  <main>
    <article>
      ${
        hasRealAuthor
          ? resolvedAuthorUrl
            ? `<a class="author" rel="author" href="${escapeHtml(resolvedAuthorUrl)}">${escapeHtml(rawAuthorName)}</a>`
            : `<div class="author" rel="author">${escapeHtml(rawAuthorName)}</div>`
          : ""
      }
      ${articleTitle && !/<h1\b/i.test(cleanBodyHtml) ? `<h1>${escapeHtml(articleTitle)}</h1>` : ""}
      ${bodyHtml}
    </article>
  </main>
</body>
</html>`;

  return { html, syntheticUrl, articleBodyWithSchemas, schemaBlock, hasFaqSchema: Boolean(faqSchema) };
};

const flattenJsonLdNodes = (parsed) => {
  const nodes = [];
  const visit = (item) => {
    if (!item || typeof item !== "object") return;
    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }
    if (Array.isArray(item["@graph"])) {
      item["@graph"].forEach(visit);
    }
    if (item["@type"]) {
      nodes.push(item);
    }
  };
  visit(parsed);
  return nodes;
};

const getNodeTypes = (node) => {
  const raw = node?.["@type"];
  if (!raw) return [];
  return (Array.isArray(raw) ? raw : [raw]).map((t) => String(t).toLowerCase());
};

// Work on the original DOM so the audit can still inspect all theme headings.
function findContentHeadings($, headings, pageTitle) {
  if (!headings.length) return new Set();
  const main = 'main, [role="main"]';
  const article = 'article, [role="article"], [itemprop~="articleBody" i]';
  const excluded = new Set($([
    "nav", "aside", "footer", "dialog", "template", "noscript", "[hidden]", "[inert]",
    '[aria-hidden="true"]', '[aria-modal="true"]', '[role="navigation"]', '[role="banner"]',
    '[role="contentinfo"]', '[role="complementary"]', '[role="dialog"]', '[role="menu"]',
    '[role="search"]', '[role="alertdialog"]',
  ].join(",")).get());
  const widget = /(?:^|[\s_-])(?:drawer|modal|popup|newsletter|sidebar|breadcrumb[s]?|localization|cookie-banner|site-header|site-footer|related-(?:posts|articles|products)|product-recommendations|share-buttons|comments)(?:[\s_-]|$)/i;
  // Document order guarantees that a wrapper is checked before its descendants.
  $("body *").each((_, node) => {
    const { id = "", class: className = "", style = "" } = node.attribs;
    if (excluded.has(node.parent) ||
        (!/^h[1-6]$/.test(node.tagName) && widget.test(`${node.tagName} ${id} ${className}`)) ||
        /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(style)) {
      excluded.add(node);
    }
  });

  const visible = headings.filter((el) => !excluded.has(el));
  if (!visible.length) return new Set();
  const ancestors = new Set();
  for (const el of visible) {
    for (let node = el.parent; node?.tagName && !ancestors.has(node); node = node.parent) {
      ancestors.add(node);
    }
  }
  const prose = new Map();
  // Give paragraphs more weight than lists of links, irrespective of wrapper names.
  $("p, blockquote, pre, td, li").each((_, el) => {
    if (excluded.has(el) || $(el).find("p, blockquote, pre, td, li").length) return;
    const text = $(el).text().trim();
    const length = text.length - $(el).find("a").text().trim().length;
    if (length <= 0) return;
    const weight = Math.min(length, 500);
    for (let parent = el.parent; parent?.tagName; parent = parent.parent) {
      prose.set(parent, (prose.get(parent) || 0) + weight);
    }
  });

  const contains = (parent, el) => parent === el || $.contains(parent, el);
  const weight = (el) => prose.get(el) || 0;
  const strongest = (nodes) => nodes.reduce((best, el) =>
    !best || weight(el) > weight(best) ? el : best, null);
  const candidates = (selector) => $(selector).get().filter((node) => ancestors.has(node));
  const landmark = strongest(candidates(main));
  const scope = landmark || $("body")[0];
  const articles = candidates(article).filter((node) => contains(scope, node));
  const primary = strongest(articles);
  let root = scope;
  if (primary && (weight(primary) > weight(scope) / 2 ||
      (!weight(scope) && articles.length === 1))) {
    root = primary;
  } else if (!landmark && weight(scope)) {
    // Classless pages: follow the dominant prose branch, keeping sibling sections together.
    for (let node = scope; node;) {
      node = $(node).children().get().find((child) => weight(child) >= weight(scope) * 0.7);
      if (ancestors.has(node)) root = node;
    }
  }

  const content = new Set(visible.filter((el) => {
    if (!contains(root, el)) return false;
    const header = $(el).closest("header");
    return !header.length || header.closest(article).length > 0 || header.closest(main).length > 0;
  }));
  // Many themes put the post title in a sibling header above the rich text.
  if (content.size && ![...content].some((el) => el.tagName === "h1")) {
    const title = pageTitle.toLowerCase();
    const preceding = visible.slice(0, visible.findIndex((el) => content.has(el)));
    const h1 = preceding.reverse().find((el) => {
      if (el.tagName !== "h1") return false;
      const text = $(el).text().trim().toLowerCase();
      return (contains(scope, el) && (landmark || !$(el).closest("header").length)) ||
        (text && title.startsWith(text));
    });
    if (h1) content.add(h1);
  }
  return content;
}

export const extractPageSignals = (html, { finalUrl, headers = {} } = {}) => {
  const $ = cheerio.load(html || "");
  const parsedUrl = new URL(finalUrl);
  const origin = parsedUrl.origin;
  const host = parsedUrl.hostname.toLowerCase();

  // Meta & Head
  const titles = $("head title")
    .map((_, el) => $(el).text().trim())
    .get();
  const descriptions = $('meta[name="description" i]')
    .map((_, el) => ($(el).attr("content") || "").trim())
    .get();
  const canonicals = $('link[rel="canonical" i]')
    .map((_, el) => ($(el).attr("href") || "").trim())
    .get();
  const viewports = $('meta[name="viewport" i]')
    .map((_, el) => ($(el).attr("content") || "").trim())
    .get();
  const metaRobots = $('meta[name="robots" i], meta[name="googlebot" i]')
    .map((_, el) => ($(el).attr("content") || "").trim().toLowerCase())
    .get();
  const hreflangs = $('link[rel="alternate" i][hreflang]')
    .map((_, el) => ({
      hreflang: ($(el).attr("hreflang") || "").trim(),
      href: ($(el).attr("href") || "").trim(),
    }))
    .get();

  const ogTags = [];
  $('meta[property^="og:" i], meta[name^="twitter:" i]').each((_, el) => {
    const property = $(el).attr("property");
    const name = $(el).attr("name");
    const content = ($(el).attr("content") || "").trim();
    if (content) {
      ogTags.push({ ...(property ? { property } : { name }), content });
    }
  });

  const faviconTag = $(
    'link[rel="icon" i], link[rel="shortcut icon" i], link[rel="apple-touch-icon" i]'
  )
    .first()
    .attr("href");
  let faviconHref = null;
  if (faviconTag) {
    try {
      faviconHref = new URL(faviconTag, origin).toString();
    } catch {
      faviconHref = null;
    }
  }

  // Mixed content check on HTTPS pages
  const mixedContentAssets = [];
  if (parsedUrl.protocol === "https:") {
    $("img[src], script[src], link[href]").each((_, el) => {
      const ref = $(el).attr("src") || $(el).attr("href") || "";
      if (/^http:\/\//i.test(ref.trim())) {
        mixedContentAssets.push(ref.trim());
      }
    });
  }

  // Content container selection (avoid counting nav/footer noise)
  const contentContainer = $("article").length
    ? $("article").first().clone()
    : $("main").length
    ? $("main").first().clone()
    : $("body").clone();
  contentContainer
    .find("script, style, noscript, nav, header, footer, aside")
    .remove();

  // Preserve word boundaries between adjacent block elements in minified HTML.
  contentContainer.find("br").replaceWith(" ");
  contentContainer.find("p, div, li, h1, h2, h3, h4, h5, h6, td, th, section").append(" ");
  const mainText = contentContainer.text().replace(/\s+/g, " ").trim();
  const wordCount = mainText ? mainText.split(/\s+/).filter(Boolean).length : 0;

  const h1List = $("h1")
    .map((_, el) => $(el).text().replace(/\s+/g, " ").trim())
    .get();

  const resolveParentSelector = (el) => {
    const ancestors = $(el).parents().get().slice(0, 4);
    for (const parent of ancestors) {
      const pTag = (parent.tagName || "").toLowerCase();
      if (!pTag || pTag === "body" || pTag === "html") break;
      const pId = ($(parent).attr("id") || "").trim();
      const pCls = ($(parent).attr("class") || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .join(".");
      if (pId) return `${pTag}#${pId}`;
      if (pCls) return `${pTag}.${pCls}`;
      if (pTag === "localization-form" || pTag === "header" || pTag === "footer" || pTag === "nav") {
        return pTag;
      }
    }
    return "";
  };

  const headingElements = $("h1, h2, h3, h4, h5, h6").get();
  const contentHeadings = findContentHeadings($, headingElements, titles[0] || "");
  const headings = [];
  let prevLevel = 0;
  let seenH1 = false;
  for (const el of headingElements) {
    const tagName = (el.tagName || "").toUpperCase();
    const level = parseInt(tagName.slice(1), 10);
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const className = ($(el).attr("class") || "").trim();
    const id = ($(el).attr("id") || "").trim();
    const parentSelector = resolveParentSelector(el);
    const location = contentHeadings.has(el) ? "article" : "theme";
    if (level === 1) seenH1 = true;
    const beforeH1 = !seenH1 && level > 1;
    const isSequence = prevLevel === 0 || level <= prevLevel + 1;
    headings.push({
      sourceIndex: headings.length,
      tagName,
      level,
      text,
      className,
      id,
      parentSelector,
      location,
      beforeH1,
      isSequence,
    });
    prevLevel = level;
  }

  // Question-driven headings inside main content
  const questionHeadings = contentContainer
    .find("h2, h3")
    .map((_, el) => $(el).text().replace(/\s+/g, " ").trim())
    .get()
    .filter(
      (txt) =>
        txt.includes("?") ||
        /^(how|what|why|when|where|which|who|can|should|is|are|do|does|cách|tại sao|vì sao|khi nào|làm sao|làm thế nào|như thế nào|bao nhiêu|có nên|nên chọn)\b/i.test(
          txt
        ) ||
        /\b(là gì|thế nào|ở đâu|bao lâu)\b/i.test(txt)
    );

  // Images
  const images = [];
  $("img").each((_, el) => {
    const src = ($(el).attr("src") || $(el).attr("data-src") || "").trim();
    if (!src || src.startsWith("data:image/gif;base64")) return;
    const alt = $(el).attr("alt");
    const hasAltAttr = alt !== undefined;
    const width = ($(el).attr("width") || "").trim();
    const height = ($(el).attr("height") || "").trim();
    const ariaHidden = ($(el).attr("aria-hidden") || "").trim().toLowerCase() === "true";
    const roleAttr = ($(el).attr("role") || "").trim().toLowerCase();
    const isTinyPixel =
      (width === "1" && height === "1") || /1x1|pixel/i.test(src);
    const isDecorative =
      ariaHidden || roleAttr === "presentation" || roleAttr === "none" || isTinyPixel;
    if (isTinyPixel) return;
    const className = ($(el).attr("class") || "").trim();
    const id = ($(el).attr("id") || "").trim();
    const loading = ($(el).attr("loading") || "").trim();
    const parentSelector = resolveParentSelector(el);
    const location =
      $(el).closest("article, .article-template__content, .rte, .spb-item").length > 0
        ? "article"
        : "theme";

    let resolvedSrc = src;
    try {
      resolvedSrc = new URL(src, finalUrl).toString();
    } catch {
      // keep raw src
    }

    const shortSrc = src.length > 90 ? `${src.slice(0, 87)}...` : src;
    const tagParts = ["<img"];
    if (id) tagParts.push(`id="${id}"`);
    if (className) tagParts.push(`class="${className}"`);
    tagParts.push(`src="${shortSrc}"`);
    if (hasAltAttr) tagParts.push(`alt="${alt.trim()}"`);
    if (width) tagParts.push(`width="${width}"`);
    if (height) tagParts.push(`height="${height}"`);
    if (loading) tagParts.push(`loading="${loading}"`);
    const rawTag = `${tagParts.join(" ")}>`;

    images.push({
      src,
      resolvedSrc,
      alt: alt === undefined ? null : alt.trim(),
      hasAltAttr,
      isDecorative,
      draftCover: $(el).is("[data-draft-cover]"),
      width,
      height,
      className,
      id,
      loading,
      parentSelector,
      location,
      rawTag,
    });
  });

  // Links
  const hasArticleRoot =
    $("article, .article-template__content, .rte, main").length > 0;
  const CHROME_OR_NON_ARTICLE_SELECTOR =
    "header, nav, footer, aside, .header, .site-header, .header-wrapper, .footer, .site-footer, .cart-drawer, .drawer, .announcement-bar, .tptb-social-share, .social-share, .article-template__back, .breadcrumb, .breadcrumbs";
  const UTILITY_PATH_RE =
    /^\/(?:customer_authentication|account|cart|checkout|password|search|cdn-cgi)(?:\/|$|\?)/i;

  const links = [];
  $("a").each((_, el) => {
    const rawHref = ($(el).attr("href") || "").trim();
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const ariaLabel = ($(el).attr("aria-label") || "").trim();
    const titleAttr = ($(el).attr("title") || "").trim();
    const imgAlt = ($(el).find("img").first().attr("alt") || "").trim();
    const rel = ($(el).attr("rel") || "").toLowerCase();

    const isAnchorOnly =
      !rawHref ||
      rawHref === "#" ||
      rawHref.toLowerCase().startsWith("javascript:");
    const isNonHttpScheme = /^(mailto:|tel:|sms:)/i.test(rawHref);

    let resolvedUrl = null;
    let isInternal = false;
    let isUtilityLink = false;
    if (!isAnchorOnly && !isNonHttpScheme) {
      try {
        const u = new URL(rawHref, finalUrl);
        if (["http:", "https:"].includes(u.protocol)) {
          resolvedUrl = u.toString();
          isInternal = u.hostname.toLowerCase() === host;
          if (isInternal && UTILITY_PATH_RE.test(u.pathname || "")) {
            isUtilityLink = true;
          }
        }
      } catch {
        // ignore malformed href
      }
    }

    const insideChrome = $(el).closest(CHROME_OR_NON_ARTICLE_SELECTOR).length > 0;
    const insideArticle = hasArticleRoot
      ? $(el).closest("article, .article-template__content, .rte, main").length > 0
      : true;
    const inArticleContent = insideArticle && !insideChrome;

    links.push({
      rawHref,
      resolvedUrl,
      text,
      effectiveLabel: text || ariaLabel || titleAttr || imgAlt,
      rel,
      isNofollow: /\bnofollow\b/.test(rel),
      isInternal,
      isExternal: Boolean(resolvedUrl && !isInternal),
      isCrawlable: !isAnchorOnly,
      isNonHttpScheme,
      inArticleContent,
      isUtilityLink,
    });
  });

  // JSON-LD Structured Data
  const jsonLdNodes = [];
  const jsonLdErrors = [];
  const jsonLdSourceMap = new WeakMap();
  $('script[type="application/ld+json" i]').each((_, el) => {
    const raw = $(el).html();
    if (!raw || !raw.trim()) return;
    const scriptAuthor = ($(el).attr("author") || "").trim().toLowerCase();
    const isBlogGenius =
      scriptAuthor === "blog-genus" || scriptAuthor === "blog-genius";
    try {
      const parsed = JSON.parse(raw);
      const flattened = flattenJsonLdNodes(parsed);
      for (const node of flattened) {
        if (node && typeof node === "object") {
          jsonLdSourceMap.set(node, isBlogGenius ? "blog-genius" : "theme");
        }
      }
      jsonLdNodes.push(...flattened);
    } catch (err) {
      jsonLdErrors.push(err.message);
    }
  });

  const articleNodes = jsonLdNodes.filter((n) =>
    getNodeTypes(n).some((t) =>
      ["article", "blogposting", "newsarticle", "techarticle"].includes(t)
    )
  );
  const articleSchemaSources = articleNodes.map((n) => ({
    type: Array.isArray(n["@type"]) ? n["@type"].join(", ") : n["@type"] || "Article",
    headline: n.headline || n.name || "",
    source: jsonLdSourceMap.get(n) || "theme",
  }));
  const articleNode =
    articleNodes.find(
      (n) =>
        (n.headline || n.name) &&
        (n.datePublished || n.dateModified) &&
        n.author
    ) ||
    articleNodes.find(
      (n) => (n.headline || n.name) && (n.datePublished || n.dateModified)
    ) ||
    articleNodes[0];

  const productNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).includes("product")
  );

  const faqNodes = jsonLdNodes.filter((n) =>
    getNodeTypes(n).includes("faqpage")
  );
  const faqNode =
    faqNodes.find(
      (n) =>
        Array.isArray(n.mainEntity) &&
        n.mainEntity.some(
          (q) => q?.name && (q?.acceptedAnswer?.text || q?.acceptedAnswer)
        )
    ) || faqNodes[0];

  const breadcrumbNodes = jsonLdNodes.filter((n) =>
    getNodeTypes(n).includes("breadcrumblist")
  );
  const breadcrumbNode =
    breadcrumbNodes.find(
      (n) => Array.isArray(n.itemListElement) && n.itemListElement.length > 0
    ) || breadcrumbNodes[0];

  const websiteNodes = jsonLdNodes.filter((n) =>
    getNodeTypes(n).includes("website")
  );
  const websiteNode = websiteNodes.find((n) => Boolean(n.name)) || websiteNodes[0];

  const orgNodes = jsonLdNodes.filter((n) =>
    getNodeTypes(n).some((t) => ["organization", "localbusiness"].includes(t))
  );
  const orgNode =
    orgNodes.find(
      (n) => n.name && Array.isArray(n.sameAs) && n.sameAs.length > 0
    ) ||
    orgNodes.find((n) => Boolean(n.name)) ||
    orgNodes[0];

  const hasExplicitSummaryClass =
    $(
      ".tp-answer-block, .tp-summary-block, .geo-answer-block, .answer-block, .key-takeaways, .tldr, [class*='summary-block'], [id*='tldr']"
    ).length > 0;
  const firstHeadingsText = contentContainer
    .find("h2, h3, strong, p")
    .slice(0, 6)
    .map((_, el) => $(el).text().trim().toLowerCase())
    .get();
  const hasSummaryHeading = firstHeadingsText.some((t) =>
    /^(summary|tl;dr|tldr|key takeaways|quick answer|direct answer|tóm tắt)\b/i.test(
      t
    )
  );

  const hasStructuredTable =
    contentContainer.find("table").filter((_, t) => $(t).find("tr").length >= 2)
      .length > 0;
  const hasStructuredList =
    contentContainer.find("ul li, ol li").length >= 2;

  const paragraphElements = contentContainer.find("p").get();
  let paragraphCount = 0;
  let longParagraphCount = 0;
  for (const pEl of paragraphElements) {
    const pWords = $(pEl).text().replace(/\s+/g, " ").trim().split(/\s+/).filter(Boolean).length;
    if (pWords >= 5) paragraphCount++;
    if (pWords > 180) longParagraphCount++;
  }
  const videoCount = contentContainer.find(
    'video, iframe[src*="youtube"], iframe[src*="youtu.be"], iframe[src*="vimeo"], .tp-video'
  ).length;

  const aiFillerMatches =
    mainText.match(
      /\b(in today's fast-paced|hyper-competitive digital|in conclusion|delve into|testament to|game-changer|unlock the power|without further ado|rapidly evolving landscape|navigating the complexities|trong thế giới hiện đại ngày nay|trong bối cảnh hiện nay|không thể phủ nhận rằng|đóng vai trò vô cùng quan trọng)\b/gi
    ) || [];

  const hasProductCta =
    contentContainer.find(
      '.product-card, .tptb-product-card, .tptb-product-card-container, .type_product_card, .collection-card, .type_collection_card, .product-grid, .type_product_grid, .tp-btn, .tpt-btn, .spb-button, .tptb-add-to-cart, a[href*="/products/"], a[href*="/collections/"]'
    ).length > 0;

  const numericFacts =
    mainText.match(
      /\b\d+(?:[.,]\d+)?%|\b20[12]\d\b|\$\d+|\d+(?:[.,]\d+)?\s?(?:₫|vnđ|vnd|triệu|nghìn|kg|g|mg|ml|l|cm|mm|km|ms|hours|days|minutes|giờ|ngày|phút|tuần|tháng|năm|°c|spf)\b/gi
    ) || [];
  // Sharing links navigate to social networks. They are not editorial sources.
  const articleOutboundCitations = contentContainer
    .find("a[href]")
    .not(".spb-social-btn, [data-share-platform], .type_social_share a")
    .get()
    .filter((el) => {
      try {
        const u = new URL($(el).attr("href"), finalUrl);
        return (
          ["http:", "https:"].includes(u.protocol) &&
          u.hostname.toLowerCase() !== host
        );
      } catch {
        return false;
      }
    }).length;

  const metaModified =
    $('meta[property="article:modified_time" i]').attr("content") ||
    $('meta[name="last-modified" i]').attr("content") ||
    $('meta[property="article:published_time" i]').attr("content") ||
    null;
  const timeElAttr = $("article time[datetime], main time[datetime]")
    .first()
    .attr("datetime");
  const candidateDates = [
    articleNode?.dateModified,
    articleNode?.datePublished,
    metaModified,
    timeElAttr,
    headers.lastModified,
  ].filter(Boolean);

  let freshnessTimestamp = null;
  for (const d of candidateDates) {
    const ms = new Date(d).getTime();
    if (!Number.isNaN(ms) && ms > 0) {
      freshnessTimestamp = ms;
      break;
    }
  }

  const authorFromSchema = articleNode?.author
    ? Array.isArray(articleNode.author)
      ? articleNode.author[0]?.name || articleNode.author[0]
      : articleNode.author?.name || articleNode.author
    : null;
  const authorFromMeta = $('meta[name="author" i]').attr("content")?.trim() || null;
  const authorFromDom =
    $('a[rel="author" i], .author, [class*="author-name"]').first().text().trim() ||
    null;

  const navAndFooterText = $("nav a, footer a")
    .map((_, el) => ($(el).attr("href") || "").toLowerCase() + " " + $(el).text().toLowerCase())
    .get();
  const hasBlogLink = navAndFooterText.some((s) => s.includes("/blogs") || s.includes("/blog"));
  const hasPrivacyPolicy = navAndFooterText.some(
    (s) => s.includes("privacy") || s.includes("bảo mật") || s.includes("riêng tư")
  );
  const hasTermsPolicy = navAndFooterText.some(
    (s) => s.includes("terms") || s.includes("tos") || s.includes("điều khoản")
  );

  const hasSameAs = Boolean(
    orgNodes.some((o) => Array.isArray(o?.sameAs) && o.sameAs.length > 0) ||
      articleNodes.some(
        (a) =>
          (Array.isArray(a?.publisher?.sameAs) &&
            a.publisher.sameAs.length > 0) ||
          (Array.isArray(a?.author?.sameAs) && a.author.sameAs.length > 0)
      )
  );

  return {
    finalUrl,
    origin,
    host,
    pathname: parsedUrl.pathname,
    search: parsedUrl.search,
    isHttps: parsedUrl.protocol === "https:",
    mixedContentAssets,
    titles,
    descriptions,
    canonicals,
    viewports,
    metaRobots,
    xRobotsTag: headers.xRobotsTag || "",
    hreflangs,
    ogTags,
    faviconHref,
    mainText,
    wordCount,
    h1List,
    headings,
    questionHeadings,
    images,
    links,
    jsonLdNodes,
    jsonLdErrors,
    articleNode,
    articleNodes,
    articleSchemaSources,
    productNode,
    faqNode,
    breadcrumbNode,
    websiteNode,
    orgNode,
    hasSummaryBlock: hasExplicitSummaryClass || hasSummaryHeading,
    hasStructuredTable,
    hasStructuredList,
    paragraphCount,
    longParagraphCount,
    videoCount,
    aiFillerHits: aiFillerMatches.length,
    hasProductCta,
    numericFactCount: numericFacts.length,
    articleOutboundCitations,
    freshnessTimestamp,
    authorName: authorFromSchema || authorFromMeta || authorFromDom || null,
    hasSameAs,
    hasBlogLink,
    hasPrivacyPolicy,
    hasTermsPolicy,
  };
};
