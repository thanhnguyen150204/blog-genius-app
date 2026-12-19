import { Router } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import Account from "../model/account.model.js";
import UserProfile from "../model/userProfile.model.js";
import * as shopRepo from "../repo/shop.repo.js";
import { normalizeShopDomain } from "../middleware/shopifyAuth.middleware.js";

const router = Router();

const getJwtSecret = () => process.env.JWT_ACCESS_SECRET || "default_jwt_secret";
const isRealShopifyToken = (token) =>
    Boolean(token && token !== "dev_mock_access_token");
const PLACEHOLDER_SHOP_DOMAINS = new Set([
    "quickstart-test-store.myshopify.com",
    "store.myshopify.com",
    "yourstore.myshopify.com",
]);
const isPlaceholderShop = (domain) =>
    !domain || PLACEHOLDER_SHOP_DOMAINS.has(domain);

const normalizeBaseUrl = (raw) => {
    if (!raw || typeof raw !== "string") return null;
    const trimmed = raw.trim().replace(/\/$/, "");
    if (!trimmed) return null;
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
};

const isLocalhostUrl = (urlStr) => {
    if (!urlStr) return true;
    try {
        const { hostname } = new URL(urlStr);
        return (
            hostname === "localhost" ||
            hostname === "127.0.0.1" ||
            hostname === "0.0.0.0"
        );
    } catch {
        return true;
    }
};

const resolvePublicOAuthBase = () => {
    const candidates = [
        process.env.BACKEND_URL,
        process.env.SHOPIFY_APP_URL,
        process.env.APP_URL,
        process.env.HOST,
    ];
    for (const candidate of candidates) {
        const normalized = normalizeBaseUrl(candidate);
        if (
            normalized &&
            !isLocalhostUrl(normalized) &&
            !normalized.includes("example.com")
        ) {
            return normalized;
        }
    }
    return null;
};

const getRequestOrigin = (req) => {
    if (!req) return "";
    const proto = String(
        req.headers?.["x-forwarded-proto"] || req.protocol || "http"
    )
        .split(",")[0]
        .trim();
    const host = String(
        req.headers?.["x-forwarded-host"] || req.get?.("host") || ""
    )
        .split(",")[0]
        .trim();
    return host ? `${proto}://${host}` : "";
};


async function syncAccountShopifyToken(account, requestedShopDomain) {
    const hasRealAccountToken = isRealShopifyToken(account.shopifyAccessToken);
    const normalizedRequested = normalizeShopDomain(requestedShopDomain);
    const normalizedAccount = normalizeShopDomain(account.shopDomain);
    const normalizedDevEnv = normalizeShopDomain(process.env.DEV_SHOP_DOMAIN);

    // Prefer current DEV_SHOP_DOMAIN over a stale/placeholder shopDomain on unconnected accounts
    const targetDomain =
        (!isPlaceholderShop(normalizedRequested) ? normalizedRequested : null) ||
        (hasRealAccountToken && !isPlaceholderShop(normalizedAccount)
            ? normalizedAccount
            : null) ||
        (!isPlaceholderShop(normalizedDevEnv) ? normalizedDevEnv : null) ||
        (!isPlaceholderShop(normalizedAccount) ? normalizedAccount : null) ||
        normalizedRequested ||
        normalizedAccount ||
        normalizedDevEnv;

    if (!targetDomain) {
        return {
            shopDomain: null,
            shopifyAccessToken: null,
            shopifyScope: "",
            shopifyConnected: false,
        };
    }

    const existingShop = await shopRepo.findActiveByDomain(targetDomain);
    let tokenToUse = null;
    let scopeToUse = account.shopifyScope || "";

    if (existingShop && isRealShopifyToken(existingShop.accessToken)) {
        tokenToUse = existingShop.accessToken;
        scopeToUse = existingShop.scope || scopeToUse;
    } else if (
        hasRealAccountToken &&
        normalizedAccount === targetDomain
    ) {
        tokenToUse = account.shopifyAccessToken;
    }

    if (
        !tokenToUse &&
        process.env.NODE_ENV !== "production" &&
        isRealShopifyToken(process.env.DEV_SHOPIFY_ACCESS_TOKEN)
    ) {
        tokenToUse = process.env.DEV_SHOPIFY_ACCESS_TOKEN.trim();
        scopeToUse =
            process.env.SCOPES ||
            "read_content,write_content,read_products,read_themes,write_themes";
    }

    if (tokenToUse) {
        let accountChanged = false;
        if (account.shopDomain !== targetDomain) {
            account.shopDomain = targetDomain;
            accountChanged = true;
        }
        if (account.shopifyAccessToken !== tokenToUse) {
            account.shopifyAccessToken = tokenToUse;
            account.shopifyConnectedAt = new Date();
            accountChanged = true;
        }
        if (scopeToUse && account.shopifyScope !== scopeToUse) {
            account.shopifyScope = scopeToUse;
            accountChanged = true;
        }
        if (accountChanged) {
            await account.save();
        }

        await shopRepo.upsertShop({
            shopDomain: targetDomain,
            accessToken: tokenToUse,
            scope: scopeToUse,
            email: account.email,
        });

        return {
            shopDomain: targetDomain,
            shopifyAccessToken: tokenToUse,
            shopifyScope: scopeToUse,
            shopifyConnected: true,
        };
    }

    if (targetDomain && account.shopDomain !== targetDomain && !hasRealAccountToken) {
        account.shopDomain = targetDomain;
        await account.save();
    }

    return {
        shopDomain: targetDomain,
        shopifyAccessToken: null,
        shopifyScope: "",
        shopifyConnected: false,
    };
}

