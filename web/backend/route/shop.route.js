import { Router } from "express";
import jwt from "jsonwebtoken";
import {
  normalizeShopDomain,
  verifyShopifySession,
} from "../middleware/shopifyAuth.middleware.js";
import * as shopifyGraphqlService from "../services/shopifyGraphql.service.js";
import * as shopRepo from "../repo/shop.repo.js";
import Account from "../model/account.model.js";

const router = Router();

router.use(verifyShopifySession);

router.get("/current", (req, res) => {
  res.status(200).json({
    success: true,
    shop: req.shop,
  });
});

const serializeSettings = (shop) => ({
  shopDomain: shop.shopDomain,
  storefrontPassword: shop.storefrontPassword || "",
  appLanguage: shop.appLanguage === "vi" ? "vi" : "en",
  businessDesc: shop.businessDesc || "",
  targetCustomer: shop.targetCustomer || "",
});

router.get("/settings", (req, res) => {
  res.status(200).json({ success: true, settings: serializeSettings(req.shop) });
});

router.put("/settings", async (req, res, next) => {
  try {
    const patch = {};
    if (req.body?.expectedShopDomain && req.body.expectedShopDomain !== req.shopDomain) {
      return res.status(409).json({ success: false, message: "The active shop has changed." });
    }
    for (const field of ["businessDesc", "targetCustomer"]) {
      const value = req.body?.[field];
      if (value === undefined) continue;
      if (typeof value !== "string" || value.length > 500) {
        return res.status(400).json({ success: false, message: `${field} must be a string of up to 500 characters.` });
      }
      patch[field] = value.trim();
    }
    if (typeof req.body?.storefrontPassword === "string") {
      patch.storefrontPassword = req.body.storefrontPassword.trim();
    }
    if (req.body?.appLanguage === "en" || req.body?.appLanguage === "vi") {
      patch.appLanguage = req.body.appLanguage;
    }
    const updated = await shopRepo.updateSettings(req.shopDomain, patch);
    if (!updated) return res.status(404).json({ success: false, message: "Shop not found." });
    res.status(200).json({ success: true, settings: serializeSettings(updated) });
  } catch (error) {
    next(error);
  }
});

router.get("/info", async (req, res) => {
  const fallbackName =
    req.shop?.shopName ||
    (req.shopDomain ? req.shopDomain.replace(/\.myshopify\.com$/i, "") : "Shopify Store");
  try {
    const info = await shopifyGraphqlService.getShopInfo(req.shopDomain);
    return res.status(200).json({
      success: true,
      ...info,
    });
  } catch (error) {
    return res.status(200).json({
      success: true,
      shop: {
        name: fallbackName,
        myshopifyDomain: req.shopDomain || "store.myshopify.com",
        primaryDomain: { host: req.shopDomain || "store.myshopify.com" },
      },
      authWarning: error?.message || "Shopify GraphQL token unavailable",
    });
  }
});

router.post("/sync-store", async (req, res, next) => {
  try {
    let targetDomain = normalizeShopDomain(req.body?.shopDomain);
    if (targetDomain && !targetDomain.includes(".")) {
      targetDomain = `${targetDomain}.myshopify.com`;
    }
    targetDomain = targetDomain || req.shopDomain;

    if (!targetDomain) {
      return res.status(400).json({
        success: false,
        message: "Shop domain is required to sync.",
      });
    }

    const targetShopRecord = await shopRepo.findActiveByDomain(targetDomain);
    const syncedAccessToken =
      targetShopRecord?.accessToken &&
      targetShopRecord.accessToken !== "dev_mock_access_token"
        ? targetShopRecord.accessToken
        : undefined;

    const accountUpdate = {
      shopDomain: targetDomain,
      ...(syncedAccessToken
        ? {
            shopifyAccessToken: syncedAccessToken,
            shopifyScope: targetShopRecord.scope || "",
            shopifyConnectedAt: new Date(),
          }
        : {
            shopifyAccessToken: null,
            shopifyScope: "",
            shopifyConnectedAt: null,
          }),
    };

    let accessToken = null;
    const accountEmail =
      typeof req.body?.accountEmail === "string"
        ? req.body.accountEmail.trim().toLowerCase()
        : "";
    let updatedAccount = null;
    if (req.accountId) {
      updatedAccount = await Account.findByIdAndUpdate(
        req.accountId,
        { $set: accountUpdate },
        { new: true }
      ).lean();
    } else if (accountEmail) {
      updatedAccount = await Account.findOneAndUpdate(
        { email: accountEmail },
        { $set: accountUpdate },
        { new: true }
      ).lean();
    }

    if (updatedAccount) {
      const jwtSecret = process.env.JWT_ACCESS_SECRET || "default_jwt_secret";
      accessToken = jwt.sign(
        {
          account_id: String(updatedAccount._id),
          email: updatedAccount.email,
          role: updatedAccount.role || "merchant",
          shopDomain: targetDomain,
        },
        jwtSecret,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
      );
    }

    let info = null;
    let authWarning = null;
    try {
      info = await shopifyGraphqlService.getShopInfo(targetDomain);
    } catch (err) {
      authWarning = err?.message || "Shopify GraphQL token unavailable";
      info = {
        shop: {
          name: targetDomain.replace(/\.myshopify\.com$/i, ""),
          myshopifyDomain: targetDomain,
          primaryDomain: { host: targetDomain },
        },
      };
    }

    const shopName = info?.shop?.name || "";
    await shopRepo
      .updateSettings(targetDomain, {
        ...(shopName ? { shopName } : {}),
      })
      .catch(() => null);

    if (process.env.NODE_ENV !== "production") {
      process.env.DEV_SHOP_DOMAIN = targetDomain;
    }

    res.status(200).json({
      success: true,
      shopDomain: targetDomain,
      accessToken,
      authWarning,
      ...info,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/articles", async (req, res, next) => {
  try {
    const data = await shopifyGraphqlService.getAllShopArticles(
      req.shopDomain,
      req.query
    );
    res.status(200).json({
      success: true,
      ...data,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/products", async (req, res, next) => {
  try {
    const products = await shopifyGraphqlService.getShopProducts(req.shopDomain, req.query);
    res.status(200).json({
      success: true,
      products,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/collections", async (req, res, next) => {
  try {
    const collections = await shopifyGraphqlService.getShopCollections(
      req.shopDomain,
      req.query
    );
    res.status(200).json({
      success: true,
      collections,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/products/:handle", async (req, res, next) => {
  try {
    const product = await shopifyGraphqlService.getShopProductByHandle(
      req.shopDomain,
      req.params.handle
    );
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }
    res.status(200).json({
      success: true,
      product,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/blogs", async (req, res, next) => {
  try {
    const blogs = await shopifyGraphqlService.getShopBlogs(req.shopDomain);
    res.status(200).json({
      success: true,
      blogs,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/authors", async (req, res, next) => {
  try {
    const authors = await shopifyGraphqlService.getShopAuthors(req.shopDomain);
    res.status(200).json({
      success: true,
      authors,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
