import mongoose from "mongoose";
import Blog from "../model/blog.model.js";
import { generateAiContent, logAiModelUsed } from "./geminiClient.service.js";
import { findArticleSources, matchFinalQuotes } from "./articleSources.service.js";
import { isFaqHeadingTitle } from "../../shared/faq.js";

const SUPPORTED_LANGUAGE_CODES = new Set(["en", "vi", "fr", "de", "es"]);
const VI_DIACRITICS_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const normalizeLangCode = (raw = "") => {
  const val = String(raw || "").trim().toLowerCase();
  if (SUPPORTED_LANGUAGE_CODES.has(val)) return val;
  if (/^(vi|vietnamese|tiếng việt)/.test(val)) return "vi";
  if (/^(fr|french|français)/.test(val)) return "fr";
  if (/^(de|german|deutsch)/.test(val)) return "de";
  if (/^(es|spanish|español)/.test(val)) return "es";
  return "en";
};

const getLanguageDisplayName = (code = "en") => {
  const normalized = normalizeLangCode(code);
  switch (normalized) {
    case "vi":
      return "Vietnamese";
    case "fr":
      return "French";
    case "de":
      return "German";
    case "es":
      return "Spanish";
    default:
      return "English";
  }
};

const stripHtml = (str = "") =>
  String(str || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const extractArticleContext = (blocks = [], fallbackContent = "") => {
  if (Array.isArray(blocks) && blocks.length > 0) {
    const parts = [];
    for (const b of blocks) {
      if (!b || typeof b !== "object") continue;
      if (b.type === "heading" || b.type === "paragraph" || b.type === "quote") {
        const clean = stripHtml(b.html || b.text || "");
        if (clean) parts.push(clean);
      } else if (b.type === "list" && Array.isArray(b.items)) {
        const listTxt = b.items.map((i) => stripHtml(typeof i === "string" ? i : i?.text || "")).filter(Boolean).join("; ");
        if (listTxt) parts.push(listTxt);
      } else if (b.type === "table") {
        const hdr = Array.isArray(b.headers) ? b.headers.join(" | ") : "";
        if (hdr) parts.push(hdr);
      }
    }
    if (parts.length > 0) return parts.join("\n").slice(0, 2600);
  }
  return stripHtml(fallbackContent).slice(0, 2600);
};

const safeParseJson = (rawText = "") => {
  const cleaned = String(rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
};

const buildFallbackResult = ({ ruleKey, title, keyword, headings = [] }) => {
  const topic = keyword || title || "this topic";
  switch (ruleKey) {
    case "faqSchema":
      return {
        items: [
          {
            question: `What should you know first about ${topic}?`,
            answer: `${title || topic} covers the essential criteria, key benefits, and practical steps so readers can evaluate options and make informed decisions quickly.`,
          },
          {
            question: `How do you get the best results with ${topic}?`,
            answer: `Start by matching key features to your specific goals, comparing verified specifications side-by-side, and following recommended best practices.`,
          },
          {
            question: `What common mistakes should be avoided when choosing ${topic}?`,
            answer: `Avoid deciding purely on headline claims without checking compatibility, real-world requirements, and long-term maintenance or support details.`,
          },
        ],
      };
    case "summaryBlock":
      return {
        title: "Direct Answer Summary",
        summary: `${title || topic} explains the core principles, key selection criteria, and actionable steps around ${topic}. Focus on comparing verified features, matching them to your primary use case, and following the checklist below to achieve reliable outcomes.`,
      };
    case "geoContentTypes":
      return {
        mode: "list",
        style: "bullet",
        items: [
          `Define your primary goal and required specs for ${topic} before comparing options.`,
          `Verify core quality indicators, compatibility, and transparent pricing details.`,
          `Follow a step-by-step evaluation checklist before finalizing your decision.`,
        ],
        headers: ["Key Criteria", "What to Check", "Why It Matters"],
        rows: [
          ["Core Fit", `Match ${topic} to your primary use case`, "Avoids mismatched features"],
          ["Quality & Specs", "Verify concrete specifications & warranty", "Ensures long-term reliability"],
          ["Total Value", "Compare upfront cost vs ongoing upkeep", "Prevents hidden costs"],
        ],
      };
    case "question_headings": {
      const firstH2 = headings[0]?.text || topic;
      return {
        headingText: `How do you choose the right ${topic} for your needs?`,
        rewriteText: firstH2.endsWith("?")
          ? firstH2
          : `What makes ${firstH2} work best in practice?`,
      };
    }
    case "comparison_transparency":
      return {
        headers: ["Evaluation Criteria", "Standard Approach", "Recommended Option"],
        rows: [
          ["Primary Use Case", "General everyday needs", `Optimized for ${topic}`],
          ["Verification Criteria", "Basic overview", "Detailed side-by-side benchmarks"],
          ["Maintenance & Support", "Standard coverage", "Documented care & warranty"],
        ],
      };
    case "ssr_html_readability":
      return {
        heading: `Practical Guide to ${topic}`,
        paragraph: `Understanding ${topic} starts with identifying your primary goal and evaluating the trade-offs that matter most for everyday use. Breaking the decision into clear criteria—core functionality, ease of adoption, and verifiable specifications—ensures consistent results without guesswork.`,
        bullets: [
          `Clarify your top priority for ${topic} before comparing alternatives.`,
          `Review measurable specifications and real-world constraints side-by-side.`,
          `Use a clear checklist to validate compatibility and long-term value.`,
        ],
      };
    case "non_commodity_depth":
      return {
        heading: `Practical Insights & Real-World Trade-Offs for ${topic}`,
        paragraph: `In hands-on evaluations of ${topic}, the biggest difference rarely shows up in headline specs—it comes from edge-case reliability, real workflow fit, and total upkeep over time. Before committing, test how the option performs under your exact daily constraints rather than relying on generic summaries.`,
      };
    case "page_h1": {
      const baseH1 = String(title || topic || "").trim();
      const shortH1 =
        baseH1.length <= 68
          ? baseH1
          : baseH1.slice(0, 65).replace(/\s+\S*$/, "").trim() || baseH1.slice(0, 65);
      return { h1Title: shortH1 };
    }
    case "page_title": {
      const baseTitle = String(title || topic || "").trim();
      const shortSeo =
        baseTitle.length <= 68
          ? baseTitle
          : baseTitle.slice(0, 65).replace(/\s+\S*$/, "").trim() || baseTitle.slice(0, 65);
      return { seoTitle: shortSeo };
    }
    case "page_description": {
      const baseDesc = String(title || topic || "Article summary").trim();
      return {
        metaDescription: `${baseDesc} — practical guide, key takeaways, and actionable steps.`.slice(0, 155),
      };
    }
    case "excerpt": {
      const baseExcerpt = String(title || topic || "this topic").trim();
      return {
        excerpt: `Explore ${baseExcerpt} with clear takeaways, comparison criteria, and practical tips.`,
      };
    }
    case "tags": {
      const kw = String(keyword || topic || "")
        .split(",")[0]
        .trim();
      return {
        tags: [kw, "guide", "tips", "review"].filter(Boolean),
      };
    }
    default:
      return {};
  }
};

async function suggestArticleQuote(brief, blocks, contextText) {
  const plan = [];
  const texts = [];
  let current = null;
  for (const [i, block] of blocks.entries()) {
    if (block?.type === "heading") {
      const title = stripHtml(block.text || block.html);
      current = isFaqHeadingTitle(title) || blocks[i + 1]?.type === "faq-accordion"
        ? null : { title, level: block.level || "h2", afterIndex: i };
      continue;
    }
    if (!current || block?.type !== "paragraph" || !["h2", "h3"].includes(current.level)) continue;
    const text = stripHtml(block.html || block.text);
    if (!text) continue;
    if (plan.at(-1) !== current) {
      current.afterIndex = i;
      plan.push(current);
      texts.push(text);
    } else {
      texts[texts.length - 1] += " " + text;
    }
  }
  if (!plan.length && contextText) {
    plan.push({ level: "h2", title: brief.title, afterIndex: blocks.findIndex((b) => b?.type === "paragraph") });
    texts.push(contextText);
  }
  if (!plan.length) return { source: "unavailable", data: null };
  const sources = await findArticleSources(brief, plan);
  const quotes = await matchFinalQuotes({ brief, plan, texts, sources, request: generateAiContent });
  for (const [index, quote] of quotes) {
    return {
      source: "web",
      data: {
        statement: quote.text, sourceLabel: quote.sourceLabel, sourceUrl: quote.sourceUrl,
        afterIndex: plan[index].afterIndex, quote,
      },
    };
  }
  return { source: "unavailable", data: null };
}

export const generateGeoFixSuggestion = async ({
  ruleKey,
  title = "",
  keyword = "",
  language = "en",
  blocks = [],
  content = "",
  headings = [],
} = {}) => {
  const startedAt = Date.now();
  const hasAiKey = Boolean(
    process.env.OPENAI_API_KEY?.trim() ||
      process.env.OPEN_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim()
  );
  const contextText = extractArticleContext(blocks, content);
  const rawLang = String(language || "").trim().toLowerCase();
  const inferredVi =
    (!rawLang || rawLang === "en" || rawLang === "english") &&
    VI_DIACRITICS_REGEX.test(`${title || ""}\n${contextText || ""}`);
  const langLabel = inferredVi ? "Vietnamese" : getLanguageDisplayName(language);

  if (ruleKey === "fact_citation_density") {
    return suggestArticleQuote({ title, keyword, language: langLabel }, Array.isArray(blocks) ? blocks : [], contextText);
  }

  if (!hasAiKey) {
    logAiModelUsed("GeoFix", {
      provider: "fallback",
      model: "deterministic",
      elapsedMs: Date.now() - startedAt,
      extra: `rule=${ruleKey}`,
    });
    return {
      source: "fallback",
      data: buildFallbackResult({ ruleKey, title, keyword, headings }),
    };
  }

  let taskPrompt = "";
  switch (ruleKey) {
    case "faqSchema":
      taskPrompt = `Generate 3 concise, high-value FAQ pairs in ${langLabel} (question + answer, 1-2 sentences each) specifically grounded in the article below so AI search engines (Google AI Overviews, ChatGPT, Perplexity) can extract direct Q&A citations.
        Return STRICT JSON: {"items": [{"question": "...", "answer": "..."}]}`;
      break;
    case "summaryBlock":
      taskPrompt = `You are a senior GEO (Generative Engine Optimization) editor writing a high-citability Direct Answer / TL;DR summary box placed right under the featured image of an article.

Target language: ${langLabel} (write 100% in ${langLabel}; do NOT mix English words unless they are proper nouns/technical terms already in the article).

Follow these strict GEO rules:
1. Answer-First (Inverted Pyramid): Start Sentence 1 immediately with the direct, self-contained answer or core conclusion to the article's topic. NEVER use meta-intro filler such as "In this article", "This guide explains", "Discover", "Bài viết này sẽ", "Hướng dẫn này giúp bạn", or "Hãy cùng tìm hiểu".
2. Grounded Concrete Synthesis: Sentence 2 must summarize the 2–4 specific criteria, steps, comparisons, or key takeaways actually present in the article's headings and body content below.
3. Actionable Takeaway (optional Sentence 3): End with one concise, practical recommendation helping the reader decide or act immediately.
4. Optimal Extraction Length: Write 2–3 tight sentences, roughly 45–80 words total (standalone so Google AI Overviews, Perplexity, and ChatGPT Search can quote it verbatim).
5. Zero Hallucination: Do NOT invent any statistics, percentages, prices, dates, or claims not grounded in the provided article context.
6. Natural Title: Return a concise, natural box title in ${langLabel} (e.g., "Tóm tắt nhanh" for Vietnamese, "Direct Answer Summary" for English).

Return STRICT JSON only: {"title": "...", "summary": "..."}`;
      break;
    case "geoContentTypes":
      taskPrompt = `Extract or synthesize the key takeaways from this article in ${langLabel} into BOTH a concise structured bullet list (3-5 items) AND a 3-column comparison/breakdown table (headers + 3 rows) specifically tailored to the article's real topic (no unrelated industries).
        Return STRICT JSON: {"mode": "list", "style": "bullet", "items": ["..."], "headers": ["...", "...", "..."], "rows": [["...", "...", "..."]]}`;
      break;
    case "question_headings":
      taskPrompt = `Suggest a natural question-based H2 subheading in ${langLabel} tailored to the article topic, plus a question-style rewrite in ${langLabel} of the existing heading if provided (${headings[0]?.text || "none"}).
        Return STRICT JSON: {"headingText": "...", "rewriteText": "..."}`;
      break;
    case "comparison_transparency":
      taskPrompt = `Create a transparent 3-column comparison table in ${langLabel} (headers + 3-4 rows) comparing options/criteria directly relevant to the article topic.
        Return STRICT JSON: {"headers": ["Criteria", "Option A", "Option B"], "rows": [["...", "...", "..."]]}`;
      break;
    case "ssr_html_readability":
      taskPrompt = `Write a helpful section in ${langLabel} (1 H2 heading, 1 concise explanatory paragraph ~60-90 words, and 3 actionable bullet points) specifically expanding this article's topic cleanly.
        Return STRICT JSON: {"heading": "...", "paragraph": "...", "bullets": ["...", "...", "..."]}`;
      break;
    case "non_commodity_depth":
      taskPrompt = `Write an original, non-commodity expert insight section in ${langLabel} (1 H2 heading + 1 concrete paragraph ~70-100 words grounded in practical trade-offs, edge cases, or decision criteria for this exact topic—strictly NO generic AI clichés like "In today's fast-paced world" or "delve into").
        Return STRICT JSON: {"heading": "...", "paragraph": "..."}`;
      break;
    case "page_h1":
      taskPrompt = `Rewrite the article's main H1 headline in ${langLabel} so it is clear, natural, includes the focus keyword near the start, and is STRICTLY between 35 and 65 characters long (<= 70 characters max).
        Return STRICT JSON: {"h1Title": "..."}`;
      break;
    case "page_title":
      taskPrompt = `Rewrite the article's SEO Meta Title in ${langLabel} so it includes the focus keyword early and is STRICTLY between 35 and 68 characters long (<= 70 characters max).
        Return STRICT JSON: {"seoTitle": "..."}`;
      break;
    case "page_description":
      taskPrompt = `Write a compelling, natural SEO Meta Description in ${langLabel} strictly between 120 and 155 characters long, summarizing the article and including the focus keyword naturally. Avoid generic clichés.
        Return STRICT JSON: {"metaDescription": "..."}`;
      break;
    case "excerpt":
      taskPrompt = `Write a concise, engaging 1-2 sentence article excerpt/summary in ${langLabel} (~140-220 characters) grounded in the article.
        Return STRICT JSON: {"excerpt": "..."}`;
      break;
    case "tags":
      taskPrompt = `Suggest 4-6 relevant, concise blog tags in ${langLabel} matching the article topic.
        Return STRICT JSON: {"tags": ["...", "..."]}`;
      break;
    default:
      return {
        source: "fallback",
        data: buildFallbackResult({ ruleKey, title, keyword, headings }),
      };
  }

  try {
    const prompt = `Language: ${langLabel}
      Article Title: ${title || "Untitled"}
      Focus Keyword: ${keyword || "(none)"}
      Existing Article Excerpt:
      ${contextText || "(No body text yet)"}

      Task:
      ${taskPrompt}`;

    const res = await generateAiContent({
      contents: prompt,
      systemInstruction:
        "You are an expert GEO (Generative Engine Optimization) & SEO editor. Always match the article's exact domain/industry and language. Never invent fake statistics or apparel/fashion clichés for unrelated topics. Output valid JSON only.",
      temperature: 0.4,
      maxOutputTokens: 900,
      responseMimeType: "application/json",
      timeoutMs: 20000,
    });

    const parsed = safeParseJson(res.text);
    const activeProvider = res.provider || "openai";
    logAiModelUsed("GeoFix", {
      provider: activeProvider,
      model: res.model,
      elapsedMs: Date.now() - startedAt,
      extra: `rule=${ruleKey}`,
    });
    return { source: activeProvider, model: res.model, data: parsed };
  } catch {
    logAiModelUsed("GeoFix", {
      provider: "fallback",
      model: "deterministic",
      elapsedMs: Date.now() - startedAt,
      extra: `rule=${ruleKey}`,
    });
    return {
      source: "fallback",
      data: buildFallbackResult({ ruleKey, title, keyword, headings }),
    };
  }
};

export const detectArticleLanguage = async ({
  blogId = null,
  title = "",
  sampleText = "",
  blocks = [],
  content = "",
} = {}) => {
  const startedAt = Date.now();
  const bodySnippet = stripHtml(sampleText) || extractArticleContext(blocks, content);
  const combined = `${stripHtml(title)}\n${bodySnippet}`.trim().slice(0, 900);

  if (!combined) {
    return { language: "en", source: "default" };
  }

  let detected = VI_DIACRITICS_REGEX.test(combined) ? "vi" : "en";
  let source = "heuristic";

  try {
    const res = await generateAiContent({
      contents: `Detect the primary language of this blog article from its title and opening paragraphs.
Allowed codes: "en" (English), "vi" (Vietnamese), "fr" (French), "de" (German), "es" (Spanish).
Return STRICT JSON: {"language": "vi"}

Text:
${combined}`,
      systemInstruction:
        "You are a precise language identification classifier. Return valid JSON only with key 'language' set to one of: en, vi, fr, de, es.",
      temperature: 0,
      maxOutputTokens: 60,
      responseMimeType: "application/json",
      timeoutMs: 12000,
    });

    const parsed = safeParseJson(res.text);
    if (parsed?.language) {
      detected = normalizeLangCode(parsed.language);
      source = res.provider || "openai";
      logAiModelUsed("DetectLanguage", {
        provider: source,
        model: res.model,
        elapsedMs: Date.now() - startedAt,
        extra: `lang=${detected}`,
      });
    }
  } catch {
    // Keep heuristic fallback if AI call fails
  }

  if (blogId && mongoose.Types.ObjectId.isValid(String(blogId))) {
    await Blog.findByIdAndUpdate(blogId, { $set: { language: detected } }).catch(() => {});
  }

  return { language: detected, source };
};
