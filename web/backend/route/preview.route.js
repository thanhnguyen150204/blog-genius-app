import { Router } from "express";
import mongoose from "mongoose";
import Blog from "../model/blog.model.js";
import * as shopifyGraphqlService from "../services/shopifyGraphql.service.js";
import * as authorService from "../services/author.service.js";
import { compileDraftToHtml } from "../services/audit/htmlAndSchemaParser.helper.js";
import { optionalShopifySession } from "../middleware/shopifyAuth.middleware.js";

const router = Router();
router.use(optionalShopifySession);

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const compileBlocksToHtml = (blocks = []) =>
  blocks
    .map((b) => {
      if (!b || typeof b !== "object") return "";
      switch (b.type) {
        case "heading": {
          const lvl = /^h[1-6]$/i.test(b.level) ? b.level.toLowerCase() : "h2";
          return `<${lvl}>${escapeHtml(b.text || "")}</${lvl}>`;
        }
        case "paragraph":
          return `<p>${b.text || ""}</p>`;
        case "answer-block":
          return `<div class="tp-answer-block" style="background:#f8fafc;border-left:4px solid #0f172a;padding:14px 16px;border-radius:6px;margin:16px 0;"><p style="margin:0;"><strong>Summary:</strong> ${escapeHtml(b.text || "")}</p></div>`;
        case "table": {
          const headers = Array.isArray(b.headers) ? b.headers : [];
          const rows = Array.isArray(b.rows) ? b.rows : [];
          return `<table style="width:100%;border-collapse:collapse;margin:16px 0;">
            ${headers.length ? `<thead><tr>${headers.map((h) => `<th style="border:1px solid #e2e8f0;padding:8px 12px;background:#f8fafc;text-align:left;">${escapeHtml(h)}</th>`).join("")}</tr></thead>` : ""}
            <tbody>${rows.map((r) => `<tr>${(Array.isArray(r) ? r : []).map((c) => `<td style="border:1px solid #e2e8f0;padding:8px 12px;">${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>`;
        }
        case "list": {
          const tag = b.style === "numbered" ? "ol" : "ul";
          return `<${tag}>${(b.items || []).map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</${tag}>`;
        }
        case "image":
          return b.url
            ? `<figure style="margin:18px 0;"><img src="${escapeHtml(b.url)}" alt="${escapeHtml(b.alt || "")}" style="max-width:100%;border-radius:8px;" /></figure>`
            : "";
        case "faq-accordion":
          return (b.items || [])
            .map(
              (item) =>
                `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin:10px 0;"><h3 style="margin:0 0 6px 0;font-size:16px;">${escapeHtml(item.question || "")}</h3><p style="margin:0;color:#475569;">${escapeHtml(item.answer || "")}</p></div>`
            )
            .join("\n");
        case "faq":
          return `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin:10px 0;"><h3 style="margin:0 0 6px 0;font-size:16px;">${escapeHtml(b.question || "")}</h3><p style="margin:0;color:#475569;">${escapeHtml(b.answer || "")}</p></div>`;
        case "quote":
          return `<blockquote style="border-left:3px solid #cbd5e1;padding-left:14px;color:#475569;margin:16px 0;"><p>${escapeHtml(b.text || "")}</p></blockquote>`;
        default:
          return b.text ? `<p>${escapeHtml(b.text)}</p>` : "";
      }
    })
    .join("\n");

router.get("/article/:id", async (req, res) => {
  try {
    const rawId = decodeURIComponent(req.params.id || "");
    const shopDomain =
      req.shopDomain ||
      (req.query.shop ? String(req.query.shop).trim() : "") ||
      process.env.DEV_SHOP_DOMAIN ||
      "";

    let article = null;

    if (mongoose.connection.readyState === 1) {
      if (/^[0-9a-fA-F]{24}$/.test(rawId)) {
        article = await Blog.findById(rawId).lean();
      }
      if (!article) {
        article = await Blog.findOne({
          $or: [{ shopifyArticleId: rawId }, { slug: rawId }],
        }).lean();
      }
    }

    if (!article && shopDomain) {
      const { articles } = await shopifyGraphqlService.getAllShopArticles(
        shopDomain,
        { limit: 250, maxPages: 4 }
      );
      article =
        articles.find(
          (a) =>
            String(a.shopifyArticleId) === rawId ||
            String(a.shopifyArticleId).endsWith(`/${rawId}`) ||
            a.handle === rawId
        ) || null;
    }

    if (!article) {
      return res
        .status(404)
        .send("<h1>404 - Preview article not found</h1>");
    }

    const title = article.metaTitle || article.title || "Article Preview";
    const description = article.metaDescription || article.excerpt || "";
    const resolvedAuthor = await authorService
      .resolveAuthorProfileForBlog(shopDomain, article)
      .catch(() => null);
    const compiled = compileDraftToHtml({
      postData: {
        ...article,
        seoTitle: title,
        metaDescription: description,
        handle: article.handle || article.slug,
      },
      blocks: Array.isArray(article.blocks) ? article.blocks : [],
      shopDomain,
      authorProfile: resolvedAuthor,
    });
    const bodyHtml =
      Array.isArray(article.blocks) && article.blocks.length > 0
        ? compiled.articleBodyWithSchemas
        : article.bodyHtml || article.content || "<p>No content yet.</p>";

    const numericShopifyId = String(article.shopifyArticleId || "").match(
      /(\d+)$/
    )?.[1];
    const storeSlug = shopDomain.replace(/\.myshopify\.com$/i, "");
    const shopifyAdminUrl =
      numericShopifyId && storeSlug
        ? `https://admin.shopify.com/store/${storeSlug}/content/articles/${numericShopifyId}`
        : null;

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: article.title || title,
      description,
      datePublished: article.publishedAt || article.createdAt || new Date().toISOString(),
      dateModified: article.updatedAt || new Date().toISOString(),
      author: {
        "@type": "Person",
        name: article.author || "Store Author",
      },
    };

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  ${description ? `<meta name="description" content="${escapeHtml(description)}" />` : ""}
  <meta name="robots" content="noindex, nofollow" />
  <script type="application/ld+json" author="blog-genus">
${JSON.stringify(jsonLd, null, 2)}
  </script>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; color: #0f172a; background: #ffffff; line-height: 1.7; }
    .preview-bar { position: sticky; top: 0; z-index: 50; background: #0f172a; color: #f8fafc; padding: 10px 24px; display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
    .preview-bar a { color: #38bdf8; text-decoration: none; font-weight: 600; }
    .preview-wrap { max-width: 820px; margin: 36px auto 80px auto; padding: 0 24px; }
    .preview-meta { color: #64748b; font-size: 14px; margin-bottom: 20px; }
    .preview-hero { width: 100%; max-height: 440px; object-fit: cover; border-radius: 12px; margin-bottom: 24px; }
    article h1 { font-size: 34px; line-height: 1.25; margin: 0 0 12px 0; }
    article h2 { font-size: 24px; margin-top: 28px; }
    article img { max-width: 100%; height: auto; border-radius: 8px; }
  </style>
</head>
<body>
  <div class="preview-bar">
    <span><strong>Storefront Preview Mode</strong> &bull; ${escapeHtml(article.status || "Draft")} (${escapeHtml(shopDomain || "local")})</span>
    ${shopifyAdminUrl ? `<a href="${escapeHtml(shopifyAdminUrl)}" target="_blank" rel="noopener noreferrer">Open in Shopify Admin &rarr;</a>` : ""}
  </div>
  <main class="preview-wrap">
    <article>
      <h1>${escapeHtml(article.title || "Untitled Article")}</h1>
      <div class="preview-meta">
        By <strong>${escapeHtml(article.author || "Store Default")}</strong>
        ${article.blogCategory ? ` &bull; ${escapeHtml(article.blogCategory)}` : ""}
      </div>
      ${article.featuredImage ? `<img class="preview-hero" src="${escapeHtml(article.featuredImage)}" alt="${escapeHtml(article.imageAlt || article.title || "")}" />` : ""}
      ${bodyHtml}
    </article>
  </main>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
  } catch (err) {
    return res.status(500).send(`<pre>${escapeHtml(err.message)}</pre>`);
  }
});

export default router;

