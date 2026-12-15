import mongoose from "mongoose";
import * as blogRepo from "../repo/blog.repo.js";
import * as productRepo from "../repo/product.repo.js";
import * as shopifyGraphqlService from "./shopifyGraphql.service.js";
import { resolveAuthorProfileForBlog } from "./author.service.js";
import {
  compileDraftToHtml,
  extractPageSignals,
} from "./audit/htmlAndSchemaParser.helper.js";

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

    let geo = 30; 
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

const hydrateBlocksForCompile = async (shopDomain, blocks = []) => {
  if (!Array.isArray(blocks) || blocks.length === 0 || !shopDomain) {
    return Array.isArray(blocks) ? blocks : [];
  }
  const hasHydratableProduct = blocks.some(
    (b) =>
      (b?.type === "product-card" || b?.type === "product") &&
      b?.productHandle &&
      (!b.imageUrl || !b.price || !Array.isArray(b.variants) || b.variants.length === 0)
  );
  if (!hasHydratableProduct) return blocks;

  const productCache = new Map();
  const nextBlocks = await Promise.all(
    blocks.map(async (b) => {
      if (
        (b?.type !== "product-card" && b?.type !== "product") ||
        !b?.productHandle
      ) {
        return b;
      }
      const handle = String(b.productHandle).trim();
      let prod = productCache.get(handle);
      if (prod === undefined) {
        prod = null;
        if (mongoose.connection.readyState === 1) {
          const cachedDoc = await productRepo
            .findProductByHandle(shopDomain, handle)
            .catch(() => null);
          if (cachedDoc) {
            prod =
              typeof cachedDoc.toObject === "function"
                ? cachedDoc.toObject()
                : cachedDoc;
          }
        }
        if (!prod) {
          prod = await shopifyGraphqlService
            .getShopProductByHandle(shopDomain, handle)
            .catch(() => null);
        }
        productCache.set(handle, prod);
      }
      if (!prod) return b;
      return {
        ...b,
        title: b.title && b.title !== "Shopify Product" ? b.title : prod.title,
        vendor: b.vendor || prod.vendor || "",
        subtitle: b.subtitle || prod.description || "",
        descriptionHtml: b.descriptionHtml || prod.descriptionHtml || "",
        price: b.price || prod.price || "",
        compareAtPrice: b.compareAtPrice || prod.compareAtPrice || "",
        imageUrl: b.imageUrl || prod.imageUrl || "",
        images: Array.isArray(b.images) && b.images.length ? b.images : prod.images || [],
        variants:
          Array.isArray(b.variants) && b.variants.length ? b.variants : prod.variants || [],
      };
    })
  );
  return nextBlocks;
};

