import { generateAiContent, logAiModelUsed } from "./geminiClient.service.js";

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
    case "fact_citation_density":
      return {
        statement: `When evaluating ${topic}, focus on 3 measurable benchmarks: verified performance specifications, total lifecycle value over 12–24 months, and transparent documentation.`,
        sourceLabel: "",
        sourceUrl: "",
      };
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
        baseTitle.length <= 50
          ? baseTitle
          : baseTitle.slice(0, 48).replace(/\s+\S*$/, "").trim() || baseTitle.slice(0, 48);
      return { seoTitle: shortSeo };
    }
    default:
      return {};
  }
};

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
    process.env.OPENAI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim()
  );
  const contextText = extractArticleContext(blocks, content);
  const langLabel = language === "vi" ? "Vietnamese" : "English";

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
      taskPrompt = `Generate 3 concise, high-value FAQ pairs (question + answer, 1-2 sentences each) specifically grounded in the article below so AI search engines (Google AI Overviews, ChatGPT, Perplexity) can extract direct Q&A citations.
        Return STRICT JSON: {"items": [{"question": "...", "answer": "..."}]}`;
      break;
    case "summaryBlock":
      taskPrompt = `Write a concise, authoritative 2-3 sentence Direct Answer / TL;DR summary block positioned at the top of this article for AI citation readiness. Do not use fluff.
        Return STRICT JSON: {"title": "Direct Answer Summary", "summary": "..."}`;
      break;
    case "geoContentTypes":
      taskPrompt = `Extract or synthesize the key takeaways from this article into BOTH a concise structured bullet list (3-5 items) AND a 3-column comparison/breakdown table (headers + 3 rows) specifically tailored to the article's real topic (no unrelated industries).
        Return STRICT JSON: {"mode": "list", "style": "bullet", "items": ["..."], "headers": ["...", "...", "..."], "rows": [["...", "...", "..."]]}`;
      break;
    case "question_headings":
      taskPrompt = `Suggest a natural question-based H2 subheading tailored to the article topic, plus a question-style rewrite of the existing heading if provided (${headings[0]?.text || "none"}).
        Return STRICT JSON: {"headingText": "...", "rewriteText": "..."}`;
      break;
    case "fact_citation_density":
      taskPrompt = `Write one concrete, informative supporting paragraph grounded in the article context highlighting verifiable criteria or measurable specifics (do NOT invent fake statistics or unverified percentages). Leave sourceUrl empty unless an explicit domain from the article is cited.
        Return STRICT JSON: {"statement": "...", "sourceLabel": "", "sourceUrl": ""}`;
      break;
    case "comparison_transparency":
      taskPrompt = `Create a transparent 3-column comparison table (headers + 3-4 rows) comparing options/criteria directly relevant to the article topic.
        Return STRICT JSON: {"headers": ["Criteria", "Option A", "Option B"], "rows": [["...", "...", "..."]]}`;
      break;
    case "ssr_html_readability":
      taskPrompt = `Write a helpful section (1 H2 heading, 1 concise explanatory paragraph ~60-90 words, and 3 actionable bullet points) specifically expanding this article's topic cleanly.
        Return STRICT JSON: {"heading": "...", "paragraph": "...", "bullets": ["...", "...", "..."]}`;
      break;
    case "non_commodity_depth":
      taskPrompt = `Write an original, non-commodity expert insight section (1 H2 heading + 1 concrete paragraph ~70-100 words grounded in practical trade-offs, edge cases, or decision criteria for this exact topic—strictly NO generic AI clichés like "In today's fast-paced world" or "delve into").
        Return STRICT JSON: {"heading": "...", "paragraph": "..."}`;
      break;
    case "page_h1":
      taskPrompt = `Rewrite the article's main H1 headline so it is clear, natural, includes the focus keyword near the start, and is STRICTLY between 35 and 65 characters long (<= 70 characters max).
        Return STRICT JSON: {"h1Title": "..."}`;
      break;
    case "page_title":
      taskPrompt = `Rewrite the article's SEO Meta Title so it includes the focus keyword early and is STRICTLY between 32 and 50 characters long (leaving room for Shopify's automatic ' - StoreName' suffix under 60 chars / 600px).
        Return STRICT JSON: {"seoTitle": "..."}`;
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
