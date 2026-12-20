
import dns from "node:dns";
import { GoogleGenAI } from "@google/genai";
import { recordAiUsage } from "./aiUsage.service.js";

dns.setDefaultResultOrder("ipv4first");

export const DEFAULT_GEMINI_MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-4-hydrogen",
];

export const DEFAULT_OPENAI_MODELS = [
  "gpt-6-luna",
];

const RETRYABLE_STATUS_CODES = new Set([429, 503]);
const MODEL_COOLDOWN_MS = 60_000;
const clientCache = new Map();
const modelCooldownUntil = new Map();
const openAiCooldownUntil = new Map();

export function logAiModelUsed(feature, { provider, model, elapsedMs, extra = "" } = {}) {
  const timePart = elapsedMs !== undefined ? `Done in ${elapsedMs}ms | ` : "";
  const extraPart = extra ? ` | ${extra}` : "";
  console.log(
    `[AI ${feature}] ${timePart}provider=${provider || "unknown"} | model=${model || "unknown"}${extraPart}`
  );
}

export function isOpenAiReasoningModel(model) {
  return /^(?:o[134]|gpt-5|gpt-6)(?:[.-]|$)/i.test(String(model || "").trim());
}

export function resolveOpenAiModels(preferredModel) {
  const configured =
    preferredModel?.trim() ||
    process.env.OPENAI_MODEL?.trim() ||
    process.env.OPENAI_RESEARCH_MODEL?.trim();

  if (!configured) return [...DEFAULT_OPENAI_MODELS];
  return [configured, ...DEFAULT_OPENAI_MODELS.filter((m) => m !== configured)];
}

export function getOpenAiApiKey(apiKey) {
  return String(
    apiKey || process.env.OPENAI_API_KEY || process.env.OPEN_AI_API_KEY || ""
  ).trim();
}

export function resolvePrimaryProviderOrder(preferredProvider) {
  const mode = String(
    preferredProvider || process.env.AI_PRIMARY_PROVIDER || "openai"
  )
    .trim()
    .toLowerCase();
  const hasOpenAi = Boolean(getOpenAiApiKey());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  const order = [];
  if (mode === "gemini") {
    if (hasGemini) order.push("gemini");
    if (hasOpenAi) order.push("openai");
  } else {
    if (hasOpenAi) order.push("openai");
    if (hasGemini) order.push("gemini");
  }
  return order;
}

export function getGeminiClient(apiKey) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) {
    throw new Error("GEMINI_API_KEY is not configured in backend environment variables.");
  }

  if (!clientCache.has(cleanKey)) {
    clientCache.set(cleanKey, new GoogleGenAI({ apiKey: cleanKey, apiVersion: "v1beta" }));
  }
  return clientCache.get(cleanKey);
}

export function resolveGeminiModels(preferredModel) {
  const configured =
    preferredModel?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    process.env.GEMINI_ARTICLE_MODEL?.trim();

  if (!configured) return [...DEFAULT_GEMINI_MODELS];
  return [configured, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== configured)];
}

function getErrorStatus(err) {
  return err?.status ?? err?.statusCode ?? err?.error?.code;
}

function isRetryableError(err) {
  const status = getErrorStatus(err);
  if (RETRYABLE_STATUS_CODES.has(status)) return true;
  const name = err?.name || "";
  return name === "TimeoutError" || name === "AbortError" || name === "APIConnectionError";
}

