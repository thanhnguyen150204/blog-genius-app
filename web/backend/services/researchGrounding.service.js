import * as cheerio from "cheerio";
import {
  generateGeminiContent,
  resolveGeminiModels,
} from "./geminiClient.service.js";

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const DEFAULT_OPENAI_MODELS = ["gpt-6.2-sol"];
const OPENAI_COOLDOWN_MS = 60_000;
const openAiModelCooldownUntil = new Map();

// Shared numeric + technical/measurement unit pattern used for both extraction and verification
export const NUMERIC_SPEC_REGEX_SOURCE =
  "\\b(\\d+(?:[.,]\\d+)?)\\s*(?:x|lần|times|giờ|h\\b|ngày|tháng|năm|tuần|phút|giây|mah|dpi|hz|gram|g\\b|kg|mm|cm|inch(?:es)?|nits?|watts?|w\\b|atm|mg|ml|spf|nút|buttons?|hours?|days?|months?|years?|triệu|nghìn|đồng|vnđ|k\\b)";

// In-memory cache for Serper.dev Page 1 SERP results (20m TTL to preserve credits)
const serperResultCache = new Map();

export function getGeminiApiKey() {
  return (process.env.GEMINI_API_KEY || "").trim();
}

export function isGeminiConfigured() {
  return Boolean(getGeminiApiKey());
}

export function getOpenAiApiKey() {
  return (process.env.OPENAI_API_KEY || "").trim();
}

export function isOpenAiConfigured() {
  return Boolean(getOpenAiApiKey());
}

export function isResearchLlmConfigured() {
  return isOpenAiConfigured() || isGeminiConfigured();
}

export function isSerperConfigured() {
  return Boolean((process.env.SERPER_API_KEY || "").trim());
}

export function resolveOpenAiModels(preferredModel = null) {
  const configured =
    preferredModel?.trim() ||
    process.env.OPENAI_RESEARCH_MODEL?.trim() ||
    process.env.OPENAI_MODEL?.trim();
  if (!configured) return [...DEFAULT_OPENAI_MODELS];
  return [configured, ...DEFAULT_OPENAI_MODELS.filter((m) => m !== configured)];
}

export function resolveResearchProviderOrder(preferredProvider = null) {
  const mode = (
    preferredProvider ||
    process.env.AI_RESEARCH_PROVIDER ||
    "auto"
  )
    .trim()
    .toLowerCase();

  const order = [];
  if (mode === "gemini") {
    if (isGeminiConfigured()) order.push("gemini");
    if (isOpenAiConfigured()) order.push("openai");
  } else {
    // Default ("auto" or "openai"): prioritize OpenAI GPT when paid key is configured, then Gemini fallback
    if (isOpenAiConfigured()) order.push("openai");
    if (isGeminiConfigured()) order.push("gemini");
  }
  return order;
}

export function getLocaleParams(language = "vi") {
  const isEn = String(language || "vi").toLowerCase().startsWith("en");
  return isEn
    ? { isEn: true, hl: "en", gl: "US", geo: "US", ceid: "US:en", wikiLang: "en" }
    : { isEn: false, hl: "vi", gl: "VN", geo: "VN", ceid: "VN:vi", wikiLang: "vi" };
}

function extractDomain(url = "") {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function parseJsonSafely(rawText = "{}") {
  const cleaned = String(rawText || "{}")
    .replace(/```(?:json)?|```/gi, "")
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  return JSON.parse(match ? match[0] : cleaned);
}

/**
 * Execute Gemini JSON generation using the shared @google/genai client
 * (tries gemini-4-hydrogen first, then falls back cleanly through Flash models).
 */
export async function callGeminiJson({
  prompt,
  systemInstruction = "",
  temperature = 0.25,
  timeoutMs = 20000,
  preferredModel = null,
  jsonSchema = null,
}) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const effectiveSystem = jsonSchema
    ? `${systemInstruction ? `${systemInstruction}\n\n` : ""}STRICT JSON SCHEMA (ALL REQUIRED KEYS MUST BE NON-EMPTY):\n${JSON.stringify(jsonSchema)}`
    : systemInstruction;

  const models = preferredModel ? resolveGeminiModels(preferredModel) : resolveGeminiModels();
  const { text: rawText, model } = await generateGeminiContent({
    apiKey,
    models,
    contents: prompt,
    systemInstruction: effectiveSystem || undefined,
    responseMimeType: "application/json",
    temperature,
    timeoutMs,
  });

  const parsed = parseJsonSafely(rawText);
  return { parsed, modelUsed: model, provider: "gemini" };
}

