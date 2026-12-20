import mongoose from "mongoose";
import * as productRepo from "../repo/product.repo.js";
import {
  executeShopifyGraphQL,
  handleGraphqlRateLimit,
  GET_SHOP_INFO_QUERY,
  GET_STORE_PRODUCTS_QUERY,
  GET_PRODUCT_BY_HANDLE_QUERY,
  GET_STORE_COLLECTIONS_QUERY,
  GET_STORE_BLOGS_QUERY,
  GET_STORE_AUTHORS_QUERY,
  GET_ALL_STORE_ARTICLES_QUERY,
  GET_SHOPIFY_ARTICLE_BY_ID_QUERY,
  GET_MAIN_THEME_FILES_QUERY,
  CREATE_SHOPIFY_ARTICLE_MUTATION,
  UPDATE_SHOPIFY_ARTICLE_MUTATION,
  SET_SHOPIFY_METAFIELDS_MUTATION,
  CREATE_URL_REDIRECT_MUTATION,
} from "../../graphql/index.js";

export { executeShopifyGraphQL };

export const getShopInfo = async (shopDomain) => {
  const result = await executeShopifyGraphQL(shopDomain, GET_SHOP_INFO_QUERY);
  const shop = result?.data?.shop || null;
  return {
    shop,
    source: result?._source || "dev_mock",
    authWarning: result?._authWarning || null,
  };
};

const formatProductPrice = (amount, currencyCode = "USD") => {
  const num = parseFloat(amount);
  if (Number.isNaN(num)) return "";
  try {
    return new Intl.NumberFormat(currencyCode === "VND" ? "vi-VN" : "en-US", {
      style: "currency",
      currency: currencyCode || "USD",
    }).format(num);
  } catch {
    return `${currencyCode || "$"} ${num.toFixed(2)}`;
  }
};

const mapShopifyProductNode = (node) => {
  if (!node) return null;
  const currency = node.priceRangeV2?.minVariantPrice?.currencyCode || "USD";
  const variants = (node.variants?.edges || []).map(({ node: v }) => ({
    id: v.id,
    title: v.title,
    rawPrice: parseFloat(v.price) || 0,
    price: formatProductPrice(v.price, currency),
    rawCompareAtPrice: v.compareAtPrice ? parseFloat(v.compareAtPrice) : null,
    compareAtPrice: v.compareAtPrice
      ? formatProductPrice(v.compareAtPrice, currency)
      : "",
    availableForSale: v.availableForSale !== false,
    imageUrl: v.image?.url || "",
  }));

  const firstVariant =
    variants.find((v) => v.availableForSale) || variants[0] || null;
  const rawPrice =
    firstVariant?.rawPrice ??
    parseFloat(node.priceRangeV2?.minVariantPrice?.amount || "0");
  const images = (node.images?.edges || [])
    .map(({ node: img }) => img?.url)
    .filter(Boolean);
  if (images.length === 0 && node.featuredImage?.url) {
    images.push(node.featuredImage.url);
  }

  return {
    id: node.id,
    title: node.title,
    handle: node.handle,
    vendor: node.vendor || "",
    description: node.description || "",
    descriptionHtml: node.descriptionHtml || node.description || "",
    rawPrice,
    price:
      firstVariant?.price || formatProductPrice(rawPrice, currency) || "$0.00",
    compareAtPrice: firstVariant?.compareAtPrice || "",
    rawCompareAtPrice: firstVariant?.rawCompareAtPrice || null,
    currency,
    imageUrl: images[0] || node.featuredImage?.url || "",
    imageAlt: node.featuredImage?.altText || node.title,
    images,
    variants,
    inventory: node.totalInventory ?? null,
  };
};