const ensureContentWithSchemas = async (
  shopDomain,
  data = {},
  { forceRefreshSchema = false } = {}
) => {
  const hasBlocks = Array.isArray(data?.blocks) && data.blocks.length > 0;
  if (!data || (!hasBlocks && (typeof data.content !== "string" || !data.content.trim()))) {
    return data;
  }

  const hydratedBlocks = hasBlocks
    ? await hydrateBlocksForCompile(shopDomain, data.blocks)
    : [];

  const hasMarker =
    typeof data.content === "string" &&
    /<!--\s*bloggenius-schema-start\s*-->/i.test(data.content);
  const shouldCompileFull =
    hasBlocks ||
    !hasMarker ||
    forceRefreshSchema;

  if (!shouldCompileFull) return data;

  const hasAnySchemaOrStructure =
    hasBlocks ||
    data.enableArticleSchema !== false ||
    data.enableBreadcrumbSchema ||
    data.enableSiteNameSchema ||
    data.enableOrgSchema ||
    data.hasFaqSchema;

  if (!hasAnySchemaOrStructure) return data;

  const resolvedAuthor = await resolveAuthorProfileForBlog(shopDomain, data).catch(
    () => null
  );
  const { articleBodyWithSchemas, schemaBlock } = compileDraftToHtml({
    postData: {
      ...data,
      seoTitle: data.metaTitle || data.seoTitle || data.title,
      metaDescription: data.metaDescription || data.excerpt,
      handle: data.handle || data.slug,
    },
    blocks: hydratedBlocks,
    shopDomain,
    authorProfile: resolvedAuthor,
  });

  if (hasBlocks && articleBodyWithSchemas) {
    return {
      ...data,
      blocks: hydratedBlocks,
      ...(resolvedAuthor?._id && !data.authorId ? { authorId: resolvedAuthor._id } : {}),
      ...(resolvedAuthor && !data.authorProfile ? { authorProfile: resolvedAuthor } : {}),
      bodyHtml: articleBodyWithSchemas,
      content: articleBodyWithSchemas,
    };
  }

  if (!schemaBlock) return data;
  const cleanContent = String(data.content || "")
    .replace(/<!--\s*bloggenius-schema-start\s*-->[\s\S]*?<!--\s*bloggenius-schema-end\s*-->/gi, "")
    .trim();
  const nextBody = `${cleanContent}\n${schemaBlock}`.trim();
  return {
    ...data,
    ...(resolvedAuthor?._id && !data.authorId ? { authorId: resolvedAuthor._id } : {}),
    ...(resolvedAuthor && !data.authorProfile ? { authorProfile: resolvedAuthor } : {}),
    bodyHtml: nextBody,
    content: nextBody,
  };
};

const applyShopifySyncResultToBlog = async (blogDoc, shopDomain, syncRes) => {
  if (!syncRes?.shopifySynced || !syncRes?.shopifyArticle?.id || !blogDoc?._id) {
    return blogDoc;
  }
  const sArt = syncRes.shopifyArticle;
  const blogHandle =
    sArt.blog?.handle || syncRes.resolvedBlogHandle || blogDoc.blogHandle || "news";
  const blogCategory =
    sArt.blog?.title || syncRes.resolvedBlogTitle || blogDoc.blogCategory || "News";
  const liveUrl =
    sArt.isPublished && shopDomain && sArt.handle
      ? `https://${shopDomain}/blogs/${blogHandle}/${sArt.handle}`
      : sArt.isPublished
      ? blogDoc.liveUrl || null
      : null;

  const patch = {
    shopifyArticleId: sArt.id,
    ...(sArt.blog?.id || syncRes.resolvedBlogId
      ? { shopifyBlogId: sArt.blog?.id || syncRes.resolvedBlogId }
      : {}),
    blogHandle,
    blogCategory,
    ...(sArt.handle ? { handle: sArt.handle } : {}),
    liveUrl,
    status: sArt.isPublished ? "published" : "draft",
    ...(sArt.publishedAt
      ? { publishedAt: new Date(sArt.publishedAt) }
      : sArt.isPublished && !blogDoc.publishedAt
      ? { publishedAt: new Date() }
      : {}),
    lastSyncedAt: new Date(),
  };

  return (await blogRepo.updateBlog(blogDoc._id, patch)) || blogDoc;
};

