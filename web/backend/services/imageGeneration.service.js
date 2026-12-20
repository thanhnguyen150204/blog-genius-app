import dns from "node:dns";
import {
  generateGeminiContent,
  resolveGeminiModels,
  logAiModelUsed,
} from "./geminiClient.service.js";

dns.setDefaultResultOrder("ipv4first");

const DEFAULT_MOCK_PROMPT_PATTERN =
  /dark slate stone surface|moody charcoal background/i;

const WATERMARKED_DOMAINS_PATTERN =
  /shutterstock|gettyimages|istockphoto|alamy|123rf|depositphotos|dreamstime|bigstock|vectorstock|adobestock|ftcdn\.net|canstockphoto|pond5|envato|freepik|vecteezy|picfair|megapixl|photocase|dissolve\.com|watermark/i;

const LOW_QUALITY_TITLE_PATTERN =
  /\b(infographic|chart|diagram|pdf|slideshare|template|logo|icon|clipart|vector|meme|screenshot)\b/i;

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const VISUAL_STOP_WORDS = new Set([
  "a", "an", "the", "of", "on", "in", "at", "to", "for", "with", "and", "or",
  "by", "from", "near", "into", "over", "beside", "next", "photo", "photograph",
  "image", "picture", "hero", "editorial", "photorealistic", "realistic", "clean",
  "crisp", "sharp", "view", "shot", "scene", "style", "high", "resolution",
  "quality", "banner",
]);

