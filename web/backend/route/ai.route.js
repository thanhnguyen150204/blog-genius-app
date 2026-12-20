import { Router } from "express";
import { validateProviderApiKey } from "../services/aiValidation.service.js";
import { generateOutlineService } from "../services/outline.service.js";
import { generateArticleService } from "../services/articleGeneration.service.js";
import { generateFeaturedImageService } from "../services/imageGeneration.service.js";
import { generateTitleService } from "../services/titleGeneration.service.js";
import {
  generateGeoFixSuggestion,
  detectArticleLanguage,
} from "../services/geoFixAi.service.js";
import { getAiUsageSummary } from "../services/aiUsage.service.js";
import { withAiShopContext } from "../middleware/shopifyAuth.middleware.js";
const router = Router();

router.post("/validate-key", async (req, res, next) => {
  try {
    const { provider, apiKey } = req.body;
    if (!provider || !apiKey) {
      return res.status(400).json({
        success: false,
        valid: false,
        error: "Provider and apiKey are required",
      });
    }

    const result = await validateProviderApiKey(provider, apiKey);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

router.use(withAiShopContext);

router.get("/usage", async (req, res, next) => {
  try {
    const usage = await getAiUsageSummary(req.shopDomain);
    res.set("Cache-Control", "private, no-store").json({ success: true, usage });
  } catch (error) {
    next(error);
  }
});

router.post("/generate-title", async (req, res, next) => {
  try {
    const {
      keyword,
      secondaryKeywords,
      language,
      toneOfVoice,
      mode,
      currentTitle,
      contentSummary,
      count,
    } = req.body || {};

    if (!String(keyword || "").trim() && !String(currentTitle || "").trim()) {
      return res.status(400).json({
        success: false,
        error: "Keyword or currentTitle is required to generate title.",
      });
    }

    const result = await generateTitleService({
      keyword,
      secondaryKeywords,
      language,
      toneOfVoice,
      mode,
      currentTitle,
      contentSummary,
      count,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/generate-outline", async (req, res, next) => {
  try {
    const { brief } = req.body || {};
    const hasTopic = Boolean(
      brief && (brief.keyword || brief.primary_keyword || brief.title)
    );
    if (!hasTopic) {
      return res.status(400).json({
        success: false,
        error: "Brief payload with primary keyword or title is required.",
      });
    }
    const outline = await generateOutlineService({
      ...brief,
      keyword: brief.keyword || brief.primary_keyword || brief.title,
    });
    return res.status(200).json({
      success: true,
      outline,
    });
  } catch (error) {
    next(error);
  }
});

const buildArticleResponse = (result) => ({
  success: true,
  blocks: result.blocks,
  normalizedOutline: result.normalizedOutline,
  totalSections: result.totalSections,
  autoMetaDescription: result.autoMetaDescription || "",
  featuredImage: result.featuredImage,
  imageFallbackUrl: result.imageFallbackUrl,
  imagePrompt: result.imagePrompt,
  imageAltText: result.imageAltText || "",
});

router.post("/generate-article", async (req, res, next) => {
  const { brief, outline, stream } = req.body || {};
  if (!brief || !brief.keyword) {
    return res.status(400).json({
      success: false,
      error: "Brief with primary keyword is required.",
    });
  }
  if (outline != null && !Array.isArray(outline)) {
    return res.status(400).json({
      success: false,
      error: "Outline must be an array when supplied.",
    });
  }

  const wantsStream =
    stream === true ||
    String(req.headers?.accept || "").includes("application/x-ndjson");

  if (!wantsStream) {
    try {
      const result = await generateArticleService({ brief, outline });
      return res.status(200).json(buildArticleResponse(result));
    } catch (error) {
      return next(error);
    }
  }

  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const writeEvent = (payload) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`${JSON.stringify(payload)}\n`);
  };

  try {
    const result = await generateArticleService({
      brief,
      outline,
      onProgress: (progress) => {
        writeEvent({ type: "progress", ...progress });
      },
    });
    writeEvent({ type: "result", ...buildArticleResponse(result) });
  } catch (error) {
    writeEvent({
      type: "error",
      success: false,
      message: error?.message || "Failed to generate article.",
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

router.post("/generate-featured-image", async (req, res, next) => {
  try {
    const {
      title,
      keyword,
      prompt,
      featuredImagePrompt,
      imageAltText,
      mediaRecommendations,
      excludeUrls,
    } = req.body || {};
    const result = await generateFeaturedImageService({
      title,
      keyword,
      userPrompt: prompt,
      featuredImagePrompt,
      imageAltText,
      mediaRecommendations,
      excludeUrls,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/geo-fix", async (req, res, next) => {
  try {
    const { ruleKey, title, keyword, language, blocks, content, headings } =
      req.body || {};
    if (!ruleKey) {
      return res.status(400).json({
        success: false,
        error: "ruleKey is required",
      });
    }
    const result = await generateGeoFixSuggestion({
      ruleKey,
      title,
      keyword,
      language,
      blocks,
      content,
      headings,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/detect-language", async (req, res, next) => {
  try {
    const { blogId, title, sampleText, blocks, content } = req.body || {};
    const result = await detectArticleLanguage({
      blogId,
      title,
      sampleText,
      blocks,
      content,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
