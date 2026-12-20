import mongoose from "mongoose";

const providerUsage = new mongoose.Schema(
  {
    promptTokens: Number,
    completionTokens: Number,
    totalTokens: Number,
    requests: Number,
    estimatedRequests: Number,
  },
  { _id: false }
);

const aiUsageSchema = new mongoose.Schema(
  {
    // A single atomic counter per shop and calendar month.
    _id: String,
    shopDomain: { type: String, required: true },
    month: { type: String, required: true },
    totalTokens: Number,
    byProvider: {
      gemini: providerUsage,
      gpt: providerUsage,
      qwen: providerUsage,
    },
    legacyImported: Boolean,
  },
  { timestamps: true }
);

export default mongoose.model("AiUsage", aiUsageSchema);
