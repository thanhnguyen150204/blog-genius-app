import { Router } from "express";
import { verifyShopifySession } from "../middleware/shopifyAuth.middleware.js";
import * as shopifyGraphqlService from "../services/shopifyGraphql.service.js";
import * as shopRepo from "../repo/shop.repo.js";

const router = Router();

router.use(verifyShopifySession);

router.get("/current", (req, res) => {
  res.status(200).json({
    success: true,
    shop: req.shop,
  });
});

/**
 * GET /api/shop/settings
 * Returns persisted store settings (including storefrontPassword) from DB
 */
router.get("/settings", (req, res) => {
  res.status(200).json({
    success: true,
    settings: {
      shopDomain: req.shop?.shopDomain || req.shopDomain,
      storefrontPassword: req.shop?.storefrontPassword || "",
    },
  });
});

/**
 * PUT /api/shop/settings
 * Persists store settings (including storefrontPassword) into MongoDB
 */
router.put("/settings", async (req, res, next) => {
  try {
    const storefrontPassword =
      typeof req.body?.storefrontPassword === "string"
        ? req.body.storefrontPassword.trim()
        : "";
    const updated = await shopRepo.updateSettings(req.shopDomain, {
      storefrontPassword,
    });
    res.status(200).json({
      success: true,
      settings: {
        shopDomain: updated?.shopDomain || req.shopDomain,
        storefrontPassword: updated?.storefrontPassword || "",
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/shop/info
 * Queries live store profile from Shopify Admin GraphQL
 */
router.get("/info", async (req, res, next) => {
  try {
    const info = await shopifyGraphqlService.getShopInfo(req.shopDomain);
    res.status(200).json({
      success: true,
      ...info,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/shop/articles
 * Queries all store articles from Shopify Admin GraphQL
 */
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

/**
 * GET /api/shop/products
 * Queries products from Shopify store via GraphQL
 */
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

/**
 * GET /api/shop/products/:handle
 * Queries a single product by handle from Shopify store via GraphQL
 */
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

/**
 * GET /api/shop/blogs
 * Queries blogs defined on Shopify store via GraphQL
 */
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

/**
 * GET /api/shop/authors
 * Queries article authors from Shopify store via GraphQL
 */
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
