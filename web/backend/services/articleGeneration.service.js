
import {
    SECTION_SYSTEM_INSTRUCTION,
    GENERATE_SECTION_CACHE_CONTEXT,
    GENERATE_SECTION_PROMPT,
} from "../../graphql/constants/prompts/sectionPrompts.js";
import {
    resolveGeminiModels,
    generateGeminiContent,
    tryCreateGeminiContextCache,
    deleteGeminiContextCache,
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
 * Service to execute sequential Section Chaining with rolling context via @google/genai SDK
 */
export async function generateArticleService({ brief = {}, outline = [], onProgress = null }) {
    const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not configured in backend environment variables.");
    }

    if (!outline || outline.length === 0) {
        throw new Error("Article outline is required to generate content.");
    }

    const candidateModels = resolveGeminiModels();
    const cacheTargetModel = process.env.GEMINI_CACHE_MODEL?.trim() || candidateModels[0];
    const tokenTotals = { prompt: 0, output: 0, cached: 0 };
    const generatedBlocks = [];
    let previousSummary = "";
    let blockCounter = 1;
    let activeCacheName = null;

    // Attempt explicit context caching once before loop; falls back smoothly if unsupported or below token floor
    const cacheAttempt = await tryCreateGeminiContextCache({
        apiKey,
        model: cacheTargetModel,
        displayName: `article-${Date.now()}`,
        systemInstruction: SECTION_SYSTEM_INSTRUCTION,
        contents: [{ role: "user", parts: [{ text: GENERATE_SECTION_CACHE_CONTEXT(brief) }] }],
        ttl: "600s",
    });

    if (cacheAttempt.cacheName) {
        activeCacheName = cacheAttempt.cacheName;
        console.info(`[ArticleGen] Explicit cache created (${cacheAttempt.model}): ${activeCacheName}`);
    } else {
        console.info(`[ArticleGen] Explicit cache skipped (${cacheAttempt.reason}); running full prompt on ${candidateModels[0]}.`);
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

            // 2. Call Gemini via official @google/genai service (gemini-4-hydrogen first + fallback)
            let sectionHtml = "";
            try {
                const { text, usage } = await generateGeminiContent({
                    apiKey,
                    models: activeCacheName ? [cacheAttempt.model] : candidateModels,
                    contents: prompt,
                    cachedContent: activeCacheName || undefined,
                    temperature: 0.7,
                    timeoutMs: 15000,
                });

                tokenTotals.prompt += usage.promptTokenCount || 0;
                tokenTotals.output += usage.candidatesTokenCount || 0;
                tokenTotals.cached += usage.cachedContentTokenCount || 0;
                sectionHtml = sanitizeSectionHtml(text);
            } catch (err) {
                // If an active explicit cache call failed mid-run, retry uncached across full candidate chain
                if (activeCacheName) {
                    try {
                        const fallbackPrompt = GENERATE_SECTION_PROMPT(section, previousSummary, brief, {
                            usingCache: false,
                        });
                        const { text, usage } = await generateGeminiContent({
                            apiKey,
                            models: candidateModels,
                            contents: fallbackPrompt,
                            temperature: 0.7,
                            timeoutMs: 30000,
                        });
                        tokenTotals.prompt += usage.promptTokenCount || 0;
                        tokenTotals.output += usage.candidatesTokenCount || 0;
                        tokenTotals.cached += usage.cachedContentTokenCount || 0;
                        sectionHtml = sanitizeSectionHtml(text);
                    } catch (fallbackErr) {
                        console.warn(`[ArticleGen] Section ${i + 1} failed after fallback:`, fallbackErr.message);
                    }
                } else {
                    console.warn(`[ArticleGen] Section ${i + 1} failed:`, err.message);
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
        await deleteGeminiContextCache({ apiKey, cacheName: activeCacheName });
    }

    console.info(
        `[ArticleGen] ${outline.length} sections | tokens in=${tokenTotals.prompt} (cached=${tokenTotals.cached}), out=${tokenTotals.output}`
    );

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