function buildAuthPayload(account, profile, syncResult, req = null) {
    const token = jwt.sign(
        {
            account_id: account._id,
            email: account.email,
            role: account.role,
            shopDomain: syncResult.shopDomain || undefined,
        },
        getJwtSecret(),
        { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "7d" }
    );

    const requestOrigin = req?.headers?.origin || getRequestOrigin(req);
    const isLocalDev =
        process.env.NODE_ENV !== "production" && isLocalhostUrl(requestOrigin);
    const hasPublicOAuthBase = Boolean(resolvePublicOAuthBase());
    const shouldAutoRedirectOAuth =
        !syncResult.shopifyConnected &&
        Boolean(syncResult.shopDomain) &&
        (process.env.FORCE_SHOPIFY_OAUTH === "true" ||
            (!isLocalDev &&
                (process.env.NODE_ENV === "production" || hasPublicOAuthBase)));

    const shopifyOAuthUrl =
        !syncResult.shopifyConnected &&
        syncResult.shopDomain &&
        (hasPublicOAuthBase || process.env.NODE_ENV === "production")
            ? `/api/auth/shopify?shop=${encodeURIComponent(
                  syncResult.shopDomain
              )}&accountId=${account._id}`
            : null;

    return {
        token,
        user: {
            id: account._id,
            email: account.email,
            role: account.role,
            full_name: profile?.full_name || "User",
            avatar: profile?.avatar || "",
            default_language: profile?.default_language || "vi",
            default_writing_style:
                profile?.default_writing_style || "Chuyên nghiệp",
            shopDomain: syncResult.shopDomain,
            shopifyConnected: syncResult.shopifyConnected,
        },
        shopifyConnected: syncResult.shopifyConnected,
        requireShopifyOAuth: shouldAutoRedirectOAuth && Boolean(shopifyOAuthUrl),
        shopifyOAuthUrl,
    };
}

/**
 * POST /api/auth/register
 * Direct email + password registration without OTP
 */
