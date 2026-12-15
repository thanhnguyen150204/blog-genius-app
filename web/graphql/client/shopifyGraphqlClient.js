import * as shopRepo from "../../backend/repo/shop.repo.js";
import Account from "../../backend/model/account.model.js";
import { handleDevMockGraphQL } from "../mocks/devMockGraphql.js";

const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2025-07";
const TOKEN_REFRESH_SAFETY_WINDOW_MS = 5 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTokenExpiringSoon = (expiresAt) => {
  if (!expiresAt) return false;
  const ms = new Date(expiresAt).getTime();
  return !Number.isNaN(ms) && ms - TOKEN_REFRESH_SAFETY_WINDOW_MS <= Date.now();
};

const isInvalidTokenError = (status, errText = "") =>
  status === 401 ||
  /Invalid API key or access token|Non-expiring access tokens are no longer accepted/i.test(
    errText
  );

const clearInvalidShopToken = async (cleanShop) => {
  try {
    await shopRepo.upsertShop({
      shopDomain: cleanShop,
      accessToken: "dev_mock_access_token",
      refreshToken: null,
      expiresAt: null,
      refreshTokenExpiresAt: null,
    });
    await Account.updateMany(
      { shopDomain: cleanShop },
      {
        $set: {
          shopifyAccessToken: null,
          shopifyScope: "",
          shopifyConnectedAt: null,
        },
      }
    );
    console.warn(
      `[Shopify GraphQL] Cleared invalid/non-expiring token for ${cleanShop}. Re-open the app in Shopify Admin to issue a new expiring token.`
    );
  } catch (clearErr) {
    console.warn("[Shopify GraphQL] Failed clearing invalid token:", clearErr.message);
  }
};

