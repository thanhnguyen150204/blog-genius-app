import jwt from "jsonwebtoken";
import * as shopRepo from "../repo/shop.repo.js";

const TOKEN_EXCHANGE_COOLDOWN_MS = 60 * 1000;
const tokenExchangeCooldowns = new Map();

export const normalizeShopDomain = (input) => {
  if (!input || typeof input !== "string") return null;
  return input
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .trim();
};

export const extractShopDomainFromRequest = (req) => {
  const authHeader = req.headers?.authorization;
  let shopDomain = null;
  let sessionToken = null;
  let tokenInvalid = false;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    sessionToken = authHeader.split(" ")[1];
    const secret = process.env.SHOPIFY_API_SECRET;

    if (secret) {
      try {
        const decoded = jwt.verify(sessionToken, secret, {
          algorithms: ["HS256"],
        });
        if (decoded?.dest) {
          shopDomain = normalizeShopDomain(decoded.dest);
        }
      } catch {
        tokenInvalid = true;
      }
    } else {
      try {
        const decoded = jwt.decode(sessionToken);
        if (decoded?.dest) {
          shopDomain = normalizeShopDomain(decoded.dest);
        }
      } catch {
        tokenInvalid = true;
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

  return { shopDomain, sessionToken, tokenInvalid };
};

export const exchangeSessionTokenForOfflineAccess = async (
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
      `[ShopifyTokenExchange] Obtained real offline access token for ${shopDomain} (scope: ${data.scope || "n/a"})`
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

export const verifyShopifySession = async (req, res, next) => {
  try {
    const { shopDomain, sessionToken, tokenInvalid } =
      extractShopDomainFromRequest(req);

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

    // Perform Token Exchange automatically when sessionToken is present and shop lacks a real token
    if (
      sessionToken &&
      (!shop || !shop.accessToken || shop.accessToken === "dev_mock_access_token")
    ) {
      const exchanged = await exchangeSessionTokenForOfflineAccess(
        shopDomain,
        sessionToken
      );
      if (exchanged) shop = exchanged;
    }

    if (!shop && process.env.NODE_ENV !== "production") {
      shop = await shopRepo.upsertShop({
        shopDomain,
        accessToken: "dev_mock_access_token",
        scope: "read_content,write_content",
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

    next();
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
        if (
          sessionToken &&
          (!shop ||
            !shop.accessToken ||
            shop.accessToken === "dev_mock_access_token")
        ) {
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
    next();
  } catch (error) {
    next(error);
  }
};
