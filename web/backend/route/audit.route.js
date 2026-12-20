import { Router } from "express";
import { articleKeywords } from "../../shared/articleKeywords.js";
import mongoose from "mongoose";
import Blog from "../model/blog.model.js";
import { optionalShopifySession } from "../middleware/shopifyAuth.middleware.js";
import { runSeoGeoAudit } from "../services/seoGeoAudit.service.js";
import { fetchDomainSignals } from "../services/audit/robotsAndDomain.helper.js";
import { normalizeInputUrl, isAuditHtml, MAX_AUDIT_HTML_BYTES } from "../../shared/auditInput.js";
import { isPublicTarget } from "../services/audit/auditFetch.js";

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
      html,
      postData,
      blocks,
      focusKeyword = "",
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

    const target = normalizeInputUrl(url);
    if ((url || html !== undefined) && (!target || !isPublicTarget(target))) {
      return res.status(400).json({ success: false, code: "INVALID_URL", message: "Enter a public HTTP or HTTPS URL." });
    }
    if (html !== undefined && (postData || blocks || blogId || shopifyArticleId ||
        !isAuditHtml(html) || Buffer.byteLength(html) > MAX_AUDIT_HTML_BYTES)) {
      return res.status(400).json({ success: false, code: "INVALID_HTML", message: "Provide valid HTML up to 3 MB." });
    }
    if (typeof focusKeyword !== "string" || typeof includeBrokenLinks !== "boolean" ||
        typeof includeCwv !== "boolean" || !["full", "core6"].includes(scoringMode) ||
        (!postData && !["blog", "product", "about", "landing"].includes(pageType))) {
      return res.status(400).json({ success: false, code: "INVALID_OPTIONS", message: "Invalid scan options." });
    }
    const shopDomain = req.shopDomain || "";
    const resolvedShopifyArticleId =
      shopifyArticleId ||
      postData?.shopifyArticleId ||
      (String(blogId || "").startsWith("gid://shopify/Article/") ? String(blogId) : null);

    const scan = new AbortController();
    res.once("close", () => {
      if (!res.writableEnded) scan.abort();
    });
    const auditResult = await runSeoGeoAudit({
      signal: scan.signal,
      url: target,
      html,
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

    if (scan.signal.aborted) return;
    let persistedBlogId = null;
    if (
      auditResult.success && html === undefined &&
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
            focusKeyword: auditResult.focusKeyword,
            url: auditResult.url,
            fallbackNote: auditResult.fallbackNote || null,
            scannedAt: auditResult.scannedAt,
            summary: auditResult.summary,
            seo: auditResult.seo,
            geo: auditResult.geo,
          },
          ...(auditResult.mode === "url" ? {
            liveUrl: auditResult.url,
            themeArticleSchemaUrl: auditResult.summary.themeArticleSchema ? auditResult.url : null,
          } : {}),
          ...(postData?.seoTitle ? { metaTitle: postData.seoTitle } : {}),
          ...(postData?.metaDescription ? { metaDescription: postData.metaDescription } : {}),
          ...(typeof postData?.keyword === "string" ? { keywords: articleKeywords(postData.keyword) } : {}),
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
    if (!res.destroyed) next(error);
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
    if (!normalized || !isPublicTarget(normalized)) {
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
