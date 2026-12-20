import jwt from "jsonwebtoken";
import * as shopRepo from "../repo/shop.repo.js";
import Account from "../model/account.model.js";
import { runWithShopContext } from "../services/aiUsage.service.js";

const TOKEN_EXCHANGE_COOLDOWN_MS = 60 * 1000;
const tokenExchangeCooldowns = new Map();
const PLACEHOLDER_SHOP_DOMAINS = new Set([
  "quickstart-test-store.myshopify.com",
  "store.myshopify.com",
  "yourstore.myshopify.com",
]);
const isPlaceholderShop = (domain) =>
  !domain || PLACEHOLDER_SHOP_DOMAINS.has(domain);

export const normalizeShopDomain = (input) => {
  if (!input || typeof input !== "string") return null;
  return input
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .trim();
};

const hasRealShopToken = (s) =>
  Boolean(s && s.accessToken && s.accessToken !== "dev_mock_access_token");

const needsTokenExchange = (s) => {
  if (!hasRealShopToken(s)) return true;
  if (!s.expiresAt) return true; // Upgrade legacy non-expiring token
  return new Date(s.expiresAt).getTime() <= Date.now() + 60_000;
};

const extractShopDomainFromRequest = (req) => {
  const authHeader = req.headers?.authorization;
  let shopDomain = null;
  let sessionToken = null;
  let appAccountId = null;
  let tokenInvalid = false;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    const rawToken = authHeader.split(" ")[1];
    const shopifySecret = process.env.SHOPIFY_API_SECRET;
    const appJwtSecret =
      process.env.JWT_ACCESS_SECRET || "default_jwt_secret";

    let handled = false;

    if (shopifySecret) {
      try {
        const decoded = jwt.verify(rawToken, shopifySecret, {
          algorithms: ["HS256"],
        });
        if (decoded?.dest) {
          shopDomain = normalizeShopDomain(decoded.dest);
          sessionToken = rawToken;
          handled = true;
        }
      } catch {
        // ignore
      }
    }

    if (!handled) {
      try {
        const appDecoded = jwt.verify(rawToken, appJwtSecret);
        if (appDecoded?.account_id) {
          appAccountId = appDecoded.account_id;
          const decodedShop = normalizeShopDomain(appDecoded.shopDomain);
          const devShop = normalizeShopDomain(process.env.DEV_SHOP_DOMAIN);
          if (
            decodedShop &&
            !(
              process.env.NODE_ENV !== "production" &&
              isPlaceholderShop(decodedShop) &&
              !isPlaceholderShop(devShop)
            )
          ) {
            shopDomain = decodedShop;
          }
          handled = true;
        }
      } catch {
        if (!shopifySecret) {
          try {
            const decoded = jwt.decode(rawToken);
            if (decoded?.dest) {
              shopDomain = normalizeShopDomain(decoded.dest);
              sessionToken = rawToken;
              handled = true;
            }
          } catch {
            tokenInvalid = true;
          }
        } else {
          tokenInvalid = true;
        }
      }
    }
  }

  if (!shopDomain && process.env.NODE_ENV !== "production") {
    const devShop =
      req.headers?.["x-shop-domain"] ||
      req.body?.shopDomain ||
      req.query?.shop ||
      process.env.DEV_SHOP_DOMAIN;

    if (devShop) {
      shopDomain = normalizeShopDomain(devShop);
    }
  }

  return { shopDomain, sessionToken, appAccountId, tokenInvalid };
};