const ensureUniqueSlug = async (rawSlug, title, excludeId = null) => {
  const base = String(rawSlug || "").trim() || generateSlug(title || "untitled");
  const existing = await blogRepo.findBlogBySlug(base).catch(() => null);
  if (!existing || (excludeId && String(existing._id) === String(excludeId))) {
    return base;
  }
  return `${base}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
};

const normalizeAuthorId = (authorId) =>
  authorId && mongoose.Types.ObjectId.isValid(String(authorId)) ? authorId : null;

export const createBlog = async (shopDomain, data) => {
  const safeInput = {
    ...data,
    ...(data?.authorId !== undefined ? { authorId: normalizeAuthorId(data.authorId) } : {}),
  };
  const slug = await ensureUniqueSlug(safeInput.slug, safeInput.title);
  const normalizedData = await ensureContentWithSchemas(shopDomain, safeInput, {
    forceRefreshSchema: true,
  });
  syncEmbeddedProductsToDb(shopDomain, normalizedData);

  return blogRepo.createBlog({
    ...normalizedData,
    content: normalizedData.content || normalizedData.bodyHtml || "<p></p>",
    slug,
    shopId: shopDomain,
  });
};

export const updateBlog = async (shopDomain, id, data) => {
  const existing = await getBlogById(shopDomain, id);
  const existingPlain =
    typeof existing.toObject === "function" ? existing.toObject() : existing;
  const safeData = {
    ...data,
    ...(data?.authorId !== undefined ? { authorId: normalizeAuthorId(data.authorId) } : {}),
  };
  if (typeof safeData.slug === "string" && safeData.slug.trim()) {
    safeData.slug = await ensureUniqueSlug(
      safeData.slug,
      safeData.title || existingPlain.title,
      id
    );
  }
  const mergedForSchema = {
    ...existingPlain,
    ...safeData,
  };
  const authorOrSchemaChanged =
    safeData.author !== undefined ||
    safeData.authorId !== undefined ||
    safeData.authorProfile !== undefined ||
    safeData.sameAs !== undefined ||
    safeData.enableArticleSchema !== undefined ||
    safeData.enableBreadcrumbSchema !== undefined ||
    safeData.enableSiteNameSchema !== undefined ||
    safeData.enableOrgSchema !== undefined ||
    safeData.hasFaqSchema !== undefined ||
    safeData.tableOfContents !== undefined ||
    safeData.socialShare !== undefined;

  const normalizedData = await ensureContentWithSchemas(
    shopDomain,
    {
      ...safeData,
      content: safeData.content ?? mergedForSchema.content,
      title: safeData.title ?? mergedForSchema.title,
      metaTitle: safeData.metaTitle ?? mergedForSchema.metaTitle,
      metaDescription: safeData.metaDescription ?? mergedForSchema.metaDescription,
      excerpt: safeData.excerpt ?? mergedForSchema.excerpt,
      handle: safeData.handle ?? mergedForSchema.handle,
      slug: safeData.slug ?? mergedForSchema.slug,
      blocks: safeData.blocks ?? mergedForSchema.blocks,
      tableOfContents: safeData.tableOfContents ?? mergedForSchema.tableOfContents,
      socialShare: safeData.socialShare ?? mergedForSchema.socialShare,
      enableArticleSchema:
        safeData.enableArticleSchema ?? mergedForSchema.enableArticleSchema,
      enableBreadcrumbSchema:
        safeData.enableBreadcrumbSchema ?? mergedForSchema.enableBreadcrumbSchema,
      enableSiteNameSchema:
        safeData.enableSiteNameSchema ?? mergedForSchema.enableSiteNameSchema,
      enableOrgSchema: safeData.enableOrgSchema ?? mergedForSchema.enableOrgSchema,
      sameAs: safeData.sameAs ?? mergedForSchema.sameAs,
      hasFaqSchema: safeData.hasFaqSchema ?? mergedForSchema.hasFaqSchema,
      author: safeData.author ?? mergedForSchema.author,
      authorId: safeData.authorId ?? mergedForSchema.authorId,
      authorProfile: safeData.authorProfile ?? mergedForSchema.authorProfile,
      blogCategory: safeData.blogCategory ?? mergedForSchema.blogCategory,
      blogHandle: safeData.blogHandle ?? mergedForSchema.blogHandle,
      internalLinks: safeData.internalLinks ?? mergedForSchema.internalLinks,
    },
    { forceRefreshSchema: authorOrSchemaChanged }
  );
  syncEmbeddedProductsToDb(shopDomain, normalizedData);
  return blogRepo.updateBlog(id, normalizedData);
};

export const createAndSyncBlog = async (
  shopDomain,
  data = {},
  { syncToShopify = true, createRedirect = false } = {}
) => {
  if (data.shopifyArticleId) {
    const existingByShopifyId = await blogRepo
      .findBlogByShopifyArticleId(shopDomain, data.shopifyArticleId)
      .catch(() => null);
    if (existingByShopifyId?._id) {
      return updateAndSyncBlog(shopDomain, String(existingByShopifyId._id), data, {
        syncToShopify,
        createRedirect,
      });
    }
  }

  const savedBlog = await createBlog(shopDomain, data);
  if (!syncToShopify) {
    return {
      blog: savedBlog,
      shopifySynced: false,
      shopifyWarning: null,
      shopifyArticle: null,
    };
  }

  const plain =
    typeof savedBlog.toObject === "function" ? savedBlog.toObject() : savedBlog;
  const syncRes = await shopifyGraphqlService.syncArticleWithShopify(
    shopDomain,
    plain,
    { createRedirect }
  );
  const finalBlog = await applyShopifySyncResultToBlog(
    savedBlog,
    shopDomain,
    syncRes
  );

  return {
    blog: finalBlog,
    shopifySynced: syncRes.shopifySynced,
    shopifyWarning: syncRes.shopifyWarning,
    shopifyArticle: syncRes.shopifyArticle,
  };
};

export const updateAndSyncBlog = async (
  shopDomain,
  idOrShopifyId,
  data = {},
  { syncToShopify = true, createRedirect = false } = {}
) => {
  let targetDoc = null;
  if (mongoose.Types.ObjectId.isValid(idOrShopifyId)) {
    targetDoc = await blogRepo.findBlogById(idOrShopifyId);
  }
  if (!targetDoc && idOrShopifyId) {
    targetDoc = await blogRepo.findBlogByShopifyArticleId(
      shopDomain,
      idOrShopifyId
    );
  }
  if (!targetDoc && data.shopifyArticleId) {
    targetDoc = await blogRepo.findBlogByShopifyArticleId(
      shopDomain,
      data.shopifyArticleId
    );
  }

  if (!targetDoc) {
    if (String(idOrShopifyId || "").startsWith("gid://shopify/Article/")) {
      return createAndSyncBlog(
        shopDomain,
        { ...data, shopifyArticleId: data.shopifyArticleId || idOrShopifyId },
        { syncToShopify, createRedirect }
      );
    }
    const error = new Error("Blog post not found");
    error.status = 404;
    throw error;
  }

  if (targetDoc.shopId !== shopDomain) {
    const error = new Error("Blog post not found");
    error.status = 404;
    throw error;
  }

  const oldHandle = targetDoc.handle || "";
  const updatedBlog = await updateBlog(shopDomain, String(targetDoc._id), data);

  if (!syncToShopify) {
    return {
      blog: updatedBlog,
      shopifySynced: false,
      shopifyWarning: null,
      shopifyArticle: null,
    };
  }

  const plain =
    typeof updatedBlog.toObject === "function"
      ? updatedBlog.toObject()
      : updatedBlog;
  const syncRes = await shopifyGraphqlService.syncArticleWithShopify(
    shopDomain,
    plain,
    { oldHandle, createRedirect }
  );
  const finalBlog = await applyShopifySyncResultToBlog(
    updatedBlog,
    shopDomain,
    syncRes
  );

  return {
    blog: finalBlog,
    shopifySynced: syncRes.shopifySynced,
    shopifyWarning: syncRes.shopifyWarning,
    shopifyArticle: syncRes.shopifyArticle,
  };
};

export const syncExistingBlogToShopify = async (shopDomain, idOrShopifyId) => {
  return updateAndSyncBlog(shopDomain, idOrShopifyId, {}, { syncToShopify: true });
};

export const deleteBlog = async (shopDomain, id) => {
  await getBlogById(shopDomain, id);
  return blogRepo.deleteBlog(id);
};
