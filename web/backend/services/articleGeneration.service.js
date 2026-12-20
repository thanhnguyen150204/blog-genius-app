import { randomUUID } from "node:crypto";
import * as cheerio from "cheerio";
import {
  SECTION_SYSTEM_INSTRUCTION,
  SHARED_ARTICLE_PREFIX,
  ARTICLE_REVIEW_INSTRUCTION,
  GENERATE_SECTION_PROMPT,
} from "../../graphql/constants/prompts/sectionPrompts.js";
import {
  generateAiContent,
  logAiModelUsed,
} from "./geminiClient.service.js";
import { generateOutlineService, normalizeOutlineSections } from "./outline.service.js";
import { findArticleSources, matchFinalQuotes, selectArticleQuotes, sourceContext } from "./articleSources.service.js";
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

function sanitizeSectionHtml(rawText = "", isFaq = false) {
  const repeatedHeading = isFaq
    ? /^\s*<h[12][^>]*>[\s\S]*?<\/h[12]>\s*/i
    : /^\s*<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>\s*/i;
  return String(rawText || "")
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/```\s*$/g, "")
    .replace(repeatedHeading, "")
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
          ? "Mở bài khoảng 100 từ, trả lời trực tiếp ý định tìm kiếm chính."
          : "Open with about 100 words answering the main search intent."),
      isIntro: true,
      isFaqSection: false,
      faqQuestions: [],
      subSections: [],
    },
  ];

  let insideFaq = false;
  for (const sec of normalizedOutline) {
    if (sec.level === "h2") {
      insideFaq = Boolean(sec.isFaqSection);
      if (insideFaq && brief.includeFaq === false) continue;
      plan.push({
        id: sec.id,
        level: "h2",
        title: sec.title,
        description: sec.description || "",
        isIntro: false,
        isFaqSection: insideFaq,
        faqQuestions: [],
        subSections: [],
      });
    } else if (sec.level === "h3") {
      const last = plan[plan.length - 1];
      if (insideFaq || sec.isFaqQuestion) {
        if (brief.includeFaq === false) continue;
        if (last && last.isFaqSection) {
          last.faqQuestions.push(sec.title);
          continue;
        }
      }
      if (last && last.level === "h2" && !last.isFaqSection) {
        last.subSections.push({
          id: sec.id,
          title: sec.title,
          description: sec.description || "",
        });
        continue;
      }
      plan.push({
        id: sec.id,
        level: "h3",
        title: sec.title,
        description: sec.description || "",
        isIntro: false,
        isFaqSection: false,
        faqQuestions: [],
        subSections: [],
      });
    }
  }

  // Keep an explicit conclusion, otherwise finish after FAQ without inventing a new heading.
  const closingIndex = plan.findIndex((s) => s.level === "h2" && !s.isFaqSection &&
    /^(?:kết luận|kết bài|tổng kết|lời kết|conclusion|final thoughts|closing thoughts)(?:$|[\s:–-])/i.test(s.title));
  const explicitClosing = closingIndex >= 0 && !plan[closingIndex]?.subSections?.length
    ? plan.splice(closingIndex, 1)[0] : null;
  const bodyH2Steps = plan.filter((s) => !s.isIntro && !s.isFaqSection && s.level === "h2");
  if (bodyH2Steps.length > 0) {
    const calloutCandidates = bodyH2Steps;
    const calloutStep =
      calloutCandidates.find((s) =>
        /\b(mistake|avoid|pitfall|warning|tip|check|pack|sai lầm|tránh|lưu ý)\b/i.test(s.title)
      ) || calloutCandidates[calloutCandidates.length - 1];

    const tableStep =
      bodyH2Steps.find((s) => isComparisonHeadingTitle(s.title)) ||
      bodyH2Steps.find((s) => s !== calloutStep) ||
      bodyH2Steps[0];
    if (tableStep) tableStep.encourageTable = true;

    const resolvedCalloutStep =
      calloutStep && calloutStep !== tableStep
        ? calloutStep
        : bodyH2Steps.find((s) => s !== tableStep) || null;
    if (resolvedCalloutStep) resolvedCalloutStep.encourageCallout = true;

    const factCandidates = bodyH2Steps.filter(
      (s) => s !== tableStep && s !== resolvedCalloutStep
    );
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
    const points = rawTalkingPoints.filter((pt) => pt?.verification_status !== "unverified")
      .map((pt) => String(typeof pt === "string" ? pt : pt?.point || "").trim()).filter(Boolean);
    points.forEach((text, idx) => {
      (bodyH2Steps[idx % bodyH2Steps.length].assignedTalkingPoints ??= []).push(text);
    });
  }

  plan.push({
    ...(explicitClosing || { id: "closing", level: "paragraph", title: isVi ? "Kết bài" : "Conclusion" }),
    isClosing: true, targetWords: 100,
  });
  plan[0].targetWords = 100;
  const faq = plan.find((s) => s.isFaqSection);
  if (faq) faq.targetWords = (faq.faqQuestions.length || 5) * 50;
  const goal = Number(brief.target_word_count || brief.targetWordCount) || 1800;
  const sectionBudget = Math.round((goal - 200 - (faq?.targetWords || 0)) / Math.max(1, bodyH2Steps.length));
  for (const step of plan) {
    if (step.isIntro || step.isFaqSection || step.isClosing) continue;
    if (step.level === "h3") {
      step.targetWords = 65;
      continue;
    }
    const minWords = step.subSections?.length ? 160 : 120;
    const maxWords = step.subSections?.length ? 420 : 340;
    step.targetWords = Math.max(minWords, Math.min(maxWords, sectionBudget));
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
    storeProducts = [],
    storeCollections = [],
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

        if (!pendingQuestion && !strongOnly && $el.children("strong, b").length >= 1) {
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

        if ((strongOnly && !pendingQuestion) || (plain.endsWith("?") && plain.length <= 160)) {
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
      (dataBlockType === "answer-block" || dataBlockType === "summary")
    ) {
      const customTitle = String($el.attr("data-title") || "").trim();
      const cloned = $el.clone();
      let resolvedTitle = customTitle;
      const firstHeading = cloned.children("h3, h4, strong").first();
      if (!resolvedTitle && firstHeading.length > 0) {
        resolvedTitle = stripTags(firstHeading.html() || "");
        cloned.children("h3, h4, strong").first().remove();
      }
      const plain = stripTags(cloned.html() || "").replace(
        /^(summary|direct answer summary|tl;dr|tóm tắt nhanh|tóm tắt trả lời nhanh)\s*[:：]\s*/i,
        ""
      );
      if (plain && insertAnswerBlock && !capturedIntroAnswer) {
        capturedIntroAnswer = true;
        blocks.push({
          id: makeId(),
          type: "answer-block",
          title: resolvedTitle || (isVi ? "Tóm tắt trả lời nhanh" : "Direct Answer Summary"),
          text: plain,
          variantStyle: "blog-builder",
          showTitle: true,
        });
      }
      continue;
    }

    if (
      (tag === "div" || tag === "aside" || tag === "section") &&
      dataBlockType === "product-card"
    ) {
      const rawHandle = String($el.attr("data-handle") || "")
        .replace(/^https?:\/\/[^/]+/i, "")
        .replace(/^\/?products\//i, "")
        .replace(/\/.*$/, "")
        .trim()
        .toLowerCase();
      const rawTitle = String($el.attr("data-title") || "").trim().toLowerCase();
      const matched = (Array.isArray(storeProducts) ? storeProducts : []).find((p) => {
        const pHandle = String(p?.handle || "")
          .replace(/^https?:\/\/[^/]+/i, "")
          .replace(/^\/?products\//i, "")
          .replace(/\/.*$/, "")
          .trim()
          .toLowerCase();
        const pTitle = String(p?.title || "").trim().toLowerCase();
        return (rawHandle && pHandle === rawHandle) || (rawTitle && pTitle === rawTitle);
      });
      if (matched && (matched.handle || matched.title)) {
        const cleanHandle = String(matched.handle || rawHandle || "")
          .replace(/^https?:\/\/[^/]+/i, "")
          .replace(/^\/?products\//i, "")
          .replace(/\/.*$/, "")
          .trim();
        if (cleanHandle) {
          blocks.push({
            id: makeId(),
            type: "product",
            productHandle: cleanHandle,
            title: matched.title || $el.attr("data-title") || "Featured Product",
            vendor: matched.vendor || "",
            price: matched.price || "",
            compareAtPrice: matched.compareAtPrice || "",
            imageUrl: matched.image || matched.imageUrl || "",
            images: Array.isArray(matched.images) ? matched.images : [],
            variants: Array.isArray(matched.variants) ? matched.variants : [],
            buttonLabel: isVi ? "Xem sản phẩm" : "View Product",
          });
        }
      }
      continue;
    }

    if (
      (tag === "div" || tag === "aside" || tag === "section") &&
      dataBlockType === "collection-card"
    ) {
      const rawHandle = String($el.attr("data-handle") || "")
        .replace(/^https?:\/\/[^/]+/i, "")
        .replace(/^\/?collections\//i, "")
        .replace(/\/.*$/, "")
        .trim()
        .toLowerCase();
      const rawTitle = String($el.attr("data-title") || "").trim();
      const matched = (Array.isArray(storeCollections) ? storeCollections : []).find((c) => {
        const cHandle = String(c?.handle || "").trim().toLowerCase();
        const cTitle = String(c?.title || "").trim().toLowerCase();
        return (
          (rawHandle && cHandle === rawHandle) ||
          (rawTitle && cTitle === rawTitle.toLowerCase())
        );
      });
      if (matched || rawHandle) {
        blocks.push({
          id: makeId(),
          type: "collection-card",
          title: matched?.title || rawTitle || (isVi ? "Bộ sưu tập nổi bật" : "Featured Collection"),
          itemCount: Number(matched?.productsCount ?? matched?.itemCount ?? 0) || undefined,
          imageUrl: matched?.image || matched?.imageUrl || "",
          ctaText:
            String($el.attr("data-cta") || "").trim() ||
            (isVi ? "Khám phá bộ sưu tập" : "Shop Collection"),
          collectionHandle: matched?.handle || rawHandle,
        });
      }
      continue;
    }

    if (
      (tag === "div" || tag === "aside" || tag === "section") &&
      dataBlockType === "button"
    ) {
      const url = String($el.attr("data-url") || "").trim();
      const label = String($el.attr("data-label") || stripTags($el.html() || "")).trim();
      const isSafeUrl =
        (url.startsWith("/") && !url.startsWith("//")) || /^https?:\/\//i.test(url);
      if (label && isSafeUrl && !GENERIC_ANCHOR_TEXTS.has(label.toLowerCase())) {
        blocks.push({
          id: makeId(),
          type: "button",
          buttonLabel: label,
          text: label,
          url,
          buttonStyle: "Fill",
          align: "center",
          bgColor: "#008060",
          textColor: "#FFFFFF",
          borderColor: "#008060",
        });
      }
      continue;
    }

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

const SECTION_CONCURRENCY = 4;

async function runSectionBatches(indices, write) {
  for (let offset = 0; offset < indices.length; offset += SECTION_CONCURRENCY) {
    const group = indices.slice(offset, offset + SECTION_CONCURRENCY);
    const results = await Promise.allSettled(group.map((index) => write(index)));
    const failed = results.find((item) => item.status === "rejected");
    if (failed) throw failed.reason;
  }
}

function needsSectionAnswer(section, options) {
  return options.insertAnswerBlock && section.level === "h2" && !section.isClosing && !section.isFaqSection;
}

function sectionProblem(section, html, options) {
  const plain = stripTags(html);
  if (!plain || /\b(?:lorem ipsum|insert content here|TODO:|TBD\b)|\[(?:placeholder|nội dung mẫu)\]/i.test(plain)) {
    return "Replace empty or placeholder content with a complete section.";
  }
  if (/<(?:script|style|iframe|form|object)\b|\son\w+\s*=|javascript\s*:/i.test(html)) {
    return "Remove unsafe HTML. Use only the allowed editor tags.";
  }
  const $ = cheerio.load(html, null, false);
  const answers = $('[data-block="answer-block"],[data-block="summary"]');
  const needsAnswer = needsSectionAnswer(section, options);
  if (!needsAnswer && answers.length) return "Remove the summary box. Keep the useful prose in normal paragraphs.";
  const attributedQuote = /(?:according to|theo\s+(?:ông|bà|chuyên gia|nghiên cứu)|cho biết|khẳng định|stated|said)[^.!?\n]{0,100}[“"][^“”"\n]{12,}[”"]/iu.test($.text());
  if (attributedQuote || $("blockquote,cite,q").length || $("a[href],[data-url]").toArray().some((el) =>
    !/^\/(?![\\/])/.test($(el).attr("href") || $(el).attr("data-url") || ""))) {
    return "Remove quotes, source attributions and external URLs. Only the server inserts verified quotes.";
  }
  const blocks = parseSectionHtmlToBlocks(html, {
    ...options, insertAnswerBlock: needsAnswer, isFaq: section.isFaqSection,
  });
  if (needsAnswer && (answers.length !== 1 || blocks[0]?.type !== "answer-block" || blocks.length < 2)) {
    return 'Start with one <div data-block="answer-block"><p>40-60 word direct answer</p></div>, followed by the explanation.';
  }
  if ((section.isIntro || section.isClosing) && blocks.some((b) => b.type !== "paragraph")) {
    return "Write only narrative paragraphs, without any other elements.";
  }
  if (section.isFaqSection) {
    const items = blocks.find((block) => block.type === "faq-accordion")?.items || [];
    const normalize = (s) => cheerio.load(s, null, false).text().normalize("NFC").toLowerCase().replace(/[\s?]+/g, "");
    const answered = new Set(items.filter((item) => item.answer?.trim()).map((item) => normalize(item.question)));
    if (!answered.size || section.faqQuestions.some((q) => !answered.has(normalize(q)))) {
      return "Answer ALL exact FAQ questions using alternating <p><strong>Question?</strong></p><p>Answer.</p> pairs.";
    }
  }
  const hasSubSections = Array.isArray(section.subSections) && section.subSections.length > 0;
  const hasContentBlocks = blocks.some((block) => block.type !== "heading");
  const hasInvalidHeading = blocks.some(
    (block) =>
      block.type === "heading" &&
      (!hasSubSections || String(block.level || "").toLowerCase() !== "h3")
  );
  if (!hasContentBlocks || hasInvalidHeading) {
    return hasSubSections
      ? "Write actual section content using only <h3> for the listed subheadings and never repeat <h1>/<h2>."
      : "Write actual section content without heading tags.";
  }
  return "";
}

async function writeOutlinedArticle({ plan, brief, request, report, parseOptions }) {
  const pendingSources = findArticleSources(brief, plan).catch((error) => {
    console.warn("[Article sources] Could not retrieve sources:", error.message);
    return [];
  });
  const prefix = SHARED_ARTICLE_PREFIX(brief, plan);
  const promptCacheKey = randomUUID();
  const drafts = new Array(plan.length);
  const last = plan.length - 1;
  let completed = 0;

  const write = async (index, context, fix) => {
    const section = plan[index];
    const task = GENERATE_SECTION_PROMPT(section, "", brief, {
      usingCache: true,
      writingContext: `Write only section ${index + 1} of ${plan.length}. ${context}`,
    });
    const revision = fix
      ? `\nRevise the draft using this editorial feedback: ${fix}\nPreserve correct facts, citations, links, layout and product handles. Return the full corrected section HTML only.\nDraft: ${drafts[index]}`
      : "";
    const response = await request({
      preferredProvider: "openai",
      promptCacheKey,
      systemInstruction: SECTION_SYSTEM_INSTRUCTION,
      contents: `${prefix}\n${task}${revision}`,
      temperature: fix ? 0.25 : 0.7,
      timeoutMs: 45000,
    });
    return sanitizeSectionHtml(response.text, section.isFaqSection);
  };

  const generate = async (index) => {
    report("section", completed, index);
    let context = "Open the article with a direct answer.";
    if (index === last && index > 0) {
      const summaries = drafts.slice(0, last).map((html, i) =>
        `${i + 1}. ${clampSentenceText(stripTags(html), 220)}`
      );
      context = `Finish the last section consistently with the preceding summaries. Avoid repeating them.\n${summaries.join("\n")}`;
    } else if (index > 0) {
      context = `Follow the introduction below. Stay within your assigned topic, leaving adjacent topics to their sections.\n${clampSentenceText(stripTags(drafts[0]), 320)}`;
    }
    drafts[index] = await write(index, context);
    report("section_done", ++completed, index);
  };

  await generate(0);
  const middle = plan.map((_, i) => i).slice(1, -1);
  await runSectionBatches(middle, generate);
  if (last > 0) await generate(last);

  report("review", completed);
  const sources = await pendingSources;
  const sections = plan.map((section, i) => ({
    section: i + 1,
    role: section.isIntro ? "opening" : section.isClosing ? "closing" : section.isFaqSection ? "FAQ" : section.level,
    title: section.title,
    goal: section.description || undefined,
    text: stripTags(drafts[i]),
  }));
  const review = await request({
    preferredProvider: "openai",
    systemInstruction: ARTICLE_REVIEW_INSTRUCTION,
    contents: JSON.stringify({
      language: brief.language, keyword: brief.keyword, audience: brief.target_audience,
      intent: brief.dominant_intent || brief.search_intent, tone: brief.tone_of_voice, sections,
      sources: sourceContext(sources),
    }),
    responseMimeType: "application/json",
    temperature: 0.1,
    timeoutMs: 45000,
  });
  const result = JSON.parse(review.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
  if (!Array.isArray(result?.issues)) throw new Error("Invalid article review response.");
  const fixes = new Map();
  for (const issue of result.issues) {
    if (!Number.isInteger(issue?.section)) continue;
    const i = issue.section - 1;
    if (plan[i] && typeof issue.fix === "string" && issue.fix.trim()) {
      fixes.set(i, [fixes.get(i), issue.fix.trim()].filter(Boolean).join(" "));
    }
  }
  const seen = new Set();
  for (const [i, section] of plan.entries()) {
    const problem = sectionProblem(section, drafts[i], parseOptions);
    const text = sections[i].text.toLowerCase();
    const duplicate = seen.has(text) ? "Replace the duplicated section with original content." : "";
    seen.add(text);
    const fix = [problem, duplicate, fixes.get(i)].filter(Boolean).join(" ");
    if (fix) fixes.set(i, fix);
  }

  await runSectionBatches([...fixes.keys()], async (i) => {
    report("rewrite", completed, i);
    const before = sections[i - 1]?.text.slice(-220) || "";
    const after = sections[i + 1]?.text.slice(0, 220) || "";
    const rewritten = await write(i, `Prior ending: ${before}\nNext opening: ${after}`, fixes.get(i));
    const problem = sectionProblem(plan[i], rewritten, parseOptions);
    if (problem) throw new Error(`Invalid section ${i + 1} after revision: ${problem}`);
    drafts[i] = rewritten;
    report("rewrite_done", completed, i);
  });
  if (new Set(drafts.map((html) => stripTags(html).toLowerCase())).size !== plan.length) {
    throw new Error("Duplicate article sections after revision.");
  }
  let quotes = selectArticleQuotes(result.quotes, sources, plan, fixes);
  // A rewritten section must be matched against its final text, not the discarded draft.
  if (!quotes.size && sources.length) {
    try {
      quotes = await matchFinalQuotes({ brief, plan, texts: drafts.map(stripTags), sources, request });
    } catch (error) {
      console.warn("[Article sources] Final evidence selection unavailable:", error.message);
    }
  }
  if (!quotes.size) console.warn("[Article sources] No verified quote selected from", sources.length, "sentences");
  return { drafts, quotes };
}

export async function generateArticleService({ brief = {}, outline = [], onProgress = null }) {
  const startedAt = Date.now();
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const tokenTotals = { prompt: 0, output: 0, cached: 0 };
  const usedProviders = new Set();
  const usedModels = new Set();
  const request = async (options) => {
    const res = await generateAiContent(options);
    usedProviders.add(res.provider || "gemini");
    if (res.model) usedModels.add(res.model);
    tokenTotals.prompt += res.usage?.promptTokenCount || 0;
    tokenTotals.output += res.usage?.candidatesTokenCount || 0;
    tokenTotals.cached += res.usage?.cachedContentTokenCount || 0;
    return res;
  };

  // Older clients sent a template with hasExplicitOutline=false. Ignore it.
  const supplied = brief.hasExplicitOutline === false || !Array.isArray(outline) ? [] : outline;
  let normalizedOutline = supplied.length
    ? normalizeOutlineSections(supplied, brief, { preserveBodySections: true })
    : [];
  const needsOutline = !normalizedOutline.some((item) => item.level === "h2" && !item.isFaqSection);
  if (needsOutline) {
    onProgress?.({
      phase: "outline", percent: 0, hasReview: true,
      step: isVi ? "Đang tạo dàn ý từ thông tin bài viết…" : "Generating an outline from the brief…",
    });
    normalizedOutline = await generateOutlineService(brief, request);
  }
  const chainingPlan = buildChainingPlan(normalizedOutline, brief);
  const fallbackAnchor = clampSentenceText(
    isVi
      ? `Xem chi tiết về ${brief.primary_keyword || brief.keyword || brief.title || "chủ đề này"}`
      : `Explore ${brief.primary_keyword || brief.keyword || brief.title || "this guide"}`,
    52
  );
  const generatedBlocks = [];
  let blockCounter = 1;

  const makeId = () => `b-${blockCounter++}`;
  const totalSections = chainingPlan.length;
  const willGenImage = !brief.productImage && brief.generateFeaturedImage !== false;
  const outlineUnits = needsOutline ? 1 : 0;
  const afterWriting = outlineUnits + totalSections + 1;
  const totalProgressUnits = afterWriting + (willGenImage ? 1 : 0) + 1;
  const parseOptions = {
    isVi,
    insertAnswerBlock: brief.insertSectionSummary !== false,
    fallbackAnchor,
    storeProducts: [
      ...(Array.isArray(brief.selectedProducts) ? brief.selectedProducts : []),
      ...(Array.isArray(brief.storeProducts) ? brief.storeProducts : []),
    ],
    storeCollections: Array.isArray(brief.storeCollections) ? brief.storeCollections : [],
  };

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
    outlineUnits,
    isVi
      ? `Chuẩn bị cấu trúc ${totalSections} phần nội dung...`
      : `Preparing ${totalSections} article sections...`,
    {
      phase: "init", totalSections, hasReview: true,
      ...(needsOutline ? { generatedOutline: normalizedOutline } : {}),
      sectionTitles: chainingPlan.map((section) => section.title),
    }
  );

  const active = new Set();
  const done = new Set();
  const report = (phase, completed, index) => {
    const currentSection = index == null ? undefined : index + 1;
    if (phase === "section" || phase === "rewrite") active.add(currentSection);
    if (phase === "section_done" || phase === "rewrite_done") {
      active.delete(currentSection);
      done.add(currentSection);
    }
    const title = chainingPlan[index]?.title;
    const step = {
      section: isVi ? "Đang viết" : "Writing",
      section_done: isVi ? "Đã viết" : "Written",
      review: isVi ? "Đang rà soát toàn bài" : "Reviewing the article",
      rewrite: isVi ? "Đang chỉnh sửa" : "Revising",
      rewrite_done: isVi ? "Đã chỉnh sửa" : "Revised",
    }[phase];
    emitProgress(outlineUnits + completed, title ? `${step} · ${title}` : step, {
      phase, currentSection, totalSections, title,
      activeSections: [...active], completedSections: [...done],
    });
  };

  const { drafts, quotes } = await writeOutlinedArticle({ plan: chainingPlan, brief, request, report, parseOptions });

  // Allocate editor block IDs in outline order, never in response completion order.
  for (const [i, section] of chainingPlan.entries()) {
    if (!section.isIntro && section.level !== "paragraph") {
      generatedBlocks.push({
        id: makeId(),
        type: "heading",
        level: section.level === "h3" ? "h3" : "h2",
        text: section.title,
      });
    }
    const blocks = parseSectionHtmlToBlocks(drafts[i], {
      ...parseOptions,
      isIntro: section.isIntro,
      insertAnswerBlock: needsSectionAnswer(section, parseOptions),
      isFaq: section.isFaqSection,
      parentLevel: section.level === "h3" ? "h3" : "h2",
      nextId: makeId,
    });
    if (section.isIntro) {
      for (const block of blocks) block.placement = "intro";
    } else if (!section.isClosing && !section.isFaqSection) {
      if (blocks[0]?.type === "answer-block") {
        blocks[0].placement = "section";
        blocks[0].showTitle = false;
      }
      const quote = quotes.get(i);
      if (quote) {
        const firstParagraph = blocks.findIndex((b) => b.type === "paragraph");
        blocks.splice(firstParagraph < 0 ? blocks.length : firstParagraph + 1, 0, { id: makeId(), ...quote });
      }
    }
    generatedBlocks.push(...blocks);
  }
  emitProgress(afterWriting, isVi ? "Đang định dạng bài viết" : "Formatting the article", {
    phase: "sections_done", totalSections,
  });

  const hasInternalLinkOrCta = generatedBlocks.some(
    (b) =>
      b.type === "product" ||
      b.type === "product-card" ||
      b.type === "collection-card" ||
      b.type === "button" ||
      /href=["']\/(?:products|collections|blogs)\//i.test(b.html || b.text || "")
  );
  if (!hasInternalLinkOrCta) {
    const sxoBlock = buildSxoBlock(brief, makeId);
    if (sxoBlock) generatedBlocks.push(sxoBlock);
  }

  const summaryBlocks = generatedBlocks.filter(
    (b) => (b.type === "answer-block" || b.type === "paragraph") && b.text?.trim()
  );
  let metaSeed = summaryBlocks[0]?.text?.trim() || "";
  if (metaSeed.length < 75 && summaryBlocks[1]?.text?.trim()) {
    metaSeed = `${metaSeed} ${summaryBlocks[1].text.trim()}`.trim();
  }
  const autoMetaDescription = metaSeed ? clampSentenceText(metaSeed, 155) : "";

  logAiModelUsed("Article", {
    provider: [...usedProviders].join(",") || "fallback",
    model: [...usedModels].join(",") || "deterministic",
    elapsedMs: Date.now() - startedAt,
    extra: `sections=${chainingPlan.length} | blocks=${generatedBlocks.length} | quotes=${quotes.size} | tokens=${tokenTotals.prompt}/${tokenTotals.output} | cachedInput=${tokenTotals.cached}`,
  });

  let featuredImage = brief.productImage || null;
  let imagePrompt = brief.featuredImagePrompt || brief.featured_image_prompt || "";
  let imageAltText =
    brief.imageAltText ||
    brief.seo_meta?.image_alt_text ||
    clampSentenceText(brief.title || brief.keyword || "", 110);
  let imageFallbackUrl = null;
  const shouldGenImage = brief.generateFeaturedImage !== false;

  if (!featuredImage && shouldGenImage) {
    emitProgress(
      afterWriting,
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
      afterWriting + 1,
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
