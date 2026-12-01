import mongoose from "mongoose";

const authorSchema = new mongoose.Schema(
  {
    shopId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    jobTitle: { type: String, default: "", trim: true },
    shortBio: { type: String, default: "", trim: true },
    avatarUrl: { type: String, default: "", trim: true },
    profileUrl: { type: String, default: "", trim: true },
    sameAs: [{ type: String, trim: true }],
    knowsAbout: [{ type: String, trim: true }],
    credentials: { type: String, default: "", trim: true },
    alumniOf: { type: String, default: "", trim: true },
    isDefault: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
    },
  },
  { timestamps: true }
);

authorSchema.index({ shopId: 1, slug: 1 }, { unique: true });
authorSchema.index({ shopId: 1, isDefault: -1, updatedAt: -1 });

export default mongoose.model("Author", authorSchema);
