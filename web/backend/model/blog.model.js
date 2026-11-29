import mongoose from "mongoose";

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    content: { type: String, required: true },
    metaTitle: { type: String },
    metaDescription: { type: String },
    keywords: [{ type: String }],
    slug: { type: String, unique: true },
    shopId: { type: String, required: true, index: true },
    shopifyArticleId: { type: String, default: null },
    shopifyBlogId: { type: String, default: null },
    publishedAt: { type: Date, default: null },
    liveUrl: { type: String, default: null },
    pageType: { type: String, default: "blog" },
    seoScore: { type: Number, default: 0 },
    geoScore: { type: Number, default: 0 },
    lastAuditedAt: { type: Date, default: null },
    lastAudit: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: String, enum: ["draft", "published"], default: "draft" },
    aiGenerated: { type: Boolean, default: false },
    blocks: { type: Array, default: [] },
    outline: { type: Array, default: [] },
    author: { type: String, default: "Default (Store Default)" },
    featuredImage: { type: String, default: null },
  },
  { timestamps: true }
);

blogSchema.index({ shopId: 1, createdAt: -1 });

export default mongoose.model("Blog", blogSchema);