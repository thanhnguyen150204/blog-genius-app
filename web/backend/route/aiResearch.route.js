import crypto from "node:crypto";
import { Router } from "express";
import { optionalShopifySession } from "../middleware/shopifyAuth.middleware.js";
import {
  generateGroundedKeywords,
  isFineTunedKeywordConfigured,
  resolveFineTunedKeywordModel,
} from "../services/keywordResearch.service.js";
import { generateGroundedContentBrief } from "../services/contentBrief.service.js";
import {
  isOpenAiConfigured,
  isGeminiConfigured,
  isResearchLlmConfigured,
  isSerperConfigured,
  resolveOpenAiModels,
  resolveResearchProviderOrder,
} from "../services/researchGrounding.service.js";
import { resolveGeminiModels } from "../services/geminiClient.service.js";

const router = Router();

// In-memory job store and cache for brief generation (prevents Cloudflare/Shopify 100s timeout)
const briefJobs = new Map();
const briefCache = new Map();

// Periodic cleanup of jobs older than 15 minutes
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, job] of briefJobs.entries()) {
    if (now - job.createdAt > 15 * 60 * 1000) {
      briefJobs.delete(id);
    }
  }
}, 60000);
cleanupTimer.unref?.();

async function executeBriefGeneration(jobId, cacheKey, payload) {
  try {
    const data = await generateGroundedContentBrief(payload);
    briefJobs.set(jobId, { status: "completed", data, createdAt: Date.now() });
    if (data?.source !== "deterministic_grounded_fallback") {
      briefCache.set(cacheKey, data);
    }
    console.log(
      `[BriefJob] Job ${jobId} completed via Grounded Pipeline (${data.grounding_provider}).`
    );
  } catch (err) {
    console.error(`[BriefJob] Job ${jobId} failed:`, err.message);
    briefJobs.set(jobId, {
      status: "failed",
      error: err.message || "Brief generation failed. Please try again.",
      createdAt: Date.now(),
    });
  }
}

/**
 * GET /api/ai/research/health
 * Health check for the Dual-Provider (OpenAI GPT + Gemini SDK) Grounded Research Pipeline
 */
router.get("/health", async (req, res) => {
  return res.status(200).json({
    success: true,
    service: "ai_research",
    status: "ok",
    pipeline: "dual_llm_autocomplete_and_serper_brief",
    openai_configured: isOpenAiConfigured(),
    gemini_configured: isGeminiConfigured(),
    llm_configured: isResearchLlmConfigured(),
    finetuned_keyword_configured: isFineTunedKeywordConfigured(),
    serper_configured: isSerperConfigured(),
    provider_order: resolveResearchProviderOrder(),
    models: {
      openai: resolveOpenAiModels(),
      gemini: resolveGeminiModels(),
      finetuned_keyword: resolveFineTunedKeywordModel() || null,
    },
    sources: {
      keywords: [
        "google_autocomplete",
        "openai_gpt_curation",
        "gemini_curation",
        "finetuned_qwen_qlora_fallback",
      ],
      brief_eeat: [
        "serper_google_search",
        "web_article_content_extraction",
        "openalex_academic",
        "wikipedia",
        "shopify_store_context",
      ],
    },
  });
});

/**
 * POST /api/ai/research/keywords
 * Generate real-data-grounded keywords from Google Autocomplete & OpenAI/Gemini curation
 */
router.post("/keywords", async (req, res, next) => {
  try {
    const {
      niche,
      seed_keyword,
      language = "vi",
      count = 12,
      business_desc,
      target_customer,
      provider,
    } = req.body;

    if (!niche || !String(niche).trim()) {
      return res.status(400).json({
        success: false,
        error: "Trường 'niche' (hoặc Topics) là bắt buộc.",
      });
    }

    const data = await generateGroundedKeywords({
      niche: String(niche).trim(),
      seed_keyword: seed_keyword ? String(seed_keyword).trim() : null,
      language: String(language).toLowerCase().startsWith("en") ? "en" : "vi",
      count: Number(count) || 12,
      business_desc: business_desc ? String(business_desc).trim() : null,
      target_customer: target_customer ? String(target_customer).trim() : null,
      provider: provider ? String(provider).trim().toLowerCase() : null,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/research/brief
 * Generate Web-Grounded SEO & GEO Content Brief with verified E-E-A-T citations
 * Returns an asynchronous Job ID immediately (<50ms) to prevent Cloudflare/Shopify timeouts
 */
router.post("/brief", optionalShopifySession, async (req, res, next) => {
  try {
    const {
      primary_keyword,
      selected_keywords,
      niche,
      known_intent,
      language = "vi",
      business_desc,
      target_customer,
      provider,
    } = req.body;

    const cleanSelected = Array.isArray(selected_keywords)
      ? selected_keywords
          .map((item) =>
            typeof item === "string"
              ? { keyword: item.trim(), intent: null }
              : { keyword: String(item?.keyword || "").trim(), intent: item?.intent || null }
          )
          .filter((item) => item.keyword)
      : [];

    const hasPrimary = Boolean(primary_keyword && String(primary_keyword).trim());
    if (!hasPrimary && cleanSelected.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Cần truyền 'primary_keyword' hoặc danh sách 'selected_keywords'.",
      });
    }

    const normalizedLang = String(language).toLowerCase().startsWith("en") ? "en" : "vi";
    const payload = {
      primary_keyword: hasPrimary ? String(primary_keyword).trim() : null,
      selected_keywords: cleanSelected.length > 0 ? cleanSelected : null,
      niche: niche ? String(niche).trim() : null,
      known_intent: known_intent || null,
      language: normalizedLang,
      business_desc: business_desc ? String(business_desc).trim() : null,
      target_customer: target_customer ? String(target_customer).trim() : null,
      shopDomain: req.shopDomain || null,
      provider: provider ? String(provider).trim().toLowerCase() : null,
    };

    const cacheKey = crypto
      .createHash("sha1")
      .update(JSON.stringify(payload))
      .digest("hex");

    if (briefCache.has(cacheKey)) {
      console.log(`[Brief] Cache HIT for hash: ${cacheKey}`);
      return res.status(200).json({
        success: true,
        status: "completed",
        data: briefCache.get(cacheKey),
      });
    }

    const jobId = `brief_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    briefJobs.set(jobId, { status: "processing", createdAt: Date.now() });

    executeBriefGeneration(jobId, cacheKey, payload);

    return res.status(200).json({
      success: true,
      status: "processing",
      jobId,
      message: "Grounded brief generation and E-E-A-T verification in progress",
      estimatedWaitMs: 12000,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/research/brief/status/:jobId
 * Poll the status of a brief generation job
 */
router.get("/brief/status/:jobId", async (req, res) => {
  const { jobId } = req.params;
  const job = briefJobs.get(jobId);

  if (!job) {
    return res.status(404).json({
      success: false,
      status: "not_found",
      error: "Job not found or expired",
    });
  }

  return res.status(200).json({
    success: true,
    status: job.status,
    data: job.data || null,
    error: job.error || null,
  });
});

export default router;
