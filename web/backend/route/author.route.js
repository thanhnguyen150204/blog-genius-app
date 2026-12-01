import { Router } from "express";
import { verifyShopifySession } from "../middleware/shopifyAuth.middleware.js";
import * as authorService from "../services/author.service.js";

const router = Router();

router.use(verifyShopifySession);

router.get("/", async (req, res, next) => {
  try {
    const authors = await authorService.listAuthors(req.shopDomain);
    res.status(200).json({
      success: true,
      authors,
      shopDomain: req.shopDomain,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/sync-from-store", async (req, res, next) => {
  try {
    const result = await authorService.syncAuthorsFromStore(req.shopDomain);
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const author = await authorService.createAuthor(req.shopDomain, req.body);
    res.status(201).json({
      success: true,
      author,
    });
  } catch (error) {
    next(error);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const author = await authorService.updateAuthor(
      req.shopDomain,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      author,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/set-default", async (req, res, next) => {
  try {
    const author = await authorService.setDefaultAuthor(
      req.shopDomain,
      req.params.id
    );
    res.status(200).json({
      success: true,
      author,
    });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    await authorService.deleteAuthor(req.shopDomain, req.params.id);
    res.status(200).json({
      success: true,
      message: "Author deleted successfully",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
