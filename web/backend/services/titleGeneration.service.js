// web/backend/services/titleGeneration.service.js

import dns from "node:dns";
import {
  TITLE_SYSTEM_PROMPT,
  GENERATE_SINGLE_TITLE_PROMPT,
  GENERATE_TITLES_CLOUD_JSON_PROMPT,
} from "../../graphql/constants/prompts/titlePrompts.js";

dns.setDefaultResultOrder("ipv4first");

const DEFAULT_FINE_TUNED_MODEL = "hf.co/Thanh150204/blogenius-qwen-vi-title-gguf:Q4_K_M";
const DEFAULT_TIMEOUT_MS = 45000;
const INTRO_PREAMBLE_PATTERN =
  /(ý tưởng|gợi ý|dưới đây|sau đây|sau|following|suggestions?|here is|here are|từ khóa)/i;
const META_ECHO_LINE_PATTERN =
  /^(?:từ khóa(?:\s+chính|\s+phụ)?|keywords?|primary keyword|secondary keywords?|ngôn ngữ|language|giọng văn|tone|nhiệm vụ|task|phong cách(?:\s+tiếp cận)?|style angle)\s*:/i;

/**
 * Extract a clean single-line title from raw LLM output, skipping preambles or meta echoes.
 */
export function sanitizeCandidateTitle(raw = "") {
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return "";

  const validLines = lines.filter(
    (line) =>
      !(line.endsWith(":") && INTRO_PREAMBLE_PATTERN.test(line)) &&
      !META_ECHO_LINE_PATTERN.test(line)
  );
  if (validLines.length === 0) return "";

  return validLines[0]
    .replace(/^["'“”«»`]+|["'“”«»`]+$/g, "")
    .replace(/^(?:\d+[\.\)]\s*|[\-\*\•]+\s*)+/, "")
    .replace(/^(Tiêu đề|Title)\s*:\s*/i, "")
    .replace(/^["'“”«»`]+|["'“”«»`]+$/g, "")
    .trim();
}

/**
 * Score a candidate title against ScratchSidebarSeo.jsx rules (30-65 chars + primary keyword).
 */
export function scoreTitleSeo(title = "", primaryKeyword = "") {
  const cleanTitle = String(title || "").trim();
  const len = cleanTitle.length;
  const kwLower = String(primaryKeyword || "").trim().toLowerCase();
  const titleLower = cleanTitle.toLowerCase();

  let score = 0;
  const reasons = [];

  if (len >= 30 && len <= 65) {
    score += 40;
    reasons.push(`Optimal length (${len}/65 chars)`);
  } else if (len >= 20 && len <= 75) {
    score += 20;
    reasons.push(`Acceptable length (${len} chars)`);
  } else {
    reasons.push(`Suboptimal length (${len} chars, target 30-65)`);
  }

  if (kwLower && titleLower.includes(kwLower)) {
    score += 40;
    const pos = titleLower.indexOf(kwLower);
    if (pos <= Math.floor(len * 0.4)) {
      score += 10;
      reasons.push("Primary keyword appears early");
    } else {
      reasons.push("Contains primary keyword");
    }
  } else if (kwLower) {
    reasons.push("Missing exact primary keyword");
  }

  if (/\b(202[5-9]|\d+|top|cách|hướng dẫn|bí quyết|so sánh|guide|how to|best)\b/i.test(cleanTitle)) {
    score += 10;
    reasons.push("Strong CTR structure");
  }

  return {
    title: cleanTitle,
    length: len,
    isOptimalLength: len >= 30 && len <= 65,
    hasKeyword: kwLower ? titleLower.includes(kwLower) : false,
    seoScore: Math.min(100, score),
    reasons,
  };
}

/**
 * Parse JSON object cleanly from Cloud LLM response text.
 */
function parseCloudTitlesJson(rawText = "") {
  const cleaned = String(rawText || "").replace(/```(?:json)?|```/gi, "").trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match ? match[0] : cleaned || "{}");
  return Array.isArray(parsed.titles) ? parsed.titles : [];
}

/**
 * Call hosted OpenAI-compatible fine-tuned endpoint (Colab + ngrok or Modal).
 */
async function callFineTunedTitleEndpoint(prompt, temperature = 0.5) {
  const endpoint = process.env.AI_TITLE_API_URL?.trim();
  if (!endpoint) {
    throw new Error("AI_TITLE_API_URL is not configured.");
  }

  const timeoutMs = Number(process.env.FINE_TUNED_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const modelName = process.env.AI_TITLE_MODEL?.trim() || DEFAULT_FINE_TUNED_MODEL;

  const headers = {
    "Content-Type": "application/json",
    "ngrok-skip-browser-warning": "1",
  };
  if (process.env.AI_TITLE_API_KEY?.trim()) {
    headers.Authorization = `Bearer ${process.env.AI_TITLE_API_KEY.trim()}`;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: "system", content: TITLE_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      temperature,
      max_tokens: 90,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Fine-tuned endpoint returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const rawContent = data.choices?.[0]?.message?.content || data.response || "";
  return sanitizeCandidateTitle(rawContent);
}

/**
 * Call OpenAI-compatible Cloud LLM provider (DeepSeek / Qwen / OpenAI) for JSON fallback.
 */
async function callOpenAiCompatibleFallback({ providerName, url, apiKey, model, prompt }) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error(`${providerName} returned HTTP ${res.status}`);
  }

  const data = await res.json();
  const rawContent = data.choices?.[0]?.message?.content || "{}";
  return parseCloudTitlesJson(rawContent);
}

/**
 * Fallback to configured Cloud LLM providers when fine-tuned endpoint is offline or unconfigured.
 */
async function callCloudTitleFallback(params) {
  const prompt = GENERATE_TITLES_CLOUD_JSON_PROMPT(params);

  const openAiCompatibleProviders = [
    {
      providerName: "deepseek",
      url: "https://api.deepseek.com/chat/completions",
      apiKey: process.env.DEEPSEEK_API_KEY,
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
    },
    {
      providerName: "qwen-cloud",
      url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
      apiKey: process.env.QWEN_API_KEY,
      model: process.env.QWEN_MODEL || "qwen-turbo",
    },
    {
      providerName: "openai",
      url: "https://api.openai.com/v1/chat/completions",
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    },
  ];

  for (const cfg of openAiCompatibleProviders) {
    if (!cfg.apiKey?.trim()) continue;
    try {
      const titles = await callOpenAiCompatibleFallback({ ...cfg, prompt });
      if (titles.length > 0) {
        return { provider: cfg.providerName, titles };
      }
    } catch (err) {
      console.warn(`[TitleService] Cloud fallback (${cfg.providerName}) failed:`, err.message);
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    throw new Error("Fine-tuned title endpoint is unavailable and no cloud AI key is configured.");
  }

  const candidateModels = ["gemini-flash-lite-latest", "gemini-flash-latest"];
  let lastError = null;

  for (const model of candidateModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.7,
            },
          }),
          signal: AbortSignal.timeout(15000),
        }
      );

      if (!res.ok) {
        lastError = new Error(`Gemini (${model}) returned HTTP ${res.status}`);
        continue;
      }

      const data = await res.json();
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const titles = parseCloudTitlesJson(raw);
      if (titles.length > 0) {
        return { provider: "gemini-fallback", titles };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("Failed to generate titles from Cloud fallback providers.");
}

