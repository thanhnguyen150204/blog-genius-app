import { AsyncLocalStorage } from "node:async_hooks";
import AiUsage from "../model/aiUsage.model.js";

const shopContextStorage = new AsyncLocalStorage();
export const AI_PROVIDERS = ["gemini", "gpt", "qwen"];

export const runWithShopContext = (shopDomain, fn) =>
  shopContextStorage.run(shopDomain, fn);

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

export function usageBucket(domain, month = currentMonth()) {
  const shopDomain = String(domain || "").trim().toLowerCase()
    .replace(/^https?:\/\//, "").split("/")[0];
  if (!shopDomain || shopDomain === "default") {
    throw new Error("AI usage requires a shop domain");
  }
  return { _id: `${shopDomain}::${month}`, shopDomain, month };
}

const count = (value) => Number.isSafeInteger(Number(value)) && value > 0 ? Number(value) : 0;
const estimate = (text) => Math.ceil(String(text || "").length / 4);

// Prefer the provider's total. Cached input and reasoning tokens may already be included.
export function tokenCounts(usage = {}, prompt, completion) {
  const input = usage.promptTokenCount ?? usage.prompt_tokens ?? usage.input_tokens
    ?? usage.prompt_eval_count ?? usage.promptTokens;
  const output = usage.candidatesTokenCount ?? usage.completion_tokens ?? usage.output_tokens
    ?? usage.eval_count ?? usage.completionTokens;
  let promptTokens = count(input);
  let completionTokens = count(output);
  const reported = count(usage.totalTokenCount ?? usage.total_tokens ?? usage.totalTokens);
  const extra = count(usage.thoughtsTokenCount) + count(usage.toolUsePromptTokenCount);
  let estimated = false;
  if (!reported) {
    if (input == null && prompt) {
      promptTokens = estimate(typeof prompt === "string" ? prompt : JSON.stringify(prompt));
      estimated = true;
    }
    if (output == null && completion) {
      completionTokens = estimate(completion);
      estimated = true;
    }
  }
  return {
    promptTokens,
    completionTokens,
    totalTokens: reported || promptTokens + completionTokens + extra,
    requests: 1,
    estimatedRequests: estimated ? 1 : 0,
  };
}

export async function recordAiUsage(options) {
  const { shopDomain, provider, usage = options, prompt, completion } = options;
  try {
    const bucket = usageBucket(shopDomain || shopContextStorage.getStore());
    if (!AI_PROVIDERS.includes(provider)) throw new Error("Unknown AI provider");
    const counts = tokenCounts(usage, prompt, completion);
    const increments = { totalTokens: counts.totalTokens };
    for (const [field, value] of Object.entries(counts)) {
      increments[`byProvider.${provider}.${field}`] = value;
    }
    await AiUsage.updateOne(
      { _id: bucket._id },
      { $setOnInsert: { shopDomain: bucket.shopDomain, month: bucket.month }, $inc: increments },
      { upsert: true }
    );
  } catch (error) {
    console.error(`[AI usage] Failed to record ${provider} tokens`, error.message);
  }
}

export async function getAiUsageSummary(shopDomain) {
  const bucket = usageBucket(shopDomain);
  const doc = await AiUsage.findById(bucket._id).lean();
  const byProvider = {};
  for (const provider of AI_PROVIDERS) {
    byProvider[provider] = {
      promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0, estimatedRequests: 0,
      ...doc?.byProvider?.[provider],
    };
  }
  return {
    shopDomain: bucket.shopDomain,
    month: bucket.month,
    totalTokens: doc?.totalTokens ?? 0,
    limitTokens: count(process.env.MONTHLY_TOKEN_LIMIT) || 1_000_000,
    byProvider,
  };
}
