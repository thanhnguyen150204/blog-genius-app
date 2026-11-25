// web/backend/services/imageGeneration.service.js

import dns from "node:dns";

// Force IPv4 first to prevent network delay
dns.setDefaultResultOrder("ipv4first");

/**
 * Curated high-resolution Unsplash images organized by ecommerce blog topics.
 * Used as reliable instantaneous fallbacks and contextual matches.
 */
const THEMATIC_IMAGE_COLLECTION = {
  gifts: [
    "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1512909006721-3d6018887383?w=1200&auto=format&fit=crop&q=80",
  ],
  baby: [
    "https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1519689680058-324335c77eba?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=1200&auto=format&fit=crop&q=80",
  ],
  fashion: [
    "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1445205170230-053b83016050?w=1200&auto=format&fit=crop&q=80",
  ],
  shoes: [
    "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=1200&auto=format&fit=crop&q=80",
  ],
  beauty: [
    "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=1200&auto=format&fit=crop&q=80",
  ],
  tech: [
    "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=1200&auto=format&fit=crop&q=80",
  ],
  food: [
    "https://images.unsplash.com/photo-1509785307050-d4066910ec1e?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&auto=format&fit=crop&q=80",
  ],
  fitness: [
    "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=1200&auto=format&fit=crop&q=80",
  ],
  general: [
    "https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=1200&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200&auto=format&fit=crop&q=80",
  ],
};

/**
 * Match a topic string to the most relevant curated image list
 */
export function getThematicFallbackImage(topic = "") {
  const lower = (topic || "").toLowerCase();
  let list = THEMATIC_IMAGE_COLLECTION.general;

  if (/gift|present|birthday|holiday|girl|woman|anniversary|celebrat/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.gifts;
  } else if (/baby|mother|maternity|postpartum|kid|toddler|infant|child/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.baby;
  } else if (/shoe|sneaker|footwear|boot/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.shoes;
  } else if (/fashion|cloth|dress|wear|outfit|style|apparel/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.fashion;
  } else if (/beauty|skin|cosmetic|makeup|spa|serum|hair/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.beauty;
  } else if (/tech|ai|software|digital|seo|shopify|code|laptop|mobile|gadget/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.tech;
  } else if (/coffee|food|drink|recipe|kitchen|cook|meal|tea/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.food;
  } else if (/fitness|gym|workout|sport|health|yoga/i.test(lower)) {
    list = THEMATIC_IMAGE_COLLECTION.fitness;
  }

  const index = Math.floor(Math.random() * list.length);
  return list[index];
}

/**
 * Generate a visual prompt using Gemini and construct an AI image URL
 */
export async function generateFeaturedImageService({ title = "", keyword = "", userPrompt = "" }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
  const topic = title.trim() || keyword.trim() || "ecommerce products";
  const fallbackUrl = getThematicFallbackImage(topic);

  let visualPrompt = userPrompt?.trim();

  // If no custom user prompt provided, ask Gemini to generate an optimal photography prompt
  if (!visualPrompt && apiKey) {
    const candidateModels = ["gemini-flash-lite-latest", "gemini-flash-latest"];
    const systemPrompt = `You are an expert commercial photography art director for high-end ecommerce blogs.
Given the blog post title: "${topic}".
Generate a concise, vivid text-to-image prompt (max 30 words) for creating a clean, aesthetic, commercial 16:9 featured photograph.
Focus on beautiful visual composition, soft lighting, and relevant lifestyle products or setting.
Do NOT mention text, logos, or banners.
Respond with ONLY the English prompt.`;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: systemPrompt }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 60 },
          }),
          signal: AbortSignal.timeout(6000),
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
        // Continue to next model or fallback
      }
    }
  }

  if (!visualPrompt) {
    visualPrompt = `Aesthetic commercial photography representing ${topic}, soft cinematic lighting, minimalist composition, 4k high resolution editorial`;
  }

  // Construct AI Image URL with Pollinations.ai (Flux engine)
  const encodedPrompt = encodeURIComponent(visualPrompt);
  const seed = Math.floor(Math.random() * 900000) + 100000;
  const aiImageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1200&height=630&nologo=true&seed=${seed}`;

  return {
    imageUrl: aiImageUrl,
    fallbackUrl,
    prompt: visualPrompt,
    altText: topic,
  };
}
