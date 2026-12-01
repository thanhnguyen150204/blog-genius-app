
import dns from "node:dns";
import { GoogleGenAI } from "@google/genai";

// Force IPv4 first to avoid local DNS resolution stalls
dns.setDefaultResultOrder("ipv4first");

export const DEFAULT_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-flash-lite-latest",
];

const RETRYABLE_STATUS_CODES = new Set([429, 503]);
const MODEL_COOLDOWN_MS = 60_000;
const clientCache = new Map();
// Temporarily skip 429/503/timed-out models during a multi-section article burst
const modelCooldownUntil = new Map();

/**
 * Return a cached GoogleGenAI SDK client configured for Gemini Developer API v1beta
 * so preview models (e.g. gemini-4-hydrogen) and context caches work consistently.
 */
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

/**
 * Build prioritized Gemini model list, always trying GEMINI_MODEL / gemini-4-hydrogen first.
 */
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

/**
 * Execute ai.models.generateContent across prioritized Gemini models with retry + fallback.
 */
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
  // Never leave candidate list empty even if all models cooled down recently
  const activeModels = readyModels.length > 0 ? readyModels : candidateModels;
  const attemptsLimit =
    maxAttemptsPerModel ?? (activeModels.length > 1 ? 1 : 2);

  let lastError = null;

  for (const model of activeModels) {
    for (let attempt = 1; attempt <= attemptsLimit; attempt++) {
      try {
        const config = {
          abortSignal: AbortSignal.timeout(timeoutMs),
        };
        if (temperature !== undefined) config.temperature = temperature;
        if (maxOutputTokens !== undefined) config.maxOutputTokens = maxOutputTokens;
        if (responseMimeType) config.responseMimeType = responseMimeType;

        // Gemini rejects requests that send both cachedContent and systemInstruction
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

        return {
          text: response?.text || "",
          usage: response?.usageMetadata || {},
          model,
        };
      } catch (err) {
        lastError = err;
        if (isRetryableError(err)) {
          modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
        }
        if (attempt < attemptsLimit && isRetryableError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All candidate Gemini models failed.");
}

/**
 * Attempt to create an explicit Context Cache via @google/genai SDK (ai.caches.create).
 * Returns { cacheName, model } when created, or { cacheName: null, reason } on unsupported/small inputs.
 */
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

/**
 * Clean up an explicit context cache created for an article generation run.
 */
export async function deleteGeminiContextCache({ apiKey, cacheName }) {
  if (!cacheName) return;
  try {
    const ai = getGeminiClient(apiKey);
    await ai.caches.delete({ name: cacheName });
  } catch (err) {
    console.warn(`[GeminiCache] Failed to cleanup ${cacheName}:`, err?.message || err);
  }
}

/**
 * List available Gemini models supporting generateContent via @google/genai SDK.
 */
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
