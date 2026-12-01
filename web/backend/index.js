import "dotenv/config";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { connectDB } from "./database/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const app = express();
const PORT = process.env.BACKEND_PORT || process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Connect Database
connectDB();

// Routes
import blogRoutes from "./route/blog.route.js";
import shopRoutes from "./route/shop.route.js";
import aiRoutes from "./route/ai.route.js";
import aiResearchRoutes from "./route/aiResearch.route.js";
import authRoutes from "./route/auth.route.js";
import auditRoutes from "./route/audit.route.js";
import previewRoutes from "./route/preview.route.js";
import authorRoutes from "./route/author.route.js";

app.use("/api/blogs", blogRoutes);
app.use("/api/shop", shopRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/ai/research", aiResearchRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/authors", authorRoutes);
app.use("/preview", previewRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Blog Genius API is running!" });
});

// Centralized error handler
app.use((err, req, res, next) => {
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;
