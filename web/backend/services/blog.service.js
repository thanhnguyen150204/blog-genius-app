import mongoose from "mongoose";
import * as blogRepo from "../repo/blog.repo.js";
import * as shopifyGraphqlService from "./shopifyGraphql.service.js";
import { extractPageSignals } from "./audit/htmlAndSchemaParser.helper.js";

const generateSlug = (title) => {
  return (
    title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "") +
    "-" +
    Date.now().toString(36)
  );
};

/**
 * Lightweight in-memory score calculation for Shopify GraphQL articles
 * that have not yet run a full live URL audit.
 */
const computeQuickArticleScores = (article) => {
  const title = article.metaTitle || article.title || "";
  const desc = article.metaDescription || article.excerpt || "";
  const html = `<html><head><title>${title}</title><meta name="description" content="${desc}"></head><body><main><article>${article.bodyHtml || ""}</article></main></body></html>`;

  try {
    const signals = extractPageSignals(html, {
      finalUrl: article.liveUrl || "https://example.myshopify.com/blogs/news/post",
    });
    let seo = 100;
    if (title.length < 30 || title.length > 60) seo -= 10;
    if (desc.length < 70 || desc.length > 160) seo -= 8;
    if (signals.wordCount < 300) seo -= 7;
    if (signals.images.some((img) => !img.hasAltAttr || img.alt === "")) seo -= 6;
    if (signals.headings.length === 0) seo -= 5;

    let geo = 30; // assumes robots.txt allows crawlers until scanned live
    if (signals.hasSummaryBlock) geo += 20;
    if (signals.faqNode || /faq-item|faqpage/i.test(article.bodyHtml || "")) geo += 20;
    if (signals.hasStructuredTable || signals.hasStructuredList) geo += 15;
    if (article.author && article.author !== "Default (Store Default)") geo += 15;

    return {
      seoScore: Math.max(0, Math.min(100, seo)),
      geoScore: Math.max(0, Math.min(100, geo)),
    };
  } catch {
    return { seoScore: 70, geoScore: 60 };
  }
};

