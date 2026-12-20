import { auditFetch, readAuditBody, scanTimeout } from "./auditFetch.js";
const AI_CRAWLER_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
];

const SEARCH_CRAWLER_AGENTS = ["Googlebot", "*"];

const DOMAIN_CACHE_TTL_MS = 10 * 60 * 1000;
const domainCache = new Map();

const getCached = (key) => {
  const entry = domainCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > DOMAIN_CACHE_TTL_MS) {
    domainCache.delete(key);
    return null;
  }
  return entry.value;
};

const setCached = (key, value) => {
  if (domainCache.size >= 1000) domainCache.delete(domainCache.keys().next().value);
  domainCache.set(key, { value, timestamp: Date.now() });
  return value;
};

/**
 * Parse robots.txt directives into User-agent rule groups and Sitemap URLs.
 */
export const parseRobotsRuleGroups = (robotsTxtContent = "") => {
  const groups = new Map();
  const sitemaps = [];
  let currentAgents = [];
  let seenDirectiveInGroup = false;

  const lines = String(robotsTxtContent || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.split("#")[0].trim();
    if (!line) {
      currentAgents = [];
      seenDirectiveInGroup = false;
      continue;
    }

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }

    if (field === "user-agent") {
      if (seenDirectiveInGroup) {
        currentAgents = [];
        seenDirectiveInGroup = false;
      }
      const agent = value.toLowerCase();
      if (agent) {
        currentAgents.push(agent);
        if (!groups.has(agent)) {
          groups.set(agent, []);
        }
      }
    } else if (
      (field === "disallow" || field === "allow") &&
      currentAgents.length > 0
    ) {
      seenDirectiveInGroup = true;
      if (!value) continue;
      for (const agent of currentAgents) {
        groups.get(agent).push({ type: field, path: value });
      }
    }
  }

  return { groups, sitemaps };
};

const escapeRobotsRegex = (str) =>
  str.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

const matchRobotsPattern = (rawPattern, testPath) => {
  if (!rawPattern) return -1;
  const endsWithAnchor = rawPattern.endsWith("$");
  const core = endsWithAnchor ? rawPattern.slice(0, -1) : rawPattern;
  const regexStr =
    "^" +
    core.split("*").map(escapeRobotsRegex).join(".*") +
    (endsWithAnchor ? "$" : "");
  try {
    const regex = new RegExp(regexStr);
    return regex.test(testPath) ? rawPattern.length : -1;
  } catch {
    return -1;
  }
};

/**
 * Evaluate longest-match rule precedence for a path (Allow beats Disallow on tie).
 */
export const isPathBlockedByRules = (rules = [], testPath = "/") => {
  if (!Array.isArray(rules) || rules.length === 0) return false;
  let bestMatch = null;

  for (const rule of rules) {
    const matchLen = matchRobotsPattern(rule.path || "", testPath);
    if (matchLen >= 0) {
      if (
        !bestMatch ||
        matchLen > bestMatch.len ||
        (matchLen === bestMatch.len && rule.type === "allow")
      ) {
        bestMatch = { type: rule.type, len: matchLen };
      }
    }
  }

  return bestMatch?.type === "disallow";
};

export const analyzeRobotsTxt = (
  robotsTxtContent,
  targetPath = "/blogs/news/sample",
  robotsUrl = null
) => {
  const { groups, sitemaps } = parseRobotsRuleGroups(robotsTxtContent);
  const wildcardRules = groups.get("*") || [];

  const blockedAiBots = [];
  for (const botName of AI_CRAWLER_AGENTS) {
    const botKey = botName.toLowerCase();
    const botRules = groups.has(botKey) ? groups.get(botKey) : wildcardRules;
    if (isPathBlockedByRules(botRules, targetPath)) {
      blockedAiBots.push(botName);
    }
  }

  const blockedSearchBots = [];
  for (const botName of SEARCH_CRAWLER_AGENTS) {
    const botKey = botName.toLowerCase();
    const botRules = groups.has(botKey) ? groups.get(botKey) : wildcardRules;
    if (isPathBlockedByRules(botRules, targetPath)) {
      blockedSearchBots.push(botName);
    }
  }

  return {
    exists: true,
    robotsUrl,
    sitemaps,
    hasSitemapDirective: sitemaps.length > 0,
    searchBotsUnblocked: blockedSearchBots.length === 0,
    blockedSearchBots,
    aiCrawlersUnblocked: blockedAiBots.length === 0,
    blockedAiBots,
  };
};

const fetchTextResource = async (url, signal) => {
  try {
    const res = await auditFetch(url, {
      method: "GET",
      signal: scanTimeout(signal, 4000),
      headers: {
        "User-Agent": "BlogGeniusAuditBot/1.0 (+https://blog-genius.local)",
        Accept: "text/plain,text/markdown,*/*;q=0.8",
      },
    });
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    const text = (await readAuditBody(res, 512 * 1024)).toString("utf8");
    const isHtml =
      contentType.includes("text/html") || /^\s*<(?:!doctype|html)/i.test(text);
    return {
      ok: res.ok,
      status: res.status,
      contentType,
      text,
      isHtml,
    };
  } catch (err) {
    return { ok: false, status: 0, error: err.message, text: "", isHtml: false };
  }
};

