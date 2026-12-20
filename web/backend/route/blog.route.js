import { Router } from "express";
import { articleKeywords } from "../../shared/articleKeywords.js";
import mongoose from "mongoose";
import { verifyShopifySession } from "../middleware/shopifyAuth.middleware.js";
import { runCitationCheck } from "../services/citationCheck.service.js";
import { getDashboard } from "../services/dashboard.service.js";
import * as blogService from "../services/blog.service.js";
import * as blogRepo from "../repo/blog.repo.js";
import * as authorService from "../services/author.service.js";
import * as shopifyGraphqlService from "../services/shopifyGraphql.service.js";
import { publishBlogToPublicSite } from "../services/publicBlogDeploy.service.js";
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
        patchPostData.enableBreadcrumbSchema !== undefined ||
          patchPostData.enableSiteNameSchema !== undefined ||
          patchPostData.enableOrgSchema !== undefined ||
          patchPostData.enableArticleSchema !== undefined ||
          patchPostData.embedOrgSchema !== undefined ||
          patchPostData.sameAs !== undefined ||
          patchPostData.hasAnswerBlock !== undefined ||
          patchPostData.hasFaqSchema !== undefined ||
          patchPostData.updatedAt !== undefined ||
          patchPostData.author !== undefined ||
          patchPostData.authorId !== undefined ||
          patchPostData.authorProfile !== undefined
      );

    const resolvedAuthor = await authorService
      .resolveAuthorProfileForBlog(req.shopDomain, mergedPostData)
      .catch(() => null);

    let finalBodyHtml = compiledBodyHtml;
    if ((Array.isArray(blocks) && blocks.length > 0) || (!finalBodyHtml && shouldCompileBody)) {
      const compiled = compileDraftToHtml({
        postData: mergedPostData,
        blocks: Array.isArray(blocks) ? blocks : mergedPostData.blocks || [],
        shopDomain: req.shopDomain,
        authorProfile: resolvedAuthor,
      });
      finalBodyHtml = compiled.articleBodyWithSchemas;
    }

    const dbPatch = {};
    if (typeof mergedPostData.keyword === "string") dbPatch.keywords = articleKeywords(mergedPostData.keyword);
    if (typeof patchPostData.title === "string") dbPatch.title = patchPostData.title;
    if (typeof patchPostData.seoTitle === "string") dbPatch.metaTitle = patchPostData.seoTitle;
    if (typeof patchPostData.metaDescription === "string") {
      dbPatch.metaDescription = patchPostData.metaDescription;
    }
    if (typeof patchPostData.handle === "string") {
      dbPatch.slug = patchPostData.handle;
      dbPatch.handle = patchPostData.handle;
    }
    if (typeof patchPostData.author === "string") dbPatch.author = patchPostData.author;
    if (patchPostData.authorId !== undefined) {
      dbPatch.authorId =
        patchPostData.authorId && mongoose.Types.ObjectId.isValid(patchPostData.authorId)
          ? patchPostData.authorId
          : null;
    } else if (resolvedAuthor?._id) {
      dbPatch.authorId = resolvedAuthor._id;
    }
    if (patchPostData.authorProfile !== undefined) {
      dbPatch.authorProfile = patchPostData.authorProfile;
    } else if (resolvedAuthor) {
      dbPatch.authorProfile = resolvedAuthor;
    }
    if (typeof patchPostData.excerpt === "string") dbPatch.excerpt = patchPostData.excerpt;
    if (typeof patchPostData.imageAlt === "string") dbPatch.imageAlt = patchPostData.imageAlt;
    if (typeof patchPostData.featuredImage === "string") {
      dbPatch.featuredImage = patchPostData.featuredImage;
    }
    if (Array.isArray(patchPostData.internalLinks)) {
      dbPatch.internalLinks = patchPostData.internalLinks;
    }
    if (Array.isArray(patchPostData.sameAs)) {
      dbPatch.sameAs = patchPostData.sameAs;
    }
    if (typeof patchPostData.enableArticleSchema === "boolean") {
      dbPatch.enableArticleSchema = patchPostData.enableArticleSchema;
    }
    if (typeof patchPostData.enableBreadcrumbSchema === "boolean") {
      dbPatch.enableBreadcrumbSchema = patchPostData.enableBreadcrumbSchema;
    }
    if (typeof patchPostData.enableSiteNameSchema === "boolean") {
      dbPatch.enableSiteNameSchema = patchPostData.enableSiteNameSchema;
    }
    if (typeof patchPostData.enableOrgSchema === "boolean") {
      dbPatch.enableOrgSchema = patchPostData.enableOrgSchema;
    } else if (typeof patchPostData.embedOrgSchema === "boolean") {
      dbPatch.enableOrgSchema = patchPostData.embedOrgSchema;
    }
    if (typeof patchPostData.enableOgTags === "boolean") {
      dbPatch.enableOgTags = patchPostData.enableOgTags;
    }
    if (typeof patchPostData.hasFaqSchema === "boolean") {
      dbPatch.hasFaqSchema = patchPostData.hasFaqSchema;
    }
    if (typeof patchPostData.hasAnswerBlock === "boolean") {
      dbPatch.hasAnswerBlock = patchPostData.hasAnswerBlock;
    }
    if (typeof patchPostData.updatedAt === "string") {
      dbPatch.updatedAt = new Date(patchPostData.updatedAt);
    }
    if (Array.isArray(blocks)) dbPatch.blocks = blocks;
    if (typeof finalBodyHtml === "string" && finalBodyHtml.trim()) {
      dbPatch.bodyHtml = finalBodyHtml;
      dbPatch.content = finalBodyHtml;
    }

    let savedBlog = null;
    let targetMongoId =
      blogId && mongoose.Types.ObjectId.isValid(blogId) ? blogId : null;
    if (!targetMongoId) {
      const lookupShopifyId =
        shopifyArticleId ||
        (String(blogId || "").startsWith("gid://shopify/Article/") ? blogId : "");
      if (lookupShopifyId) {
        const matched = await blogRepo
          .findBlogByShopifyArticleId(req.shopDomain, lookupShopifyId)
          .catch(() => null);
        if (matched?._id) {
          targetMongoId = String(matched._id);
        }
      }
    }
    if (targetMongoId) {
      savedBlog = await blogService
        .updateBlog(req.shopDomain, targetMongoId, dbPatch)
        .catch(() => null);
    }
    if (savedBlog?.bodyHtml && shouldCompileBody) finalBodyHtml = savedBlog.bodyHtml;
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
          articleInput.body = savedBlog && savedBlog.shopifyArticleId === shopifyArticleId
            ? shopifyGraphqlService.bodyForShopify(savedBlog, finalBodyHtml)
            : finalBodyHtml;
        }
        if (typeof patchPostData.excerpt === "string") {
          articleInput.summary = patchPostData.excerpt;
        }
        if (
          typeof patchPostData.imageAlt === "string" &&
          patchPostData.featuredImage &&
          /^https?:\/\//i.test(patchPostData.featuredImage.trim())
        ) {
          articleInput.image = {
            url: patchPostData.featuredImage.trim(),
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
          typeof patchPostData.metaDescription === "string" ||
          resolvedAuthor ||
          patchPostData.author !== undefined ||
          patchPostData.authorProfile !== undefined
        ) {
          const authorMetaPayload =
            resolvedAuthor ||
            (patchPostData.authorProfile?.name
              ? patchPostData.authorProfile
              : mergedPostData.author
              ? { name: mergedPostData.author }
              : null);
          await shopifyGraphqlService.setArticleSeoMetafields(
            req.shopDomain,
            shopifyArticleId,
            {
              seoTitle: patchPostData.seoTitle,
              metaDescription: patchPostData.metaDescription,
              authorProfile: authorMetaPayload,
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

router.get("/theme-article-schema-info", async (req, res, next) => {
  try {
    const info = await shopifyGraphqlService.inspectMainThemeArticleSchema(
      req.shopDomain
    );
    res.status(200).json({ success: true, ...info });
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

router.post("/dashboard/citations", async (req, res) => {
  try {
    const history = await runCitationCheck(req.shopDomain, req.body);
    res.set("Cache-Control", "private, no-store").json({ history });
  } catch (error) {
    const known = ["NO_SHOP", "INVALID_INPUT", "BUSY", "NO_ARTICLES", "NO_PUBLIC_URL",
      "INVALID_RESULT", "NOT_CONFIGURED", "SEARCH_FAILED"].includes(error.code);
    res.status(known ? error.status : 502).json({ code: known ? error.code : "CHECK_FAILED" });
  }
});

router.get("/dashboard", async (req, res, next) => {
  try {
    const data = await getDashboard(req.shopDomain);
    res.set("Cache-Control", "private, no-store").json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const id = req.params.id;
    if (/^gid:\/\/shopify\/Article\/\d+$/.test(id)) {
      const article = await shopifyGraphqlService.getShopArticleById(req.shopDomain, id);
      if (!article) return res.status(404).json({ success: false });
      return res.json({ success: true, blog: { ...article, id, metaTitle: article.seoTitle } });
    }
    const blog = await blogService.getBlogById(req.shopDomain, id);
    res.status(200).json({ success: true, blog });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { skipShopifySync, createRedirect, ...blogPayload } = req.body || {};
    const result = await blogService.createAndSyncBlog(
      req.shopDomain,
      blogPayload,
      {
        syncToShopify: skipShopifySync !== true,
        createRedirect: Boolean(createRedirect),
      }
    );
    res.status(201).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const { skipShopifySync, createRedirect, ...blogPayload } = req.body || {};
    const result = await blogService.updateAndSyncBlog(
      req.shopDomain,
      req.params.id,
      blogPayload,
      {
        syncToShopify: skipShopifySync !== true,
        createRedirect: Boolean(createRedirect),
      }
    );
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/sync-shopify", async (req, res, next) => {
  try {
    const result = await blogService.syncExistingBlogToShopify(
      req.shopDomain,
      req.params.id
    );
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/publish-public", async (req, res, next) => {
  try {
    const blog = await blogService.getBlogById(req.shopDomain, req.params.id);
    const deployRes = await publishBlogToPublicSite(blog, req.shopDomain);
    const updatedBlog = await blogRepo.savePublicPublication(req.shopDomain, blog._id, deployRes);
    if (!updatedBlog?.publicUrl || updatedBlog.publicUrl !== deployRes.publicUrl || !updatedBlog.publicPublishedAt) {
      return res.status(409).json({
        success: false,
        message: "The web upload finished, but the public URL could not be saved to this article.",
      });
    }
    res.status(200).json({
      success: true,
      publicUrl: updatedBlog.publicUrl,
      publicPublishedAt: updatedBlog.publicPublishedAt,
      blog: updatedBlog,
    });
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
