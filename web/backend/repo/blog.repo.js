import Blog from "../model/blog.model.js";

export const findBlogsByShop = async (
  shopId,
  { limit = 20, skip = 0, status } = {}
) => {
  const query = { shopId };
  if (status) {
    query.status = status;
  }

  return Blog.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
};

// Keep full article HTML, blocks and scan evidence off the dashboard.
export const findDashboardBlogs = (shopId) => Blog.find({ shopId })
  .select([
    "title", "handle", "slug", "shopifyArticleId", "status", "featuredImage",
    "publishedAt", "createdAt", "updatedAt", "liveUrl", "lastAuditedAt", "publicUrl", "publicPublishedAt",
    "lastAudit.seo.score", "lastAudit.geo.score", "lastAudit.mode", "lastAudit.success", "lastAudit.scannedAt", "lastAudit.url",
    ...["seo", "geo"].flatMap((area) => ["key", "passed", "bucket"].map(
      (key) => `lastAudit.${area}.criteriaList.${key}`
    )),
  ].join(" "))
  .lean();

export const countBlogsByShop = async (shopId, { status } = {}) => {
  const query = { shopId };
  if (status) {
    query.status = status;
  }
  return Blog.countDocuments(query);
};

export const findBlogById = async (id) => {
  return Blog.findById(id);
};

export const findBlogBySlug = async (slug) => {
  return Blog.findOne({ slug });
};

export const findBlogByShopifyArticleId = async (shopId, shopifyArticleId) => {
  if (!shopId || !shopifyArticleId) return null;
  return Blog.findOne({ shopId, shopifyArticleId: String(shopifyArticleId) });
};

export const createBlog = async (data) => {
  return Blog.create(data);
};

export const updateBlog = async (id, data) => {
  return Blog.findByIdAndUpdate(id, { $set: data }, { new: true });
};

// Reconcile scheduled posts only after Shopify reports their actual visibility.
// Guard against a concurrent edit and keep the content modification time intact.
export async function reconcileSchedules(shopId, saved, articles) {
  const remote = new Map(articles.map((post) => [post.shopifyArticleId, post]));
  const updates = [];
  for (const local of saved) {
    if (!local.shopifyArticleId || local.status !== "draft" || !local.publishedAt) continue;
    const post = remote.get(local.shopifyArticleId);
    if (!post) continue;
    const published = post.status === "Published";
    if (!published && new Date(local.publishedAt).getTime() === Date.parse(post.publishedAt)) continue;
    const fields = {
      status: published ? "published" : "draft",
      publishedAt: post.publishedAt ? new Date(post.publishedAt) : null,
      liveUrl: published ? post.liveUrl || local.liveUrl || null : null,
    };
    updates.push({
      updateOne: {
        filter: {
          _id: local._id, shopId, shopifyArticleId: local.shopifyArticleId,
          status: local.status, publishedAt: local.publishedAt, updatedAt: local.updatedAt,
        },
        update: { $set: fields },
        timestamps: false,
      },
    });
  }
  if (updates.length) await Blog.bulkWrite(updates, { ordered: false });
}

export const savePublicPublication = (shopId, id, { publicUrl, deployedAt }) =>
  Blog.findOneAndUpdate(
    { _id: id, shopId },
    { $set: { publicUrl, publicPublishedAt: new Date(deployedAt) } },
    { new: true, runValidators: true }
  );

export const deleteBlog = async (id) => {
  return Blog.findByIdAndDelete(id);
};
