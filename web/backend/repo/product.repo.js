import Product from "../model/product.model.js";

/**
 * Upserts a single Shopify product into MongoDB for a given shop domain.
 */
export const upsertProduct = async (shopDomain, productData) => {
  if (!shopDomain || !productData?.handle) return null;
  const normalizedShop = String(shopDomain).toLowerCase().trim();
  const handle = String(productData.handle).trim();

  const payload = {
    shopDomain: normalizedShop,
    shopifyProductId: productData.id || productData.shopifyProductId || "",
    handle,
    title: productData.title || "",
    vendor: productData.vendor || "",
    description: productData.description || "",
    descriptionHtml: productData.descriptionHtml || productData.description || "",
    rawPrice: Number(productData.rawPrice) || 0,
    price: productData.price || "",
    rawCompareAtPrice: productData.rawCompareAtPrice ?? null,
    compareAtPrice: productData.compareAtPrice || "",
    currency: productData.currency || "USD",
    imageUrl: productData.imageUrl || "",
    imageAlt: productData.imageAlt || "",
    images: Array.isArray(productData.images) ? productData.images : [],
    variants: Array.isArray(productData.variants) ? productData.variants : [],
    inventory: productData.inventory ?? 0,
    syncedAt: new Date(),
  };

  return Product.findOneAndUpdate(
    { shopDomain: normalizedShop, handle },
    { $set: payload },
    { upsert: true, new: true }
  );
};

/**
 * Upserts multiple Shopify products into MongoDB via bulkWrite.
 */
export const upsertManyProducts = async (shopDomain, products = []) => {
  if (!shopDomain || !Array.isArray(products) || products.length === 0) return;
  const normalizedShop = String(shopDomain).toLowerCase().trim();
  const now = new Date();

  const ops = products
    .filter((p) => p?.handle)
    .map((p) => ({
      updateOne: {
        filter: { shopDomain: normalizedShop, handle: String(p.handle).trim() },
        update: {
          $set: {
            shopDomain: normalizedShop,
            shopifyProductId: p.id || p.shopifyProductId || "",
            handle: String(p.handle).trim(),
            title: p.title || "",
            vendor: p.vendor || "",
            description: p.description || "",
            descriptionHtml: p.descriptionHtml || p.description || "",
            rawPrice: Number(p.rawPrice) || 0,
            price: p.price || "",
            rawCompareAtPrice: p.rawCompareAtPrice ?? null,
            compareAtPrice: p.compareAtPrice || "",
            currency: p.currency || "USD",
            imageUrl: p.imageUrl || "",
            imageAlt: p.imageAlt || "",
            images: Array.isArray(p.images) ? p.images : [],
            variants: Array.isArray(p.variants) ? p.variants : [],
            inventory: p.inventory ?? 0,
            syncedAt: now,
          },
        },
        upsert: true,
      },
    }));

  if (ops.length > 0) {
    await Product.bulkWrite(ops, { ordered: false });
  }
};

export const findProductByHandle = async (shopDomain, handle) => {
  if (!shopDomain || !handle) return null;
  return Product.findOne({
    shopDomain: String(shopDomain).toLowerCase().trim(),
    handle: String(handle).trim(),
  });
};

export const findProductsByShop = async (shopDomain, { limit = 50, query = "" } = {}) => {
  if (!shopDomain) return [];
  const filter = { shopDomain: String(shopDomain).toLowerCase().trim() };
  if (query && query.trim()) {
    filter.title = { $regex: query.trim(), $options: "i" };
  }
  return Product.find(filter)
    .sort({ syncedAt: -1 })
    .limit(Math.min(100, Math.max(1, Number(limit) || 50)));
};

