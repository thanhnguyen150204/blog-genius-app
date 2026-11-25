// web/backend/services/imageGeneration.service.js

import dns from "node:dns";

// Force IPv4 first to prevent network delay
dns.setDefaultResultOrder("ipv4first");

const DEFAULT_MOCK_PROMPT_PATTERN = /dark slate stone surface|moody charcoal background/i;

/**
 * Generate a dynamic visual prompt using Gemini based on the actual blog topic
 * and construct a tailored AI image URL.
 */
export async function generateFeaturedImageService({ title = "", keyword = "", userPrompt = "" }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
  const topic = title?.trim() || keyword?.trim() || "ecommerce products";

  // Check if user provided a genuine custom prompt (not the old mock string)
  const hasUserCustomPrompt = userPrompt && !DEFAULT_MOCK_PROMPT_PATTERN.test(userPrompt.trim());
  let visualPrompt = hasUserCustomPrompt ? userPrompt.trim() : "";

  // Use Gemini AI to craft an accurate, high-quality prompt based on the blog title
  if (!visualPrompt && apiKey) {
    const candidateModels = ["gemini-flash-lite-latest", "gemini-flash-latest"];
    const systemPrompt = `You are an expert commercial photography art director.
A merchant is publishing a blog post titled: "${topic}".
Write a detailed, vivid text-to-image prompt (30-40 words) in English describing an authentic, high-quality 16:9 featured photograph that perfectly represents this topic.
- Accurately feature the iconic items, cultural elements, setting, composition, and natural lighting suitable for "${topic}".
- Example for "Việt Nam Gifts for Friends": "Overhead aesthetic flat lay of authentic Vietnamese gifts: handcrafted conical hat, lacquered keepsake box, fragrant lotus tea, and colorful silk lantern on a neutral linen surface, warm natural daylight, commercial editorial photography."
- Never include letters, words, text overlays, logos, or watermarks.
- Return ONLY the plain prompt in English without quotes or preface.`;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: systemPrompt }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 80 },
          }),
          signal: AbortSignal.timeout(8000),
        });

        if (response.ok) {
          const data = await response.json();
          const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (generatedText) {
            visualPrompt = generatedText.replace(/^["']|["']$/g, "").trim();
            break;
          }
        }
      } catch (e) {
        // Continue to fallback or next model
      }
    }
  }

  // Fallback prompt if Gemini API is unreachable
  if (!visualPrompt) {
    visualPrompt = `Aesthetic commercial photography representing ${topic}, authentic cultural items and products, warm natural daylight, clean composition, high-end 16:9 editorial banner`;
  }

  // Construct AI Image generation URL with the dynamic prompt tailored to the topic
  const encodedPrompt = encodeURIComponent(visualPrompt);
  const seed = Math.floor(Math.random() * 900000) + 100000;
  const aiImageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1200&height=630&nologo=true&private=true&model=flux&seed=${seed}`;

  return {
    imageUrl: aiImageUrl,
    prompt: visualPrompt,
    altText: topic,
  };
}
