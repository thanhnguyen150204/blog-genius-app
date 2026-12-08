
import dns from "node:dns";
import { generateAiContent, logAiModelUsed } from "./geminiClient.service.js";

// Force IPv4 first to prevent network delay
dns.setDefaultResultOrder("ipv4first");

const DEFAULT_MOCK_PROMPT_PATTERN =
  /dark slate stone surface|moody charcoal background/i;

// Block stock agencies that put watermarks on preview images
const WATERMARKED_DOMAINS_PATTERN =
  /shutterstock|gettyimages|istockphoto|alamy|123rf|depositphotos|dreamstime|bigstock|vectorstock|adobestock|ftcdn\.net|canstockphoto|pond5|envato|freepik|vecteezy| picfair|megapixl|photocase|dissolve\.com|watermark/i;

// Avoid collages/text-heavy infographic thumbnails when ranking
const LOW_QUALITY_TITLE_PATTERN =
  /\b(infographic|chart|diagram|pdf|slideshare|template|logo|icon|clipart|vector|meme|screenshot)\b/i;

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/**
 * Helper to call AI text model (OpenAI GPT-6.2 Sol first, Gemini fallback) and parse JSON safely
 */
async function callAiJson(prompt, maxOutputTokens = 200) {
  try {
    const { text, provider, model } = await generateAiContent({
      contents: prompt,
      responseMimeType: "application/json",
      temperature: 0.35,
      maxOutputTokens,
      timeoutMs: 15000,
    });
    const rawText = String(text || "").trim();
    if (rawText) {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return { data: JSON.parse(jsonMatch[0]), provider, model };
      }
    }
  } catch {
    // Non-fatal: Bing/Openverse image discovery proceeds without LLM queries/ranking
  }
  return null;
}

/**
 * Search real high-resolution wide photographs on Bing Images (watermark-filtered)
 */
async function searchWebPhotos(query) {
  try {
    const searchUrl =
      "https://www.bing.com/images/search?q=" +
      encodeURIComponent(query) +
      "&qft=+filterui:imagesize-large+filterui:aspect-wide+filterui:photo-photo&form=IRFLTR";

    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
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

        // Upgrade Bing CDN fallback thumbnail to crisp wide resolution
        const cdnBackupUrl = obj.turl
          ? `${obj.turl}&w=1200&h=675&c=7&rs=1`
          : null;

        items.push({
          url: normalizedUrl,
          cdnBackupUrl,
          title: title.slice(0, 90),
          domain,
        });
      } catch {
        // Ignore malformed entry
      }
    }
    return items;
  } catch (e) {
    return [];
  }
}

/**
 * Backup Openverse search in case Bing is blocked on restricted networks
 */
async function searchOpenverseBackup(query) {
  try {
    const params = new URLSearchParams({
      q: query,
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
        title: String(x.title || "").slice(0, 90),
        domain: x.source || "openverse",
      }));
  } catch {
    return [];
  }
}

/**
 * Verify that an image URL responds quickly with a genuine image content-type
 */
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
          "Range": "bytes=0-2047",
        },
        signal: AbortSignal.timeout(4500),
      });
    }
    const ok = res.ok || res.status === 206;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    res.body?.cancel?.().catch(() => { });
    return ok && contentType.startsWith("image/") && !contentType.includes("svg");
  } catch {
    return false;
  }
}

/**
 * Use Gemini AI to craft optimal visual search queries, find real high-resolution
 * watermark-free web photographs matching the exact blog topic, and rank the best photo.
 */
