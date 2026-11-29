import { Router } from "express";
import mongoose from "mongoose";
import Blog from "../model/blog.model.js";
import { optionalShopifySession } from "../middleware/shopifyAuth.middleware.js";
import { runSeoGeoAudit } from "../services/seoGeoAudit.service.js";
import { fetchDomainSignals } from "../services/audit/robotsAndDomain.helper.js";
import { normalizeInputUrl } from "../services/audit/htmlAndSchemaParser.helper.js";

const router = Router();

router.use(optionalShopifySession);

/**
 * POST /api/audit/scan
 * Scans either a live URL (`url`) or editor draft (`postData`, `blocks`) for SEO & GEO scores.
 */
router.post("/scan", async (req, res, next) => {
  try {
    const {
      url,
      postData,
      blocks,
      focusKeyword,
      pageType = "blog",
      blogId = null,
      shopifyArticleId = null,
      scoringMode = "full",
      includeBrokenLinks = true,
      includeCwv = false,
    } = req.body || {};

    if (!url && !postData && !Array.isArray(blocks)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a target url or article postData/blocks to audit.",
      });
    }

    const shopDomain = req.shopDomain || "";
    const resolvedShopifyArticleId =
      shopifyArticleId ||
      postData?.shopifyArticleId ||
      (String(blogId || "").startsWith("gid://shopify/Article/") ? String(blogId) : null);

    const auditResult = await runSeoGeoAudit({
      url,
      postData,
      blocks,
      focusKeyword,
      pageType,
      shopDomain,
      blogId,
      scoringMode,
      includeBrokenLinks,
      includeCwv,
    });

    let persistedBlogId = null;
    if (
      auditResult.success &&
      mongoose.connection.readyState === 1
    ) {
      try {
        const auditUpdate = {
          seoScore: auditResult.seo.score,
          geoScore: auditResult.geo.score,
          lastAuditedAt: new Date(),
          lastAudit: {
            success: true,
            mode: auditResult.mode,
            url: auditResult.url,
            fallbackNote: auditResult.fallbackNote || null,
            scannedAt: auditResult.scannedAt,
            summary: auditResult.summary,
            seo: auditResult.seo,
            geo: auditResult.geo,
          },
          ...(url ? { liveUrl: auditResult.url } : {}),
          ...(postData?.seoTitle ? { metaTitle: postData.seoTitle } : {}),
          ...(postData?.metaDescription ? { metaDescription: postData.metaDescription } : {}),
          ...(postData?.keyword ? { keywords: [postData.keyword] } : {}),
          ...(Array.isArray(blocks) && blocks.length > 0 ? { blocks } : {}),
        };

        const isMongoId = blogId && /^[0-9a-fA-F]{24}$/.test(String(blogId));
        if (isMongoId) {
          const filter = shopDomain
            ? { _id: blogId, shopId: shopDomain }
            : { _id: blogId };
          const updated = await Blog.findOneAndUpdate(
            filter,
            { $set: auditUpdate },
            { new: true }
          );
          if (updated) persistedBlogId = String(updated._id);
        } else if (resolvedShopifyArticleId && shopDomain) {
          const rawHandle = (postData?.handle || postData?.title || "article")
            .toLowerCase()
            .replace(/[^\w\s-]/g, "")
            .replace(/[\s_-]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60);
          const uniqueSlug = `${rawHandle || "article"}-${resolvedShopifyArticleId.split("/").pop()}`;
          const updated = await Blog.findOneAndUpdate(
            { shopId: shopDomain, shopifyArticleId: resolvedShopifyArticleId },
            {
              $set: auditUpdate,
              $setOnInsert: {
                shopId: shopDomain,
                shopifyArticleId: resolvedShopifyArticleId,
                slug: uniqueSlug,
                title: postData?.title || auditResult.summary?.title || "Untitled Article",
                content: postData?.bodyHtml || "<p></p>",
                shopifyBlogId: postData?.shopifyBlogId || null,
                status:
                  String(postData?.status || "").toLowerCase() === "published"
                    ? "published"
                    : "draft",
                author: postData?.author || "Default (Store Default)",
                featuredImage: postData?.featuredImage || null,
              },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );
          if (updated) persistedBlogId = String(updated._id);
        }
      } catch (dbErr) {
        console.warn("[Audit] Could not persist audit scores to Blog:", dbErr.message);
      }
    }

    return res.status(200).json({
      ...auditResult,
      ...(persistedBlogId ? { persistedBlogId } : {}),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/audit/domain-signals?url=https://example.com/blogs/news/post
 * Quickly checks domain-level robots.txt (Search & AI crawlers), llms.txt, and favicon.
 */
router.get("/domain-signals", async (req, res, next) => {
  try {
    const rawUrl = req.query.url || req.query.domain;
    const normalized = normalizeInputUrl(rawUrl);
    if (!normalized) {
      return res.status(400).json({
        success: false,
        message: "Valid url or domain query parameter is required.",
      });
    }
    const parsed = new URL(normalized);
    const domainSignals = await fetchDomainSignals(parsed.origin, parsed.pathname);
    return res.status(200).json({
      success: true,
      origin: parsed.origin,
      pathname: parsed.pathname,
      ...domainSignals,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
