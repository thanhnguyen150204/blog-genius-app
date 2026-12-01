import { GENERATE_OUTLINE_PROMPT } from "../../graphql/constants/prompts/outlinePrompts.js";
import { generateGeminiContent } from "./geminiClient.service.js";

/**
 * Generate structured blog outline using @google/genai SDK (gemini-4-hydrogen first + fallbacks)
 */
export async function generateOutlineService(brief = {}) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in backend environment variables.");
  }

  const prompt = GENERATE_OUTLINE_PROMPT(brief);
  const { text: rawContent } = await generateGeminiContent({
    apiKey,
    contents: prompt,
    responseMimeType: "application/json",
    temperature: 0.7,
    timeoutMs: 25000,
  });

  let outlineArray = [];
  try {
    const parsed = JSON.parse(rawContent || "[]");
    outlineArray = Array.isArray(parsed)
      ? parsed
      : (parsed.outline || parsed.sections || Object.values(parsed)[0] || []);
  } catch (parseErr) {
    throw new Error("Failed to parse outline JSON: " + parseErr.message);
  }

  return outlineArray.map((item, idx) => ({
    id: item.id || `sec-${idx + 1}-${Date.now()}`,
    level: ["h1", "h2", "h3"].includes(item.level?.toLowerCase())
      ? item.level.toLowerCase()
      : "h2",
    title: item.title || `Section ${idx + 1}`,
    description: item.description || "",
  }));
}