const parseImageDimensions = (buffer, contentType = "") => {
  if (!buffer || buffer.length < 16) return null;

  // PNG: width @ 16..19, height @ 20..23
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer.length >= 24
  ) {
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
      format: "png",
    };
  }

  // ICO: 00 00 01 00 + count + entries (w, h at offsets 6, 7; 0 means 256)
  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    buffer[3] === 0x00 &&
    buffer.length >= 16
  ) {
    const count = buffer.readUInt16LE(4);
    let maxW = 0;
    let maxH = 0;
    for (let i = 0; i < count && 6 + i * 16 + 2 < buffer.length; i++) {
      const offset = 6 + i * 16;
      const w = buffer[offset] === 0 ? 256 : buffer[offset];
      const h = buffer[offset + 1] === 0 ? 256 : buffer[offset + 1];
      if (w >= maxW) {
        maxW = w;
        maxH = h;
      }
    }
    return { width: maxW, height: maxH, format: "ico" };
  }

  // SVG
  if (contentType.includes("svg") || buffer.slice(0, 100).toString().includes("<svg")) {
    return { width: 48, height: 48, format: "svg", isVector: true };
  }

  return null;
};

export const checkFavicon = async (origin, faviconHref = null, signal) => {
  const targetUrl = faviconHref || `${origin}/favicon.ico`;
  const cacheKey = `favicon:${targetUrl}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const res = await auditFetch(targetUrl, {
      method: "GET",
      signal: scanTimeout(signal, 4000),
      headers: { "User-Agent": "BlogGeniusAuditBot/1.0" },
    });
    if (!res.ok) {
      await res.body?.cancel();
      const missing = { found: false, url: targetUrl, status: res.status };
      return res.status === 404 ? setCached(cacheKey, missing) : missing;
    }
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) {
      await res.body?.cancel();
      return setCached(cacheKey, { found: false, url: targetUrl, status: res.status });
    }
    const buf = await readAuditBody(res, 1024 * 1024);
    const dims = parseImageDimensions(buf, contentType);
    const meetsGoogleSize = dims
      ? dims.isVector || (dims.width >= 48 && dims.height >= 48)
      : true; // unknown raster formats such as webp/jpg pass if 200 OK
    return setCached(cacheKey, {
      found: true,
      url: targetUrl,
      status: res.status,
      dimensions: dims,
      meetsGoogleSize,
    });
  } catch (err) {
    return { found: false, url: targetUrl, error: err.message };
  }
};

export const fetchDomainSignals = async (
  origin,
  targetPath = "/",
  faviconHref = null,
  signal
) => {
  if (!origin) {
    return {
      robots: null,
      llms: null,
      favicon: null,
    };
  }

  const robotsCacheKey = `robots:${origin}`;
  const llmsCacheKey = `llms:${origin}`;

  const [robotsResponse, llmsResponse, favicon] = await Promise.all([
    getCached(robotsCacheKey) || fetchTextResource(`${origin}/robots.txt`, signal),
    getCached(llmsCacheKey) || fetchTextResource(`${origin}/llms.txt`, signal),
    checkFavicon(origin, faviconHref, signal),
  ]);
  let robotsRaw = robotsResponse;
  if (!robotsRaw.robotsUrl) {
    const robotsUrl = `${origin}/robots.txt`;
    const fetched = robotsResponse;
    robotsRaw =
      fetched.ok && !fetched.isHtml
        ? { exists: true, text: fetched.text, robotsUrl }
        : { exists: false, status: fetched.status, robotsUrl };
    if (fetched.ok || fetched.status === 404) setCached(robotsCacheKey, robotsRaw);
  }

  const robots = robotsRaw.exists
    ? analyzeRobotsTxt(robotsRaw.text, targetPath, robotsRaw.robotsUrl)
    : {
        exists: false,
        robotsUrl: robotsRaw.robotsUrl,
        status: robotsRaw.status,
        sitemaps: [],
        hasSitemapDirective: false,
        searchBotsUnblocked: true,
        blockedSearchBots: [],
        aiCrawlersUnblocked: true,
        blockedAiBots: [],
      };

  let llms = llmsResponse;
  if (!llms.url) {
    const llmsUrl = `${origin}/llms.txt`;
    const fetched = llmsResponse;
    const hasMarkdownHeading = /^#\s+\S+/m.test(fetched.text || "");
    const valid = Boolean(
      fetched.ok &&
        !fetched.isHtml &&
        (fetched.text || "").trim().length > 20
    );
    llms = {
      exists: valid,
      url: llmsUrl,
      status: fetched.status,
      hasMarkdownHeading,
      preview: valid ? fetched.text.slice(0, 240) : "",
    };
    if (fetched.ok || fetched.status === 404) setCached(llmsCacheKey, llms);
  }


  const unavailable = (status) => !status || [401, 403, 429].includes(status) || status >= 500;
  return {
    robots: !robots.exists && unavailable(robots.status) ? null : robots,
    llms: !llms.exists && unavailable(llms.status) ? null : llms,
    favicon: !favicon.found && unavailable(favicon.status) ? null : favicon,
  };
};

export { AI_CRAWLER_AGENTS, SEARCH_CRAWLER_AGENTS };