router.post("/register", async (req, res) => {
    try {
        const { name, email, password, shopDomain } = req.body;

        if (!email || !password) {
            return res
                .status(400)
                .json({ success: false, message: "Email and password are required" });
        }

        const cleanEmail = email.toLowerCase().trim();

        const existingAccount = await Account.findOne({ email: cleanEmail });
        if (existingAccount) {
            return res
                .status(400)
                .json({ success: false, message: "Email is already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const account = new Account({
            email: cleanEmail,
            password: hashedPassword,
            status: "active",
            last_login_at: new Date(),
        });
        await account.save();

        const profile = new UserProfile({
            account_id: account._id,
            full_name: name?.trim() || "New User",
        });
        await profile.save();

        const syncResult = await syncAccountShopifyToken(
            account,
            shopDomain || req.headers["x-shop-domain"]
        );
        const payload = buildAuthPayload(account, profile, syncResult, req);

        res.status(200).json({
            success: true,
            ...payload,
            message: "Registration successful",
        });
    } catch (error) {
        console.error("Register Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * POST /api/auth/login
 * Direct email + password login without OTP + auto-sync Shopify store/token
 */
router.post("/login", async (req, res) => {
    try {
        const { email, password, shopDomain } = req.body;

        if (!email || !password) {
            return res
                .status(400)
                .json({ success: false, message: "Email and password are required" });
        }

        const cleanEmail = email.toLowerCase().trim();
        const account = await Account.findOne({ email: cleanEmail });

        if (!account) {
            return res
                .status(401)
                .json({ success: false, message: "Invalid email or password" });
        }

        const isMatch = await bcrypt.compare(password, account.password);
        if (!isMatch) {
            return res
                .status(401)
                .json({ success: false, message: "Invalid email or password" });
        }

        account.last_login_at = new Date();
        account.status = "active";
        await account.save();

        const profile = await UserProfile.findOne({ account_id: account._id });
        const syncResult = await syncAccountShopifyToken(
            account,
            shopDomain || req.headers["x-shop-domain"]
        );
        const payload = buildAuthPayload(account, profile, syncResult, req);

        res.status(200).json({
            success: true,
            ...payload,
            message: "Login successful",
        });
    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * GET /api/auth/me
 * Returns current authenticated user & Shopify connection status
 */
router.get("/me", async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }

        const decoded = jwt.verify(authHeader.split(" ")[1], getJwtSecret());
        const account = await Account.findById(decoded.account_id);
        if (!account) {
            return res.status(404).json({ success: false, message: "Account not found" });
        }

        const profile = await UserProfile.findOne({ account_id: account._id });
        const syncResult = await syncAccountShopifyToken(
            account,
            req.headers["x-shop-domain"]
        );
        const payload = buildAuthPayload(account, profile, syncResult, req);

        res.status(200).json({
            success: true,
            user: payload.user,
            shopifyConnected: payload.shopifyConnected,
            requireShopifyOAuth: payload.requireShopifyOAuth,
            shopifyOAuthUrl: payload.shopifyOAuthUrl,
        });
    } catch (error) {
        res.status(401).json({ success: false, message: "Invalid or expired token" });
    }
});

/**
 * GET /api/auth/shopify
 * Initiates standalone Shopify OAuth (Authorization Code Grant) outside Shopify Admin
 */
router.get("/shopify", (req, res) => {
    const requestedShop = normalizeShopDomain(req.query.shop);
    const devShop = normalizeShopDomain(process.env.DEV_SHOP_DOMAIN);
    const shopDomain =
        (!isPlaceholderShop(requestedShop) ? requestedShop : null) ||
        (!isPlaceholderShop(devShop) ? devShop : null) ||
        requestedShop ||
        devShop;
    const clientId = process.env.SHOPIFY_API_KEY;
    const scopes =
        process.env.SCOPES ||
        "read_content,write_content,read_products,read_themes,write_themes";

    if (!shopDomain || !shopDomain.endsWith(".myshopify.com")) {
        return res.status(400).json({
            success: false,
            message: "Valid myshopify.com shop domain is required",
        });
    }

    if (!clientId) {
        return res.status(500).json({
            success: false,
            message: "SHOPIFY_API_KEY is not configured on backend",
        });
    }

    const redirectPath =
        typeof req.query.redirect === "string" && req.query.redirect.startsWith("/")
            ? req.query.redirect
            : "/";

    const requestOrigin = getRequestOrigin(req);

    const frontendOrigin =
        process.env.FRONTEND_URL || req.headers.origin || requestOrigin;

    const state = jwt.sign(
        {
            shop: shopDomain,
            accountId: req.query.accountId || null,
            redirect: redirectPath,
            frontendOrigin,
            nonce: crypto.randomBytes(12).toString("hex"),
        },
        getJwtSecret(),
        { expiresIn: "10m" }
    );

    const backendBase = resolvePublicOAuthBase() || requestOrigin;
    const redirectUri = `${backendBase.replace(/\/$/, "")}/api/auth/shopify/callback`;

    const authUrl =
        `https://${shopDomain}/admin/oauth/authorize` +
        `?client_id=${encodeURIComponent(clientId)}` +
        `&scope=${encodeURIComponent(scopes)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&state=${encodeURIComponent(state)}`;

    return res.redirect(authUrl);
});

/**
 * GET /api/auth/shopify/callback
 * Verifies Shopify HMAC & state, exchanges code for offline access_token,
 * persists it in both Account & Shop collections, and redirects back to frontend.
 */
router.get("/shopify/callback", async (req, res) => {
    try {
        const { code, shop, state, hmac } = req.query;
        const clientId = process.env.SHOPIFY_API_KEY;
        const clientSecret = process.env.SHOPIFY_API_SECRET;
        const shopDomain = normalizeShopDomain(shop);

        if (!code || !shopDomain || !state || !hmac) {
            return res.status(400).send("Missing required Shopify OAuth parameters.");
        }

        if (!clientId || !clientSecret) {
            return res.status(500).send("Shopify API credentials are not configured.");
        }

        // Verify Shopify HMAC
        const sortedParams = Object.keys(req.query)
            .filter((key) => key !== "hmac" && key !== "signature")
            .sort()
            .map((key) => {
                const val = Array.isArray(req.query[key])
                    ? req.query[key].join(",")
                    : req.query[key];
                return `${key}=${val}`;
            })
            .join("&");

        const generatedHmac = crypto
            .createHmac("sha256", clientSecret)
            .update(sortedParams)
            .digest("hex");

        const hmacValid =
            generatedHmac.length === String(hmac).length &&
            crypto.timingSafeEqual(
                Buffer.from(generatedHmac, "utf8"),
                Buffer.from(String(hmac), "utf8")
            );

        if (!hmacValid) {
            return res.status(401).send("Invalid Shopify HMAC signature.");
        }

        // Verify state JWT
        const decodedState = jwt.verify(String(state), getJwtSecret());
        if (decodedState.shop !== shopDomain) {
            return res.status(400).send("Shop domain mismatch.");
        }

        const tokenRes = await fetch(
            `https://${shopDomain}/admin/oauth/access_token`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    client_id: clientId,
                    client_secret: clientSecret,
                    code: String(code),
                    expiring: 1,
                }),
            }
        );

        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || !tokenData?.access_token) {
            console.error("[ShopifyOAuthCallback] Token exchange failed:", tokenData);
            return res
                .status(400)
                .send(
                    tokenData?.error_description ||
                        "Failed to exchange Shopify authorization code."
                );
        }

        const expiresAt = tokenData.expires_in
            ? new Date(Date.now() + Number(tokenData.expires_in) * 1000)
            : null;
        const refreshTokenExpiresAt = tokenData.refresh_token_expires_in
            ? new Date(Date.now() + Number(tokenData.refresh_token_expires_in) * 1000)
            : null;

        await shopRepo.upsertShop({
            shopDomain,
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token || null,
            expiresAt,
            refreshTokenExpiresAt,
            scope: tokenData.scope || "",
        });

        const updatePayload = {
            shopDomain,
            shopifyAccessToken: tokenData.access_token,
            shopifyScope: tokenData.scope || "",
            shopifyConnectedAt: new Date(),
        };

        if (decodedState.accountId) {
            await Account.findByIdAndUpdate(decodedState.accountId, updatePayload);
        } else {
            await Account.updateMany({ shopDomain }, { $set: updatePayload });
        }

        const frontendBase = (
            process.env.FRONTEND_URL ||
            decodedState.frontendOrigin ||
            "http://localhost:8002"
        ).replace(/\/$/, "");
        const redirectPath = decodedState.redirect || "/";
        return res.redirect(
            `${frontendBase}${redirectPath}?standalone=true&shopifyConnected=1`
        );
    } catch (error) {
        console.error("[ShopifyOAuthCallback] Error:", error);
        return res.status(500).send("Shopify OAuth callback failed.");
    }
});

export default router;
