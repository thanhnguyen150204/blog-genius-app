import { Router } from "express";
import mongoose from "mongoose";
import { verifyShopifySession } from "../middleware/shopifyAuth.middleware.js";
import * as blogService from "../services/blog.service.js";
import * as shopifyGraphqlService from "../services/shopifyGraphql.service.js";
import { compileDraftToHtml } from "../services/audit/htmlAndSchemaParser.helper.js";

const router = Router();

router.use(verifyShopifySession);

router.post("/sync-seo-fix", async (req, res, next) => {
  try {
    const {
      blogId,
      shopifyArticleId,
      postData = {},
      patchPostData = {},
      blocks,
      compiledBodyHtml,
      createRedirect = false,
      oldHandle = "",
      blogHandle = "news",
    } = req.body || {};

    const mergedPostData = { ...postData, ...patchPostData };
    const shouldCompileBody =
      Boolean(compiledBodyHtml) ||
      Array.isArray(blocks) ||
      Boolean(
        patchPostData.enableBreadcrumbSchema ||
          patchPostData.enableSiteNameSchema ||
          patchPostData.enableOrgSchema ||
          patchPostData.enableArticleSchema ||
          patchPostData.embedOrgSchema ||
          patchPostData.sameAs ||
          patchPostData.hasAnswerBlock
      );

    let finalBodyHtml = compiledBodyHtml;
    if (!finalBodyHtml && shouldCompileBody) {
      const compiled = compileDraftToHtml({
        postData: mergedPostData,
        blocks: Array.isArray(blocks) ? blocks : mergedPostData.blocks || [],
        shopDomain: req.shopDomain,
      });
      finalBodyHtml = compiled.articleBodyWithSchemas;
    }

    // 1. Save to MongoDB
    const dbPatch = {};
    if (typeof patchPostData.title === "string") dbPatch.title = patchPostData.title;
    if (typeof patchPostData.seoTitle === "string") dbPatch.metaTitle = patchPostData.seoTitle;
    if (typeof patchPostData.metaDescription === "string") {
      dbPatch.metaDescription = patchPostData.metaDescription;
    }
    if (typeof patchPostData.handle === "string") dbPatch.slug = patchPostData.handle;
    if (typeof patchPostData.author === "string") dbPatch.author = patchPostData.author;
    if (typeof patchPostData.excerpt === "string") dbPatch.excerpt = patchPostData.excerpt;
    if (typeof patchPostData.imageAlt === "string") dbPatch.imageAlt = patchPostData.imageAlt;
    if (typeof patchPostData.featuredImage === "string") {
      dbPatch.featuredImage = patchPostData.featuredImage;
    }
    if (Array.isArray(blocks)) dbPatch.blocks = blocks;
    if (typeof finalBodyHtml === "string" && finalBodyHtml.trim()) {
      dbPatch.bodyHtml = finalBodyHtml;
      dbPatch.content = finalBodyHtml;
    }

    let savedBlog = null;
    if (blogId && mongoose.Types.ObjectId.isValid(blogId)) {
      savedBlog = await blogService
        .updateBlog(req.shopDomain, blogId, dbPatch)
        .catch(() => null);
    }

    // 2. Sync to Shopify Admin GraphQL if linked to a live Shopify Article
    let shopifySynced = false;
    let shopifyArticle = null;
    let shopifyWarning = null;

    if (shopifyArticleId) {
      try {
        const articleInput = {};
        if (typeof patchPostData.title === "string" && patchPostData.title.trim()) {
          articleInput.title = patchPostData.title.trim();
        }
        if (typeof patchPostData.handle === "string" && patchPostData.handle.trim()) {
          articleInput.handle = patchPostData.handle.trim();
        }
        if (typeof patchPostData.author === "string" && patchPostData.author.trim()) {
          articleInput.author = { name: patchPostData.author.trim() };
        }
        if (typeof finalBodyHtml === "string" && finalBodyHtml.trim()) {
          articleInput.body = finalBodyHtml;
        }
        if (typeof patchPostData.excerpt === "string") {
          articleInput.summary = patchPostData.excerpt;
        }
        if (typeof patchPostData.imageAlt === "string" && patchPostData.featuredImage) {
          articleInput.image = {
            url: patchPostData.featuredImage,
            altText: patchPostData.imageAlt,
          };
        }

        if (Object.keys(articleInput).length > 0) {
          shopifyArticle = await shopifyGraphqlService.updateArticleOnShopify(
            req.shopDomain,
            shopifyArticleId,
            articleInput
          );
        }

        if (
          typeof patchPostData.seoTitle === "string" ||
          typeof patchPostData.metaDescription === "string"
        ) {
          await shopifyGraphqlService.setArticleSeoMetafields(
            req.shopDomain,
            shopifyArticleId,
            {
              seoTitle: patchPostData.seoTitle,
              metaDescription: patchPostData.metaDescription,
            }
          );
        }

        if (
          createRedirect &&
          oldHandle &&
          patchPostData.handle &&
          oldHandle !== patchPostData.handle
        ) {
          const cleanBlogHandle = (blogHandle || "news").toLowerCase();
          await shopifyGraphqlService.createUrlRedirectOnShopify(req.shopDomain, {
            path: `/blogs/${cleanBlogHandle}/${oldHandle}`,
            target: `/blogs/${cleanBlogHandle}/${patchPostData.handle}`,
          });
        }

        shopifySynced = true;
      } catch (err) {
        shopifyWarning = err.message;
        console.warn("[SyncSeoFix] Shopify sync warning:", err.message);
      }
    }

    res.status(200).json({
      success: true,
      dbSaved: Boolean(savedBlog),
      blog: savedBlog,
      shopifySynced,
      shopifyArticle,
      shopifyWarning,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const result = await blogService.getBlogs(req.shopDomain, req.query);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const blog = await blogService.getBlogById(req.shopDomain, req.params.id);
    res.status(200).json({ success: true, blog });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const blog = await blogService.createBlog(req.shopDomain, req.body);
    res.status(201).json({ success: true, blog });
  } catch (error) {
    next(error);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const blog = await blogService.updateBlog(
      req.shopDomain,
      req.params.id,
      req.body
    );
    res.status(200).json({ success: true, blog });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    await blogService.deleteBlog(req.shopDomain, req.params.id);
    res.status(200).json({ success: true, message: "Blog post deleted" });
  } catch (error) {
    next(error);
  }
});

export default router;
