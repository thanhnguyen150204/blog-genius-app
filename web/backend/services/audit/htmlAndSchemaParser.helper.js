import * as cheerio from "cheerio";

const BLOCKED_STATUS_CODES = new Set([401, 403, 429]);

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const normalizeInputUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  let trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
};

/**
 * Authenticates against a store's /password form using a merchant-supplied storefront password
 * and returns a Cookie header string when accepted.
 */
export const authenticateStorefrontPassword = async (origin, password, { timeoutMs = 10000 } = {}) => {
  if (!origin || !password) return "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const body = new URLSearchParams({
      form_type: "storefront_password",
      utf8: "✓",
      password: String(password),
    });
    const response = await fetch(`${origin.replace(/\/$/, "")}/password`, {
      method: "POST",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent":
          "Mozilla/5.0 (compatible; BlogGeniusAuditBot/1.0; +https://blog-genius.local)",
      },
      body: body.toString(),
    });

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
  } finally {
    clearTimeout(timer);
  }
};

export const fetchUrlWithRedirects = async (
  rawUrl,
  { maxHops = 5, timeoutMs = 10000, cookieHeader = "" } = {}
) => {
  const startUrl = normalizeInputUrl(rawUrl);
  if (!startUrl) {
    throw new Error("Invalid URL format. Please provide a valid http(s) URL.");
  }

  let currentUrl = startUrl;
  const redirectChain = [];
  const visited = new Set([currentUrl]);

  for (let hop = 0; hop <= maxHops; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      const headers = {
        "User-Agent":
          "Mozilla/5.0 (compatible; BlogGeniusAuditBot/1.0; +https://blog-genius.local)",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      };
      if (cookieHeader) {
        headers.Cookie = cookieHeader;
      }
      response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers,
      });
    } finally {
      clearTimeout(timer);
    }

    const status = response.status;
    const location = response.headers.get("location");

    if (status >= 300 && status < 400 && location) {
      const nextUrl = new URL(location, currentUrl).toString();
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

    const html = await response.text();
    const lowerHtml = html.slice(0, 4000).toLowerCase();
    const isPasswordPage =
      currentUrl.includes("/password") ||
      lowerHtml.includes('id="login_form"') ||
      lowerHtml.includes("storefront-password") ||
      lowerHtml.includes("enter store using password");
    const isCaptchaChallenge =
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

/**
 * Compiles ScratchBuilder postData + blocks into full HTML + JSON-LD for draft audits.
 */
export const compileDraftToHtml = ({
  postData = {},
  blocks = [],
  shopDomain = "",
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

  const faqItems = [];
  const bodyChunks = [];

  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    switch (b.type) {
      case "heading": {
        const lvl = /^h[1-6]$/i.test(b.level) ? b.level.toLowerCase() : "h2";
        bodyChunks.push(`<${lvl}>${escapeHtml(b.text || "")}</${lvl}>`);
        break;
      }
      case "paragraph":
        bodyChunks.push(`<p>${b.html || b.text || ""}</p>`);
        break;
      case "quote":
        bodyChunks.push(
          `<blockquote><p>${escapeHtml(b.text || "")}</p>${
            b.author ? `<cite>${escapeHtml(b.author)}</cite>` : ""
          }</blockquote>`
        );
        break;
      case "table": {
        const headers = Array.isArray(b.headers) ? b.headers : [];
        const rows = Array.isArray(b.rows) ? b.rows : [];
        const thead = headers.length
          ? `<thead><tr>${headers
              .map((h) => `<th>${escapeHtml(h)}</th>`)
              .join("")}</tr></thead>`
          : "";
        const tbody = rows.length
          ? `<tbody>${rows
              .map(
                (r) =>
                  `<tr>${(Array.isArray(r) ? r : [])
                    .map((c) => `<td>${escapeHtml(c)}</td>`)
                    .join("")}</tr>`
              )
              .join("")}</tbody>`
          : "";
        bodyChunks.push(`<table>${thead}${tbody}</table>`);
        break;
      }
      case "list": {
        const tag = b.style === "numbered" ? "ol" : "ul";
        const items = Array.isArray(b.items) ? b.items : [];
        bodyChunks.push(
          `<${tag}>${items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}</${tag}>`
        );
        break;
      }
      case "image":
        if (b.url || b.src) {
          const widthAttr = b.width ? ` width="${escapeHtml(String(b.width))}"` : "";
          const heightAttr = b.height ? ` height="${escapeHtml(String(b.height))}"` : "";
          bodyChunks.push(
            `<img src="${escapeHtml(b.url || b.src)}" alt="${escapeHtml(
              b.alt || ""
            )}"${widthAttr}${heightAttr} />`
          );
        }
        break;
      case "image-text":
        if (b.imageUrl) {
          bodyChunks.push(
            `<img src="${escapeHtml(b.imageUrl)}" alt="${escapeHtml(
              b.imageAlt || ""
            )}" />`
          );
        }
        if (b.title) bodyChunks.push(`<h3>${escapeHtml(b.title)}</h3>`);
        if (b.text) bodyChunks.push(`<p>${escapeHtml(b.text)}</p>`);
        break;
      case "image-gallery":
        for (const img of b.images || []) {
          if (img?.url) {
            bodyChunks.push(
              `<img src="${escapeHtml(img.url)}" alt="${escapeHtml(
                img.alt || ""
              )}" />`
            );
          }
        }
        break;
      case "answer-block":
        bodyChunks.push(
          `<div class="tp-answer-block geo-answer-block"><p><strong>Summary:</strong> ${escapeHtml(
            b.text || ""
          )}</p></div>`
        );
        break;
      case "faq":
        if (b.question && b.answer) {
          faqItems.push({ question: b.question, answer: b.answer });
          bodyChunks.push(
            `<div class="faq-item"><h3>${escapeHtml(
              b.question
            )}</h3><p>${escapeHtml(b.answer)}</p></div>`
          );
        }
        break;
      case "faq-accordion":
        for (const item of b.items || []) {
          if (item?.question && item?.answer) {
            faqItems.push({ question: item.question, answer: item.answer });
            bodyChunks.push(
              `<div class="faq-item"><h3>${escapeHtml(
                item.question
              )}</h3><p>${escapeHtml(item.answer)}</p></div>`
            );
          }
        }
        break;
      case "button":
        if (b.url) {
          const relAttr = b.nofollow ? ' rel="nofollow"' : "";
          bodyChunks.push(
            `<a href="${escapeHtml(b.url)}"${relAttr}>${escapeHtml(
              b.text || b.buttonLabel || "Learn more"
            )}</a>`
          );
        }
        break;
      case "callout":
        bodyChunks.push(
          `<div class="callout-box"><strong>${escapeHtml(
            b.title || ""
          )}</strong><p>${escapeHtml(b.text || "")}</p></div>`
        );
        break;
      case "custom-html":
        if (b.html || b.code) bodyChunks.push(b.html || b.code);
        break;
      default:
        if (b.text) bodyChunks.push(`<p>${escapeHtml(b.text)}</p>`);
        break;
    }
  }

  if (postData.featuredImage) {
    bodyChunks.unshift(
      `<img src="${escapeHtml(postData.featuredImage)}" alt="${escapeHtml(
        postData.imageAlt || ""
      )}" />`
    );
  }

  for (const link of postData.internalLinks || []) {
    if (typeof link === "string" && link.trim()) {
      bodyChunks.push(
        `<a href="${escapeHtml(link)}">${escapeHtml(link)}</a>`
      );
    } else if (link?.url) {
      bodyChunks.push(
        `<a href="${escapeHtml(link.url)}">${escapeHtml(
          link.title || link.anchor || link.url
        )}</a>`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: articleTitle,
    description: metaDesc,
    datePublished: postData.createdAt || nowIso,
    dateModified: postData.updatedAt || nowIso,
    author: {
      "@type": "Person",
      name:
        postData.author && postData.author !== "Default (Store Default)"
          ? postData.author
          : cleanHost,
    },
    publisher: {
      "@type": "Organization",
      name: cleanHost,
      url: `https://${cleanHost}`,
    },
  };

  const scripts = [
    `<script type="application/ld+json">${JSON.stringify(
      articleJsonLd
    )}</script>`,
  ];

  if (postData.enableBreadcrumbSchema) {
    scripts.push(
      `<script type="application/ld+json">${JSON.stringify({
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
      })}</script>`
    );
  }

  if (postData.enableSiteNameSchema) {
    scripts.push(
      `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: cleanHost.replace(/\.myshopify\.com$/i, ""),
        url: `https://${cleanHost}`,
      })}</script>`
    );
  }

  if (postData.enableOrgSchema) {
    const customSameAs = Array.isArray(postData.sameAs) && postData.sameAs.length > 0
      ? postData.sameAs
      : [`https://${cleanHost}`];
    scripts.push(
      `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: cleanHost.replace(/\.myshopify\.com$/i, ""),
        url: `https://${cleanHost}`,
        sameAs: customSameAs,
      })}</script>`
    );
  }

  if (faqItems.length > 0 || postData.hasFaqSchema) {
    const faqJsonLd = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqItems.map((it) => ({
        "@type": "Question",
        name: it.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: it.answer,
        },
      })),
    };
    scripts.push(
      `<script type="application/ld+json">${JSON.stringify(faqJsonLd)}</script>`
    );
  }

  const rawBodyHtml =
    bodyChunks.length > 0
      ? bodyChunks.join("\n")
      : postData.bodyHtml || postData.content || "";
  const cleanBodyHtml = rawBodyHtml
    .replace(/<!--\s*bloggenius-schema-start\s*-->[\s\S]*?<!--\s*bloggenius-schema-end\s*-->/gi, "")
    .trim();
  const schemaBlock = `<!-- bloggenius-schema-start -->\n${scripts.join("\n")}\n<!-- bloggenius-schema-end -->`;
  const articleBodyWithSchemas = `${cleanBodyHtml}\n${schemaBlock}`.trim();
  const bodyHtml = cleanBodyHtml;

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
    handle
      ? `<link rel="canonical" href="${escapeHtml(syntheticUrl)}" />`
      : ""
  }
  ${
    postData.featuredImage || postData.enableOgTags
      ? `<meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(metaDesc)}" />
  <meta property="og:image" content="${escapeHtml(postData.featuredImage || `https://${cleanHost}/cdn/shop/files/default-og.png`)}" />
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
        postData.author && postData.author !== "Default (Store Default)"
          ? `<div class="author" rel="author">${escapeHtml(postData.author)}</div>`
          : ""
      }
      ${
        postData.hasAnswerBlock && !bodyHtml.includes("tp-answer-block")
          ? `<div class="tp-answer-block"><p><strong>Summary:</strong> Direct summary answer block.</p></div>`
          : ""
      }
      ${bodyHtml}
    </article>
  </main>
