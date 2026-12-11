import mongoose from "mongoose";

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    content: { type: String, required: true },
    bodyHtml: { type: String, default: "" },
    metaTitle: { type: String },
    metaDescription: { type: String },
    keywords: [{ type: String }],
    tags: { type: String, default: "" },
    slug: { type: String, unique: true },
    shopId: { type: String, required: true, index: true },
    shopifyArticleId: { type: String, default: null },
    shopifyBlogId: { type: String, default: null },
    publishedAt: { type: Date, default: null },
    lastSyncedAt: { type: Date, default: null },
    liveUrl: { type: String, default: null },
    pageType: { type: String, default: "blog" },
    seoScore: { type: Number, default: 0 },
    geoScore: { type: Number, default: 0 },
    lastAuditedAt: { type: Date, default: null },
    lastAudit: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: String, enum: ["draft", "published"], default: "draft" },
    language: { type: String, default: "en" },
    aiGenerated: { type: Boolean, default: false },
    blocks: { type: Array, default: [] },
    outline: { type: Array, default: [] },
    author: { type: String, default: "Default (Store Default)" },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Author",
      default: null,
    },
    authorProfile: { type: mongoose.Schema.Types.Mixed, default: null },
    featuredImage: { type: String, default: null },
    imageAlt: { type: String, default: "" },
    excerpt: { type: String, default: "" },
    handle: { type: String, default: "" },
    blogCategory: { type: String, default: "News" },
    blogHandle: { type: String, default: "news" },
    internalLinks: { type: Array, default: [] },
    sameAs: [{ type: String }],
    enableArticleSchema: { type: Boolean, default: true },
    enableBreadcrumbSchema: { type: Boolean, default: false },
    enableSiteNameSchema: { type: Boolean, default: false },
    enableOrgSchema: { type: Boolean, default: false },
    enableOgTags: { type: Boolean, default: false },
    hasFaqSchema: { type: Boolean, default: false },
    hasAnswerBlock: { type: Boolean, default: false },
    tableOfContents: { type: mongoose.Schema.Types.Mixed, default: null },
    socialShare: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

blogSchema.index({ shopId: 1, createdAt: -1 });

export default mongoose.model("Blog", blogSchema);