function stripGenerativeBoilerplate(prompt = "") {
  return String(prompt || "")
    .replace(/\b(?:no|without)\s+(?:text|logos?|watermarks?|overlays?|banners?|captions?|branding)[^.;]*/gi, " ")
    .replace(/\b(?:16:9|4:3|3:2|1:1|widescreen|photorealistic|hyper[- ]?realistic|ultra[- ]?detailed|high[- ]?resolution|editorial\s+hero(?:\s+image|\s+photo)?\s*(?:of)?|hero\s+image\s*(?:of)?|featured\s+image\s*(?:of)?|4k|8k|hdr|studio\s+quality)\b/gi, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractSearchQueryFromVisualPrompt(prompt = "") {
  const cleaned = stripGenerativeBoilerplate(prompt);
  if (!cleaned) return "";
  const meaningful = cleaned
    .split(/\s+/)
    .filter((w) => w && !["a", "an", "the", "of", "on", "in", "at", "to", "for", "with", "and", "or", "by", "beside"].includes(w.toLowerCase()));
  const selected = (meaningful.length >= 3 ? meaningful : cleaned.split(/\s+/)).slice(0, 10);
  return selected.join(" ");
}

export function extractVisualSceneTokens(prompt = "") {
  const core = stripGenerativeBoilerplate(prompt);
  if (!core) return [];
  return Array.from(
    new Set(
      core
        .toLowerCase()
        .split(/\s+/)
        .map((w) => w.replace(/[^a-z0-9-]/g, ""))
        .filter((w) => w.length >= 3 && !VISUAL_STOP_WORDS.has(w))
    )
  );
}

async function callAiJson(prompt, maxOutputTokens = 240) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) return null;

  try {
    const { text, model } = await generateGeminiContent({
      apiKey: geminiKey,
      models: resolveGeminiModels(),
      contents: prompt,
      responseMimeType: "application/json",
      temperature: 0.3,
      maxOutputTokens: Math.max(Number(maxOutputTokens) || 0, 1024),
      timeoutMs: 15000,
    });
    const rawText = String(text || "").trim();
    if (rawText) {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return { data: JSON.parse(jsonMatch[0]), provider: "gemini", model };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function searchWebPhotos(query) {
  if (!query || !query.trim()) return [];
  try {
    const searchUrl =
      "https://www.bing.com/images/search?q=" +
      encodeURIComponent(query.trim()) +
      "&qft=+filterui:imagesize-large+filterui:aspect-wide+filterui:photo-photo&form=IRFLTR";

    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const html = await res.text();
    const matches = [...html.matchAll(/m="(\{[^"]+murl[^"]+\})"/g)];
    const items = [];

    for (const m of matches) {
      try {
        const decoded = m[1]
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, "&")
          .replace(/&#39;/g, "'");
        const obj = JSON.parse(decoded);
        const murl = obj.murl || "";
        const purl = obj.purl || "";
        const title = String(obj.t || obj.desc || "").trim();

        if (!murl.startsWith("http")) continue;
        if (WATERMARKED_DOMAINS_PATTERN.test(murl) || WATERMARKED_DOMAINS_PATTERN.test(purl)) {
          continue;
        }
        if (LOW_QUALITY_TITLE_PATTERN.test(title)) continue;

        let domain = "";
        let normalizedUrl = murl;
        try {
          const parsedUrl = new URL(murl);
          domain = parsedUrl.hostname.replace(/^www\./, "");
          normalizedUrl = parsedUrl.href;
        } catch {
          continue;
        }

        const cdnBackupUrl = obj.turl
          ? `${obj.turl}&w=1200&h=675&c=7&rs=1`
          : null;

        items.push({
          url: normalizedUrl,
          cdnBackupUrl,
          title: title.slice(0, 110),
          pagePath: String(purl || "").slice(0, 100),
          domain,
        });
      } catch {
        // ignore
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function searchOpenverseBackup(query) {
  if (!query || !query.trim()) return [];
  try {
    const params = new URLSearchParams({
      q: query.trim(),
      aspect_ratio: "wide",
      category: "photograph",
      mature: "false",
      page_size: "12",
    });
    const res = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || [])
      .filter((x) => x?.url && !WATERMARKED_DOMAINS_PATTERN.test(x.url))
      .map((x) => ({
        url: x.url,
        cdnBackupUrl: x.thumbnail || x.url,
        title: String(x.title || "").slice(0, 110),
        pagePath: String(x.foreign_landing_url || "").slice(0, 100),
        domain: x.source || "openverse",
      }));
  } catch {
    return [];
  }
}

async function isImageUrlReachable(url) {
  if (!url || !url.startsWith("http")) return false;
  try {
    let res = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(4500),
    });
    if (res.status === 405 || res.status === 403 || res.status === 400) {
      res = await fetch(url, {
        method: "GET",
        headers: {
          "User-Agent": BROWSER_USER_AGENT,
          Range: "bytes=0-2047",
        },
        signal: AbortSignal.timeout(4500),
      });
    }
    const ok = res.ok || res.status === 206;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    res.body?.cancel?.().catch(() => {});
    return ok && contentType.startsWith("image/") && !contentType.includes("svg");
  } catch {
    return false;
  }
}

function scoreCandidateAgainstVisualTokens(candidate, sceneTokens = []) {
  if (!sceneTokens.length) return 0;
  const hay = `${candidate.title || ""} ${candidate.pagePath || ""} ${candidate.url || ""}`.toLowerCase();
  let score = 0;
  for (const tok of sceneTokens) {
    if (hay.includes(tok)) score += 2;
  }
  if (/unsplash|pexels|pixabay|nytimes|wirecutter|rtings|theverge|techradar|pcmag/i.test(candidate.domain || "")) {
    score += 1.5;
  }
  if (/shopee|lazada|aliexpress|alibaba|temu|amazon|ebay|tiktok/i.test(candidate.domain || "")) {
    score -= 2;
  }
  return score;
}

export async function generateFeaturedImageService({
  title = "",
  keyword = "",
  userPrompt = "",
  featuredImagePrompt = "",
  imageAltText = "",
  mediaRecommendations = "",
  excludeUrls = [],
}) {
  const startedAt = Date.now();
  const hasAiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  let usedProvider = "search-only";
  let usedModel = "none";

  const topic = String(title || "").trim() || String(keyword || "").trim() || "modern ecommerce products";
  const rawVisualInput = String(userPrompt || featuredImagePrompt || "").trim();
  const hasVisualBrief = Boolean(
    rawVisualInput &&
      rawVisualInput.toLowerCase() !== topic.toLowerCase() &&
      !DEFAULT_MOCK_PROMPT_PATTERN.test(rawVisualInput)
  );
  const cleanVisualBrief = hasVisualBrief ? rawVisualInput : "";
  const visualSceneQuery = cleanVisualBrief
    ? extractSearchQueryFromVisualPrompt(cleanVisualBrief)
    : "";
  const visualSceneTokens = cleanVisualBrief
    ? extractVisualSceneTokens(cleanVisualBrief)
    : [];
  const excludedSet = new Set(Array.isArray(excludeUrls) ? excludeUrls.filter(Boolean) : []);

  let searchQueries = [];
  let visualPrompt = cleanVisualBrief || topic;
  let descriptiveAltText = String(imageAltText || "").trim().slice(0, 125);

  if (hasAiKey) {
    const queryPrompt = hasVisualBrief
      ? `You are a photo editor finding a crisp, high-resolution, 16:9 real-world photograph.

PRIMARY VISUAL BRIEF (STRICT PRIORITY — queries MUST match this exact scene, objects, environment, lighting, and camera angle!):
"${cleanVisualBrief}"
${mediaRecommendations ? `Additional media context: "${mediaRecommendations}"` : ""}
Secondary article topic context (background only — do NOT override the scene/setting above with generic brand promo shots): "${topic}"

Write 2 specific, natural English stock/editorial photography search queries (4-7 words each) that faithfully find real photographs matching the PRIMARY VISUAL BRIEF above:
- Query 1: Exact objects + setting + lighting/angle from the Primary Visual Brief (omit buzzwords like "16:9", "photorealistic", "no watermarks").
- Query 2: Clean editorial lifestyle photography phrasing of the same scene and setting (e.g., minimalist office desk daylight overhead).
Also provide concise accessibility altText (<=125 chars, in the language of "${topic}") describing that scene naturally.

Return ONLY JSON:
{
  "queries": ["query 1", "query 2"],
  "visualDescription": "1-sentence editorial description of the scene",
  "altText": "Descriptive accessibility alt text (<=125 chars)"
}`
      : `You are a photo editor finding a crisp, high-resolution, clean 16:9 featured photograph aligned with Google SEO Starter Guide and AI Overviews visual quality standards.
Blog title / context: "${topic}"
${mediaRecommendations ? `Media guidance: "${mediaRecommendations}"` : ""}

Write 2 specific English photography search queries (3-6 words each) that will find sharp, authentic real-world photographs matching this exact subject without overlaid text banners or watermarks.
Also write concise, descriptive altText (<=125 characters, matching the language of "${topic}") describing what a clear photo of this topic depicts without keyword stuffing.

Return ONLY JSON:
{
  "queries": ["query 1", "query 2"],
  "visualDescription": "1-sentence editorial description of the scene",
  "altText": "Descriptive, natural accessibility alt text (<=125 chars)"
}`;

    const queryRes = await callAiJson(queryPrompt, 240);
    const parsed = queryRes?.data || null;
    if (queryRes?.model) {
      usedProvider = queryRes.provider || usedProvider;
      usedModel = queryRes.model;
    }
    if (parsed && Array.isArray(parsed.queries) && parsed.queries.length > 0) {
      searchQueries = parsed.queries
        .map((q) => extractSearchQueryFromVisualPrompt(q) || String(q || "").trim())
        .filter(Boolean)
        .slice(0, 2);
    }
    if (!cleanVisualBrief && parsed?.visualDescription) {
      visualPrompt = String(parsed.visualDescription).trim();
    }
    if (!descriptiveAltText && parsed?.altText) {
      descriptiveAltText = String(parsed.altText).trim().slice(0, 125);
    }
  }

  const fallbackQuery = visualSceneQuery || `${topic} editorial photography`;
  if (fallbackQuery && !searchQueries.some((q) => q.toLowerCase() === fallbackQuery.toLowerCase())) {
    searchQueries.push(fallbackQuery);
  }

  const batches = await Promise.all(searchQueries.slice(0, 2).map((q) => searchWebPhotos(q)));
  let rawResults = batches.flat();

  if (rawResults.length < 4 && searchQueries[2]) {
    const extra = await searchWebPhotos(searchQueries[2]);
    rawResults.push(...extra);
  }

  if (rawResults.length === 0) {
    rawResults = await searchOpenverseBackup(visualSceneQuery || topic);
  }

  const seenUrls = new Set();
  const candidates = [];
  for (const item of rawResults) {
    if (!item.url || seenUrls.has(item.url) || excludedSet.has(item.url)) continue;
    if (item.cdnBackupUrl && excludedSet.has(item.cdnBackupUrl)) continue;
    seenUrls.add(item.url);
    candidates.push(item);
    if (candidates.length >= 18) break;
  }

  if (visualSceneTokens.length > 0 && candidates.length > 1) {
    candidates.sort(
      (a, b) =>
        scoreCandidateAgainstVisualTokens(b, visualSceneTokens) -
        scoreCandidateAgainstVisualTokens(a, visualSceneTokens)
    );
  }

  let orderedCandidates = [...candidates];

  if (hasAiKey && candidates.length > 1) {
    const listText = candidates
      .map((c, idx) => `${idx}: [${c.domain}] "${c.title}"`)
      .join("\n");

    const rankPrompt = hasVisualBrief
      ? `Select the best featured blog banner photograph strictly matching this PRIMARY VISUAL BRIEF:
"${cleanVisualBrief}"

Secondary article context: "${topic}"

Candidate photographs:
${listText}

RANKING RULES:
1. STRICTLY prioritize candidates whose objects, setting/environment, lighting, and camera angle match the PRIMARY VISUAL BRIEF above.
2. PENALIZE and avoid candidates with mismatched backgrounds (e.g., dark/neon gaming setups, rocks/wood props, white e-commerce cutouts, text banners, or marketplace promo graphics) when the brief calls for a clean editorial/daylight scene.

Choose the top 5 indices (0 to ${candidates.length - 1}) in best-first order.
Return ONLY JSON:
{ "bestIndices": [0, 1, 2, 3, 4] }`
      : `Select the best featured blog banner photograph for the article titled: "${topic}".

Candidate photographs:
${listText}

Choose the top 5 indices (0 to ${candidates.length - 1}) that depict "${topic}" as a sharp, clean editorial/lifestyle photograph suitable for placement near article text (prioritize clear authentic composition without text banners, watermarks, or distracting white cutouts).
Return ONLY JSON:
{ "bestIndices": [0, 1, 2, 3, 4] }`;

    const rankRes = await callAiJson(rankPrompt, 120);
    const ranked = rankRes?.data || null;
    if (rankRes?.model) {
      usedProvider = rankRes.provider || usedProvider;
      usedModel = rankRes.model;
    }
    if (ranked && Array.isArray(ranked.bestIndices)) {
      const prioritized = [];
      const used = new Set();
      for (const idx of ranked.bestIndices) {
        if (Number.isInteger(idx) && idx >= 0 && idx < candidates.length && !used.has(idx)) {
          prioritized.push(candidates[idx]);
          used.add(idx);
        }
      }
      candidates.forEach((c, idx) => {
        if (!used.has(idx)) prioritized.push(c);
      });
      orderedCandidates = prioritized;
    }
  }

  let primaryPhoto = null;
  let secondaryPhoto = null;

  for (const candidate of orderedCandidates.slice(0, 8)) {
    const ok = await isImageUrlReachable(candidate.url);
    if (ok) {
      if (!primaryPhoto) {
        primaryPhoto = candidate;
      } else if (!secondaryPhoto) {
        secondaryPhoto = candidate;
        break;
      }
    } else if (candidate.cdnBackupUrl && !primaryPhoto) {
      const backupOk = await isImageUrlReachable(candidate.cdnBackupUrl);
      if (backupOk) {
        primaryPhoto = { ...candidate, url: candidate.cdnBackupUrl };
      }
    }
  }

  if (!primaryPhoto && orderedCandidates[0]) {
    primaryPhoto = {
      url: orderedCandidates[0].cdnBackupUrl || orderedCandidates[0].url,
      cdnBackupUrl: orderedCandidates[1]?.cdnBackupUrl || orderedCandidates[0].cdnBackupUrl,
    };
  }

  const finalImageUrl = primaryPhoto?.url || null;
  const finalFallbackUrl =
    primaryPhoto?.cdnBackupUrl || secondaryPhoto?.url || finalImageUrl;

  const resolvedAltText = (
    descriptiveAltText ||
    (visualPrompt && visualPrompt !== topic ? visualPrompt.slice(0, 125) : topic)
  ).trim();

  logAiModelUsed("FeaturedImage", {
    provider: usedProvider,
    model: usedModel,
    elapsedMs: Date.now() - startedAt,
    extra: `briefPrompt=${hasVisualBrief ? "yes" : "no"} | queries="${searchQueries.slice(0, 2).join(" | ")}"`,
  });

  return {
    imageUrl: finalImageUrl,
    fallbackUrl: finalFallbackUrl,
    prompt: visualPrompt,
    altText: resolvedAltText,
    queriesUsed: searchQueries.slice(0, 2),
  };
}