// Never return or persist development fixtures as a shop's catalog.
async function fetchCatalog(shopDomain, query, variables, field) {
  const result = await executeShopifyGraphQL(shopDomain, query, variables);
  const resource = result?.data?.[field];
  const valid = field === "productByHandle" ? resource !== undefined : Array.isArray(resource?.edges);
  if (result?._source !== "shopify_graphql" || result.errors?.length || !valid) {
    const error = new Error("Unable to load the Shopify catalog. Check the store connection and product permissions.");
    error.status = 502;
    throw error;
  }
  return resource;
}

export const getShopProducts = async (
  shopDomain,
  { limit = 20, query = "" } = {}
) => {
  const variables = {
    first: Math.min(50, Math.max(1, Number(limit) || 20)),
    query: query || null,
  };

  const { edges } = await fetchCatalog(shopDomain, GET_STORE_PRODUCTS_QUERY, variables, "products");
  const products = edges.map(({ node }) => mapShopifyProductNode(node)).filter(Boolean);
  if (products.length && mongoose.connection.readyState === 1) {
    productRepo.upsertManyProducts(shopDomain, products).catch((err) =>
      console.warn("[ProductSync] Failed to persist products list:", err.message)
    );
  }
  return products;
};

export const getShopProductByHandle = async (shopDomain, handle) => {
  if (!handle) return null;
  const node = await fetchCatalog(shopDomain, GET_PRODUCT_BY_HANDLE_QUERY, { handle }, "productByHandle");
  const product = mapShopifyProductNode(node);
  if (product && mongoose.connection.readyState === 1) {
    await productRepo.upsertProduct(shopDomain, product).catch((err) =>
      console.warn("[ProductSync] Failed to save product by handle:", err.message)
    );
  }
  return product;
};

export const getShopCollections = async (
  shopDomain,
  { limit = 50, query = "" } = {}
) => {
  const variables = {
    first: Math.min(100, Math.max(1, Number(limit) || 50)),
    query: query || null,
  };

  const { edges } = await fetchCatalog(shopDomain, GET_STORE_COLLECTIONS_QUERY, variables, "collections");
  return edges
    .map(({ node }) => {
      if (!node) return null;
      return {
        id: node.id,
        title: node.title || "",
        handle: node.handle || "",
        description: node.description || "",
        descriptionHtml: node.descriptionHtml || node.description || "",
        imageUrl: node.image?.url || "",
        imageAlt: node.image?.altText || node.title || "",
        productsCount: node.productsCount?.count ?? 0,
      };
    })
    .filter(Boolean);
};

export const getShopBlogs = async (shopDomain) => {
  const result = await executeShopifyGraphQL(shopDomain, GET_STORE_BLOGS_QUERY);
  const edges = result?.data?.blogs?.edges || [];

  return edges.map(({ node }) => ({
    id: node.id,
    title: node.title,
    handle: node.handle,
  }));
};

export const getShopAuthors = async (shopDomain) => {
  const result = await executeShopifyGraphQL(shopDomain, GET_STORE_AUTHORS_QUERY);
  const edges = result?.data?.articles?.edges || [];

  const authorsSet = new Set(["Default (Store Default)"]);
  edges.forEach(({ node }) => {
    if (node?.author?.name) {
      authorsSet.add(node.author.name);
    }
  });

  return Array.from(authorsSet).map((name) => ({
    label: name,
    value: name === "Default (Store Default)" ? "default" : name,
  }));
};

