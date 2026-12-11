import Blog from "../model/blog.model.js";
import * as authorService from "./author.service.js";
import { compileDraftToHtml } from "./audit/htmlAndSchemaParser.helper.js";

const GITHUB_API_BASE = "https://api.github.com";

const escapeHtml = (str = "") =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const escapeXml = (str = "") =>
  escapeHtml(str).replace(/'/g, "&apos;");

export function toCleanPublicSlug(raw = "") {
  const cleaned = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return cleaned || `article-${Date.now().toString(36)}`;
}

export function resolvePublicBlogConfig() {
  const token = String(process.env.PUBLIC_BLOG_GITHUB_TOKEN || "").trim();
  const repo = String(process.env.PUBLIC_BLOG_GITHUB_REPO || "").trim();
  const branch = String(process.env.PUBLIC_BLOG_GITHUB_BRANCH || "main").trim();
  const storeUrl = String(process.env.PUBLIC_BLOG_STORE_URL || "")
    .trim()
    .replace(/\/+$/, "");

  if (!token || !repo || !repo.includes("/")) {
    return { configured: false, token, repo, branch, baseUrl: "", siteName: "Blog Genius", storeUrl };
  }

  const [owner, repoName] = repo.split("/").map((s) => s.trim());
  const defaultBaseUrl =
    repoName.toLowerCase() === `${owner.toLowerCase()}.github.io`
      ? `https://${owner}.github.io`
      : `https://${owner}.github.io/${repoName}`;

  const baseUrl = String(process.env.PUBLIC_BLOG_BASE_URL || defaultBaseUrl)
    .trim()
    .replace(/\/+$/, "");
  const siteName = String(process.env.PUBLIC_BLOG_SITE_NAME || "Blog Genius").trim();

  return { configured: true, token, owner, repoName, repo, branch, baseUrl, siteName, storeUrl };
}

function detectHtmlLang(article = {}) {
  const raw = String(article.language || "").toLowerCase();
  if (raw.startsWith("vi")) return "vi";
  if (raw.startsWith("en")) return "en";
  const sample = `${article.title || ""} ${article.metaDescription || ""}`;
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(sample)
    ? "vi"
    : "en";
}

function rewriteRelativeLinksForPublicSite(html = "", { baseUrl, storeUrl = "" } = {}) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  return String(html || "").replace(
    /href=(["'])(\/[^"']*)\1/gi,
    (match, quote, relPath) => {
      if (/^\/blogs\/([^/?#]+)/i.test(relPath)) {
        const parts = relPath.split("/").filter(Boolean);
        const slug = parts[parts.length - 1];
        return `href=${quote}${cleanBase}/blogs/${encodeURIComponent(slug)}/${quote}`;
      }
      if (/^\/(?:collections|products)\b/i.test(relPath)) {
        if (storeUrl) {
          return `href=${quote}${storeUrl}${relPath}${quote}`;
        }
        return `href=${quote}${cleanBase}/collections/all/${quote}`;
      }
      return `href=${quote}${cleanBase}${relPath}${quote}`;
    }
  );
}

export function buildPublicArticleHtml({
  article,
  authorProfile = null,
  baseUrl,
  siteName = "Blog Genius",
  storeUrl = "",
}) {
  const slug = toCleanPublicSlug(article.handle || article.slug || article.title);
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const articleUrl = `${cleanBase}/blogs/${slug}/`;
  const lang = detectHtmlLang(article);
  const pageTitle = String(article.metaTitle || article.title || "Blog Article").trim();
  const h1Title = String(article.title || pageTitle).trim();
  const metaDescription = String(article.metaDescription || article.excerpt || "").trim();
  const publishedIso = new Date(article.publishedAt || article.createdAt || Date.now()).toISOString();
  const modifiedIso = new Date(article.updatedAt || Date.now()).toISOString();
  const authorName = authorProfile?.name || article.author || siteName;
  const publicHost = cleanBase.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");

  const compiled = compileDraftToHtml({
    postData: {
      ...article,
      title: h1Title,
      seoTitle: pageTitle,
      metaDescription,
      handle: slug,
      liveUrl: articleUrl,
      enableArticleSchema: true,
      enableBreadcrumbSchema: true,
      enableSiteNameSchema: true,
      enableOrgSchema: true,
      enableOgTags: true,
    },
    blocks: Array.isArray(article.blocks) ? article.blocks : [],
    shopDomain: publicHost,
    authorProfile,
  });

  const rawBody =
    Array.isArray(article.blocks) && article.blocks.length > 0
      ? compiled.articleBodyWithSchemas
      : article.bodyHtml || article.content || "<p>No content available.</p>";

  const bodyHtml = rewriteRelativeLinksForPublicSite(rawBody, {
    baseUrl: cleanBase,
    storeUrl,
  });

  const heroHtml = article.featuredImage
    ? `<figure class="hero-media"><img src="${escapeHtml(article.featuredImage)}" alt="${escapeHtml(
        article.imageAlt || h1Title
      )}" width="1200" height="675" loading="eager" fetchpriority="high" decoding="async" /></figure>`
    : "";

  const displayDate = new Date(modifiedIso).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(pageTitle)}</title>
  ${metaDescription ? `<meta name="description" content="${escapeHtml(metaDescription)}" />` : ""}
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <link rel="canonical" href="${escapeHtml(articleUrl)}" />
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(cleanBase)}/favicon.svg" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="${escapeHtml(siteName)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  ${metaDescription ? `<meta property="og:description" content="${escapeHtml(metaDescription)}" />` : ""}
  <meta property="og:url" content="${escapeHtml(articleUrl)}" />
  ${article.featuredImage ? `<meta property="og:image" content="${escapeHtml(article.featuredImage)}" />` : ""}
  <meta property="article:published_time" content="${publishedIso}" />
  <meta property="article:modified_time" content="${modifiedIso}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  ${metaDescription ? `<meta name="twitter:description" content="${escapeHtml(metaDescription)}" />` : ""}
  ${article.featuredImage ? `<meta name="twitter:image" content="${escapeHtml(article.featuredImage)}" />` : ""}
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #0f172a; background: #ffffff; line-height: 1.7; font-size: 16px; }
    a { color: #0b57d0; text-underline-offset: 2px; }
    header.site-header { border-bottom: 1px solid #e2e8f0; background: #ffffff; }
    .header-inner, main.article-wrap, footer.site-footer { max-width: 820px; margin: 0 auto; padding-left: 20px; padding-right: 20px; }
    .header-inner { height: 56px; display: flex; align-items: center; justify-content: space-between; }
    .brand { font-weight: 700; font-size: 17px; color: #0f172a; text-decoration: none; }
    .nav-links { display: flex; gap: 16px; font-size: 14px; }
    .nav-links a { color: #334155; text-decoration: none; font-weight: 500; }
    .nav-links a:hover { color: #0b57d0; }
    main.article-wrap { padding-top: 28px; padding-bottom: 64px; }
    nav.breadcrumb { font-size: 13px; color: #475569; margin-bottom: 16px; }
    nav.breadcrumb a { color: #475569; text-decoration: none; }
    nav.breadcrumb a:hover { text-decoration: underline; }
    article h1 { font-size: clamp(26px, 4vw, 36px); line-height: 1.25; margin: 0 0 12px 0; color: #0f172a; }
    .byline { font-size: 14px; color: #475569; margin-bottom: 22px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .hero-media { margin: 0 0 28px 0; }
    .hero-media img { width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 10px; display: block; }
    article h2 { font-size: 24px; line-height: 1.35; margin: 32px 0 12px 0; color: #0f172a; }
    article h3 { font-size: 19px; line-height: 1.4; margin: 24px 0 10px 0; color: #1e293b; }
    article p { margin: 0 0 16px 0; }
    article ul, article ol { margin: 0 0 18px 0; padding-left: 22px; }
    article li { margin-bottom: 6px; }
    article table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 15px; display: block; overflow-x: auto; }
    article th, article td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
    article th { background: #f8fafc; font-weight: 600; color: #0f172a; }
    article blockquote { margin: 20px 0; padding: 12px 18px; border-left: 4px solid #0b57d0; background: #f8fafc; color: #1e293b; border-radius: 0 6px 6px 0; }
    article img { max-width: 100%; height: auto; border-radius: 8px; }
    footer.site-footer { border-top: 1px solid #e2e8f0; padding-top: 24px; padding-bottom: 36px; font-size: 14px; color: #475569; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="${escapeHtml(cleanBase)}/">${escapeHtml(siteName)}</a>
      <nav class="nav-links" aria-label="Primary">
        <a href="${escapeHtml(cleanBase)}/">${lang === "vi" ? "Bài viết" : "Articles"}</a>
        <a href="${escapeHtml(cleanBase)}/collections/all/">${lang === "vi" ? "Bộ sưu tập" : "Collection"}</a>
        <a href="${escapeHtml(cleanBase)}/sitemap.xml">Sitemap</a>
      </nav>
    </div>
  </header>
  <main class="article-wrap">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="${escapeHtml(cleanBase)}/">${lang === "vi" ? "Trang chủ" : "Home"}</a>
      <span aria-hidden="true"> / </span>
      <span>${escapeHtml(article.blogCategory || "Blog")}</span>
      <span aria-hidden="true"> / </span>
      <span aria-current="page">${escapeHtml(h1Title)}</span>
    </nav>
    <article>
      <h1>${escapeHtml(h1Title)}</h1>
      <div class="byline">
        <span>${lang === "vi" ? "Tác giả:" : "By"} <strong>${escapeHtml(authorName)}</strong></span>
        <span aria-hidden="true">&bull;</span>
        <time datetime="${modifiedIso}">${escapeHtml(displayDate)}</time>
      </div>
      ${heroHtml}
      ${bodyHtml}
    </article>
  </main>
  <footer class="site-footer">
    <span>&copy; ${new Date().getFullYear()} ${escapeHtml(siteName)}</span>
    <span><a href="${escapeHtml(cleanBase)}/">${lang === "vi" ? "Tất cả bài viết" : "All Articles"}</a> &bull; <a href="${escapeHtml(cleanBase)}/llms.txt">llms.txt</a></span>
  </footer>
</body>
</html>`;
}

function buildHomepageHtml(posts = [], { baseUrl, siteName }) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const itemsHtml = posts
    .map((p) => {
      const url = p.publicUrl || `${cleanBase}/blogs/${toCleanPublicSlug(p.handle || p.slug || p.title)}/`;
      const desc = p.metaDescription || p.excerpt || "";
      return `<li style="padding:18px 0;border-bottom:1px solid #e2e8f0;">
        <h2 style="margin:0 0 6px 0;font-size:20px;"><a href="${escapeHtml(url)}" style="color:#0b57d0;text-decoration:none;">${escapeHtml(p.title || "Untitled")}</a></h2>
        ${desc ? `<p style="margin:0;color:#475569;font-size:15px;">${escapeHtml(desc)}</p>` : ""}
      </li>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(siteName)} — SEO & GEO Blog</title>
  <meta name="description" content="Published SEO and GEO optimized articles from ${escapeHtml(siteName)}." />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(cleanBase)}/" />
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(cleanBase)}/favicon.svg" />
</head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;background:#fff;line-height:1.6;">
  <main style="max-width:820px;margin:0 auto;padding:40px 20px;">
    <h1 style="margin:0 0 8px 0;font-size:32px;">${escapeHtml(siteName)}</h1>
    <p style="margin:0 0 28px 0;color:#475569;">Public SEO &amp; GEO articles ready for Google Search, PageSpeed Insights, and Rich Results verification.</p>
    <ul style="list-style:none;padding:0;margin:0;">${itemsHtml}</ul>
  </main>
</body>
</html>`;
}

function buildCollectionsFallbackHtml({ baseUrl, siteName }) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Collections — ${escapeHtml(siteName)}</title>
  <meta name="description" content="Explore featured product collections and buying guides from ${escapeHtml(siteName)}." />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(cleanBase)}/collections/all/" />
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(cleanBase)}/favicon.svg" />
</head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;background:#fff;line-height:1.6;">
  <main style="max-width:760px;margin:0 auto;padding:48px 20px;">
    <h1>${escapeHtml(siteName)} Collection</h1>
    <p>Browse our latest buying guides and product reviews directly on our blog.</p>
    <p><a href="${escapeHtml(cleanBase)}/" style="color:#0b57d0;font-weight:600;">Back to all articles &rarr;</a></p>
  </main>
</body>
</html>`;
}

function buildRobotsTxt(baseUrl) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "",
    "User-agent: Googlebot",
    "Allow: /",
    "",
    "User-agent: GPTBot",
    "Allow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "User-agent: PerplexityBot",
    "Allow: /",
    "",
    "User-agent: ClaudeBot",
    "Allow: /",
    "",
    "User-agent: Google-Extended",
    "Allow: /",
    "",
    `Sitemap: ${cleanBase}/sitemap.xml`,
    "",
  ].join("\n");
}

function buildSitemapXml(posts = [], baseUrl) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const nowIso = new Date().toISOString().split("T")[0];
  const entries = [
    `  <url><loc>${escapeXml(`${cleanBase}/`)}</loc><lastmod>${nowIso}</lastmod></url>`,
    ...posts.map((p) => {
      const loc = p.publicUrl || `${cleanBase}/blogs/${toCleanPublicSlug(p.handle || p.slug || p.title)}/`;
      const lastmod = new Date(p.updatedAt || p.publicPublishedAt || Date.now())
        .toISOString()
        .split("T")[0];
      return `  <url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod></url>`;
    }),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}

function buildLlmsTxt(posts = [], { baseUrl, siteName }) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const lines = [
    `# ${siteName}`,
    "",
    `> Public SEO & GEO optimized blog articles published from ${siteName}.`,
    "",
    "## Published Articles",
    ...posts.map((p) => {
      const url = p.publicUrl || `${cleanBase}/blogs/${toCleanPublicSlug(p.handle || p.slug || p.title)}/`;
      const summary = String(p.metaDescription || p.excerpt || "").replace(/\s+/g, " ").trim();
      return `- [${p.title || "Article"}](${url})${summary ? `: ${summary}` : ""}`;
    }),
    "",
  ];
  return lines.join("\n");
}

const DEFAULT_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f172a"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="32" font-weight="700">B</text></svg>`;

async function upsertGithubFile({
  token,
  repo,
  branch,
  filePath,
  content,
  message,
  skipIfExists = false,
}) {
  const apiUrl = `${GITHUB_API_BASE}/repos/${repo}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
    "User-Agent": "BlogGenius-PublicDeploy",
  };

  let existingSha = null;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (getRes.ok) {
    if (skipIfExists) return { skipped: true };
    const existing = await getRes.json();
    existingSha = existing?.sha || null;
  } else if (getRes.status !== 404) {
    const errData = await getRes.json().catch(() => ({}));
    throw new Error(`GitHub lookup failed (${getRes.status}): ${errData.message || filePath}`);
  }

  const body = {
    message,
    content: Buffer.from(content, "utf8").toString("base64"),
    branch,
    ...(existingSha ? { sha: existingSha } : {}),
  };

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!putRes.ok) {
    const errData = await putRes.json().catch(() => ({}));
    throw new Error(`GitHub publish failed (${putRes.status}): ${errData.message || filePath}`);
  }
  return putRes.json();
}

export async function publishBlogToPublicSite(blogDoc, shopDomain = "") {
  const cfg = resolvePublicBlogConfig();
  if (!cfg.configured) {
    const err = new Error(
      "Public web publishing is not configured. Set PUBLIC_BLOG_GITHUB_TOKEN and PUBLIC_BLOG_GITHUB_REPO in web/backend/.env."
    );
    err.status = 400;
    throw err;
  }

  const article = typeof blogDoc.toObject === "function" ? blogDoc.toObject() : { ...blogDoc };
  const slug = toCleanPublicSlug(article.handle || article.slug || article.title);
  const publicUrl = `${cfg.baseUrl}/blogs/${slug}/`;
  const authorProfile = await authorService
    .resolveAuthorProfileForBlog(shopDomain || article.shopId || "", article)
    .catch(() => null);

  const articleHtml = buildPublicArticleHtml({
    article: { ...article, handle: slug },
    authorProfile,
    baseUrl: cfg.baseUrl,
    siteName: cfg.siteName,
    storeUrl: cfg.storeUrl,
  });

  const existingPublished = await Blog.find({
    shopId: shopDomain || article.shopId,
    publicUrl: { $ne: null },
  })
    .sort({ publicPublishedAt: -1, updatedAt: -1 })
    .limit(100)
    .lean()
    .catch(() => []);

  const currentSummary = {
    _id: article._id,
    title: article.title,
    handle: slug,
    metaDescription: article.metaDescription,
    excerpt: article.excerpt,
    publicUrl,
    updatedAt: new Date().toISOString(),
    publicPublishedAt: new Date().toISOString(),
  };

  const postMap = new Map();
  postMap.set(publicUrl, currentSummary);
  for (const p of existingPublished) {
    if (p?.publicUrl && !postMap.has(p.publicUrl)) {
      postMap.set(p.publicUrl, p);
    }
  }
  const allPosts = Array.from(postMap.values());

  const commitTitle = String(article.title || slug).slice(0, 60);

  const filesToSync = [
    {
      filePath: `blogs/${slug}/index.html`,
      content: articleHtml,
      message: `publish: ${commitTitle}`,
    },
    {
      filePath: "index.html",
      content: buildHomepageHtml(allPosts, { baseUrl: cfg.baseUrl, siteName: cfg.siteName }),
      message: `update index for ${slug}`,
    },
    {
      filePath: "sitemap.xml",
      content: buildSitemapXml(allPosts, cfg.baseUrl),
      message: `update sitemap for ${slug}`,
    },
    {
      filePath: "llms.txt",
      content: buildLlmsTxt(allPosts, { baseUrl: cfg.baseUrl, siteName: cfg.siteName }),
      message: `update llms.txt for ${slug}`,
    },
    {
      filePath: ".nojekyll",
      content: "",
      message: "disable jekyll for faster static deploy",
      skipIfExists: true,
    },
    {
      filePath: "robots.txt",
      content: buildRobotsTxt(cfg.baseUrl),
      message: "ensure robots.txt",
      skipIfExists: true,
    },
    {
      filePath: "favicon.svg",
      content: DEFAULT_FAVICON_SVG,
      message: "ensure favicon.svg",
      skipIfExists: true,
    },
    {
      filePath: "collections/all/index.html",
      content: buildCollectionsFallbackHtml({ baseUrl: cfg.baseUrl, siteName: cfg.siteName }),
      message: "ensure collections landing page",
      skipIfExists: true,
    },
  ];

  for (const item of filesToSync) {
    await upsertGithubFile({
      token: cfg.token,
      repo: cfg.repo,
      branch: cfg.branch,
      ...item,
    });
  }

  return {
    publicUrl,
    slug,
    repo: cfg.repo,
    deployedAt: new Date().toISOString(),
  };
}