</body>
</html>`;

  return { html, syntheticUrl, articleBodyWithSchemas };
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

  const mainText = contentContainer.text().replace(/\s+/g, " ").trim();
  const wordCount = mainText ? mainText.split(/\s+/).filter(Boolean).length : 0;

  // Headings
  const h1List = $("h1")
    .map((_, el) => $(el).text().replace(/\s+/g, " ").trim())
    .get();

  const headingElements = $("h1, h2, h3, h4, h5, h6").get();
  const headings = [];
  let prevLevel = 0;
  for (const el of headingElements) {
    const tagName = (el.tagName || "").toUpperCase();
    const level = parseInt(tagName.slice(1), 10);
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const isSequence = prevLevel === 0 || level <= prevLevel + 1;
    headings.push({ tagName, level, text, isSequence });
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
        /^(how|what|why|when|where|which|who|can|should|is|are|do|does|cách|tại sao|khi nào|làm sao|bao nhiêu)\b/i.test(
          txt
        ) ||
        /\blà gì\b/i.test(txt)
    );

  // Images
  const images = [];
  $("img").each((_, el) => {
    const src = ($(el).attr("src") || $(el).attr("data-src") || "").trim();
    if (!src || src.startsWith("data:image/gif;base64")) return;
    const alt = $(el).attr("alt");
    const width = $(el).attr("width") || "";
    const height = $(el).attr("height") || "";
    images.push({
      src,
      alt: alt === undefined ? null : alt.trim(),
      hasAltAttr: alt !== undefined,
      width,
      height,
    });
  });

  // Links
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
    if (!isAnchorOnly && !isNonHttpScheme) {
      try {
        const u = new URL(rawHref, finalUrl);
        if (["http:", "https:"].includes(u.protocol)) {
          resolvedUrl = u.toString();
          isInternal = u.hostname.toLowerCase() === host;
        }
      } catch {
        // ignore malformed href
      }
    }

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
    });
  });

  // JSON-LD Structured Data
  const jsonLdNodes = [];
  const jsonLdErrors = [];
  $('script[type="application/ld+json" i]').each((_, el) => {
    const raw = $(el).html();
    if (!raw || !raw.trim()) return;
    try {
      const parsed = JSON.parse(raw);
      jsonLdNodes.push(...flattenJsonLdNodes(parsed));
    } catch (err) {
      jsonLdErrors.push(err.message);
    }
  });

  const articleNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).some((t) =>
      ["article", "blogposting", "newsarticle", "techarticle"].includes(t)
    )
  );
  const productNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).includes("product")
  );
  const faqNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).includes("faqpage")
  );
  const breadcrumbNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).includes("breadcrumblist")
  );
  const websiteNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).includes("website")
  );
  const orgNode = jsonLdNodes.find((n) =>
    getNodeTypes(n).some((t) => ["organization", "localbusiness"].includes(t))
  );

  // Summary block heuristic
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

  // GEO Content Types (tables, lists)
  const hasStructuredTable =
    contentContainer.find("table").filter((_, t) => $(t).find("tr").length >= 2)
      .length > 0;
  const hasStructuredList =
    contentContainer.find("ul li, ol li").length >= 2;

  // Fact & Citation density
  const numericFacts =
    mainText.match(/\b\d+(?:\.\d+)?%|\b20[12]\d\b|\$\d+|\d+\s?(?:kg|km|ms|hours|days|minutes)\b/gi) ||
    [];
  const articleOutboundCitations = contentContainer
    .find("a[href]")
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

  // Freshness extraction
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

  // Author & E-E-A-T
  const authorFromSchema = articleNode?.author
    ? Array.isArray(articleNode.author)
      ? articleNode.author[0]?.name || articleNode.author[0]
      : articleNode.author?.name || articleNode.author
    : null;
  const authorFromMeta = $('meta[name="author" i]').attr("content")?.trim() || null;
  const authorFromDom =
    $('a[rel="author" i], .author, [class*="author-name"]').first().text().trim() ||
    null;

  // Site-level navigation / policy signals
  const navAndFooterText = $("nav a, footer a")
    .map((_, el) => ($(el).attr("href") || "").toLowerCase() + " " + $(el).text().toLowerCase())
    .get();
  const hasBlogLink = navAndFooterText.some((s) => s.includes("/blogs") || s.includes("/blog"));
  const hasPrivacyPolicy = navAndFooterText.some((s) => s.includes("privacy"));
  const hasTermsPolicy = navAndFooterText.some(
    (s) => s.includes("terms") || s.includes("tos")
  );

  // Organization / Author sameAs
  const hasSameAs = Boolean(
    (Array.isArray(orgNode?.sameAs) && orgNode.sameAs.length > 0) ||
      (Array.isArray(articleNode?.publisher?.sameAs) &&
        articleNode.publisher.sameAs.length > 0) ||
      (Array.isArray(articleNode?.author?.sameAs) &&
        articleNode.author.sameAs.length > 0)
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
    productNode,
    faqNode,
    breadcrumbNode,
    websiteNode,
    orgNode,
    hasSummaryBlock: hasExplicitSummaryClass || hasSummaryHeading,
    hasStructuredTable,
    hasStructuredList,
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