export const refreshShopAccessTokenIfNeeded = async (shop, force = false) => {
  if (!shop?.refreshToken || (!force && !isTokenExpiringSoon(shop.expiresAt))) {
    return shop?.accessToken || null;
  }

  const clientId = process.env.SHOPIFY_API_KEY;
  const clientSecret = process.env.SHOPIFY_API_SECRET;
  if (!clientId || !clientSecret) return shop.accessToken;

  try {
    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: shop.refreshToken,
    });
    const res = await fetch(`https://${shop.shopDomain}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const data = await res.json();
    if (!res.ok || !data?.access_token) return shop.accessToken;

    const expiresAt = data.expires_in
      ? new Date(Date.now() + Number(data.expires_in) * 1000)
      : null;
    const refreshTokenExpiresAt = data.refresh_token_expires_in
      ? new Date(Date.now() + Number(data.refresh_token_expires_in) * 1000)
      : shop.refreshTokenExpiresAt || null;

    await shopRepo.upsertShop({
      shopDomain: shop.shopDomain,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || shop.refreshToken,
      expiresAt,
      refreshTokenExpiresAt,
      scope: data.scope || shop.scope || "",
    });
    return data.access_token;
  } catch (err) {
    console.warn("[ShopifyGraphQL] Refresh token failed:", err.message);
    return shop.accessToken;
  }
};

export const handleGraphqlRateLimit = async (extensions) => {
  const throttle = extensions?.cost?.throttleStatus;
  if (!throttle) {
    await sleep(300);
    return;
  }
  const available = Number(throttle.currentlyAvailable ?? 1000);
  const restoreRate = Math.max(1, Number(throttle.restoreRate ?? 50));
  const requestedCost = Number(extensions?.cost?.requestedQueryCost ?? 50);

  if (available < requestedCost * 2) {
    const waitMs = Math.min(
      5000,
      Math.ceil(((requestedCost * 2 - available) / restoreRate) * 1000)
    );
    if (waitMs > 0) await sleep(waitMs);
  }
};

export const executeShopifyGraphQL = async (shopDomain, query, variables = {}) => {
  const cleanShop = (
    shopDomain ||
    process.env.DEV_SHOP_DOMAIN ||
    "quickstart-test-store.myshopify.com"
  )
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .trim();

  let shop = null;
  let accessToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || null;
  try {
    shop = await shopRepo.findActiveByDomain(cleanShop);
    if (shop?.accessToken && shop.accessToken !== "dev_mock_access_token") {
      accessToken = await refreshShopAccessTokenIfNeeded(shop);
    }
  } catch {
    // Graceful fallback if database connection is pending
  }

  const runGraphqlFetch = async (token) => {
    const response = await fetch(
      `https://${cleanShop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": token,
        },
        body: JSON.stringify({ query, variables }),
      }
    );
    const json = await response.json();
    return { response, json };
  };

  if (accessToken && accessToken !== "dev_mock_access_token") {
    try {
      let { response, json } = await runGraphqlFetch(accessToken);

      if ((!response.ok || json.errors) && shop?.refreshToken) {
        const firstErr = json.errors ? JSON.stringify(json.errors) : `HTTP ${response.status}`;
        if (isInvalidTokenError(response.status, firstErr)) {
          const refreshed = await refreshShopAccessTokenIfNeeded(shop, true);
          if (refreshed && refreshed !== accessToken) {
            accessToken = refreshed;
            ({ response, json } = await runGraphqlFetch(accessToken));
          }
        }
      }

      if (!response.ok || json.errors) {
        const errText = json.errors
          ? JSON.stringify(json.errors)
          : `HTTP ${response.status}`;
        console.warn(`[Shopify GraphQL] ${cleanShop} error:`, errText);

        if (isInvalidTokenError(response.status, errText)) {
          await clearInvalidShopToken(cleanShop);
          if (process.env.NODE_ENV !== "production") {
            return {
              ...handleDevMockGraphQL(query, variables),
              _source: "dev_mock",
              _authWarning: `Cleared invalid Shopify token for ${cleanShop}. Re-open the app in Shopify Admin to re-authenticate.`,
            };
          }
        }

        const isThemeQuery = /themeFilesUpsert|\bthemes\s*\(/i.test(query || "");
        const needsThemeExemption = /exemption\s+from\s+shopify/i.test(errText);
        return {
          ...json,
          _source: "shopify_graphql_error",
          _authWarning:
            response.status === 401 || response.status === 403 || errText.includes("ACCESS_DENIED")
              ? needsThemeExemption
                ? `Shopify blocked automatic theme editing (${cleanShop}): Partner apps require Shopify's write_themes exemption to modify theme files via API.`
                : isThemeQuery
                ? `Shopify Theme API access denied for ${cleanShop}: requires read_themes/write_themes scopes (re-auth app) and Shopify Theme File Access approval.`
                : `Shopify API permission/token error for ${cleanShop}: ensure read_content & write_content scopes are granted and re-open the app in Shopify Admin.`
              : `Shopify GraphQL returned error: ${errText}`,
        };
      }
      return { ...json, _source: "shopify_graphql", _authWarning: null };
    } catch (err) {
      console.error(
        "[Shopify GraphQL] Network call failed, using dev fallback:",
        err.message
      );
      return {
        ...handleDevMockGraphQL(query, variables),
        _source: "dev_mock",
        _authWarning: `Could not reach Shopify Admin API for ${cleanShop} (${err.message}). Showing dev sample data.`,
      };
    }
  }

  const missingSecret = !process.env.SHOPIFY_API_SECRET;
  const authWarning = missingSecret
    ? `Showing sample data because SHOPIFY_API_SECRET is empty in web/.env (cannot exchange Shopify session token for ${cleanShop}).`
    : `No live Shopify offline accessToken stored yet for ${cleanShop}. Open the app inside Shopify Admin (with read_content scope) to trigger Token Exchange.`;

  return {
    ...handleDevMockGraphQL(query, variables),
    _source: "dev_mock",
    _authWarning: authWarning,
  };
};