export const getBlogs = async (
  shopDomain,
  { limit = 20, page = 1, status, includeShopify = "true" } = {}
) => {
  const numericLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const numericPage = Math.max(1, Number(page) || 1);
  const shouldSyncShopify = String(includeShopify) !== "false";

  const dbPromise =
    mongoose.connection.readyState === 1
      ? blogRepo.findBlogsByShop(shopDomain, { limit: 250, skip: 0 })
      : Promise.resolve([]);

  const shopifyPromise = shouldSyncShopify
    ? shopifyGraphqlService
        .getAllShopArticles(shopDomain, { limit: 250, maxPages: 10 })
        .catch(() => ({ articles: [], source: "error", authWarning: null }))
    : Promise.resolve({ articles: [], source: "skipped", authWarning: null });

  const [dbDocsRaw, shopifyRes] = await Promise.all([dbPromise, shopifyPromise]);
  const dbDocs = Array.isArray(dbDocsRaw)
    ? dbDocsRaw.map((d) => (typeof d.toObject === "function" ? d.toObject() : d))
    : [];

  const mergedByShopifyId = new Map();
  const mergedList = [];

  for (const doc of dbDocs) {
    const normalized = {
      ...doc,
      id: String(doc._id),
      source: "database",
    };
    if (doc.shopifyArticleId) {
      mergedByShopifyId.set(String(doc.shopifyArticleId), normalized);
    }
    mergedList.push(normalized);
  }

  for (const sArticle of shopifyRes.articles || []) {
    const existing = mergedByShopifyId.get(String(sArticle.shopifyArticleId));
    if (existing) {
      existing.liveUrl = existing.liveUrl || sArticle.liveUrl;
      existing.handle = existing.handle || sArticle.handle;
      existing.blogCategory = existing.blogCategory || sArticle.blogCategory;
      existing.shopifyBlogId = existing.shopifyBlogId || sArticle.shopifyBlogId;
      existing.tags = existing.tags || sArticle.tags;
      existing.bodyHtml =
        existing.content && existing.content !== "<p></p>"
          ? existing.content
          : sArticle.bodyHtml;
      existing.source = "synced";
      continue;
    }

    const quickScores = computeQuickArticleScores(sArticle);
    mergedList.push({
      _id: sArticle.shopifyArticleId,
      id: sArticle.shopifyArticleId,
      shopifyArticleId: sArticle.shopifyArticleId,
      shopifyBlogId: sArticle.shopifyBlogId,
      blogCategory: sArticle.blogCategory,
      handle: sArticle.handle,
      slug: sArticle.handle,
      title: sArticle.title,
      content: sArticle.bodyHtml,
      bodyHtml: sArticle.bodyHtml,
      excerpt: sArticle.excerpt,
      metaTitle: sArticle.metaTitle,
      metaDescription: sArticle.metaDescription,
      keywords: sArticle.tags
        ? sArticle.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
      tags: sArticle.tags,
      status: sArticle.status === "Published" ? "published" : "draft",
      publishedAt: sArticle.publishedAt,
      updatedAt: sArticle.updatedAt,
      createdAt: sArticle.createdAt,
      author: sArticle.author,
      featuredImage: sArticle.featuredImage,
      imageAlt: sArticle.imageAlt,
      liveUrl: sArticle.liveUrl,
      seoScore: quickScores.seoScore,
      geoScore: quickScores.geoScore,
      blocks: [],
      outline: [],
      aiGenerated: false,
      source: shopifyRes.source || "shopify_graphql",
    });
  }

  // Exclude Tapita-Backup-* articles and filter by status if requested
  const nonBackup = mergedList.filter((item) => {
    const title = String(item?.title || "").toLowerCase();
    const handle = String(item?.handle || item?.slug || "").toLowerCase();
    return !title.includes("tapita-backup") && !handle.includes("tapita-backup");
  });

  const filtered = status
    ? nonBackup.filter(
        (item) => String(item.status || "").toLowerCase() === String(status).toLowerCase()
      )
    : nonBackup;

  // Sort most recently updated first
  filtered.sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tb - ta;
  });

  const total = filtered.length;
  const skip = (numericPage - 1) * numericLimit;
  const paginated = filtered.slice(skip, skip + numericLimit);

  return {
    blogs: paginated,
    primaryHost: shopifyRes.primaryHost || shopDomain || "",
    source: shopifyRes.source || "database",
    authWarning: shopifyRes.authWarning || null,
    pagination: {
      total,
      page: numericPage,
      limit: numericLimit,
      totalPages: Math.ceil(total / numericLimit) || 1,
    },
  };
};

export const getBlogById = async (shopDomain, id) => {
  const blog = await blogRepo.findBlogById(id);
  if (!blog || blog.shopId !== shopDomain) {
    const error = new Error("Blog post not found");
    error.status = 404;
    throw error;
  }
  return blog;
};

const syncEmbeddedProductsToDb = (shopDomain, data = {}) => {
  if (!shopDomain) return;
  const handles = new Set();
  if (Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      if (
        (block?.type === "product-card" || block?.type === "product") &&
        block?.productHandle
      ) {
        handles.add(String(block.productHandle).trim());
      }
    }
  }
  if (typeof data.content === "string") {
    const matches = data.content.matchAll(
      /__tptbInitProductCard\s*\(\s*(\{[\s\S]*?\})\s*\)/g
    );
    for (const m of matches) {
      try {
        const cfg = JSON.parse(m[1]);
        if (cfg?.productHandle) handles.add(String(cfg.productHandle).trim());
      } catch {
        // ignore invalid inline JSON
      }
    }
  }
  if (handles.size > 0) {
    Promise.allSettled(
      Array.from(handles).map((h) =>
        shopifyGraphqlService.getShopProductByHandle(shopDomain, h)
      )
    ).catch(() => {});
  }
};

export const createBlog = async (shopDomain, data) => {
  const slug = data.slug || generateSlug(data.title);
  syncEmbeddedProductsToDb(shopDomain, data);

  return blogRepo.createBlog({
    ...data,
    slug,
    shopId: shopDomain,
  });
};

export const updateBlog = async (shopDomain, id, data) => {
  await getBlogById(shopDomain, id);
  syncEmbeddedProductsToDb(shopDomain, data);
  return blogRepo.updateBlog(id, data);
};

export const deleteBlog = async (shopDomain, id) => {
  await getBlogById(shopDomain, id);
  return blogRepo.deleteBlog(id);
};
