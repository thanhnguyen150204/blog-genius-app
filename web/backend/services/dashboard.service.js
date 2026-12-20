import { citationHistory } from "./citationCheck.service.js";
import { findDashboardBlogs, reconcileSchedules } from "../repo/blog.repo.js";
import { getAllShopArticles } from "./shopifyGraphql.service.js";

function matchesPage(scanned, live) {
  try {
    const path = (url) => new URL(url).pathname.replace(/\/$/, "");
    // Shopify can redirect the store domain to a custom storefront domain.
    return path(scanned) === path(live);
  } catch {
    return false;
  }
}

function summarize(local, remote) {
  const post = remote || local;
  const published = post.status?.toLowerCase() === "published";
  const audit = local?.lastAudit;
  const auditedAt = audit?.scannedAt || local?.lastAuditedAt;
  const results = [audit?.seo?.criteriaList, audit?.geo?.criteriaList];
  const scanned = published && audit?.success === true && audit.mode === "url" &&
    results.every((list) => Array.isArray(list) && list.length > 0) &&
    matchesPage(audit.url, post.liveUrl || local?.liveUrl) &&
    Date.parse(auditedAt) >= Math.max(Date.parse(post.publishedAt) || 0, Date.parse(remote?.updatedAt) || 0);
  const failed = scanned ? results.flat().filter((rule) => rule.passed === false && rule.key) : [];
  const critical = failed.filter((rule) => rule.bucket === "common");
  const issues = [...new Set([...critical, ...failed].map((rule) => rule.key))];
  return {
    id: String(local?._id || remote.shopifyArticleId),
    title: post.title,
    image: /^https:\/\//i.test(post.featuredImage || "") ? post.featuredImage : null,
    liveUrl: published ? post.liveUrl || local?.liveUrl || null : null,
    createdAt: post.createdAt || local?.createdAt || null,
    publishedAt: published ? post.publishedAt || local?.publishedAt || null : null,
    scheduledAt: !published && Date.parse(post.publishedAt) > Date.now() ? post.publishedAt : null,
    updatedAt: post.updatedAt || post.createdAt || null,
    scannedAt: scanned ? auditedAt : null,
    seo: scanned ? audit.seo.score ?? null : null,
    geo: scanned ? audit.geo.score ?? null : null,
    state: !published ? "draft" : !scanned ? "unscanned" : issues.length ? "issues" : "passed",
    critical: critical.length > 0,
    issues,
  };
}

export function dashboardRows(saved, shopify) {
  const rows = new Map();
  for (const post of saved) {
    if (/tapita-backup/i.test([post.title, post.handle, post.slug].join(" "))) continue;
    const id = post.shopifyArticleId || String(post._id);
    const previous = rows.get(id)?.local;
    if (!previous || new Date(post.updatedAt) > new Date(previous.updatedAt)) {
      rows.set(id, { local: post });
    }
  }
  for (const remote of shopify.articles) {
    const id = remote.shopifyArticleId;
    rows.set(id, { local: rows.get(id)?.local, remote });
  }
  const complete = shopify.source === "shopify_graphql" && !shopify.hasMore;
  return [...rows.values()]
    .filter(({ local, remote }) => !complete || remote || !local.shopifyArticleId)
    .map(({ local, remote }) => summarize(local, remote));
}

export async function getDashboard(shopDomain) {
  if (!shopDomain) throw new Error("Missing shop domain");
  const [saved, shopify, library, web] = await Promise.all([
    findDashboardBlogs(shopDomain),
    getAllShopArticles(shopDomain, { compact: true })
      .catch(() => ({ articles: [], source: "error" })),
    citationHistory(shopDomain, "library"),
    citationHistory(shopDomain, "web"),
  ]);
  await reconcileSchedules(shopDomain, saved, shopify.articles)
    .catch((error) => console.warn("[Dashboard] Schedule refresh failed", error.message));
  const posts = dashboardRows(saved, shopify);
  const localIds = new Set(saved.map((post) => String(post._id)));
  return {
    posts,
    citations: {
      library, web,
      available: {
        library: posts.some((post) => post.state !== "draft" && localIds.has(post.id)),
        web: saved.some((post) => post.publicPublishedAt && /^https:\/\//.test(post.publicUrl)),
      },
    },
    timeZone: shopify.timeZone,
    coverage: shopify.source !== "shopify_graphql" ? "local" : shopify.hasMore ? "partial" : "full",
  };
}
