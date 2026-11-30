import mongoose from "mongoose";
import * as productRepo from "../repo/product.repo.js";
import {
  executeShopifyGraphQL,
  handleGraphqlRateLimit,
  GET_SHOP_INFO_QUERY,
  GET_STORE_PRODUCTS_QUERY,
  GET_PRODUCT_BY_HANDLE_QUERY,
  GET_STORE_BLOGS_QUERY,
  GET_STORE_AUTHORS_QUERY,
  GET_ALL_STORE_ARTICLES_QUERY,
  GET_SHOPIFY_ARTICLE_BY_ID_QUERY,
  CREATE_SHOPIFY_ARTICLE_MUTATION,
  UPDATE_SHOPIFY_ARTICLE_MUTATION,
  SET_SHOPIFY_METAFIELDS_MUTATION,
  CREATE_URL_REDIRECT_MUTATION,
} from "../../graphql/index.js";

export { executeShopifyGraphQL };

/**
 * 0. GET SHOP INFO VIA SHOPIFY GRAPHQL
 */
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
    imageUrl:
      images[0] ||
      node.featuredImage?.url ||
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&auto=format&fit=crop&q=80",
    imageAlt: node.featuredImage?.altText || node.title,
    images,
    variants,
    inventory: node.totalInventory ?? 10,
  };
};

/**
 * 1. GET PRODUCTS VIA SHOPIFY GRAPHQL & PERSIST IN DB
 */
export const getShopProducts = async (
  shopDomain,
  { limit = 20, query = "" } = {}
) => {
  const variables = {
    first: Math.min(50, Math.max(1, Number(limit) || 20)),
    query: query || null,
  };

  try {
    const result = await executeShopifyGraphQL(
      shopDomain,
      GET_STORE_PRODUCTS_QUERY,
      variables
    );
    const edges = result?.data?.products?.edges || [];
    const mapped = edges.map(({ node }) => mapShopifyProductNode(node)).filter(Boolean);

    if (mapped.length > 0 && mongoose.connection.readyState === 1) {
      productRepo
        .upsertManyProducts(shopDomain, mapped)
        .catch((err) =>
          console.warn("[ProductSync] Failed to persist products list:", err.message)
        );
    }

    return mapped;
  } catch (err) {
    if (mongoose.connection.readyState === 1) {
      const cached = await productRepo.findProductsByShop(shopDomain, {
        limit,
        query,
      });
      if (cached.length > 0) {
        return cached.map((doc) => ({
          ...doc.toObject(),
          id: doc.shopifyProductId || String(doc._id),
        }));
      }
    }
    throw err;
  }
};

/**
 * 1b. GET SINGLE PRODUCT BY HANDLE VIA SHOPIFY GRAPHQL & PERSIST IN DB
 */
export const getShopProductByHandle = async (shopDomain, handle) => {
  if (!handle) return null;

  try {
    const result = await executeShopifyGraphQL(
      shopDomain,
      GET_PRODUCT_BY_HANDLE_QUERY,
      { handle }
    );
    const mapped = mapShopifyProductNode(result?.data?.productByHandle || null);

    if (mapped && mongoose.connection.readyState === 1) {
      await productRepo
        .upsertProduct(shopDomain, mapped)
        .catch((err) =>
          console.warn("[ProductSync] Failed to save product by handle:", err.message)
        );
    }

    return mapped;
  } catch (err) {
    if (mongoose.connection.readyState === 1) {
      const cached = await productRepo.findProductByHandle(shopDomain, handle);
      if (cached) {
        return {
          ...cached.toObject(),
          id: cached.shopifyProductId || String(cached._id),
        };
      }
    }
    throw err;
  }
};

/**
 * 2. GET BLOG CATEGORIES VIA SHOPIFY GRAPHQL
 */
export const getShopBlogs = async (shopDomain) => {
  const result = await executeShopifyGraphQL(shopDomain, GET_STORE_BLOGS_QUERY);
  const edges = result?.data?.blogs?.edges || [];

  return edges.map(({ node }) => ({
    id: node.id,
    title: node.title,
    handle: node.handle,
  }));
};

/**
 * 3. GET ARTICLE AUTHORS VIA SHOPIFY GRAPHQL
 */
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

/**
 * 4. GET ALL STORE ARTICLES VIA SHOPIFY GRAPHQL
 * Paginates up to maxPages (default 10 x 250) with adaptive throttle handling.
 */
export const getAllShopArticles = async (
  shopDomain,
  { limit = 250, query = "", maxPages = 10 } = {}
) => {
  const pageSize = Math.min(250, Math.max(1, Number(limit) || 250));
  const allNodes = [];
  let primaryHost =
    shopDomain || process.env.DEV_SHOP_DOMAIN || "jrstore1910.myshopify.com";
  let source = "dev_mock";
  let authWarning = null;
  let after = null;

  for (let page = 0; page < maxPages; page++) {
    const result = await executeShopifyGraphQL(
      shopDomain,
      GET_ALL_STORE_ARTICLES_QUERY,
      {
        first: pageSize,
        after,
        query: query || null,
      }
    );
    source = result?._source || source;
    authWarning = result?._authWarning || authWarning;

    const shopNode = result?.data?.shop;
    if (shopNode?.primaryDomain?.host || shopNode?.myshopifyDomain) {
      primaryHost = shopNode.primaryDomain?.host || shopNode.myshopifyDomain;
    }

    const articlesConn = result?.data?.articles;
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

  return { articles, primaryHost, source, authWarning };
};

/**
 * 4b. GET SINGLE ARTICLE BY GID VIA SHOPIFY ADMIN GRAPHQL (bypasses storefront lock cleanly via Admin API)
 */
export const getShopArticleById = async (shopDomain, articleId) => {
  if (!articleId) return null;
  const result = await executeShopifyGraphQL(
    shopDomain,
    GET_SHOPIFY_ARTICLE_BY_ID_QUERY,
    { id: String(articleId) }
  );
  const node = result?.data?.article;
  if (!node) return null;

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

/**
 * 5. PUBLISH ARTICLE MUTATION VIA SHOPIFY GRAPHQL
 */
export const publishArticleToShopify = async (shopDomain, articleInput) => {
  const result = await executeShopifyGraphQL(
    shopDomain,
    CREATE_SHOPIFY_ARTICLE_MUTATION,
    { article: articleInput }
  );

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
  { seoTitle, metaDescription } = {}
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
  if (metafields.length === 0) return [];

  const result = await executeShopifyGraphQL(
    shopDomain,
    SET_SHOPIFY_METAFIELDS_MUTATION,
    { metafields }
  );

  const payload = result?.data?.metafieldsSet;
  if (payload?.userErrors && payload.userErrors.length > 0) {
    const errorMsg = payload.userErrors.map((e) => e.message).join(", ");
    throw new Error(`Shopify Metafields Error: ${errorMsg}`);
  }

  return payload?.metafields || [];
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