const TITLE_ANGLE_VARIANTS = [
  { angle: "Concise direct SEO headline", temperature: 0.45 },
  { angle: "Numbered list or Top collection", temperature: 0.65 },
  { angle: "How-to step-by-step guide", temperature: 0.75 },
  { angle: "Expert tips or buyer secrets", temperature: 0.85 },
  { angle: "2026 trends and benefits focus", temperature: 0.95 },
  { angle: "Question-style high CTR hook", temperature: 0.8 },
  { angle: "Comparison and smart choice angle", temperature: 0.9 },
];

/**
 * Generate and rank Top N (default 5) blog/SEO titles using fine-tuned model with Cloud LLM fallback.
 */
export async function generateTitleService({
  keyword = "",
  secondaryKeywords = [],
  language = "English(US)",
  toneOfVoice = "Professional & Informative",
  mode = "create",
  currentTitle = "",
  contentSummary = "",
  count = 5,
} = {}) {
  const cleanKw = String(keyword || "").trim();
  const cleanCurrentTitle = String(currentTitle || "").trim();
  if (!cleanKw && !cleanCurrentTitle) {
    const err = new Error("Keyword or currentTitle is required to generate title.");
    err.status = 400;
    throw err;
  }

  const targetCount = Math.max(1, Math.min(10, Number(count) || 5));
  // Request extra pool from cloud/fine-tuned so top N after deduplication stays populated
  const poolSize = Math.min(TITLE_ANGLE_VARIANTS.length, Math.max(targetCount, targetCount + 2));
  const promptParams = {
    keyword: cleanKw || cleanCurrentTitle,
    secondaryKeywords,
    language,
    toneOfVoice,
    mode,
    currentTitle: cleanCurrentTitle,
    contentSummary,
    count: poolSize,
  };

  let rawCandidates = [];
  let source = "finetuned-qwen-qlora";

  if (mode !== "cloud-only" && process.env.AI_TITLE_API_URL?.trim()) {
    try {
      const variants = TITLE_ANGLE_VARIANTS.slice(0, poolSize);
      const results = await Promise.allSettled(
        variants.map((v) =>
          callFineTunedTitleEndpoint(
            GENERATE_SINGLE_TITLE_PROMPT({ ...promptParams, angleHint: v.angle }),
            v.temperature
          )
        )
      );
      rawCandidates = results
        .filter((r) => r.status === "fulfilled" && r.value)
        .map((r) => r.value);
    } catch (err) {
      console.warn("[TitleService] Fine-tuned endpoint error:", err.message);
    }
  }

  if (rawCandidates.length === 0) {
    const fallbackResult = await callCloudTitleFallback(promptParams);
    rawCandidates = fallbackResult.titles.map(sanitizeCandidateTitle).filter(Boolean);
    source = fallbackResult.provider;
  }

  // Case-insensitive deduplication preserving first occurrence
  const seen = new Set();
  const uniqueTitles = [];
  for (const cand of rawCandidates) {
    const normalized = cand.toLowerCase();
    if (cand && !seen.has(normalized)) {
      seen.add(normalized);
      uniqueTitles.push(cand);
    }
  }

  const candidates = uniqueTitles
    .map((t) => scoreTitleSeo(t, cleanKw || cleanCurrentTitle))
    .sort((a, b) => {
      if (b.seoScore !== a.seoScore) return b.seoScore - a.seoScore;
      return Number(b.isOptimalLength) - Number(a.isOptimalLength);
    })
    .slice(0, targetCount);

  return {
    recommendedTitle: candidates[0]?.title || "",
    candidates,
    source,
  };
}