export const getAllShopArticles = async (
  shopDomain,
  { limit = 250, query = "", maxPages = 10, compact = false } = {}
) => {
  const pageSize = Math.min(250, Math.max(1, Number(limit) || 250));
  const allNodes = [];
  let primaryHost =
    shopDomain || process.env.DEV_SHOP_DOMAIN || "jrstore1910.myshopify.com";
  let source = "dev_mock";
  let authWarning = null;
  let after = null;

  let timeZone;
  let hasMore = false;
  for (let page = 0; page < maxPages; page++) {
    const result = await executeShopifyGraphQL(
      shopDomain,
      GET_ALL_STORE_ARTICLES_QUERY,
      {
        first: pageSize,
        after,
        query: query || null,
        compact,
      }
    );
    if (result?._source !== "shopify_graphql" || result.errors?.length || !result.data?.articles?.edges) {
      return { articles: [], source: "error", authWarning: result?._authWarning || "Shopify articles unavailable" };
    }
    source = result?._source || source;
    authWarning = result?._authWarning || authWarning;

    const shopNode = result?.data?.shop;
    timeZone = shopNode?.ianaTimezone || timeZone;
    if (shopNode?.primaryDomain?.host || shopNode?.myshopifyDomain) {
      primaryHost = shopNode.primaryDomain?.host || shopNode.myshopifyDomain;
    }

    const articlesConn = result?.data?.articles;
    hasMore = Boolean(articlesConn.pageInfo?.hasNextPage);
    const edges = articlesConn?.edges || [];
    for (const edge of edges) {
      if (edge?.node) allNodes.push(edge.node);
    }

    if (
      !articlesConn?.pageInfo?.hasNextPage ||
      !articlesConn?.pageInfo?.endCursor
    ) {
      break;
    }
    after = articlesConn.pageInfo.endCursor;
    await handleGraphqlRateLimit(result?.extensions);
  }

  const isTapitaBackupArticle = (node) => {
    const title = String(node?.title || "").toLowerCase();
    const handle = String(node?.handle || "").toLowerCase();
    return title.includes("tapita-backup") || handle.includes("tapita-backup");
  };

  const articles = allNodes
    .filter((node) => !isTapitaBackupArticle(node))
    .map((node) => {
      const metafields = node.metafields?.nodes || [];
      const titleTag =
        metafields.find((m) => m.key === "title_tag")?.value || "";
      const descTag =
        metafields.find((m) => m.key === "description_tag")?.value || "";
      const blogHandle = node.blog?.handle || "news";
      const liveUrl =
        node.isPublished && node.handle
          ? `https://${primaryHost}/blogs/${blogHandle}/${node.handle}`
          : "";

      return {
        shopifyArticleId: node.id,
        shopifyBlogId: node.blog?.id || null,
        blogCategory: node.blog?.title || "News",
        blogHandle,
        handle: node.handle || "",
        title: node.title || "Untitled Article",
        bodyHtml: node.body || "",
        excerpt: node.summary || "",
        tags: Array.isArray(node.tags) ? node.tags.join(", ") : "",
        status: node.isPublished ? "Published" : "Draft",
        publishedAt: node.publishedAt || null,
        updatedAt: node.updatedAt || node.createdAt || null,
        createdAt: node.createdAt || null,
        author: node.author?.name || "Default (Store Default)",
        featuredImage: node.image?.url || null,
        imageAlt: node.image?.altText || "",
        metaTitle: titleTag || node.title || "",
        metaDescription: descTag || node.summary || "",
        liveUrl,
      };
    });

  return { articles, primaryHost, source, authWarning, hasMore, timeZone };
};

export const getShopArticleById = async (shopDomain, articleId) => {
  if (!articleId) return null;
  const result = await executeShopifyGraphQL(
    shopDomain,
    GET_SHOPIFY_ARTICLE_BY_ID_QUERY,
    { id: String(articleId) }
  );
  const node = result?.data?.article;
  if (result?._source !== "shopify_graphql" || result.errors?.length || !node) return null;

  const shopNode = result?.data?.shop;
  const primaryHost =
    shopNode?.primaryDomain?.host ||
    shopNode?.myshopifyDomain ||
    shopDomain ||
    "";
  const metafields = node.metafields?.nodes || [];
  const titleTag = metafields.find((m) => m.key === "title_tag")?.value || "";
  const descTag = metafields.find((m) => m.key === "description_tag")?.value || "";
  const blogHandle = node.blog?.handle || "news";

  return {
    shopifyArticleId: node.id,
    shopifyBlogId: node.blog?.id,
    status: node.isPublished ? "published" : "draft",
    publishedAt: node.publishedAt,
    updatedAt: node.updatedAt,
    createdAt: node.createdAt,
    tags: node.tags?.join(", ") || "",
    title: node.title || "",
    bodyHtml: node.body || "",
    excerpt: node.summary || "",
    handle: node.handle || "",
    blogCategory: node.blog?.title || "News",
    blogHandle,
    author: node.author?.name || "Default (Store Default)",
    featuredImage: node.image?.url || null,
    imageAlt: node.image?.altText || "",
    seoTitle: titleTag || node.title || "",
    metaDescription: descTag || node.summary || "",
    liveUrl:
      node.isPublished && node.handle && primaryHost
        ? `https://${primaryHost}/blogs/${blogHandle}/${node.handle}`
        : "",
  };
};

