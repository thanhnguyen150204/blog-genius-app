import { fetchDomainSignals } from "./audit/robotsAndDomain.helper.js";
import { primaryKeywordOf } from "../../shared/articleKeywords.js";
import {
  authenticateStorefrontPassword,
  compileDraftToHtml,
  extractPageSignals,
  fetchUrlWithRedirects,
  normalizeInputUrl,
} from "./audit/htmlAndSchemaParser.helper.js";
import { evaluateSeoCriteria } from "./audit/seoEvaluators.js";
import { evaluateGeoCriteria } from "./audit/geoEvaluators.js";
import { getShopArticleById } from "./shopifyGraphql.service.js";
import { resolveAuthorProfileForBlog } from "./author.service.js";
import * as shopRepo from "../repo/shop.repo.js";

export const runSeoGeoAudit = async ({
  url = null,
  html = null,
  signal,
  postData = null,
  blocks = null,
  focusKeyword = "",
  pageType = "blog",
  shopDomain = "",
  blogId = null,
  scoringMode = "full",
  includeBrokenLinks = true,
  includeCwv = false,
} = {}) => {
  const startedAt = Date.now();
  const normalizedUrl = url ? normalizeInputUrl(url) : null;
  let mode = html != null ? "html" : normalizedUrl ? "url" : "draft";
  let fetchMeta = {
    httpStatus: 200,
    redirectChain: [],
    redirectLoop: false,
    headers: {},
    isBlocked: false,
    blockReason: null,
  };
  let htmlToParse = html || "";
  let finalUrl = normalizedUrl;
  let fallbackNote = null;
  let draftData = postData;

  if (mode === "url") {
    try {
      let fetched = await fetchUrlWithRedirects(normalizedUrl, { signal });
      let passwordAttempted = false;
      let passwordInvalid = false;

      console.log(
        `[SEO/GEO Audit] Live fetch | status=${fetched.httpStatus} | blocked=${fetched.isBlocked} | reason=${fetched.blockReason || "none"}`
      );

      if (
        fetched.isBlocked &&
        fetched.blockReason === "Storefront is password-protected" &&
        shopDomain &&
        new URL(normalizedUrl).origin === `https://${shopDomain}` &&
        new URL(fetched.finalUrl).origin === new URL(normalizedUrl).origin
      ) {
        const shopRecord = await shopRepo
          .findActiveByDomain(shopDomain)
          .catch(() => null);
        const savedPassword = shopRecord?.storefrontPassword?.trim();
        if (savedPassword) {
          passwordAttempted = true;
          console.log(
            `[SEO/GEO Audit] Storefront password found for ${shopDomain} -> authenticating...`
          );
          const targetOrigin = new URL(normalizedUrl).origin;
          const cookieHeader = await authenticateStorefrontPassword(
            targetOrigin,
            savedPassword,
            { signal }
          );
          if (cookieHeader) {
            fetched = await fetchUrlWithRedirects(normalizedUrl, {
              cookieHeader,
              signal,
            });
            console.log(
              `[SEO/GEO Audit] Storefront password auth SUCCESS | retry status=${fetched.httpStatus} | blocked=${fetched.isBlocked}`
            );
          } else {
            passwordInvalid = true;
            console.warn(
              `[SEO/GEO Audit] Storefront password auth FAILED for ${shopDomain} (invalid password)`
            );
          }
        } else {
          console.log(
            `[SEO/GEO Audit] No storefrontPassword stored in DB for ${shopDomain}`
          );
        }
      }

      if (!fetched.isBlocked) {
        const type = fetched.headers.contentType;
        const code = fetched.redirectLoop ? "REDIRECT_ERROR"
          : fetched.httpStatus < 200 || fetched.httpStatus >= 300 ? "HTTP_ERROR"
          : !fetched.html.trim() || (type && !/^(text\/html|application\/xhtml\+xml)\b/.test(type)) ? "NOT_HTML"
          : null;
        if (code) {
          if (postData || Array.isArray(blocks)) throw new Error(code);
          return { success: false, code, httpStatus: fetched.httpStatus, url: fetched.finalUrl };
        }
      }
      fetchMeta = {
        httpStatus: fetched.httpStatus,
        redirectChain: fetched.redirectChain,
        redirectLoop: fetched.redirectLoop,
        headers: fetched.headers,
        isBlocked: fetched.isBlocked,
        blockReason: fetched.blockReason,
      };
      htmlToParse = fetched.html || "";
      finalUrl = fetched.finalUrl || normalizedUrl;

      if (fetched.isBlocked) {
        const canFallbackToAdminOrDraft = Boolean(
          postData || (Array.isArray(blocks) && blocks.length > 0)
        );
        if (canFallbackToAdminOrDraft) {
          let adminPostData = postData ? { ...postData } : {};
          if (shopDomain && postData?.shopifyArticleId) {
            const adminArticle = await getShopArticleById(
              shopDomain,
              postData.shopifyArticleId
            ).catch(() => null);
            if (adminArticle) {
              adminPostData = {
                ...adminArticle,
                ...adminPostData,
                bodyHtml: adminArticle.bodyHtml || adminPostData.bodyHtml || "",
              };
            }
          }
          mode = "draft";
          fallbackNote = passwordAttempted || passwordInvalid
            ? "Stored storefront password did not unlock the page (please check Settings → Storefront Password); audited via Shopify Admin API & editor content."
            : fetched.blockReason === "Storefront is password-protected"
            ? "Storefront is password-protected (add your Storefront Password in Settings to scan live HTML); audited via Shopify Admin API & editor content."
            : `${fetched.blockReason || "Live URL blocked"}; audited via Shopify Admin API & editor content.`;
          console.log(`[SEO/GEO Audit] Fallback -> ${fallbackNote}`);

          draftData = adminPostData;
        } else {
          console.warn(
            `[SEO/GEO Audit] Blocked in ${Date.now() - startedAt}ms | reason=${fetched.blockReason} | url=${finalUrl}`
          );
          return {
            success: false,
            blocked: true,
            blockReason: fetched.blockReason,
            url: finalUrl,
            httpStatus: fetched.httpStatus,
            scannedAt: new Date().toISOString(),
          };
        }
      }
    } catch (err) {
      signal?.throwIfAborted();
      if (postData || Array.isArray(blocks)) {
        mode = "draft";
        fallbackNote = `Could not reach live URL (${err.message}); audited current draft instead.`;
      } else {
        const timeout = ["TimeoutError", "AbortError"].includes(err.name);
        return { success: false, code: timeout ? "TIMEOUT" : "FETCH_ERROR", url: normalizedUrl };
      }
    }
  }

  if (mode === "draft") {
    const resolvedAuthor = await resolveAuthorProfileForBlog(
      shopDomain,
      draftData || {}
    ).catch(() => null);
    const compiled = compileDraftToHtml({
      postData: { ...draftData, liveUrl: null },
      blocks: Array.isArray(blocks) ? blocks : [],
      shopDomain,
      authorProfile: resolvedAuthor,
    });
    htmlToParse = compiled.html;
    finalUrl = compiled.syntheticUrl;
  }

  signal?.throwIfAborted();
  const signals = extractPageSignals(htmlToParse, {
    finalUrl,
    headers: fetchMeta.headers,
  });

  // The synthetic URL only supplies a base for resolving links in the editor.
  const domainSignals = mode !== "url"
    ? { robots: null, llms: null, favicon: null }
    : await fetchDomainSignals(
        signals.origin,
        signals.pathname,
        signals.faviconHref,
        signal
      );

  signal?.throwIfAborted();
  const rawHtmlStats = {
    wordCount: signals.wordCount,
    hasH1: signals.h1List.length > 0,
  };

  const evalOptions = {
    signal,
    mode,
    focusKeyword: postData || blogId
      ? primaryKeywordOf(focusKeyword || postData?.keyword || postData?.keywords)
      : focusKeyword,
    pageType,
    shopDomain: postData || blogId ? shopDomain : "",
    blogId,
    scoringMode,
    includeBrokenLinks: mode === "url" && includeBrokenLinks,
    includeCwv: mode === "url" && includeCwv,
  };

  const [seo, geo] = await Promise.all([
    evaluateSeoCriteria({
      signals,
      domainSignals,
      fetchMeta,
      options: evalOptions,
    }),
    Promise.resolve(
      evaluateGeoCriteria({
        signals,
        domainSignals,
        fetchMeta,
        rawHtmlStats,
        options: evalOptions,
      })
    ),
  ]);

  signal?.throwIfAborted();
  const seoIssuesCount = Array.isArray(seo?.criteriaList)
    ? seo.criteriaList.filter((c) => !c.passed).length
    : "?";
  const geoIssuesCount = Array.isArray(geo?.criteriaList)
    ? geo.criteriaList.filter((c) => !c.passed).length
    : "?";
  console.log(
    `[SEO/GEO Audit] Done in ${Date.now() - startedAt}ms | finalMode=${mode} | SEO=${seo?.score ?? "n/a"} (${seoIssuesCount} issues) | GEO=${geo?.score ?? "n/a"} (${geoIssuesCount} issues) | words=${signals.wordCount}`
  );

  return {
    success: true,
    blocked: false,
    mode,
    fallbackNote,
    url: finalUrl,
    pageType,
    scoringMode,
    focusKeyword: evalOptions.focusKeyword,
    includeBrokenLinks: evalOptions.includeBrokenLinks,
    includeCwv: evalOptions.includeCwv,
    scannedAt: new Date().toISOString(),
    summary: {
      title: signals.titles[0] || "",
      ...(mode === "url" ? {
        themeArticleSchema: signals.articleNodes.some((node, index) =>
          signals.articleSchemaSources[index]?.source === "theme" &&
          !!node.author && !!(node.datePublished || node.dateModified) &&
          typeof node.headline === "string" && node.headline.trim() !== "" &&
          node.headline.trim() === signals.h1List[0]
        ),
      } : {}),
      metaDescription: signals.descriptions[0] || "",
      h1: signals.h1List[0] || "",
      contentHeadingCount: signals.headings.filter((heading) => heading.location === "article").length,
      wordCount: signals.wordCount,
      httpStatus: mode === "url" ? fetchMeta.httpStatus : null,
      redirectCount: mode === "url" ? fetchMeta.redirectChain.length : null,
      imageCount: signals.images.length,
      internalLinkCount: signals.links.filter((l) => l.isInternal).length,
      externalLinkCount: signals.links.filter((l) => l.isExternal).length,
      robotsBlockedAiBots: domainSignals.robots?.blockedAiBots ?? null,
      faviconFound: domainSignals.favicon?.found ?? null,
      hasLlmsTxt: domainSignals.llms?.exists ?? null,
    },
    seo,
    geo,
  };
};