/**
 * Execute OpenAI GPT JSON generation with optional strict Structured Outputs (json_schema).
 * Falls back cleanly to json_object if a model rejects strict json_schema.
 */
export async function callOpenAiJson({
  prompt,
  systemInstruction = "",
  temperature = 0.25,
  timeoutMs = 22000,
  preferredModel = null,
  jsonSchema = null,
  schemaName = "research_response",
}) {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1")
    .trim()
    .replace(/\/+$/, "");
  const candidates = resolveOpenAiModels(preferredModel);
  const now = Date.now();
  const ready = candidates.filter((m) => (openAiModelCooldownUntil.get(m) || 0) <= now);
  const activeModels = ready.length > 0 ? ready : candidates;

  let lastError = null;

  for (const model of activeModels) {
    const isReasoningModel = /^(?:o[134]|gpt-5|gpt-6)(?:[.-]|$)/i.test(model);
    const messages = [];
    if (systemInstruction) {
      messages.push({
        role: isReasoningModel ? "developer" : "system",
        content: systemInstruction,
      });
    }
    messages.push({ role: "user", content: prompt });

    const responseFormats = jsonSchema
      ? [
          {
            type: "json_schema",
            json_schema: {
              name: schemaName,
              strict: true,
              schema: jsonSchema,
            },
          },
          { type: "json_object" },
        ]
      : [{ type: "json_object" }];

    for (let fmtIdx = 0; fmtIdx < responseFormats.length; fmtIdx++) {
      const responseFormat = responseFormats[fmtIdx];
      try {
        const body = {
          model,
          messages,
          response_format: responseFormat,
        };
        if (isReasoningModel) {
          body.reasoning_effort = "low";
        } else if (temperature !== undefined) {
          body.temperature = temperature;
        }

        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(isReasoningModel ? Math.max(timeoutMs, 65000) : timeoutMs),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errMsg = data?.error?.message || `OpenAI HTTP ${res.status}`;
          if (
            res.status === 400 &&
            responseFormat.type === "json_schema" &&
            fmtIdx + 1 < responseFormats.length
          ) {
            continue;
          }
          const err = new Error(errMsg);
          err.status = res.status;
          throw err;
        }

        const rawContent = data?.choices?.[0]?.message?.content || "{}";
        const parsed = parseJsonSafely(rawContent);
        return {
          parsed,
          modelUsed: data?.model || model,
          provider: "openai",
          usage: data?.usage || null,
        };
      } catch (err) {
        lastError = err;
        const status = err?.status;
        if (status === 429 || status === 503 || status === 500 || err?.name === "TimeoutError") {
          openAiModelCooldownUntil.set(model, Date.now() + OPENAI_COOLDOWN_MS);
        }
        if (status === 401 || status === 403) {
          throw err;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All candidate OpenAI models failed.");
}

/**
 * Unified Dual-Provider Research LLM router (OpenAI GPT + Gemini SDK fallback).
 */
export async function callResearchLlmJson({
  prompt,
  systemInstruction = "",
  temperature = 0.25,
  timeoutMs = 22000,
  preferredProvider = null,
  preferredOpenAiModel = null,
  preferredGeminiModel = null,
  jsonSchema = null,
  schemaName = "research_response",
}) {
  const order = resolveResearchProviderOrder(preferredProvider);
  if (order.length === 0) {
    throw new Error("Neither OPENAI_API_KEY nor GEMINI_API_KEY is configured.");
  }

  let lastError = null;
  for (const provider of order) {
    try {
      if (provider === "openai") {
        return await callOpenAiJson({
          prompt,
          systemInstruction,
          temperature,
          timeoutMs,
          preferredModel: preferredOpenAiModel,
          jsonSchema,
          schemaName,
        });
      }
      return await callGeminiJson({
        prompt,
        systemInstruction,
        temperature,
        timeoutMs,
        preferredModel: preferredGeminiModel,
        jsonSchema,
      });
    } catch (err) {
      lastError = err;
      console.warn(`[ResearchLlm] Provider "${provider}" failed (${err.message}), trying next if available.`);
    }
  }

  throw lastError || new Error("All configured research LLM providers failed.");
}

/**
 * Fetch real search queries from Google Autocomplete (free unlimited Suggest API).
 * Supports single-pass downstream deduplication (dedupe: false default) so multi_seed signals stay intact.
 */
export async function fetchGoogleAutocomplete(
  seeds = [],
  language = "vi",
  { maxSeeds = 14, dedupe = false } = {}
) {
  const { hl, gl } = getLocaleParams(language);
  const limit = Math.min(Math.max(Number(maxSeeds) || 14, 1), 16);
  const seedList = Array.from(
    new Set(
      (Array.isArray(seeds) ? seeds : [seeds])
        .map((s) => String(s || "").trim())
        .filter(Boolean)
    )
  ).slice(0, limit);

  if (seedList.length === 0) return [];

  const results = await Promise.allSettled(
    seedList.map(async (seed, seedIndex) => {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${hl}&gl=${gl}&q=${encodeURIComponent(
        seed
      )}`;
      const res = await fetch(url, {
        headers: { "User-Agent": DEFAULT_USER_AGENT },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return [];
      const data = await res.json();
      const suggestions = Array.isArray(data?.[1]) ? data[1] : [];
      return suggestions.map((kw, idx) => ({
        keyword: String(kw || "").trim(),
        rank: idx + 1,
        seedIndex,
        seedUsed: seed,
      }));
    })
  );

  const flatItems = results.flatMap((r) =>
    r.status === "fulfilled" ? r.value.filter((item) => item.keyword) : []
  );

  if (!dedupe) {
    return flatItems;
  }

  const merged = new Map();
  for (const item of flatItems) {
    const key = item.keyword.toLowerCase();
    const existing = merged.get(key);
    const isBetter =
      !existing ||
      item.rank < existing.rank ||
      (item.rank === existing.rank && item.seedIndex < existing.seedIndex);
    if (isBetter) {
      merged.set(key, item);
    }
  }

  return Array.from(merged.values());
}

/**
 * Fetch Page 1 Google Search bundle via Serper.dev (1 credit, cached for 20m).
 * Returns { available, organic, relatedSearches, peopleAlsoAsk }.
 */
export async function fetchSerperBundle(query, language = "vi", num = 10) {
  const apiKey = (process.env.SERPER_API_KEY || "").trim();
  const cleanQuery = String(query || "").trim();
  if (!apiKey || !cleanQuery) {
    return { available: false, organic: [], relatedSearches: [], peopleAlsoAsk: [] };
  }

  const { hl, gl } = getLocaleParams(language);
  const cacheKey = `${cleanQuery.toLowerCase()}__${gl}__${hl}`;
  const cached = serperResultCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 20 * 60 * 1000) {
    return cached.data;
  }

  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: cleanQuery,
        gl: gl.toLowerCase(),
        hl,
        num: Math.min(Math.max(Number(num) || 10, 4), 10),
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`[ResearchGrounding] Serper HTTP ${res.status}: ${errText.slice(0, 120)}`);
      return { available: false, organic: [], relatedSearches: [], peopleAlsoAsk: [] };
    }

    const data = await res.json();

    const organic = (Array.isArray(data?.organic) ? data.organic : [])
      .filter((r) => r?.link && r?.title)
      .map((r, idx) => ({
        title: String(r.title).trim(),
        url: String(r.link).trim(),
        snippet: String(r.snippet || "").trim().slice(0, 420),
        position: Number(r.position) || idx + 1,
        origin: "serper_google_search",
      }));

    const relatedSearches = (Array.isArray(data?.relatedSearches) ? data.relatedSearches : [])
      .map((r, idx) => ({
        keyword: String(r?.query || r || "").trim(),
        rank: idx + 1,
      }))
      .filter((r) => r.keyword);

    const peopleAlsoAsk = (Array.isArray(data?.peopleAlsoAsk) ? data.peopleAlsoAsk : [])
      .filter((r) => r?.question)
      .map((r, idx) => ({
        question: String(r.question).trim(),
        snippet: String(r.snippet || "").trim().slice(0, 380),
        title: String(r.title || r.question).trim(),
        url: String(r.link || "").trim(),
        rank: idx + 1,
      }));

    const bundle = {
      available: organic.length > 0 || relatedSearches.length > 0 || peopleAlsoAsk.length > 0,
      organic,
      relatedSearches,
      peopleAlsoAsk,
    };

    if (bundle.available) {
      serperResultCache.set(cacheKey, { data: bundle, fetchedAt: Date.now() });
    }
    return bundle;
  } catch (err) {
    console.warn("[ResearchGrounding] Serper warning:", err.message);
    return { available: false, organic: [], relatedSearches: [], peopleAlsoAsk: [] };
  }
}

/**
 * Lightweight HTTP reachability & redirect check for source URLs.
 */
export async function resolveAndVerifyUrl(rawUrl, timeoutMs = 3500) {
  const cleanUrl = String(rawUrl || "").trim();
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    return { resolvedUrl: cleanUrl, domain: "", httpStatus: null, reachable: false };
  }

  let resolvedUrl = cleanUrl;
  let httpStatus = null;
  let reachable = false;

  try {
    let res = await fetch(cleanUrl, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": DEFAULT_USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ([400, 403, 405].includes(res.status)) {
      res = await fetch(cleanUrl, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": DEFAULT_USER_AGENT, Range: "bytes=0-1024" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    }
    resolvedUrl = res.url || cleanUrl;
    httpStatus = res.status;
    reachable = res.status >= 200 && res.status < 400;
  } catch {
    httpStatus = null;
    reachable = false;
  }

  return {
    resolvedUrl,
    domain: extractDomain(resolvedUrl),
    httpStatus,
    reachable,
  };
}

/**
 * Fetch an article page, strip boilerplate via Cheerio, and extract up to 6
 * topic-relevant factual sentences/specs/statistics from the main article body.
 */
export async function fetchAndExtractArticleEvidence(
  rawUrl,
  topicKeywords = [],
  timeoutMs = 4800
) {
  const cleanUrl = String(rawUrl || "").trim();
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    return {
      resolvedUrl: cleanUrl,
      domain: "",
      httpStatus: null,
      reachable: false,
      extractedFacts: [],
      extractedText: "",
    };
  }

  let resolvedUrl = cleanUrl;
  let httpStatus = null;

  try {
    const res = await fetch(cleanUrl, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": DEFAULT_USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    resolvedUrl = res.url || cleanUrl;
    httpStatus = res.status;
    const reachable = res.status >= 200 && res.status < 400;

    if (!reachable) {
      return {
        resolvedUrl,
        domain: extractDomain(resolvedUrl),
        httpStatus,
        reachable: false,
        extractedFacts: [],
        extractedText: "",
      };
    }

    const contentType = String(res.headers.get("content-type") || "").toLowerCase();
    if (
      contentType &&
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml") &&
      !contentType.includes("text/plain")
    ) {
      return {
        resolvedUrl,
        domain: extractDomain(resolvedUrl),
        httpStatus,
        reachable: true,
        extractedFacts: [],
        extractedText: "",
      };
    }

    const rawHtml = (await res.text()).slice(0, 450000);
    const $ = cheerio.load(rawHtml);

    $(
      "script, style, noscript, svg, iframe, nav, header, footer, aside, form, button, .sidebar, .menu, .breadcrumb, .breadcrumbs, .advertisement, .ads, .comment, .comments, .related-posts, [aria-hidden='true']"
    ).remove();

    const mainSelectors = [
      "article",
      "main",
      "[role='main']",
      ".post-content",
      ".entry-content",
      ".article-content",
      ".content-detail",
      ".fck_detail",
      ".detail-content",
      ".news-content",
    ];
    let container = null;
    for (const sel of mainSelectors) {
      const candidate = $(sel).first();
      if (candidate.length && candidate.text().replace(/\s+/g, " ").trim().length >= 250) {
        container = candidate;
        break;
      }
    }
    if (!container) {
      container = $("body");
    }

    const tokens = Array.from(
      new Set(
        (Array.isArray(topicKeywords) ? topicKeywords : [topicKeywords])
          .join(" ")
          .toLowerCase()
          .split(/[\s,]+/)
          .map((t) => t.replace(/[^\p{L}\p{N}-]/gu, ""))
          .filter((t) => t.length >= 2)
      )
    );

    const hasNumericOrUnitRe = new RegExp(
      `\\d+(?:[.,]\\d+)?\\s*(?:%|pa\\+|iso|fda|usd|\\$)|${NUMERIC_SPEC_REGEX_SOURCE}`,
      "i"
    );
    const hasFactCueRe =
      /\b(?:nghiên cứu|thử nghiệm|khảo sát|theo |chứng nhận|tiêu chuẩn|thông số|độ phân giải|trọng lượng|thời lượng|dung lượng|tỉ lệ|tỷ lệ|study|research|test|spec|certified|standard|report|according to|benchmark)\b/i;
    const noiseRe =
      /(?:cookie|chính sách bảo mật|đăng nhập|đăng ký nhận tin|bản quyền thuộc|tất cả các quyền|subscribe|privacy policy|terms of service|all rights reserved|giỏ hàng|thêm vào giỏ)/i;

    const seenLines = new Set();
    const scoredLines = [];

    container.find("p, li, td, h2, h3").each((_, el) => {
      const rawText = $(el).text().replace(/\s+/g, " ").trim();
      if (rawText.length < 40 || rawText.length > 360) return;
      if (noiseRe.test(rawText)) return;

      const normKey = rawText.toLowerCase();
      if (seenLines.has(normKey)) return;
      seenLines.add(normKey);

      const topicHits = tokens.filter((t) => normKey.includes(t)).length;
      const hasNum = hasNumericOrUnitRe.test(rawText);
      const hasAnyDigit = /\d/.test(rawText);
      const hasFactCue = hasFactCueRe.test(rawText);

      if (!hasNum && !hasFactCue && topicHits === 0) return;

      let score = topicHits * 12;
      if (hasNum) score += 28;
      else if (hasAnyDigit) score += 10;
      if (hasFactCue) score += 18;
      if (el.tagName === "p" || el.tagName === "li") score += 6;

      scoredLines.push({ text: rawText, score });
    });

    scoredLines.sort((a, b) => b.score - a.score);

    const extractedFacts = [];
    let totalLen = 0;
    for (const item of scoredLines) {
      if (extractedFacts.length >= 6 || totalLen >= 1350) break;
      extractedFacts.push(item.text);
      totalLen += item.text.length;
    }

    return {
      resolvedUrl,
      domain: extractDomain(resolvedUrl),
      httpStatus,
      reachable: true,
      extractedFacts,
      extractedText: extractedFacts.join("\n"),
    };
  } catch {
    return {
      resolvedUrl,
      domain: extractDomain(resolvedUrl),
      httpStatus,
      reachable: false,
      extractedFacts: [],
      extractedText: "",
    };
  }
}

function decodeOpenAlexAbstract(invertedIdx) {
  if (!invertedIdx || typeof invertedIdx !== "object") return "";
  const words = [];
  for (const [word, positions] of Object.entries(invertedIdx)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(" ").slice(0, 420);
}

/**
 * Free Academic Grounder (OpenAlex API — no key required).
 */
export async function fetchOpenAlexStudies(query, limit = 3) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return [];
  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(
      cleanQuery
    )}&per-page=${limit}&select=title,publication_year,doi,cited_by_count,abstract_inverted_index,primary_location`;
    const res = await fetch(url, {
      headers: { "User-Agent": "BlogGeniusApp/1.0 (mailto:research@bloggenius.local)" },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    return results
      .filter((w) => w?.title && (w?.doi || w?.primary_location?.landing_page_url))
      .map((w) => {
        const paperUrl = w.doi || w.primary_location?.landing_page_url;
        const snippet = decodeOpenAlexAbstract(w.abstract_inverted_index);
        return {
          title: `${w.title} (${w.publication_year || "N/A"}, ${w.cited_by_count || 0} citations)`,
          url: paperUrl,
          snippet:
            snippet ||
            `Peer-reviewed research (${w.publication_year || "N/A"}) with ${w.cited_by_count || 0} academic citations.`,
          origin: "openalex_academic",
        };
      });
  } catch (err) {
    console.warn("[ResearchGrounding] OpenAlex warning:", err.message);
    return [];
  }
}

/**
 * Free Encyclopedia Grounder (Wikipedia API — no key required).
 */
export async function fetchWikipediaSources(query, language = "vi", limit = 2) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return [];
  const { wikiLang } = getLocaleParams(language);
  try {
    const url = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanQuery
    )}&format=json&srlimit=${limit}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "BlogGeniusApp/1.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.query?.search) ? data.query.search : [];
    return items.map((item) => ({
      title: `${item.title} — Wikipedia (${wikiLang.toUpperCase()})`,
      url: `https://${wikiLang}.wikipedia.org/wiki/${encodeURIComponent(
        String(item.title).replace(/\s+/g, "_")
      )}`,
      snippet: String(item.snippet || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      origin: "wikipedia",
    }));
  } catch (err) {
    console.warn("[ResearchGrounding] Wikipedia warning:", err.message);
    return [];
  }
}

/**
 * Backup News Grounder (used only when SERPER_API_KEY is not configured).
 */
export async function fetchGoogleNewsRss(query, language = "vi", limit = 4) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return [];
  const { hl, gl, ceid } = getLocaleParams(language);
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      cleanQuery
    )}&hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": DEFAULT_USER_AGENT },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    const sources = [];
    for (const block of itemMatches.slice(0, limit)) {
      const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
      const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const title = (titleMatch?.[1] || titleMatch?.[2] || "").trim();
      const link = (linkMatch?.[1] || "").trim();
      if (title && link) {
        sources.push({
          title,
          url: link,
          snippet: pubMatch?.[1] ? `Published: ${pubMatch[1].trim()}` : title,
          origin: "google_news_rss",
        });
      }
    }
    return sources;
  } catch (err) {
    console.warn("[ResearchGrounding] Google News RSS warning:", err.message);
    return [];
  }
}
