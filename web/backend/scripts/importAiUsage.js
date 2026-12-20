import fs from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import AiUsage from "../model/aiUsage.model.js";
import { AI_PROVIDERS, usageBucket } from "../services/aiUsage.service.js";

export async function importAiUsage(stores) {
  const buckets = new Map();
  for (const store of stores) {
    for (const row of Object.values(store)) {
      if (!row?.shopDomain || row.shopDomain === "default" || !/^\d{4}-\d\d$/.test(row.month)) continue;
      const bucket = usageBucket(row.shopDomain, row.month);
      const providers = buckets.get(bucket._id)?.providers || {};
      for (const key of AI_PROVIDERS) {
        const source = row.byProvider?.[key];
        if (source?.totalTokens > (providers[key]?.totalTokens || 0)) providers[key] = source;
      }
      buckets.set(bucket._id, { bucket, providers });
    }
  }

  let imported = 0;
  for (const { bucket, providers } of buckets.values()) {
    const increments = { totalTokens: 0 };
    for (const [key, row] of Object.entries(providers)) {
      increments.totalTokens += row.totalTokens;
      for (const field of ["promptTokens", "completionTokens", "totalTokens", "requests"]) {
        increments[`byProvider.${key}.${field}`] = row[field] || 0;
      }
    }
    if (!increments.totalTokens) continue;
    await AiUsage.updateOne({ _id: bucket._id }, { $setOnInsert: bucket }, { upsert: true });
    const result = await AiUsage.updateOne(
      { _id: bucket._id, legacyImported: { $ne: true } },
      { $inc: increments, $set: { legacyImported: true } }
    );
    if (result.modifiedCount) imported += increments.totalTokens;
  }
  return imported;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const path of ["../.env", "../../.env", "../../../.env"]) {
    dotenv.config({ path: fileURLToPath(new URL(path, import.meta.url)) });
  }
  const stores = [];
  for (const path of ["../../../.bloggenius_ai_usage.json", "../database/ai_usage.json"]) {
    try {
      stores.push(JSON.parse(await fs.readFile(new URL(path, import.meta.url), "utf8")));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/blog-genius");
  try {
    console.log("Imported tokens for known shops:", await importAiUsage(stores));
  } finally {
    await mongoose.disconnect();
  }
}
