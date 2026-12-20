import mongoose from "mongoose";

const shopSchema = new mongoose.Schema(
  {
    shopDomain: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    accessToken: {
      type: String,
      required: true,
    },
    refreshToken: {
      type: String,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    refreshTokenExpiresAt: {
      type: Date,
      default: null,
    },
    scope: {
      type: String,
      default: "",
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    shopName: {
      type: String,
      trim: true,
    },
    currency: {
      type: String,
      default: "USD",
    },
    plan: {
      type: String,
      enum: ["free", "pro", "enterprise"],
      default: "free",
    },
    storefrontPassword: {
      type: String,
      default: "",
    },
    businessDesc: { type: String, trim: true, maxlength: 500, default: "" },
    targetCustomer: { type: String, trim: true, maxlength: 500, default: "" },
    appLanguage: {
      type: String,
      enum: ["en", "vi"],
      default: "en",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    uninstalledAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Shop", shopSchema);
