import { GENERATE_OUTLINE_PROMPT } from "../../graphql/constants/prompts/outlinePrompts.js";
import { generateAiContent, logAiModelUsed } from "./geminiClient.service.js";

/**
 * Generate structured blog outline (OpenAI GPT-6.2 Sol first, Gemini fallback)
 */
export async function generateOutlineService(brief = {}) {
  const startedAt = Date.now();
  const prompt = GENERATE_OUTLINE_PROMPT(brief);
  const { text: rawContent, provider, model } = await generateAiContent({
    contents: prompt,
    systemInstruction:
      'Return ONLY valid JSON. If returning a JSON object, wrap the array of sections under the "outline" key.',
    responseMimeType: "application/json",
    temperature: 0.7,
    timeoutMs: 30000,
  });

  let outlineArray = [];
  try {
    const cleaned = String(rawContent || "[]")
      .replace(/```(?:json)?|```/gi, "")
      .trim();
    const parsed = JSON.parse(cleaned || "[]");
    outlineArray = Array.isArray(parsed)
      ? parsed
      : (parsed.outline || parsed.sections || Object.values(parsed)[0] || []);
  } catch (parseErr) {
    throw new Error("Failed to parse outline JSON: " + parseErr.message);
  }

  logAiModelUsed("Outline", {
    provider,
    model,
    elapsedMs: Date.now() - startedAt,
    extra: `sections=${outlineArray.length}`,
  });

  return outlineArray.map((item, idx) => ({
    id: item.id || `sec-${idx + 1}-${Date.now()}`,
    level: ["h1", "h2", "h3"].includes(item.level?.toLowerCase())
      ? item.level.toLowerCase()
      : "h2",
    title: item.title || `Section ${idx + 1}`,
    description: item.description || "",
  }));
}