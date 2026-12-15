import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AsyncLocalStorage } from "node:async_hooks";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const USAGE_FILE_PATH = path.resolve(__dirname, "../../../.bloggenius_ai_usage.json");
const DEFAULT_MONTHLY_TOKEN_LIMIT = 1_000_000;
const shopContextStorage = new AsyncLocalStorage();

export const runWithShopContext = (shopDomain, fn) => {
  if (!shopDomain) return fn();
  return shopContextStorage.run(shopDomain, fn);
};

const getCurrentMonthKey = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

const normalizeShopKey = (shopDomain) =>
  String(shopDomain || "default")
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .trim() || "default";

const getBucketKey = (shopDomain, month = getCurrentMonthKey()) =>
  `${normalizeShopKey(shopDomain)}::${month}`;

const createEmptyMonthBucket = (shopDomain, month) => ({
  shopDomain: normalizeShopKey(shopDomain),
  month,
  totalTokens: 0,
  byProvider: {
    gemini: { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 },
    gpt: { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 },
    qwen: { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 },
  },
});

let usageStore = null;

const loadStore = () => {
  if (usageStore) return usageStore;
  try {
    if (fs.existsSync(USAGE_FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(USAGE_FILE_PATH, "utf8"));
      if (raw && typeof raw === "object" && !raw.month) {
        usageStore = raw;
        return usageStore;
      }
    }
  } catch {
    // ignore corrupt file
  }
  usageStore = {};
  return usageStore;
};

const persistStore = (store) => {
  try {
    const dir = path.dirname(USAGE_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(USAGE_FILE_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // non-fatal
  }
};

export const recordAiUsage = ({
  shopDomain,
  provider = "gemini",
  promptTokens = 0,
  completionTokens = 0,
  totalTokens = 0,
} = {}) => {
  const resolvedShop =
    shopDomain ||
    shopContextStorage.getStore() ||
    process.env.DEV_SHOP_DOMAIN ||
    "default";
  const key = ["gemini", "gpt", "qwen"].includes(provider) ? provider : "gemini";
  const month = getCurrentMonthKey();
  const bucketKey = getBucketKey(resolvedShop, month);
  const pTok = Math.max(0, Number(promptTokens) || 0);
  const cTok = Math.max(0, Number(completionTokens) || 0);
  const tTok = Math.max(pTok + cTok, Number(totalTokens) || 0);

  const store = loadStore();
  if (!store[bucketKey]) {
    store[bucketKey] = createEmptyMonthBucket(resolvedShop, month);
  }

  const bucket = store[bucketKey];
  const target = bucket.byProvider[key];
  target.promptTokens += pTok;
  target.completionTokens += cTok;
  target.totalTokens += tTok;
  target.requests += 1;
  bucket.totalTokens += tTok;

  persistStore(store);
  return bucket;
};

export const getAiUsageSummary = (shopDomain = "default") => {
  const month = getCurrentMonthKey();
  const bucketKey = getBucketKey(shopDomain, month);
  const store = loadStore();
  const bucket = store[bucketKey] || createEmptyMonthBucket(shopDomain, month);

  return {
    shopDomain: bucket.shopDomain,
    month: bucket.month,
    totalTokens: bucket.totalTokens,
    limitTokens: Number(process.env.MONTHLY_TOKEN_LIMIT) || DEFAULT_MONTHLY_TOKEN_LIMIT,
    byProvider: bucket.byProvider,
  };
};