export async function generateFeaturedImageService({
  title = "",
  keyword = "",
  userPrompt = "",
  excludeUrls = [],
}) {
  const startedAt = Date.now();
  const hasAiKey = Boolean(process.env.OPENAI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
  let usedProvider = "search-only";
  let usedModel = "none";
  const topic = title?.trim() || keyword?.trim() || "modern ecommerce products";
  const hasUserCustomPrompt =
    userPrompt &&
    userPrompt.trim() !== topic &&
    !DEFAULT_MOCK_PROMPT_PATTERN.test(userPrompt.trim());
  const cleanUserPrompt = hasUserCustomPrompt ? userPrompt.trim() : "";
  const excludedSet = new Set(Array.isArray(excludeUrls) ? excludeUrls.filter(Boolean) : []);

  // Stage 1: Ask Gemini AI to generate specific photography search queries and Google SEO alt text
  let searchQueries = [];
  let visualPrompt = cleanUserPrompt || topic;
  let descriptiveAltText = "";

  if (hasAiKey) {
    const queryPrompt = `You are a photo editor finding a crisp, high-resolution, clean 16:9 featured photograph aligned with Google SEO Starter Guide and AI Overviews visual quality standards.
Blog title / context: "${topic}"
${cleanUserPrompt ? `Additional visual direction: "${cleanUserPrompt}"` : ""}

Write 2 specific English photography search queries (3-6 words each) that will find sharp, authentic real-world photographs matching this exact subject without overlaid text banners or watermarks.
Also write concise, descriptive altText (<=125 characters, matching the language of "${topic}") describing what a clear photo of this topic depicts without keyword stuffing.
Examples:
- For "VietNam gifts for friends": ["traditional Vietnamese souvenirs handicrafts aesthetic", "Vietnam silk lanterns ceramic tea gift"]
- For "Mother and baby clothes": ["organic cotton baby clothes flatlay", "mother holding baby soft outfit"]

Return ONLY JSON:
{
  "queries": ["query 1", "query 2"],
  "visualDescription": "1-sentence editorial description of the scene",
  "altText": "Descriptive, natural accessibility alt text (<=125 chars)"
}`;

    const queryRes = await callAiJson(queryPrompt, 200);
    const parsed = queryRes?.data || null;
    if (queryRes?.model) {
      usedProvider = queryRes.provider || usedProvider;
      usedModel = queryRes.model;
    }
    if (parsed && Array.isArray(parsed.queries) && parsed.queries.length > 0) {
      searchQueries = parsed.queries
        .map((q) => String(q || "").trim())
        .filter(Boolean)
        .slice(0, 2);
    }
    if (parsed?.visualDescription) {
      visualPrompt = String(parsed.visualDescription).trim();
    }
    if (parsed?.altText) {
      descriptiveAltText = String(parsed.altText).trim().slice(0, 125);
    }
  }

  // Always include direct topic query so even if Gemini hits RPM limits right after article generation, search still succeeds
  const directQuery = cleanUserPrompt ? `${topic} ${cleanUserPrompt}` : `${topic} photography`;
  if (!searchQueries.includes(directQuery)) {
    searchQueries.push(directQuery);
  }

  // Stage 2: Search real web photographs across queries
  const batches = await Promise.all(searchQueries.slice(0, 2).map((q) => searchWebPhotos(q)));
  let rawResults = batches.flat();

  if (rawResults.length < 3 && searchQueries[2]) {
    const extra = await searchWebPhotos(searchQueries[2]);
    rawResults.push(...extra);
  }

  if (rawResults.length === 0) {
    rawResults = await searchOpenverseBackup(topic);
  }

  // Deduplicate and exclude previously used URLs
  const seenUrls = new Set();
  const candidates = [];
  for (const item of rawResults) {
    if (!item.url || seenUrls.has(item.url) || excludedSet.has(item.url)) continue;
    if (item.cdnBackupUrl && excludedSet.has(item.cdnBackupUrl)) continue;
    seenUrls.add(item.url);
    candidates.push(item);
    if (candidates.length >= 16) break;
  }

  // Stage 3: Ask Gemini AI to rank the cleanest, most relevant blog banner photo
  let orderedCandidates = [...candidates];

  if (hasAiKey && candidates.length > 1) {
    const listText = candidates
      .map((c, idx) => `${idx}: [${c.domain}] "${c.title}"`)
      .join("\n");

    const rankPrompt = `Select the best featured blog banner photograph for the article titled: "${topic}".
${cleanUserPrompt ? `Visual preference: "${cleanUserPrompt}"` : ""}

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

  // Stage 4: Verify live HTTP image response so browser always renders a real photo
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

  // If all direct URLs blocked HEAD/GET, use first candidate's reliable CDN mirror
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
  });

  return {
    imageUrl: finalImageUrl,
    fallbackUrl: finalFallbackUrl,
    prompt: visualPrompt,
    altText: resolvedAltText,
  };
}
