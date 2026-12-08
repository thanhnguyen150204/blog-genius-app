
import {
    SECTION_SYSTEM_INSTRUCTION,
    GENERATE_SECTION_CACHE_CONTEXT,
    GENERATE_SECTION_PROMPT,
} from "../../graphql/constants/prompts/sectionPrompts.js";
import {
    resolveGeminiModels,
    resolvePrimaryProviderOrder,
    generateAiContent,
    generateGeminiContent,
    tryCreateGeminiContextCache,
    deleteGeminiContextCache,
    logAiModelUsed,
} from "./geminiClient.service.js";
import { generateFeaturedImageService } from "./imageGeneration.service.js";

/**
 * Strip markdown wrappers or accidental leading heading tags returned by LLM.
 */
function sanitizeSectionHtml(rawText = "") {
    return String(rawText || "")
        .replace(/^```html\s*/i, "")
        .replace(/```$/g, "")
        .replace(/^\s*<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>\s*/i, "")
        .trim();
}

/**
 * Service to execute sequential Section Chaining (OpenAI GPT-6.2 Sol first, Gemini + Context Cache fallback)
 */
export async function generateArticleService({ brief = {}, outline = [], onProgress = null }) {
    const startedAt = Date.now();
    const providerOrder = resolvePrimaryProviderOrder();
    if (providerOrder.length === 0) {
        throw new Error("Neither OPENAI_API_KEY nor GEMINI_API_KEY is configured in backend environment variables.");
    }

    if (!outline || outline.length === 0) {
        throw new Error("Article outline is required to generate content.");
    }

    const useGeminiPrimary = providerOrder[0] === "gemini";
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    const candidateModels = resolveGeminiModels();
    const cacheTargetModel = process.env.GEMINI_CACHE_MODEL?.trim() || candidateModels[0];
    const tokenTotals = { prompt: 0, output: 0, cached: 0 };
    const usedProviders = new Set();
    const usedModels = new Set();
    const generatedBlocks = [];
    let previousSummary = "";
    let blockCounter = 1;
    let activeCacheName = null;

    // Use Gemini explicit context caching only when Gemini is primary
    if (useGeminiPrimary && geminiApiKey) {
        const cacheAttempt = await tryCreateGeminiContextCache({
            apiKey: geminiApiKey,
            model: cacheTargetModel,
            displayName: `article-${Date.now()}`,
            systemInstruction: SECTION_SYSTEM_INSTRUCTION,
            contents: [{ role: "user", parts: [{ text: GENERATE_SECTION_CACHE_CONTEXT(brief) }] }],
            ttl: "600s",
        });

        if (cacheAttempt.cacheName) {
            activeCacheName = cacheAttempt.cacheName;
        }
    }

    try {
        for (let i = 0; i < outline.length; i++) {
            const section = outline[i];
            const prompt = GENERATE_SECTION_PROMPT(section, previousSummary, brief, {
                usingCache: Boolean(activeCacheName),
            });

            // 1. Add heading block to canvas
            generatedBlocks.push({
                id: `b-${blockCounter++}`,
                type: "heading",
                level: section.level ? section.level.toLowerCase() : "h2",
                text: section.title,
            });

            // 2. Generate section HTML via OpenAI GPT-6.2 Sol first (or Gemini cache if Gemini is primary)
            let sectionHtml = "";
            try {
                const res = activeCacheName
                    ? await generateGeminiContent({
                          apiKey: geminiApiKey,
                          models: [cacheTargetModel],
                          contents: prompt,
                          cachedContent: activeCacheName,
                          temperature: 0.7,
                          timeoutMs: 15000,
                      })
                    : await generateAiContent({
                          contents: prompt,
                          systemInstruction: SECTION_SYSTEM_INSTRUCTION,
                          temperature: 0.7,
                          timeoutMs: 30000,
                      });

                usedProviders.add(res.provider || "gemini");
                if (res.model) usedModels.add(res.model);
                tokenTotals.prompt += res.usage?.promptTokenCount || 0;
                tokenTotals.output += res.usage?.candidatesTokenCount || 0;
                tokenTotals.cached += res.usage?.cachedContentTokenCount || 0;
                sectionHtml = sanitizeSectionHtml(res.text);
            } catch (err) {
                // Retry uncached through full dual-provider chain when explicit cache fails
                if (activeCacheName) {
                    try {
                        const fallbackPrompt = GENERATE_SECTION_PROMPT(section, previousSummary, brief, {
                            usingCache: false,
                        });
                        const res = await generateAiContent({
                            contents: fallbackPrompt,
                            systemInstruction: SECTION_SYSTEM_INSTRUCTION,
                            temperature: 0.7,
                            timeoutMs: 30000,
                        });
                        usedProviders.add(res.provider || "openai");
                        if (res.model) usedModels.add(res.model);
                        tokenTotals.prompt += res.usage?.promptTokenCount || 0;
                        tokenTotals.output += res.usage?.candidatesTokenCount || 0;
                        tokenTotals.cached += res.usage?.cachedContentTokenCount || 0;
                        sectionHtml = sanitizeSectionHtml(res.text);
                    } catch {
                        // Fall through to deterministic section placeholder
                    }
                }
            }

            // 3. Fallback text if all models fail
            if (!sectionHtml) {
                sectionHtml = `<p>Comprehensive analysis and practical insights regarding ${section.title}.</p>`;
            }

            // 4. Convert section HTML into Canvas paragraph blocks
            const paragraphs = sectionHtml
                .split(/<\/p>/i)
                .map((p) => p.replace(/<p[^>]*>/i, "").trim())
                .filter(Boolean);

            paragraphs.forEach((pText) => {
                generatedBlocks.push({
                    id: `b-${blockCounter++}`,
                    type: "paragraph",
                    text: pText,
                });
            });

            // 5. Update rolling summary for next section (first 250 characters)
            previousSummary = sectionHtml.replace(/<[^>]*>/g, " ").slice(0, 250).trim();

            if (onProgress) {
                onProgress(i + 1, outline.length, section.title);
            }
        }
    } finally {
        await deleteGeminiContextCache({ apiKey: geminiApiKey, cacheName: activeCacheName });
    }

    logAiModelUsed("Article", {
        provider: [...usedProviders].join(",") || "fallback",
        model: [...usedModels].join(",") || "deterministic",
        elapsedMs: Date.now() - startedAt,
        extra: `sections=${outline.length} | tokens=${tokenTotals.prompt}/${tokenTotals.output}`,
    });

    // Auto-generate featured image matching the blog topic if user did not upload one
    let featuredImage = brief.productImage || null;
    let imagePrompt = brief.featuredImagePrompt || "";
    let imageFallbackUrl = null;

    if (!featuredImage) {
        try {
            const imgData = await generateFeaturedImageService({
                title: brief.title || brief.keyword,
                keyword: brief.keyword,
                userPrompt: brief.featuredImagePrompt,
            });
            featuredImage = imgData.imageUrl;
            imageFallbackUrl = imgData.fallbackUrl;
            imagePrompt = imgData.prompt;
        } catch (e) {
            console.error("Auto image generation error:", e);
        }
    }

    return {
        blocks: generatedBlocks,
        totalSections: outline.length,
        featuredImage,
        imageFallbackUrl,
        imagePrompt,
    };
}