const assertLiveShopifyResult = (result, actionLabel = "Shopify operation") => {
  if (!result) {
    const err = new Error(`${actionLabel} failed: empty response from Shopify`);
    err.isAuthOrMock = true;
    throw err;
  }
  if (result._source === "dev_mock" || result._source === "shopify_graphql_error") {
    const err = new Error(
      result._authWarning ||
        `${actionLabel} skipped: store is not connected with an active Shopify Admin access token.`
    );
    err.isAuthOrMock = true;
    throw err;
  }
};

export const publishArticleToShopify = async (shopDomain, articleInput) => {
  const result = await executeShopifyGraphQL(
    shopDomain,
    CREATE_SHOPIFY_ARTICLE_MUTATION,
    { article: articleInput }
  );

  assertLiveShopifyResult(result, "Shopify articleCreate");

  const payload = result?.data?.articleCreate;
  if (payload?.userErrors && payload.userErrors.length > 0) {
    const errorMsg = payload.userErrors.map((e) => e.message).join(", ");
    throw new Error(`Shopify Article Error: ${errorMsg}`);
  }

  return payload?.article || null;
};

export const updateArticleOnShopify = async (
  shopDomain,
  shopifyArticleId,
  articleInput
) => {
  if (!shopifyArticleId) return null;
  const result = await executeShopifyGraphQL(
    shopDomain,
    UPDATE_SHOPIFY_ARTICLE_MUTATION,
    { id: shopifyArticleId, article: articleInput }
  );

  assertLiveShopifyResult(result, "Shopify articleUpdate");

  const payload = result?.data?.articleUpdate;
  if (payload?.userErrors && payload.userErrors.length > 0) {
    const errorMsg = payload.userErrors.map((e) => e.message).join(", ");
    throw new Error(`Shopify Article Update Error: ${errorMsg}`);
  }

  return payload?.article || null;
};

export const setArticleSeoMetafields = async (
  shopDomain,
  ownerId,
  { seoTitle, metaDescription, authorProfile } = {}
) => {
  if (!ownerId) return [];
  const metafields = [];
  if (typeof seoTitle === "string" && seoTitle.trim()) {
    metafields.push({
      ownerId,
      namespace: "global",
      key: "title_tag",
      type: "single_line_text_field",
      value: seoTitle.trim(),
    });
  }
  if (typeof metaDescription === "string" && metaDescription.trim()) {
    metafields.push({
      ownerId,
      namespace: "global",
      key: "description_tag",
      type: "single_line_text_field",
      value: metaDescription.trim(),
    });
  }
  if (authorProfile && typeof authorProfile === "object" && authorProfile.name) {
    const profilePayload = {
      name: String(authorProfile.name || "").trim(),
      role: String(authorProfile.jobTitle || authorProfile.role || "").trim(),
      bio: String(authorProfile.bio || "").trim(),
      avatar: String(authorProfile.avatar || authorProfile.image || "").trim(),
      url: String(authorProfile.profileUrl || authorProfile.url || "").trim(),
    };
    metafields.push({
      ownerId,
      namespace: "bloggenius",
      key: "author_profile",
      type: "json",
      value: JSON.stringify(profilePayload),
    });
  }
  if (metafields.length === 0) return [];

  const result = await executeShopifyGraphQL(
    shopDomain,
    SET_SHOPIFY_METAFIELDS_MUTATION,
    { metafields }
  );

  assertLiveShopifyResult(result, "Shopify metafieldsSet");

  const payload = result?.data?.metafieldsSet;
  if (payload?.userErrors && payload.userErrors.length > 0) {
    const errorMsg = payload.userErrors.map((e) => e.message).join(", ");
    throw new Error(`Shopify Metafields Error: ${errorMsg}`);
  }

  return payload?.metafields || [];
};

