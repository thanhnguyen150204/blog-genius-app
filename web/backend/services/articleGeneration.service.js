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

const GENERIC_ANCHOR_TEXTS = new Set([
  "click here",
  "here",
  "read more",
  "more",
  "learn more",
  "link",
  "this link",
  "xem thêm",
  "tại đây",
  "bấm vào đây",
]);

function sanitizeSectionHtml(rawText = "") {
  return String(rawText || "")
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/```\s*$/g, "")
    .replace(/^\s*<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>\s*/i, "")
    .trim();
}

function stripTags(html = "") {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clampSentenceText(text = "", maxLen = 155) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace >= Math.floor(maxLen * 0.65) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,;:\-–—]+$/, "")
    .trim();
}

function isComparisonHeadingTitle(title = "") {
  const lower = String(title || "").toLowerCase();
  return (
    lower.includes("matrix") ||
    lower.includes("comparison") ||
    lower.includes("compare") ||
    lower.includes("versus") ||
    /\bvs\.?\b/.test(lower) ||
    lower.includes("budget") ||
    lower.includes("cost") ||
    lower.includes("price") ||
    lower.includes("tiers") ||
    lower.includes("so sánh") ||
    lower.includes("ngân sách") ||
    lower.includes("chi phí") ||
    lower.includes("phân khúc") ||
    lower.includes("bảng") ||
    lower.includes("đối chiếu") ||
    lower.includes("tiêu chí")
  );
}

function sanitizeLinksInRoot($, $root, fallbackAnchor = "Explore guide details") {
  $root.find("a").each((_, anchorEl) => {
    const $a = $(anchorEl);
    const rawHref = String($a.attr("href") || "").trim();
    const labelText = stripTags($a.html() || "");

    if (
      !rawHref ||
      rawHref === "#" ||
      rawHref.startsWith("#") ||
      /^javascript:/i.test(rawHref)
    ) {
      $a.replaceWith(labelText || "");
      return;
    }

    const isInternal = rawHref.startsWith("/") && !rawHref.startsWith("//");
    if (isInternal) {
      const cleanedHref = rawHref.replace(/([?&])utm_[^&#]+&?/gi, "$1").replace(/[?&]$/, "");
      $a.attr("href", cleanedHref || "/collections/all");
      const rel = String($a.attr("rel") || "")
        .split(/\s+/)
        .filter((r) => r && r.toLowerCase() !== "nofollow");
      if (rel.length > 0) {
        $a.attr("rel", rel.join(" "));
      } else {
        $a.removeAttr("rel");
      }
      $a.removeAttr("target");
    } else if (/^https?:\/\//i.test(rawHref)) {
      $a.attr("target", "_blank");
      const relTokens = new Set(
        String($a.attr("rel") || "")
          .split(/\s+/)
          .filter(Boolean)
      );
      relTokens.add("noopener");
      relTokens.add("noreferrer");
      $a.attr("rel", [...relTokens].join(" "));
    } else {
      $a.replaceWith(labelText || "");
      return;
    }

    if (!labelText || GENERIC_ANCHOR_TEXTS.has(labelText.toLowerCase())) {
      $a.text(fallbackAnchor);
    }
  });
}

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
      description:
        String(brief.answerBlockFocus || brief.geo_blueprint?.answer_block_focus || "").trim() ||
        (isVi
          ? "Mở bài trực diện với khối Answer Block 40–60 từ giải đáp nhanh ý định tìm kiếm chính."
          : "Opening 40–60 word Direct Answer Block addressing the primary search intent."),
      isIntro: true,
      isFaqSection: false,
      faqQuestions: [],
    },
  ];

  let insideFaq = false;
  for (let i = 0; i < normalizedOutline.length; i++) {
    const sec = normalizedOutline[i];
    if (sec.level === "h2") {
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

  const bodyH2Steps = plan.filter((s) => !s.isIntro && !s.isFaqSection && s.level === "h2");
  if (bodyH2Steps.length > 0) {
    let tableStep = bodyH2Steps.find((s) => isComparisonHeadingTitle(s.title));
    if (!tableStep) {
      tableStep = bodyH2Steps[bodyH2Steps.length - 1];
    }
    if (tableStep) tableStep.encourageTable = true;

    const calloutCandidates = bodyH2Steps.filter((s) => s !== tableStep);
    const calloutStep =
      calloutCandidates.find((s) =>
        /\b(mistake|avoid|pitfall|warning|tip|check|pack|sai lầm|tránh|lưu ý)\b/i.test(s.title)
      ) || calloutCandidates[calloutCandidates.length - 1];
    if (calloutStep) calloutStep.encourageCallout = true;

    const factCandidates = bodyH2Steps.filter((s) => s !== tableStep && s !== calloutStep);
    const factStep =
      factCandidates.find((s) =>
        /\b(quality|judge|evaluat|spec|metric|worth|meaningful|chất lượng|đánh giá|tiêu chí)\b/i.test(
          s.title
        )
      ) || factCandidates[0];
    if (factStep) factStep.encourageFactCard = true;

    const rawTalkingPoints = Array.isArray(brief.keyTalkingPoints)
      ? brief.keyTalkingPoints
      : Array.isArray(brief.key_talking_points)
      ? brief.key_talking_points
      : [];
    const formattedPoints = rawTalkingPoints
      .map((pt) => {
        if (typeof pt === "string") return pt.trim();
        const text = String(pt?.point || "").trim();
        if (!text) return "";
        const cite =
          pt?.verification_status === "verified" && pt?.source_url
            ? ` [Cite: ${pt.source_title || pt.source_domain || "Source"} — ${pt.source_url}]`
            : "";
        return `${text}${cite}`;
      })
      .filter(Boolean);

    formattedPoints.forEach((pt, idx) => {
      const targetStep = bodyH2Steps[idx % bodyH2Steps.length];
      if (!targetStep.assignedTalkingPoints) targetStep.assignedTalkingPoints = [];
      targetStep.assignedTalkingPoints.push(pt);
    });
  }

  const totalWordGoal = Number(brief.target_word_count || brief.targetWordCount || 0);
  if (totalWordGoal >= 600 && plan.length > 0) {
    const perSection = Math.max(120, Math.min(340, Math.round(totalWordGoal / plan.length)));
    plan.forEach((step) => {
      step.targetWords = step.isIntro ? Math.min(180, perSection) : perSection;
    });
  }

  return plan;
}

function splitLongParagraphChunks(innerHtml = "", maxWords = 165) {
  const plain = stripTags(innerHtml);
  const words = plain ? plain.split(/\s+/).filter(Boolean) : [];
  if (words.length <= maxWords) {
    return [{ html: innerHtml.trim(), text: plain }];
  }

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

export function parseSectionHtmlToBlocks(
  sectionHtml = "",
  {
    isIntro = false,
    isFaq = false,
    isVi = false,
    insertAnswerBlock = true,
    parentLevel = "h2",
    fallbackAnchor = "Explore guide details",
    nextId,
  } = {}
) {
  const makeId =
    typeof nextId === "function"
      ? nextId
      : (() => {
          let n = 1;
          return () => `b-${n++}`;
        })();

  const wrapped = `<div id="__root__">${sectionHtml || ""}</div>`;
  const $ = cheerio.load(wrapped);
  const $root = $("#__root__");
  sanitizeLinksInRoot($, $root, fallbackAnchor);

  const rootChildren = $root.contents().toArray();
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
    const dataBlockType = String($el.attr("data-block") || "").toLowerCase().trim();

    if (
      (tag === "div" || tag === "aside" || tag === "section") &&
      (dataBlockType === "callout" || dataBlockType === "fact-highlight")
    ) {
      const customTitle = String($el.attr("data-title") || "").trim();
      const firstStrong = $el.children("h3, h4, strong").first();
      const cloned = $el.clone();
      let resolvedTitle = customTitle;
      if (!resolvedTitle && firstStrong.length > 0) {
        resolvedTitle = stripTags(firstStrong.html() || "");
        cloned.children("h3, h4, strong").first().remove();
      }
      const innerBodyHtml =
        cloned.children("p").length === 1 && cloned.children().length === 1
          ? (cloned.children("p").first().html() || "").trim()
          : (cloned.html() || "").trim();
      const plain = stripTags(innerBodyHtml);
      if (plain) {
        if (dataBlockType === "fact-highlight") {
          blocks.push({
            id: makeId(),
            type: "fact-highlight",
            headerTitle:
              resolvedTitle || (isVi ? "THÔNG SỐ & DẪN CHỨNG CHÍNH" : "KEY BENCHMARK"),
            headerBg: "#008060",
            headerTextColor: "#FFFFFF",
            cardBg: "#FFFFFF",
            cardTextColor: "#202223",
            html: innerBodyHtml,
            text: plain,
          });
        } else {
          blocks.push({
            id: makeId(),
            type: "callout",
            title: resolvedTitle || (isVi ? "Lưu ý thực tế" : "Practical Tip"),
            html: innerBodyHtml,
            text: plain,
          });
        }
      }
      continue;
    }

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
          rows: paddedData,
          cols: colCount,
          rowCount: paddedData.length,
          colCount,
        });
      }
    } else if (tag === "blockquote") {
      const cloned = $el.clone();
      let quoteAuthor = "";
      const citeEl = cloned.find("cite, footer").first();
      if (citeEl.length > 0) {
        quoteAuthor = stripTags(citeEl.html() || "").replace(/^[—–-]\s*/, "").trim();
        citeEl.remove();
      }
      const innerHtml =
        cloned.children("p").length === 1 && cloned.children().length === 1
          ? (cloned.children("p").first().html() || "").trim()
          : (cloned.html() || "").trim();
      const plain = stripTags(innerHtml);
      if (plain) {
        blocks.push({
          id: makeId(),
          type: "quote",
          html: innerHtml,
          text: plain,
          ...(quoteAuthor ? { author: quoteAuthor } : {}),
        });
      }
    } else if (/^h[2-4]$/.test(tag)) {
      const plain = clampSentenceText(stripTags($el.html() || ""), 105);
      if (plain) {
        const safeLevel =
          tag === "h4" && parentLevel !== "h3" ? "h3" : tag;
        blocks.push({
          id: makeId(),
          type: "heading",
          level: safeLevel,
          text: plain,
        });
      }
    } else {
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

  const topicShort = clampSentenceText(
    brief.primary_keyword || brief.keyword || brief.title || "",
    32
  );
  const ctaText = String(brief.suggestedCta || "").trim();
  const label =
    ctaText && ctaText.length <= 58 && !GENERIC_ANCHOR_TEXTS.has(ctaText.toLowerCase())
      ? ctaText
      : isVi
      ? topicShort
        ? `Khám phá bộ sưu tập ${topicShort}`
        : "Khám phá bộ sưu tập cửa hàng"
      : topicShort
      ? `Explore ${topicShort} Collection`
      : "Explore Our Store Collection";

  return {
    id: makeId(),
    type: "button",
    buttonLabel: label,
    text: label,
    url: "/collections/all",
    buttonStyle: "Fill",
    align: "center",
    bgColor: "#008060",
    textColor: "#FFFFFF",
    borderColor: "#008060",
  };
}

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
  const fallbackAnchor = clampSentenceText(
    isVi
      ? `Xem chi tiết về ${brief.primary_keyword || brief.keyword || brief.title || "chủ đề này"}`
      : `Explore ${brief.primary_keyword || brief.keyword || brief.title || "this guide"}`,
    52
  );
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
  const totalSections = chainingPlan.length;
  const willGenImage = !brief.productImage && brief.generateFeaturedImage !== false;
  const totalProgressUnits = totalSections + (willGenImage ? 1 : 0) + 1;

  const emitProgress = (completedUnits, step, extra = {}) => {
    if (typeof onProgress !== "function") return;
    const percent = Math.max(
      0,
      Math.min(95, Math.round((completedUnits / totalProgressUnits) * 100))
    );
    onProgress({
      completed: completedUnits,
      total: totalProgressUnits,
      percent,
      step,
      ...extra,
    });
  };

  emitProgress(
    0,
    isVi
      ? `Chuẩn bị cấu trúc ${totalSections} phần nội dung...`
      : `Preparing ${totalSections} article sections...`,
    { phase: "init", totalSections }
  );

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
      const shortSecTitle = clampSentenceText(section.title, 48);

      emitProgress(
        i,
        isVi
          ? `Đang viết phần ${i + 1}/${totalSections}: ${shortSecTitle}`
          : `Writing section ${i + 1}/${totalSections}: ${shortSecTitle}`,
        { phase: "section", currentSection: i + 1, totalSections, title: section.title }
      );

      const prompt = GENERATE_SECTION_PROMPT(section, previousSummary, brief, {
        usingCache: Boolean(activeCacheName),
        coveredTitles,
      });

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
          }
        }
      }

      if (!sectionHtml) {
        sectionHtml = isVi
          ? `<p>Phân tích chi tiết và các lưu ý thực tiễn về ${section.title}.</p>`
          : `<p>Comprehensive analysis and practical insights regarding ${section.title}.</p>`;
      }

      const parsedBlocks = parseSectionHtmlToBlocks(sectionHtml, {
        isIntro,
        isFaq,
        isVi,
        insertAnswerBlock: brief.insertSectionSummary !== false,
        parentLevel: section.level === "h3" ? "h3" : "h2",
        fallbackAnchor,
        nextId: makeId,
      });

      generatedBlocks.push(...parsedBlocks);

      coveredTitles.push(section.title);
      const plainSummary = stripTags(sectionHtml);
      previousSummary =
        plainSummary.length > 280 ? plainSummary.slice(-280).trim() : plainSummary;

      if (i === chainingPlan.length - 1 && !willGenImage) {
        emitProgress(
          totalSections,
          isVi
            ? `Đã viết xong ${totalSections}/${totalSections} phần nội dung`
            : `Completed ${totalSections}/${totalSections} article sections`,
          { phase: "sections_done", currentSection: totalSections, totalSections }
        );
      }
    }
  } finally {
    await deleteGeminiContextCache({ apiKey: geminiApiKey, cacheName: activeCacheName });
  }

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

  const openingSummaryBlock = generatedBlocks.find(
    (b) => b.type === "answer-block" || b.type === "paragraph"
  );
  const autoMetaDescription = openingSummaryBlock?.text
    ? clampSentenceText(openingSummaryBlock.text, 155)
    : "";

  logAiModelUsed("Article", {
    provider: [...usedProviders].join(",") || "fallback",
    model: [...usedModels].join(",") || "deterministic",
    elapsedMs: Date.now() - startedAt,
    extra: `sections=${chainingPlan.length} | blocks=${generatedBlocks.length} | tokens=${tokenTotals.prompt}/${tokenTotals.output}`,
  });

  let featuredImage = brief.productImage || null;
  let imagePrompt = brief.featuredImagePrompt || brief.featured_image_prompt || "";
  let imageAltText = brief.imageAltText || brief.seo_meta?.image_alt_text || "";
  let imageFallbackUrl = null;
  const shouldGenImage = brief.generateFeaturedImage !== false;

  if (!featuredImage && shouldGenImage) {
    emitProgress(
      totalSections,
      isVi
        ? "Đang tìm & xác thực ảnh đại diện HD..."
        : "Finding & verifying HD featured image...",
      { phase: "image", totalSections }
    );
    try {
      const imgData = await generateFeaturedImageService({
        title: brief.title || brief.keyword,
        keyword: brief.keyword,
        userPrompt: imagePrompt,
        featuredImagePrompt: imagePrompt,
        imageAltText,
        mediaRecommendations:
          brief.mediaRecommendations || brief.eeat_and_media_plan?.media_recommendations || "",
      });
      featuredImage = imgData.imageUrl;
      imageFallbackUrl = imgData.fallbackUrl;
      imagePrompt = imgData.prompt || imagePrompt;
      imageAltText = imageAltText || imgData.altText || "";
    } catch (e) {
      console.error("Auto image generation error:", e);
    }
    emitProgress(
      totalSections + 1,
      isVi
        ? "Đã hoàn tất nội dung & ảnh đại diện..."
        : "Article content & featured image ready...",
      { phase: "generated", totalSections }
    );
  }

  return {
    blocks: generatedBlocks,
    normalizedOutline,
    totalSections: chainingPlan.length,
    autoMetaDescription,
    featuredImage,
    imageFallbackUrl,
    imagePrompt,
    imageAltText,
  };
}
