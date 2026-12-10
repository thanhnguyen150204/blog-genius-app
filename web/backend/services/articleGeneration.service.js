import * as cheerio from "cheerio";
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
import {
  normalizeOutlineSections,
  isFaqHeadingTitle,
} from "./outline.service.js";
import { generateFeaturedImageService } from "./imageGeneration.service.js";

/**
 * Strip markdown fences or accidental leading heading tags returned by LLM.
 */
function sanitizeSectionHtml(rawText = "") {
  return String(rawText || "")
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/```\s*$/g, "")
    .replace(/^\s*<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>\s*/i, "")
    .trim();
}

function stripTags(html = "") {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Build the sequential Section Chaining execution plan from a normalized H2/H3 outline:
 * - Always prepends a virtual opening Intro section (post title H1 -> Direct Answer Block + intro <p>,
 *   without emitting a duplicate <h1> block into Canvas/Shopify).
 * - Collapses FAQ question H3 items under the FAQ H2 into a single FAQ section (`faqQuestions[]`)
 *   so the FAQ runs in 1 LLM call and maps directly to 1 native `faq-accordion` block + FAQPage schema.
 */
export function buildChainingPlan(normalizedOutline = [], brief = {}) {
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const introTitle = String(
    brief.title || brief.h1_title || brief.primary_keyword || brief.keyword || "Introduction"
  ).trim();

  const plan = [
    {
      id: "sec-0",
      level: "h1",
      title: introTitle,
      description: isVi
        ? "Mở bài trực diện với khối Answer Block 40–60 từ giải đáp nhanh ý định tìm kiếm chính."
        : "Opening 40–60 word Direct Answer Block addressing the primary search intent.",
      isIntro: true,
      isFaqSection: false,
      faqQuestions: [],
    },
  ];

  let insideFaq = false;
  for (let i = 0; i < normalizedOutline.length; i++) {
    const sec = normalizedOutline[i];
    if (sec.level === "h2") {
      // Detect FAQ structurally as well (in case caller passed raw H2 + question H3s directly)
      let childCount = 0;
      let questionChildCount = 0;
      for (let j = i + 1; j < normalizedOutline.length; j++) {
        if (normalizedOutline[j].level !== "h3") break;
        childCount++;
        if (String(normalizedOutline[j].title || "").trim().endsWith("?")) {
          questionChildCount++;
        }
      }
      const hasQuestionChildren = childCount >= 2 && questionChildCount / childCount >= 0.7;
      const isFaq = Boolean(sec.isFaqSection || isFaqHeadingTitle(sec.title) || hasQuestionChildren);
      insideFaq = isFaq;
      plan.push({
        id: sec.id,
        level: "h2",
        title: sec.title,
        description: sec.description || "",
        isIntro: false,
        isFaqSection: isFaq,
        faqQuestions: [],
      });
    } else if (sec.level === "h3") {
      if (insideFaq || sec.isFaqQuestion) {
        const last = plan[plan.length - 1];
        if (last && last.isFaqSection) {
          last.faqQuestions.push(sec.title);
          continue;
        }
      }
      plan.push({
        id: sec.id,
        level: "h3",
        title: sec.title,
        description: sec.description || "",
        isIntro: false,
        isFaqSection: false,
        faqQuestions: [],
      });
    }
  }

  return plan;
}

/**
 * Split overly long paragraphs (> 165 words) cleanly at sentence boundaries
 * to satisfy SEO paragraph_readability (<= 180 words per <p>).
 */
function splitLongParagraphChunks(innerHtml = "", maxWords = 165) {
  const plain = stripTags(innerHtml);
  const words = plain ? plain.split(/\s+/).filter(Boolean) : [];
  if (words.length <= maxWords) {
    return [{ html: innerHtml.trim(), text: plain }];
  }

  // Keep inline tags intact when paragraph is moderately rich; split cleanly on sentence boundaries for plain text
  const hasRichLinks = /<a\b/i.test(innerHtml);
  if (hasRichLinks) {
    const htmlSentences = innerHtml.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ỹ<])/);
    if (htmlSentences.length > 1) {
      const chunks = [];
      let curHtml = "";
      let curWords = 0;
      for (const s of htmlSentences) {
        const sw = stripTags(s).split(/\s+/).filter(Boolean).length;
        if (curWords > 0 && curWords + sw > maxWords) {
          chunks.push({ html: curHtml.trim(), text: stripTags(curHtml) });
          curHtml = s;
          curWords = sw;
        } else {
          curHtml = curHtml ? `${curHtml} ${s}` : s;
          curWords += sw;
        }
      }
      if (curHtml.trim()) {
        chunks.push({ html: curHtml.trim(), text: stripTags(curHtml) });
      }
      if (chunks.length > 0) return chunks;
    }
    return [{ html: innerHtml.trim(), text: plain }];
  }

  const sentences = plain.split(/(?<=[.!?])\s+/);
  const chunks = [];
  let buf = [];
  let count = 0;
  for (const s of sentences) {
    const sw = s.split(/\s+/).filter(Boolean).length;
    if (count > 0 && count + sw > maxWords) {
      const joined = buf.join(" ").trim();
      chunks.push({ html: joined, text: joined });
      buf = [s];
      count = sw;
    } else {
      buf.push(s);
      count += sw;
    }
  }
  if (buf.length > 0) {
    const joined = buf.join(" ").trim();
    chunks.push({ html: joined, text: joined });
  }
  return chunks.length > 0 ? chunks : [{ html: innerHtml.trim(), text: plain }];
}

/**
 * Parse semantic section HTML returned by LLM into native Canvas blocks:
 * - answer-block (opening direct answer summary in sec-1)
 * - paragraph (with both rich html & plain text so links/bold are never escaped)
 * - list (ul/ol -> native bullet/numbered list block)
 * - table (thead/tbody -> native table block with headers + 2D data)
 * - quote (blockquote -> native quote block)
 * - faq-accordion (Q&A pairs inside FAQ section -> triggers FAQPage JSON-LD)
 */
export function parseSectionHtmlToBlocks(
  sectionHtml = "",
  { isIntro = false, isFaq = false, isVi = false, insertAnswerBlock = true, nextId } = {}
) {
  const makeId = typeof nextId === "function" ? nextId : (() => {
    let n = 1;
    return () => `b-${n++}`;
  })();

  const wrapped = `<div id="__root__">${sectionHtml || ""}</div>`;
  const $ = cheerio.load(wrapped);
  const rootChildren = $("#__root__").contents().toArray();
  const blocks = [];

  if (isFaq) {
    const faqItems = [];
    const leftoverParagraphs = [];
    let pendingQuestion = null;

    for (const node of rootChildren) {
      if (node.type !== "tag") continue;
      const tag = (node.tagName || "").toLowerCase();
      const $el = $(node);

      if (tag === "p" || tag === "h3" || tag === "h4") {
        const innerHtml = ($el.html() || "").trim();
        const plain = stripTags(innerHtml);
        if (!plain) continue;

        const strongOnly =
          tag === "h3" ||
          tag === "h4" ||
          ($el.children("strong, b").length === 1 &&
            stripTags($el.children("strong, b").first().html() || "") === plain);

        // Handle single <p> containing both <strong>Question?</strong> and answer text
        if (!strongOnly && $el.children("strong, b").length >= 1) {
          const firstStrong = $el.children("strong, b").first();
          const qText = stripTags(firstStrong.html() || "");
          if (qText && (qText.includes("?") || qText.length <= 140)) {
            const clone = $el.clone();
            clone.children("strong, b").first().remove();
            const ansHtml = (clone.html() || "").replace(/^[\s:–—-]+/, "").trim();
            const ansPlain = stripTags(ansHtml);
            if (ansPlain) {
              faqItems.push({
                question: qText,
                questionHtml: qText,
                answer: ansPlain,
                answerHtml: ansHtml,
              });
              pendingQuestion = null;
              continue;
            }
          }
        }

        if (strongOnly || (plain.endsWith("?") && plain.length <= 160)) {
          pendingQuestion = plain;
        } else if (pendingQuestion) {
          faqItems.push({
            question: pendingQuestion,
            questionHtml: pendingQuestion,
            answer: plain,
            answerHtml: innerHtml,
          });
          pendingQuestion = null;
        } else {
          leftoverParagraphs.push({ html: innerHtml, text: plain });
        }
      } else if (tag === "ul" || tag === "ol") {
        $el.children("li").each((_, li) => {
          const $li = $(li);
          const strong = $li.children("strong, b").first();
          const qText = stripTags(strong.html() || "");
          if (qText) {
            const clone = $li.clone();
            clone.children("strong, b").first().remove();
            const ansHtml = (clone.html() || "").replace(/^[\s:–—-]+/, "").trim();
            const ansPlain = stripTags(ansHtml);
            if (ansPlain) {
              faqItems.push({
                question: qText,
                questionHtml: qText,
                answer: ansPlain,
                answerHtml: ansHtml,
              });
            }
          }
        });
      }
    }

    if (faqItems.length > 0) {
      blocks.push({
        id: makeId(),
        type: "faq-accordion",
        items: faqItems,
        question: faqItems[0].question,
        answer: faqItems[0].answer,
      });
      for (const lp of leftoverParagraphs) {
        blocks.push({
          id: makeId(),
          type: "paragraph",
          html: lp.html,
          text: lp.text,
        });
      }
      return blocks;
    }
    // Fall through to standard element parsing if LLM didn't emit Q&A pairs
  }

  let capturedIntroAnswer = false;

  for (const node of rootChildren) {
    if (node.type === "text") {
      const txt = String(node.data || "").replace(/\s+/g, " ").trim();
      if (txt) {
        blocks.push({ id: makeId(), type: "paragraph", html: txt, text: txt });
      }
      continue;
    }
    if (node.type !== "tag") continue;

    const tag = (node.tagName || "").toLowerCase();
    const $el = $(node);

    if (tag === "p") {
      const innerHtml = ($el.html() || "").trim();
      const plain = stripTags(innerHtml);
      if (!plain) continue;

      if (isIntro && insertAnswerBlock && !capturedIntroAnswer) {
        capturedIntroAnswer = true;
        blocks.push({
          id: makeId(),
          type: "answer-block",
          title: isVi ? "Tóm tắt trả lời nhanh" : "Direct Answer Summary",
          text: plain,
          variantStyle: "left-accent",
          showTitle: true,
        });
        continue;
      }

      const chunks = splitLongParagraphChunks(innerHtml);
      for (const ch of chunks) {
        blocks.push({
          id: makeId(),
          type: "paragraph",
          html: ch.html,
          text: ch.text,
        });
      }
    } else if (tag === "ul" || tag === "ol") {
      const items = $el
        .children("li")
        .map((_, li) => ($(li).html() || "").trim())
        .get()
        .filter((val) => stripTags(val).length > 0);
      if (items.length > 0) {
        blocks.push({
          id: makeId(),
          type: "list",
          style: tag === "ol" ? "numbered" : "bullet",
          items,
        });
      }
    } else if (tag === "table") {
      let headers = $el
        .find("thead tr")
        .first()
        .find("th, td")
        .map((_, cell) => ($(cell).html() || "").trim())
        .get();

      const bodyTrs = $el.find("tbody tr").toArray();
      const allTrs = bodyTrs.length > 0 ? bodyTrs : $el.find("tr").toArray();
      let dataRows = allTrs
        .map((tr) =>
          $(tr)
            .find("td, th")
            .map((_, cell) => ($(cell).html() || "").trim())
            .get()
        )
        .filter((row) => row.some((c) => stripTags(c).length > 0));

      if (headers.length === 0 && dataRows.length > 0) {
        headers = dataRows[0];
        dataRows = dataRows.slice(1);
      }

      const colCount = Math.max(
        headers.length,
        ...dataRows.map((r) => r.length),
        0
      );
      if (colCount > 0) {
        const paddedHeaders = Array.from({ length: colCount }, (_, i) => headers[i] || `Column ${i + 1}`);
        const paddedData = dataRows.map((row) =>
          Array.from({ length: colCount }, (_, i) => row[i] || "")
        );
        blocks.push({
          id: makeId(),
          type: "table",
          headers: paddedHeaders,
          data: paddedData,
          rows: paddedData.length,
          cols: colCount,
          rowCount: paddedData.length,
          colCount,
        });
      }
    } else if (tag === "blockquote") {
      const innerHtml = ($el.html() || "").trim();
      const plain = stripTags(innerHtml);
      if (plain) {
        blocks.push({
          id: makeId(),
          type: "quote",
          html: innerHtml,
          text: plain,
        });
      }
    } else if (/^h[2-4]$/.test(tag)) {
      const plain = stripTags($el.html() || "");
      if (plain) {
        blocks.push({
          id: makeId(),
          type: "heading",
          level: tag,
          text: plain,
        });
      }
    } else {
      // Unwrap wrapper divs/sections into paragraph fallback
      const innerHtml = ($el.html() || "").trim();
      const plain = stripTags(innerHtml);
      if (plain) {
        blocks.push({
          id: makeId(),
          type: "paragraph",
          html: innerHtml,
          text: plain,
        });
      }
    }
  }

  return blocks;
}

/**
 * Build an optional SXO product card or CTA block from selected/brief products.
 */
function buildSxoBlock(brief = {}, makeId) {
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const products =
    Array.isArray(brief.selectedProducts) && brief.selectedProducts.length > 0
      ? brief.selectedProducts
      : Array.isArray(brief.storeProducts) && brief.storeProducts.length > 0
      ? brief.storeProducts
      : [];

  const firstProd = products[0];
  if (firstProd && (firstProd.handle || firstProd.title)) {
    const rawHandle = String(firstProd.handle || "")
      .replace(/^https?:\/\/[^/]+/i, "")
      .replace(/^\/?products\//i, "")
      .replace(/\/.*$/, "")
      .trim();
    if (rawHandle) {
      return {
        id: makeId(),
        type: "product",
        productHandle: rawHandle,
        title: firstProd.title || "Featured Product",
        vendor: firstProd.vendor || "",
        price: firstProd.price || "",
        compareAtPrice: firstProd.compareAtPrice || "",
        imageUrl: firstProd.image || firstProd.imageUrl || "",
        images: Array.isArray(firstProd.images) ? firstProd.images : [],
        variants: Array.isArray(firstProd.variants) ? firstProd.variants : [],
        buttonLabel: isVi ? "Xem sản phẩm" : "View Product",
      };
    }
  }

  const ctaText = String(brief.suggestedCta || "").trim();
  if (ctaText) {
    return {
      id: makeId(),
      type: "button",
      buttonLabel: ctaText.length <= 60 ? ctaText : isVi ? "Khám phá sản phẩm ngay" : "Explore Our Collection",
      url: "/collections/all",
      buttonStyle: "Fill",
      align: "center",
    };
  }
  return null;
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

  const normalizedOutline = normalizeOutlineSections(outline, brief);
  const chainingPlan = buildChainingPlan(normalizedOutline, brief);
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const useGeminiPrimary = providerOrder[0] === "gemini";
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const candidateModels = resolveGeminiModels();
  const cacheTargetModel = process.env.GEMINI_CACHE_MODEL?.trim() || candidateModels[0];
  const tokenTotals = { prompt: 0, output: 0, cached: 0 };
  const usedProviders = new Set();
  const usedModels = new Set();
  const generatedBlocks = [];
  const coveredTitles = [];
  let previousSummary = "";
  let blockCounter = 1;
  let activeCacheName = null;
  let faqStartIndex = -1;

  const makeId = () => `b-${blockCounter++}`;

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
    for (let i = 0; i < chainingPlan.length; i++) {
      const section = chainingPlan[i];
      const isIntro = Boolean(section.isIntro);
      const isFaq = Boolean(!isIntro && section.isFaqSection);

      const prompt = GENERATE_SECTION_PROMPT(section, previousSummary, brief, {
        usingCache: Boolean(activeCacheName),
        coveredTitles,
      });

      // 1. Add H2/H3 heading block to canvas; skip H1 block because Canvas & Shopify already render postData.title as the single page H1
      if (!isIntro) {
        if (isFaq && faqStartIndex === -1) {
          faqStartIndex = generatedBlocks.length;
        }
        generatedBlocks.push({
          id: makeId(),
          type: "heading",
          level: section.level === "h3" ? "h3" : "h2",
          text: section.title,
        });
      }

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
              timeoutMs: 20000,
            })
          : await generateAiContent({
              contents: prompt,
              systemInstruction: SECTION_SYSTEM_INSTRUCTION,
              temperature: 0.7,
              timeoutMs: 35000,
            });

        usedProviders.add(res.provider || "gemini");
        if (res.model) usedModels.add(res.model);
        tokenTotals.prompt += res.usage?.promptTokenCount || 0;
        tokenTotals.output += res.usage?.candidatesTokenCount || 0;
        tokenTotals.cached += res.usage?.cachedContentTokenCount || 0;
        sectionHtml = sanitizeSectionHtml(res.text);
      } catch {
        if (activeCacheName) {
          try {
            const fallbackPrompt = GENERATE_SECTION_PROMPT(section, previousSummary, brief, {
              usingCache: false,
              coveredTitles,
            });
            const res = await generateAiContent({
              contents: fallbackPrompt,
              systemInstruction: SECTION_SYSTEM_INSTRUCTION,
              temperature: 0.7,
              timeoutMs: 35000,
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
        sectionHtml = isVi
          ? `<p>Phân tích chi tiết và các lưu ý thực tiễn về ${section.title}.</p>`
          : `<p>Comprehensive analysis and practical insights regarding ${section.title}.</p>`;
      }

      // 4. Parse HTML into native Canvas blocks (answer-block, paragraph w/ rich html, list, table, quote, faq-accordion)
      const parsedBlocks = parseSectionHtmlToBlocks(sectionHtml, {
        isIntro,
        isFaq,
        isVi,
        insertAnswerBlock: brief.insertSectionSummary !== false,
        nextId: makeId,
      });

      generatedBlocks.push(...parsedBlocks);

      // 5. Update rolling summary for next section
      coveredTitles.push(section.title);
      const plainSummary = stripTags(sectionHtml);
      previousSummary = plainSummary.length > 280
        ? plainSummary.slice(-280).trim()
        : plainSummary;

      if (onProgress) {
        onProgress(i + 1, chainingPlan.length, section.title);
      }
    }
  } finally {
    await deleteGeminiContextCache({ apiKey: geminiApiKey, cacheName: activeCacheName });
  }

  // Insert SXO product card / CTA cleanly before the FAQ section when available
  const hasProductOrCta = generatedBlocks.some(
    (b) => b.type === "product" || b.type === "product-card" || b.type === "button"
  );
  if (!hasProductOrCta) {
    const sxoBlock = buildSxoBlock(brief, makeId);
    if (sxoBlock) {
      if (faqStartIndex >= 0) {
        generatedBlocks.splice(faqStartIndex, 0, sxoBlock);
      } else {
        generatedBlocks.push(sxoBlock);
      }
    }
  }

  logAiModelUsed("Article", {
    provider: [...usedProviders].join(",") || "fallback",
    model: [...usedModels].join(",") || "deterministic",
    elapsedMs: Date.now() - startedAt,
    extra: `sections=${chainingPlan.length} | blocks=${generatedBlocks.length} | tokens=${tokenTotals.prompt}/${tokenTotals.output}`,
  });

  // Auto-generate featured image matching the blog topic only when enabled & no custom image uploaded
  let featuredImage = brief.productImage || null;
  let imagePrompt = brief.featuredImagePrompt || "";
  let imageFallbackUrl = null;
  const shouldGenImage = brief.generateFeaturedImage !== false;

  if (!featuredImage && shouldGenImage) {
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
    normalizedOutline,
    totalSections: chainingPlan.length,
    featuredImage,
    imageFallbackUrl,
    imagePrompt,
  };
}