const THEME_LIQUID_PATTERNS = [
  "sections/*.liquid",
  "blocks/*.liquid",
  "snippets/*.liquid",
  "templates/*.liquid",
  "layout/*.liquid",
];
const THEME_SCHEMA_GUARD_MARKER = "bloggenius-dedupe-article-schema";

const findArticleSchemaScriptMatches = (liquidContent = "") => {
  if (typeof liquidContent !== "string" || !liquidContent.trim()) return [];
  const matches = [];
  const regex =
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi;
  let m;
  while ((m = regex.exec(liquidContent)) !== null) {
    const block = m[0];
    if (/author\s*=\s*["']blog-genus["']/i.test(block)) continue;
    const isArticleStructuredData =
      (!/\bproduct\s*\|\s*structured_data\b/i.test(block) &&
        (/\b(?:closest\.)?article(?:\.[^|\s}]+)?\s*\|\s*structured_data\b/i.test(
          block
        ) ||
          (/\{\{-?\s*(?:article_)?structured_data\s*-?\}\}/i.test(block) &&
            /\b(?:closest\.)?article(?:\.[^|\s}]+)?\s*\|\s*structured_data\b/i.test(
              liquidContent
            )))) ||
      (/"@type"\s*:\s*"(Article|BlogPosting|NewsArticle)"/i.test(block) &&
        !/BreadcrumbList|Organization|WebSite/i.test(block));
    if (isArticleStructuredData) {
      matches.push(block);
    }
  }
  return matches;
};

export const injectBlogGeniusArticleSchemaGuard = (liquidContent = "") => {
  if (typeof liquidContent !== "string" || !liquidContent.trim()) {
    return { updated: false, alreadyGuarded: false, content: liquidContent };
  }
  if (
    liquidContent.includes(THEME_SCHEMA_GUARD_MARKER) ||
    /unless\s+article\.content\s+contains\s+['"]author=["']?blog-genus/i.test(liquidContent)
  ) {
    return { updated: false, alreadyGuarded: true, content: liquidContent };
  }

  const targets = findArticleSchemaScriptMatches(liquidContent);
  if (targets.length === 0) {
    return { updated: false, alreadyGuarded: false, content: liquidContent };
  }

  let nextContent = liquidContent;
  for (const block of targets) {
    const wrapped = `{%- comment -%} ${THEME_SCHEMA_GUARD_MARKER} {%- endcomment -%}\n{%- unless article.content contains 'author="blog-genus"' -%}\n${block}\n{%- endunless -%}`;
    nextContent = nextContent.replace(block, wrapped);
  }

  return { updated: true, alreadyGuarded: false, content: nextContent };
};

