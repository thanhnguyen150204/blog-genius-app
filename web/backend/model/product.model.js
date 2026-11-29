import mongoose from "mongoose";

const productVariantSchema = new mongoose.Schema(
  {
    id: { type: String },
    title: { type: String },
    rawPrice: { type: Number, default: 0 },
    price: { type: String, default: "" },
    rawCompareAtPrice: { type: Number, default: null },
    compareAtPrice: { type: String, default: "" },
    availableForSale: { type: Boolean, default: true },
    imageUrl: { type: String, default: "" },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    shopDomain: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    shopifyProductId: { type: String, default: "" },
    handle: { type: String, required: true, trim: true, index: true },
    title: { type: String, default: "" },
    vendor: { type: String, default: "" },
    description: { type: String, default: "" },
    descriptionHtml: { type: String, default: "" },
    rawPrice: { type: Number, default: 0 },
    price: { type: String, default: "" },
    rawCompareAtPrice: { type: Number, default: null },
    compareAtPrice: { type: String, default: "" },
    currency: { type: String, default: "USD" },
    imageUrl: { type: String, default: "" },
    imageAlt: { type: String, default: "" },
    images: [{ type: String }],
    variants: [productVariantSchema],
    inventory: { type: Number, default: 0 },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

productSchema.index({ shopDomain: 1, handle: 1 }, { unique: true });

export default mongoose.model("Product", productSchema);