export async function generateGeminiContent({
  apiKey,
  models,
  contents,
  systemInstruction,
  cachedContent,
  temperature,
  maxOutputTokens,
  responseMimeType,
  timeoutMs = 15000,
  maxAttemptsPerModel,
}) {
  const ai = getGeminiClient(apiKey);
  const candidateModels =
    Array.isArray(models) && models.length > 0 ? models : resolveGeminiModels();

  const now = Date.now();
  const readyModels = candidateModels.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const activeModels = readyModels.length > 0 ? readyModels : candidateModels;
  const attemptsLimit =
    maxAttemptsPerModel ?? (activeModels.length > 1 ? 1 : 2);

  let lastError = null;

  for (const model of activeModels) {
    for (let attempt = 1; attempt <= attemptsLimit; attempt++) {
      const t0 = Date.now();
      console.log(`[Gemini] Trying model=${model} (attempt ${attempt}/${attemptsLimit}, timeout=${timeoutMs}ms)`);
      try {
        const config = {
          abortSignal: AbortSignal.timeout(timeoutMs),
        };
        if (temperature !== undefined) config.temperature = temperature;
        if (maxOutputTokens !== undefined) config.maxOutputTokens = maxOutputTokens;
        if (responseMimeType) config.responseMimeType = responseMimeType;

        if (cachedContent) {
          config.cachedContent = cachedContent;
        } else if (systemInstruction) {
          config.systemInstruction = systemInstruction;
        }

        const response = await ai.models.generateContent({
          model,
          contents,
          config,
        });

        const usageMeta = response?.usageMetadata || {};
        console.log(
          `[Gemini] SUCCESS model=${model} | ${Date.now() - t0}ms | tokens=${usageMeta.totalTokenCount || 0} (in=${usageMeta.promptTokenCount || 0}, out=${usageMeta.candidatesTokenCount || 0})`
        );
        await recordAiUsage({
          provider: "gemini",
          usage: usageMeta,
          prompt: [config.systemInstruction, contents],
          completion: response?.text,
        });

        return {
          text: response?.text || "",
          usage: usageMeta,
          model,
        };
      } catch (err) {
        lastError = err;
        const status = getErrorStatus(err) || "n/a";
        const retryable = isRetryableError(err);
        console.warn(
          `[Gemini] FAIL model=${model} | ${Date.now() - t0}ms | status=${status} | retryable=${retryable} | ${err?.message || err}`
        );
        if (retryable) {
          modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
        }
        if (attempt < attemptsLimit && retryable) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All candidate Gemini models failed.");
}

export async function generateOpenAiContent({
  apiKey,
  models,
  contents,
  systemInstruction,
  temperature,
  maxOutputTokens,
  responseMimeType,
  promptCacheKey,
  timeoutMs = 25000,
}) {
  const cleanKey = getOpenAiApiKey(apiKey);
  if (!cleanKey) {
    throw new Error("OPENAI_API_KEY is not configured in backend environment variables.");
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1")
    .trim()
    .replace(/\/+$/, "");
  const candidateModels =
    Array.isArray(models) && models.length > 0 ? models : resolveOpenAiModels();

  const now = Date.now();
  const readyModels = candidateModels.filter((m) => (openAiCooldownUntil.get(m) || 0) <= now);
  const activeModels = readyModels.length > 0 ? readyModels : candidateModels;
  const userText = typeof contents === "string" ? contents : JSON.stringify(contents);
  const wantJson = responseMimeType === "application/json";

  let lastError = null;

  for (const model of activeModels) {
    const reasoningModel = isOpenAiReasoningModel(model);
    const messages = [];
    if (systemInstruction) {
      messages.push({
        role: reasoningModel ? "developer" : "system",
        content: systemInstruction,
      });
    }
    messages.push({ role: "user", content: userText });

    const body = { model, messages };
    if (promptCacheKey && baseUrl === "https://api.openai.com/v1") {
      body.prompt_cache_key = promptCacheKey;
    }
    if (wantJson) {
      body.response_format = { type: "json_object" };
    }
    if (reasoningModel) {
      if (maxOutputTokens) {
        body.max_completion_tokens = Math.max(Number(maxOutputTokens) * 4, 1500);
      }
    } else {
      if (temperature !== undefined) body.temperature = temperature;
      if (maxOutputTokens) body.max_tokens = Number(maxOutputTokens);
    }

    const t0 = Date.now();
    const effectiveTimeout = reasoningModel ? Math.max(timeoutMs, 25000) : timeoutMs;
    console.log(`[OpenAI] Trying model=${model} (timeout=${effectiveTimeout}ms)`);

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cleanKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(effectiveTimeout),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data?.error?.message || `OpenAI HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }

      const text = data?.choices?.[0]?.message?.content || "";
      const usage = data?.usage || {};
      const resolvedModel = data?.model || model;
      const promptTokens = usage.prompt_tokens || 0;
      const completionTokens = usage.completion_tokens || 0;
      const totalTokens = usage.total_tokens || promptTokens + completionTokens;

      console.log(
        `[OpenAI] SUCCESS model=${resolvedModel} | ${Date.now() - t0}ms | tokens=${totalTokens} (in=${promptTokens}, out=${completionTokens})`
      );
      await recordAiUsage({ provider: "gpt", usage, prompt: messages, completion: text });

      return {
        text,
        usage: {
          promptTokenCount: promptTokens,
          candidatesTokenCount: completionTokens,
          cachedContentTokenCount: usage.prompt_tokens_details?.cached_tokens || 0,
        },
        model: resolvedModel,
        provider: "openai",
      };
    } catch (err) {
      lastError = err;
      const status = getErrorStatus(err) || "n/a";
      console.warn(
        `[OpenAI] FAIL model=${model} | ${Date.now() - t0}ms | status=${status} | ${err?.message || err}`
      );
      if (status === 429 || status === 503 || status === 500 || isRetryableError(err)) {
        openAiCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      }
      if (status === 401 || status === 403) {
        throw err;
      }
    }
  }

  throw lastError || new Error("All candidate OpenAI models failed.");
}

export async function generateAiContent({
  contents,
  systemInstruction,
  temperature,
  maxOutputTokens,
  responseMimeType,
  timeoutMs = 25000,
  preferredProvider,
  promptCacheKey,
  openAiModels,
  geminiModels,
  openAiApiKey,
  geminiApiKey,
}) {
  const cleanOpenAiKey = getOpenAiApiKey(openAiApiKey);
  const cleanGeminiKey = String(geminiApiKey || process.env.GEMINI_API_KEY || "").trim();
  const mode = String(preferredProvider || process.env.AI_PRIMARY_PROVIDER || "openai")
    .trim()
    .toLowerCase();

  const order = [];
  if (mode === "gemini") {
    if (cleanGeminiKey) order.push("gemini");
    if (cleanOpenAiKey) order.push("openai");
  } else {
    if (cleanOpenAiKey) order.push("openai");
    if (cleanGeminiKey) order.push("gemini");
  }

  if (order.length === 0) {
    throw new Error("Neither OPENAI_API_KEY nor GEMINI_API_KEY is configured in backend environment variables.");
  }

  let lastError = null;
  for (const provider of order) {
    try {
      if (provider === "openai") {
        return await generateOpenAiContent({
          apiKey: cleanOpenAiKey,
          models: openAiModels,
          promptCacheKey,
          contents,
          systemInstruction,
          temperature,
          maxOutputTokens,
          responseMimeType,
          timeoutMs,
        });
      }
      const res = await generateGeminiContent({
        apiKey: cleanGeminiKey,
        models: geminiModels,
        contents,
        systemInstruction,
        temperature,
        maxOutputTokens,
        responseMimeType,
        timeoutMs,
      });
      return { ...res, provider: "gemini" };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("All configured AI providers failed.");
}

export async function tryCreateGeminiContextCache({
  apiKey,
  model,
  displayName = "blog-genius-context",
  systemInstruction,
  contents,
  ttl = "600s",
  timeoutMs = 10000,
}) {
  try {
    const ai = getGeminiClient(apiKey);
    const cache = await ai.caches.create({
      model,
      config: {
        displayName,
        systemInstruction,
        contents,
        ttl,
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });
    return { cacheName: cache?.name || null, model, reason: null };
  } catch (err) {
    return {
      cacheName: null,
      model,
      reason: err?.message || `HTTP ${getErrorStatus(err) || "unknown"}`,
    };
  }
}

export async function deleteGeminiContextCache({ apiKey, cacheName }) {
  if (!cacheName) return;
  try {
    const ai = getGeminiClient(apiKey);
    await ai.caches.delete({ name: cacheName });
  } catch (err) {
    console.warn(`[GeminiCache] Failed to cleanup ${cacheName}:`, err?.message || err);
  }
}

export async function listGeminiModels({ apiKey, timeoutMs = 10000 }) {
  const ai = getGeminiClient(apiKey);
  const pager = await ai.models.list({
    config: {
      pageSize: 100,
      abortSignal: AbortSignal.timeout(timeoutMs),
    },
  });

  const models = [];
  for await (const model of pager) {
    if (model?.supportedActions?.includes("generateContent")) {
      const id = String(model.name || "").replace(/^models\//, "");
      models.push({
        label: model.displayName ? `${model.displayName} (${id})` : id,
        value: id,
      });
    }
  }
  return models;
}