export const inspectMainThemeArticleSchema = async (shopDomain) => {
  if (!shopDomain) {
    return { found: false, alreadyGuarded: false, matches: [], warning: "Missing shopDomain" };
  }
  const cleanShop = String(shopDomain)
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .trim();
  const shopHandle = cleanShop.replace(/\.myshopify\.com$/i, "");

  try {
    let mainTheme = null;
    const allFileNodes = [];
    let after = null;

    for (let page = 0; page < 4; page++) {
      const readRes = await executeShopifyGraphQL(
        cleanShop,
        GET_MAIN_THEME_FILES_QUERY,
        { filenames: THEME_LIQUID_PATTERNS, after }
      );
      assertLiveShopifyResult(readRes, "Shopify theme files read");

      const candidateTheme = readRes?.data?.themes?.nodes?.[0];
      if (!candidateTheme?.id) {
        return { found: false, alreadyGuarded: false, matches: [], warning: "No active main theme found." };
      }
      mainTheme = candidateTheme;

      const nodes = candidateTheme.files?.nodes || [];
      allFileNodes.push(...nodes);

      if (!candidateTheme.files?.pageInfo?.hasNextPage || !candidateTheme.files?.pageInfo?.endCursor) {
        break;
      }
      after = candidateTheme.files.pageInfo.endCursor;
    }

    const matches = [];
    const guardedFiles = [];

    for (const fNode of allFileNodes) {
      const content = fNode?.body?.content;
      if (!fNode?.filename || typeof content !== "string") continue;

      if (
        content.includes(THEME_SCHEMA_GUARD_MARKER) ||
        /unless\s+article\.content\s+contains\s+['"]author=["']?blog-genus/i.test(content)
      ) {
        guardedFiles.push(fNode.filename);
        continue;
      }

      const scriptBlocks = findArticleSchemaScriptMatches(content);
      for (const block of scriptBlocks) {
        matches.push({
          filename: fNode.filename,
          originalSnippet: block.trim(),
          guardedSnippet: `{%- unless article.content contains 'author="blog-genus"' -%}\n${block.trim()}\n{%- endunless -%}`,
        });
      }
    }

    const numericThemeId = String(mainTheme.id).split("/").pop() || "current";
    const firstFile = matches[0]?.filename || guardedFiles[0] || "";
    const editorUrl = shopHandle
      ? `https://admin.shopify.com/store/${shopHandle}/themes/${numericThemeId}${
          firstFile ? `?key=${encodeURIComponent(firstFile)}` : ""
        }`
      : `https://${cleanShop}/admin/themes/${numericThemeId}`;

    return {
      found: matches.length > 0,
      alreadyGuarded: guardedFiles.length > 0 && matches.length === 0,
      guardedFiles,
      themeId: numericThemeId,
      themeName: mainTheme.name || "Current Theme",
      editorUrl,
      matches,
      warning: null,
    };
  } catch (err) {
    console.warn(`[ThemeSchemaInspect] ${cleanShop}:`, err.message);
    return {
      found: false,
      alreadyGuarded: false,
      matches: [],
      editorUrl: shopHandle
        ? `https://admin.shopify.com/store/${shopHandle}/themes/current`
        : "",
      warning: err.message,
    };
  }
};

// Only omit our own article node when a live scan confirmed a matching theme node.
// Never change the theme, the stored editor HTML or any FAQ/other JSON-LD.
export function bodyForShopify(article, body) {
  const audit = article.lastAudit;
  const url = article.liveUrl;
  if (!url || !article.shopifyArticleId || !body.includes('author="blog-genus"')) return body;
  let confirmed = article.themeArticleSchemaUrl === url;
  if (audit?.mode === "url" && audit.url === url) {
    // Older audits kept the raw duplicate nodes but no explicit source flag.
    const nodes = audit.seo?.criteriaList?.find((rule) => rule.key === "duplicate_article_schema")?.data?.value;
    confirmed = audit.summary?.themeArticleSchema ?? (
      Array.isArray(nodes) &&
      nodes.some((node) => node?.["@type"] === "BlogPosting" && node.headline === article.title) &&
      nodes.some((node) => node?.["@type"] === "Article" && node.headline === article.title &&
        node.author && node.datePublished && node.articleBody)
    );
  }
  if (!confirmed) return body;
  return body.replace(/<script type="application\/ld\+json" author="blog-genus">([\s\S]*?)<\/script>/g,
    (script, json) => {
      try {
        return JSON.parse(json)?.["@type"] === "BlogPosting" ? "" : script;
      } catch {
        return script;
      }
    }
  );
}