const exchangeSessionTokenForOfflineAccess = async (
  shopDomain,
  sessionToken
) => {
  const clientId = process.env.SHOPIFY_API_KEY;
  const clientSecret = process.env.SHOPIFY_API_SECRET;
  if (!shopDomain || !sessionToken || !clientId || !clientSecret) {
    return null;
  }

  const lastFailed = tokenExchangeCooldowns.get(shopDomain);
  if (lastFailed && Date.now() - lastFailed < TOKEN_EXCHANGE_COOLDOWN_MS) {
    return null;
  }

  try {
    const response = await fetch(
      `https://${shopDomain}/admin/oauth/access_token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
          subject_token: sessionToken,
          subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
          requested_token_type:
            "urn:shopify:params:oauth:token-type:offline-access-token",
          expiring: 1,
        }),
      }
    );

    const data = await response.json();
    if (!response.ok || !data?.access_token) {
      console.warn(
        `[ShopifyTokenExchange] Failed for ${shopDomain}:`,
        data?.error_description || data?.error || response.status
      );
      tokenExchangeCooldowns.set(shopDomain, Date.now());
      return null;
    }

    const expiresAt = data.expires_in
      ? new Date(Date.now() + Number(data.expires_in) * 1000)
      : null;
    const refreshTokenExpiresAt = data.refresh_token_expires_in
      ? new Date(Date.now() + Number(data.refresh_token_expires_in) * 1000)
      : null;

    const updatedShop = await shopRepo.upsertShop({
      shopDomain,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || null,
      expiresAt,
      refreshTokenExpiresAt,
      scope: data.scope || "",
    });

    tokenExchangeCooldowns.delete(shopDomain);
    console.log(
      `[ShopifyTokenExchange] Obtained expiring offline token for ${shopDomain} | hasRefreshToken=${Boolean(data.refresh_token)} | expiresAt=${expiresAt ? expiresAt.toISOString() : "none"} | refreshExpiresAt=${refreshTokenExpiresAt ? refreshTokenExpiresAt.toISOString() : "none"} | scope=${data.scope || "n/a"}`
    );
    return updatedShop;
  } catch (err) {
    console.warn(
      `[ShopifyTokenExchange] Network error for ${shopDomain}:`,
      err.message
    );
    tokenExchangeCooldowns.set(shopDomain, Date.now());
    return null;
  }
};

// Resolve the same linked shop for Shopify operations and AI requests, even
// when a standalone session still carries the domain from before a store switch.
async function resolveShopSession(req) {
  let { shopDomain, sessionToken, appAccountId, tokenInvalid } =
    extractShopDomainFromRequest(req);
  let linkedAccount = null;
  if (appAccountId) {
    linkedAccount = await Account.findById(appAccountId);
    const accountShop = normalizeShopDomain(linkedAccount?.shopDomain);
    const devShop = normalizeShopDomain(process.env.DEV_SHOP_DOMAIN);
    if (
      !sessionToken &&
      accountShop &&
      !(
        process.env.NODE_ENV !== "production" &&
        isPlaceholderShop(accountShop) &&
        !isPlaceholderShop(devShop)
      )
    ) {
      shopDomain = accountShop;
    }
  }
  return { shopDomain, sessionToken, linkedAccount, tokenInvalid };
}

// AI calls need the shop identity, but do not need a Shopify access token exchange.
export const withAiShopContext = async (req, res, next) => {
  try {
    const { shopDomain, tokenInvalid } = await resolveShopSession(req);
    if (!shopDomain || (tokenInvalid && process.env.NODE_ENV === "production")) {
      return res.status(401).json({ success: false, message: "Missing or invalid shop session" });
    }
    req.shopDomain = shopDomain;
    return runWithShopContext(shopDomain, next);
  } catch (error) {
    next(error);
  }
};

export const verifyShopifySession = async (req, res, next) => {
  try {
    const { shopDomain, sessionToken, linkedAccount, tokenInvalid } = await resolveShopSession(req);

    if (tokenInvalid && process.env.NODE_ENV === "production") {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired Shopify session token",
      });
    }

    if (!shopDomain) {
      return res.status(401).json({
        success: false,
        message: "Missing Shopify authorization token or shop parameter",
      });
    }

    let shop = await shopRepo.findActiveByDomain(shopDomain);
    const hasRealShopToken = (s) =>
      Boolean(s && s.accessToken && s.accessToken !== "dev_mock_access_token");
    const needsTokenExchange = (s) => {
      if (!hasRealShopToken(s)) return true;
      if (!s.expiresAt) return true; 
      return new Date(s.expiresAt).getTime() <= Date.now() + 60_000;
    };

    if (sessionToken && needsTokenExchange(shop)) {
      const exchanged = await exchangeSessionTokenForOfflineAccess(
        shopDomain,
        sessionToken
      );
      if (exchanged) {
        shop = exchanged;
        await Account.updateMany(
          { shopDomain },
          {
            $set: {
              shopifyAccessToken: exchanged.accessToken,
              shopifyScope: exchanged.scope || "",
              shopifyConnectedAt: new Date(),
            },
          }
        );
      }
    } else if (sessionToken && hasRealShopToken(shop)) {
      await Account.updateMany(
        { shopDomain, shopifyAccessToken: { $ne: shop.accessToken } },
        {
          $set: {
            shopifyAccessToken: shop.accessToken,
            shopifyScope: shop.scope || "",
            shopifyConnectedAt: new Date(),
          },
        }
      );
    } else if (sessionToken && hasRealShopToken(shop)) {
      await Account.updateMany(
        { shopDomain, shopifyAccessToken: { $ne: shop.accessToken } },
        {
          $set: {
            shopifyAccessToken: shop.accessToken,
            shopifyScope: shop.scope || "",
            shopifyConnectedAt: new Date(),
          },
        }
      );
    }

    if (!hasRealShopToken(shop)) {
      const accountSource =
        linkedAccount &&
        linkedAccount.shopDomain === shopDomain &&
        linkedAccount.shopifyAccessToken &&
        linkedAccount.shopifyAccessToken !== "dev_mock_access_token"
          ? linkedAccount
          : await Account.findOne({
              shopDomain,
              shopifyAccessToken: { $nin: [null, "", "dev_mock_access_token"] },
            });

      if (
        accountSource?.shopDomain === shopDomain &&
        accountSource?.shopifyAccessToken &&
        accountSource.shopifyAccessToken !== "dev_mock_access_token"
      ) {
        shop = await shopRepo.upsertShop({
          shopDomain,
          accessToken: accountSource.shopifyAccessToken,
          scope: accountSource.shopifyScope || "",
          email: accountSource.email,
        });
      }
    }

    if (!hasRealShopToken(shop) && process.env.NODE_ENV !== "production") {
      const devToken =
        process.env.DEV_SHOPIFY_ACCESS_TOKEN?.trim() || "dev_mock_access_token";
      shop = await shopRepo.upsertShop({
        shopDomain,
        accessToken: devToken,
        scope:
          process.env.SCOPES ||
          "read_content,write_content,read_products,read_themes,write_themes",
        shopName: "Development Store",
      });
    }

    if (!shop) {
      return res.status(403).json({
        success: false,
        message: "Shop is not registered or app has been uninstalled",
      });
    }

    req.shopDomain = shopDomain;
    req.shop = shop;
    if (linkedAccount) req.account = linkedAccount;

    return runWithShopContext(shopDomain, () => next());
  } catch (error) {
    next(error);
  }
};

export const optionalShopifySession = async (req, res, next) => {
  try {
    const { shopDomain, sessionToken } = extractShopDomainFromRequest(req);
    if (shopDomain) {
      req.shopDomain = shopDomain;
      try {
        let shop = await shopRepo.findActiveByDomain(shopDomain);
        if (sessionToken && needsTokenExchange(shop)) {
          const exchanged = await exchangeSessionTokenForOfflineAccess(
            shopDomain,
            sessionToken
          );
          if (exchanged) shop = exchanged;
        }
        req.shop = shop;
      } catch {
        // ignore
      }
    }
    if (req.shopDomain) {
      return runWithShopContext(req.shopDomain, () => next());
    }
    next();
  } catch (error) {
    next(error);
  }
};
