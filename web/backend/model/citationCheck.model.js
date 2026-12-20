import mongoose from "mongoose";

const citationCheckSchema = new mongoose.Schema({
  shopId: { type: String, required: true },
  mode: { type: String, enum: ["library", "web"], required: true },
  question: { type: String, required: true, maxlength: 240 },
  model: { type: String, required: true },
  checked: { type: Number, required: true },
  matches: [{
    _id: false,
    blogId: mongoose.Schema.Types.ObjectId,
    title: String,
    url: String,
    quote: String,
  }],
  createdAt: { type: Date, default: Date.now, expires: "30d" },
});

citationCheckSchema.index({ shopId: 1, mode: 1, createdAt: -1 });
export default mongoose.model("CitationCheck", citationCheckSchema);