export const syncArticleWithShopify = async (
  shopDomain,
  articleData = {},
  { oldHandle = "", createRedirect = false, scheduledAt, requestedStatus, wasScheduled = false } = {}
) => {
  if (!shopDomain) {
    return {
      shopifySynced: false,
      shopifyArticle: null,
      resolvedBlogId: null,
      shopifyWarning: "Missing shopDomain for Shopify sync.",
    };
  }

  try {
    let resolvedBlogId = articleData.shopifyBlogId || null;
    let resolvedBlogHandle = articleData.blogHandle || "news";
    const blogs = await getShopBlogs(shopDomain).catch(() => []);
    if (Array.isArray(blogs) && blogs.length > 0) {
      const targetCat = String(articleData.blogCategory || "").trim().toLowerCase();
      const targetHandle = String(articleData.blogHandle || "").trim().toLowerCase();
      const matchedBlog =
        blogs.find(
          (b) =>
            (targetHandle && String(b.handle || "").toLowerCase() === targetHandle) ||
            (targetCat && String(b.title || "").toLowerCase() === targetCat)
        ) || blogs[0];
      if (!resolvedBlogId || (matchedBlog && matchedBlog.id !== resolvedBlogId && targetCat)) {
        resolvedBlogId = matchedBlog?.id || resolvedBlogId;
      }
      if (matchedBlog?.handle) {
        resolvedBlogHandle = matchedBlog.handle;
      }
    }

    const isUpdate = Boolean(articleData.shopifyArticleId);
    const articleInput = {};

    if (typeof articleData.title === "string" && articleData.title.trim()) {
      articleInput.title = articleData.title.trim();
    } else if (!isUpdate) {
      articleInput.title = "Untitled Article";
    }

    const rawHandle = String(articleData.handle || articleData.slug || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (rawHandle) {
      articleInput.handle = rawHandle;
    }

    const compiledBody = String(
      articleData.bodyHtml || articleData.content || ""
    ).trim();
    if (compiledBody) {
      articleInput.body = bodyForShopify(articleData, compiledBody);
    }

    if (typeof articleData.excerpt === "string") {
      articleInput.summary = articleData.excerpt;
    }

    const tagSource =
      typeof articleData.tags === "string" && articleData.tags.trim()
        ? articleData.tags.split(",")
        : Array.isArray(articleData.keywords)
        ? articleData.keywords
        : [];
    const cleanTags = tagSource
      .map((t) => String(t || "").trim())
      .filter(Boolean);
    if (cleanTags.length > 0 || isUpdate) {
      articleInput.tags = cleanTags;
    }

    const isPublished = !scheduledAt &&
      String(requestedStatus || articleData.status || "").toLowerCase() === "published";
    if (scheduledAt) {
      if (!(Date.parse(scheduledAt) > Date.now())) throw new Error("Publication time must be in the future.");
      articleInput.isPublished = false;
      articleInput.publishDate = scheduledAt;
    } else if (!isUpdate || requestedStatus !== undefined || scheduledAt === null) {
      articleInput.isPublished = isPublished;
      if (isUpdate && !isPublished && scheduledAt === null) articleInput.publishDate = null;
      if (isPublished && wasScheduled) articleInput.publishDate = new Date().toISOString();
    }

    const cleanAuthor = String(articleData.author || "").trim();
    if (cleanAuthor && cleanAuthor !== "Default (Store Default)") {
      articleInput.author = { name: cleanAuthor };
    } else if (!isUpdate) {
      articleInput.author = {
        name:
          String(shopDomain)
            .replace(/\.myshopify\.com$/i, "")
            .trim() || "Store Editorial",
      };
    }

    if (
      typeof articleData.featuredImage === "string" &&
      /^https?:\/\//i.test(articleData.featuredImage.trim())
    ) {
      articleInput.image = {
        url: articleData.featuredImage.trim(),
        altText: String(articleData.imageAlt || "").trim(),
      };
    }

    if (resolvedBlogId) {
      articleInput.blogId = resolvedBlogId;
    }

    if (!isUpdate && !articleInput.blogId) {
      throw new Error(
        "Could not resolve a target Shopify Blog (blogId) on this store."
      );
    }

    let shopifyArticle = null;
    try {
      shopifyArticle = isUpdate
        ? await updateArticleOnShopify(
            shopDomain,
            articleData.shopifyArticleId,
            articleInput
          )
        : await publishArticleToShopify(shopDomain, articleInput);
    } catch (syncErr) {
      if (
        !syncErr?.isAuthOrMock &&
        articleInput.image &&
        /image/i.test(syncErr.message || "")
      ) {
        console.warn(
          `[ShopifySync] Retrying without featured image: ${syncErr.message}`
        );
        const { image: _droppedImage, ...inputWithoutImage } = articleInput;
        shopifyArticle = isUpdate
          ? await updateArticleOnShopify(
              shopDomain,
              articleData.shopifyArticleId,
              inputWithoutImage
            )
          : await publishArticleToShopify(shopDomain, inputWithoutImage);
      } else {
        throw syncErr;
      }
    }

    if (shopifyArticle?.id) {
      const seoTitle =
        articleData.metaTitle || articleData.seoTitle || "";
      const metaDescription = articleData.metaDescription || "";
      const authorProfilePayload =
        articleData.authorProfile && articleData.authorProfile.name
          ? articleData.authorProfile
          : articleData.author
          ? { name: articleData.author }
          : null;
      if (seoTitle.trim() || metaDescription.trim() || authorProfilePayload) {
        await setArticleSeoMetafields(shopDomain, shopifyArticle.id, {
          seoTitle,
          metaDescription,
          authorProfile: authorProfilePayload,
        }).catch((err) =>
          console.warn("[ShopifySync] Metafields sync warning:", err.message)
        );
      }

      if (
        (createRedirect || isPublished) &&
        oldHandle &&
        shopifyArticle.handle &&
        oldHandle !== shopifyArticle.handle
      ) {
        const cleanBlogHandle = String(resolvedBlogHandle || "news").toLowerCase();
        await createUrlRedirectOnShopify(shopDomain, {
          path: `/blogs/${cleanBlogHandle}/${oldHandle}`,
          target: `/blogs/${cleanBlogHandle}/${shopifyArticle.handle}`,
        }).catch((err) =>
          console.warn("[ShopifySync] Redirect warning:", err.message)
        );
      }
    }

    return {
      shopifySynced: Boolean(shopifyArticle?.id),
      shopifyArticle,
      resolvedBlogId: shopifyArticle?.blog?.id || resolvedBlogId,
      resolvedBlogHandle: shopifyArticle?.blog?.handle || resolvedBlogHandle,
      resolvedBlogTitle: shopifyArticle?.blog?.title || articleData.blogCategory || "News",
      shopifyWarning: null,
    };
  } catch (err) {
    console.warn(`[ShopifySync] ${shopDomain}:`, err.message);
    return {
      shopifySynced: false,
      shopifyArticle: null,
      resolvedBlogId: articleData.shopifyBlogId || null,
      resolvedBlogHandle: articleData.blogHandle || "news",
      shopifyWarning: err.message,
    };
  }
};

export const createUrlRedirectOnShopify = async (
  shopDomain,
  { path, target } = {}
) => {
  if (!path || !target || path === target) return null;
  const result = await executeShopifyGraphQL(
    shopDomain,
    CREATE_URL_REDIRECT_MUTATION,
    { urlRedirect: { path, target } }
  );

  const payload = result?.data?.urlRedirectCreate;
  if (payload?.userErrors && payload.userErrors.length > 0) {
    const errorMsg = payload.userErrors.map((e) => e.message).join(", ");
    throw new Error(`Shopify Redirect Error: ${errorMsg}`);
  }

  return payload?.urlRedirect || null;
};
