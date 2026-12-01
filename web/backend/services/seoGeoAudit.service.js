import { fetchDomainSignals } from "./audit/robotsAndDomain.helper.js";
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
  let mode = normalizedUrl ? "url" : "draft";
  console.log(
    `[SEO/GEO Audit] Start scan | mode=${mode} | shop=${shopDomain || "n/a"} | url=${normalizedUrl || "draft"} | keyword="${focusKeyword || postData?.keyword || ""}"`
  );
  let fetchMeta = {
    httpStatus: 200,
    redirectChain: [],
    redirectLoop: false,
    headers: {},
    isBlocked: false,
    blockReason: null,
  };
  let htmlToParse = "";
  let finalUrl = normalizedUrl;
  let fallbackNote = null;

  if (mode === "url") {
    try {
      let fetched = await fetchUrlWithRedirects(normalizedUrl);
      let passwordAttempted = false;
      let passwordInvalid = false;

      console.log(
        `[SEO/GEO Audit] Live fetch | status=${fetched.httpStatus} | blocked=${fetched.isBlocked} | reason=${fetched.blockReason || "none"}`
      );

      if (
        fetched.isBlocked &&
        fetched.blockReason === "Storefront is password-protected" &&
        shopDomain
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
            savedPassword
          );
          if (cookieHeader) {
            fetched = await fetchUrlWithRedirects(normalizedUrl, {
              cookieHeader,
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

          const resolvedAuthor = await resolveAuthorProfileForBlog(
            shopDomain,
            adminPostData
          ).catch(() => null);
          const compiled = compileDraftToHtml({
            postData: adminPostData,
            blocks: Array.isArray(blocks) ? blocks : [],
            shopDomain,
            authorProfile: resolvedAuthor,
          });
          htmlToParse =
            compiled.html ||
            (adminPostData.bodyHtml
              ? `<html><head><title>${adminPostData.seoTitle || adminPostData.title || ""}</title><meta name="description" content="${adminPostData.metaDescription || ""}"></head><body><main><article>${adminPostData.bodyHtml}</article></main></body></html>`
              : "");
          finalUrl = adminPostData.liveUrl || finalUrl || compiled.syntheticUrl;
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
      if (postData || Array.isArray(blocks)) {
        mode = "draft";
        fallbackNote = `Could not reach live URL (${err.message}); audited current draft instead.`;
      } else {
        const error = new Error(`Failed to fetch URL: ${err.message}`);
        error.status = 422;
        throw error;
      }
    }
  }

  if (mode === "draft") {
    const resolvedAuthor = await resolveAuthorProfileForBlog(
      shopDomain,
      postData || {}
    ).catch(() => null);
    const compiled = compileDraftToHtml({
      postData: postData || {},
      blocks: Array.isArray(blocks) ? blocks : [],
      shopDomain,
      authorProfile: resolvedAuthor,
    });
    htmlToParse = compiled.html;
    finalUrl = compiled.syntheticUrl;
  }

  const signals = extractPageSignals(htmlToParse, {
    finalUrl,
    headers: fetchMeta.headers,
  });

  const isSyntheticPlaceholder =
    mode === "draft" &&
    (!shopDomain ||
      signals.host === "example.myshopify.com" ||
      signals.host.includes("quickstart-test-store"));

  const domainSignals = isSyntheticPlaceholder
    ? { robots: null, llms: null, favicon: null }
    : await fetchDomainSignals(
        signals.origin,
        signals.pathname,
        signals.faviconHref
      );

  const rawHtmlStats = {
    wordCount: signals.wordCount,
    hasH1: signals.h1List.length > 0,
  };

  const evalOptions = {
    mode,
    focusKeyword: focusKeyword || postData?.keyword || "",
    pageType,
    shopDomain,
    blogId,
    scoringMode,
    includeBrokenLinks,
    includeCwv,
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
    scannedAt: new Date().toISOString(),
    summary: {
      title: signals.titles[0] || "",
      metaDescription: signals.descriptions[0] || "",
      h1: signals.h1List[0] || "",
      wordCount: signals.wordCount,
      httpStatus: fetchMeta.httpStatus,
      redirectCount: fetchMeta.redirectChain.length,
      imageCount: signals.images.length,
      internalLinkCount: signals.links.filter((l) => l.isInternal).length,
      externalLinkCount: signals.links.filter((l) => l.isExternal).length,
      robotsBlockedAiBots: domainSignals.robots?.blockedAiBots || [],
      hasLlmsTxt: domainSignals.llms?.exists ?? null,
    },
    seo,
    geo,
  };
};
