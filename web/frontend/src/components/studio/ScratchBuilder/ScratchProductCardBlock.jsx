import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "@shopify/polaris";
import "./ScratchProductCardBlock.css";

const productByHandleCache = new Map();

const normalizeImgUrl = (url = "") =>
  String(url || "").replace(/^https?:/, "").split("?")[0];

const isPlaceholderTitle = (val = "") => {
  const t = String(val || "").trim();
  return !t || t === "Shopify Product" || t === "Alpine Explorer Pro Edition";
};

/**
 * BlogBuilder-styled interactive Product Card block for ScratchCanvas.
 * Hydrates real store product data by productHandle via Shopify GraphQL (+ DB upsert),
 * supports multi-image gallery thumbnails, variant selection, quantity stepper,
 * and Add to Cart CTA (without Shop Pay).
 */
export function ScratchProductCardBlock({
  block,
  viewport = "desktop",
  onSelectSelf,
  onSelectBlock,
  onUpdateBlock,
}) {
  const [hydratedProduct, setHydratedProduct] = useState(() =>
    block.productHandle ? productByHandleCache.get(block.productHandle) || null : null
  );
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [thumbsExpanded, setThumbsExpanded] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [descExpanded, setDescExpanded] = useState(false);
  const [descOverflow, setDescOverflow] = useState(false);

  const descRef = useRef(null);
  const hydratedHandleRef = useRef("");

  const applyHydratedProduct = (prod) => {
    if (!prod || !onUpdateBlock) return;
    const nextTitle = !isPlaceholderTitle(block.title) ? block.title : prod.title;
    onUpdateBlock({
      ...block,
      title: nextTitle || prod.title,
      vendor: block.vendor || prod.vendor,
      subtitle: block.subtitle || prod.description,
      descriptionHtml: block.descriptionHtml || prod.descriptionHtml,
      price: block.price || prod.price,
      compareAtPrice: block.compareAtPrice || prod.compareAtPrice,
      imageUrl: block.imageUrl || prod.imageUrl,
      images: block.images?.length ? block.images : prod.images,
      variants: block.variants?.length ? block.variants : prod.variants,
    });
  };

  // Reset local gallery/variant selection when the user switches to a different product
  useEffect(() => {
    setActiveImageIndex(0);
    setSelectedVariantId("");
    setQuantity(1);
    setThumbsExpanded(false);
    setDescExpanded(false);
    const cached = block.productHandle ? productByHandleCache.get(block.productHandle) || null : null;
    setHydratedProduct(cached);
  }, [block.productHandle]);

  // Fetch real Shopify product when block has a productHandle and lacks hydrated details
  useEffect(() => {
    const handle = block.productHandle?.trim();
    if (!handle) return;

    const alreadyHasDetails =
      !isPlaceholderTitle(block.title) &&
      Array.isArray(block.variants) &&
      block.variants.length > 0 &&
      Array.isArray(block.images) &&
      block.images.length > 0;

    if (alreadyHasDetails) return;

    const cached = productByHandleCache.get(handle);
    if (cached) {
      setHydratedProduct(cached);
      applyHydratedProduct(cached);
      return;
    }

    if (hydratedHandleRef.current === handle) return;
    hydratedHandleRef.current = handle;

    let cancelled = false;
    setLoadingProduct(true);
    fetch(`/api/shop/products/${encodeURIComponent(handle)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const prod = data?.success ? data.product : null;
        if (prod) {
          productByHandleCache.set(handle, prod);
          setHydratedProduct(prod);
          applyHydratedProduct(prod);
        }
      })
      .catch(() => {
        // Fallback smoothly to any static fields on the block
      })
      .finally(() => {
        if (!cancelled) setLoadingProduct(false);
      });

    return () => {
      cancelled = true;
      hydratedHandleRef.current = "";
    };
  }, [block.productHandle]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = !isPlaceholderTitle(block.title)
    ? block.title
    : hydratedProduct?.title || block.title || "";
  const vendor = block.vendor || hydratedProduct?.vendor || "";
  const descriptionHtml =
    block.descriptionHtml ||
    block.subtitle ||
    hydratedProduct?.descriptionHtml ||
    hydratedProduct?.description ||
    "";

  const variants = useMemo(() => {
    if (Array.isArray(block.variants) && block.variants.length > 0) {
      return block.variants;
    }
    if (Array.isArray(hydratedProduct?.variants) && hydratedProduct.variants.length > 0) {
      return hydratedProduct.variants;
    }
    return [];
  }, [block.variants, hydratedProduct]);

  const images = useMemo(() => {
    if (Array.isArray(block.images) && block.images.length > 0) {
      return block.images;
    }
    if (Array.isArray(hydratedProduct?.images) && hydratedProduct.images.length > 0) {
      return hydratedProduct.images;
    }
    const single = block.imageUrl || hydratedProduct?.imageUrl;
    return single ? [single] : [];
  }, [block.images, block.imageUrl, hydratedProduct]);

  useEffect(() => {
    if (variants.length > 0 && !selectedVariantId) {
      const firstAvail = variants.find((v) => v.availableForSale !== false) || variants[0];
      setSelectedVariantId(String(firstAvail.id || firstAvail.title || "0"));
    }
  }, [variants, selectedVariantId]);

  useEffect(() => {
    if (activeImageIndex >= images.length && images.length > 0) {
      setActiveImageIndex(0);
    }
  }, [images.length, activeImageIndex]);

  useEffect(() => {
    const el = descRef.current;
    if (!el) return;
    setDescOverflow(el.scrollHeight > el.clientHeight + 4);
  }, [descriptionHtml, viewport]);

  if (!block.productHandle && !title) {
    return (
      <div
        style={{
          position: "relative",
          border: "1px solid #e4e4e7",
          borderRadius: "12px",
          height: "200px",
          backgroundColor: "#f4f4f5",
          backgroundImage:
            "linear-gradient(135deg, #e4e4e7 25%, #f4f4f5 25%, #f4f4f5 50%, #e4e4e7 50%, #e4e4e7 75%, #f4f4f5 75%, #f4f4f5 100%)",
          backgroundSize: "28px 28px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Button
          onClick={() =>
            onSelectSelf ? onSelectSelf() : onSelectBlock && onSelectBlock(block.id)
          }
        >
          Select product
        </Button>
      </div>
    );
  }

  if (loadingProduct && !title) {
    return (
      <div className={`tptb-product-card ${viewport === "mobile" ? "is-mobile" : ""}`}>
        <div className="tptb-product-image">
          <div className="tptb-main-image-wrapper tptb-sk-box" />
        </div>
        <div className="tptb-product-details" style={{ gap: "10px" }}>
          <div className="tptb-sk-box" style={{ width: "68px", height: "20px", borderRadius: "999px" }} />
          <div className="tptb-sk-box" style={{ width: "90%", height: "24px", borderRadius: "6px" }} />
          <div className="tptb-sk-box" style={{ width: "45%", height: "26px", borderRadius: "6px" }} />
          <div className="tptb-sk-box" style={{ width: "100%", height: "64px", borderRadius: "6px" }} />
          <div className="tptb-sk-box" style={{ width: "100%", height: "44px", borderRadius: "10px", marginTop: "8px" }} />
        </div>
      </div>
    );
  }

  const currentVariant =
    variants.find((v) => String(v.id || v.title) === String(selectedVariantId)) ||
    variants[0] ||
    null;

  const displayPrice = currentVariant?.price || block.price || hydratedProduct?.price || "$499.00";
  const displayCompareAt =
    currentVariant?.compareAtPrice ||
    block.compareAtPrice ||
    hydratedProduct?.compareAtPrice ||
    "";

  const isOnSale =
    Boolean(displayCompareAt) &&
    currentVariant?.rawCompareAtPrice &&
    currentVariant?.rawPrice &&
    currentVariant.rawCompareAtPrice > currentVariant.rawPrice;

  const salePercent = isOnSale
    ? Math.round((1 - currentVariant.rawPrice / currentVariant.rawCompareAtPrice) * 100)
    : 0;

  const handleVariantChange = (val) => {
    setSelectedVariantId(val);
    const chosen = variants.find((v) => String(v.id || v.title) === String(val));
    if (chosen?.imageUrl && images.length > 1) {
      const idx = images.findIndex(
        (u) => normalizeImgUrl(u) === normalizeImgUrl(chosen.imageUrl)
      );
      if (idx !== -1) setActiveImageIndex(idx);
    }
  };

  const handleImageSelect = (idx) => {
    setActiveImageIndex(idx);
    const imgUrl = images[idx];
    if (!imgUrl || variants.length <= 1) return;
    const match = variants.find(
      (v) => v.imageUrl && normalizeImgUrl(v.imageUrl) === normalizeImgUrl(imgUrl)
    );
    if (match) {
      setSelectedVariantId(String(match.id || match.title));
    }
  };

  // Match BlogBuilder dark Add to Cart button unless user explicitly set a custom non-legacy color
  const buttonBg =
    block.buttonBg && block.buttonBg.toLowerCase() !== "#4a4af4"
      ? block.buttonBg
      : "#111827";

  const maxCollapsedThumbs = 5;
  const hasThumbOverflow = images.length > maxCollapsedThumbs;
  const visibleCollapsedCount = hasThumbOverflow ? maxCollapsedThumbs - 1 : images.length;
  const hiddenThumbCount = Math.max(0, images.length - visibleCollapsedCount);
  const displayedThumbs =
    hasThumbOverflow && !thumbsExpanded
      ? images.slice(0, visibleCollapsedCount)
      : images;

  const cardBgStyle = block.transparentBg
    ? undefined
    : block.bgColor
      ? { backgroundColor: block.bgColor }
      : undefined;

  return (
    <div
      className={`tptb-product-card ${viewport === "mobile" ? "is-mobile" : ""} ${block.transparentBg ? "is-transparent" : ""}`}
      style={cardBgStyle}
    >
      {/* Left Column: Main Product Image + Thumbnail Gallery */}
      <div className="tptb-product-image">
        <div className="tptb-main-image-wrapper">
          {salePercent > 0 && <span className="tptb-sale-badge">-{salePercent}%</span>}
          {images.map((imgUrl, idx) => (
            <img
              key={`${imgUrl}-${idx}`}
              src={imgUrl}
              alt={`${title || "Product"} ${idx + 1}`}
              className={`tptb-product-main-img ${idx === activeImageIndex ? "is-active" : ""}`}
            />
          ))}
          {images.length > 1 && (
            <>
              <button
                type="button"
                className="tptb-img-nav-btn tptb-prev-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleImageSelect(
                    activeImageIndex > 0 ? activeImageIndex - 1 : images.length - 1
                  );
                }}
                aria-label="Previous image"
              >
                ‹
              </button>
              <button
                type="button"
                className="tptb-img-nav-btn tptb-next-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleImageSelect(
                    activeImageIndex < images.length - 1 ? activeImageIndex + 1 : 0
                  );
                }}
                aria-label="Next image"
              >
                ›
              </button>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="tptb-image-thumbnails">
            {displayedThumbs.map((imgUrl, idx) => (
              <button
                key={`thumb-${idx}`}
                type="button"
                className={`tptb-thumb-item ${idx === activeImageIndex ? "is-active" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleImageSelect(idx);
                }}
                aria-label={`View image ${idx + 1}`}
              >
                <img src={imgUrl} alt={`${title || "Product"} thumbnail ${idx + 1}`} />
              </button>
            ))}

            {hasThumbOverflow && !thumbsExpanded && (
              <button
                type="button"
                className="tptb-thumb-more-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setThumbsExpanded(true);
                }}
                aria-label={`Show ${hiddenThumbCount} more images`}
              >
                <img
                  src={images[visibleCollapsedCount]}
                  alt=""
                  className="tptb-thumb-more-preview"
                />
                <span className="tptb-thumb-more-count">+{hiddenThumbCount}</span>
              </button>
            )}

            {hasThumbOverflow && thumbsExpanded && (
              <button
                type="button"
                className="tptb-thumb-less-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setThumbsExpanded(false);
                }}
                aria-label="Show fewer images"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="18 15 12 9 6 15" />
                </svg>
                <span>Less</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right Column: Vendor Pill, Title, Price, Description + Read More, Variant + Qty, Add to Cart */}
      <div className="tptb-product-details">
        {(vendor || block.badge) && (
          <p className="tptb-product-vendor">{vendor || block.badge}</p>
        )}

        <h2 className="tptb-product-title">
          {title || "Shopify Product"}
        </h2>

        <div className="tptb-product-price">
          <span>{displayPrice}</span>
          {displayCompareAt && displayCompareAt !== displayPrice && (
            <span className="tptb-compare-price">{displayCompareAt}</span>
          )}
        </div>

        {block.showDescription !== false && descriptionHtml && (
          <>
            <div
              ref={descRef}
              className={`tptb-product-description${descOverflow ? " is-clamped" : ""}${descExpanded ? " is-expanded" : ""}`}
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
            />
            {descOverflow && (
              <button
                type="button"
                className="tptb-readmore-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setDescExpanded((v) => !v);
                }}
              >
                {descExpanded ? "Show less" : "Read more"}
              </button>
            )}
          </>
        )}

        {(block.showVariantSelector !== false || block.showQuantitySelector !== false) && (
          <div className="tptb-product-controls">
            {block.showVariantSelector !== false && (
              <div className="tptb-options-group">
                <div className="tptb-option-selector">
                  <label
                    className="tptb-control-label"
                    htmlFor={`tptb-variant-${block.id || "select"}`}
                  >
                    Variant
                  </label>
                  <select
                    id={`tptb-variant-${block.id || "select"}`}
                    className="tptb-variant-selector"
                    value={String(currentVariant?.id || currentVariant?.title || "")}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => handleVariantChange(e.target.value)}
                  >
                    {variants.length > 0 ? (
                      variants.map((v, vIdx) => (
                        <option
                          key={v.id || vIdx}
                          value={String(v.id || v.title)}
                          disabled={v.availableForSale === false && String(v.id || v.title) !== String(currentVariant?.id)}
                        >
                          {v.title === "Default Title" ? "Default" : v.title}
                          {v.availableForSale === false ? " (Sold out)" : ""}
                        </option>
                      ))
                    ) : (
                      <option value="default">Default</option>
                    )}
                  </select>
                </div>
              </div>
            )}

            {block.showQuantitySelector !== false && (
              <div className="tptb-quantity-selector">
                <button
                  type="button"
                  className="tptb-quantity-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setQuantity((q) => Math.max(1, q - 1));
                  }}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="tptb-quantity-value">{quantity}</span>
                <button
                  type="button"
                  className="tptb-quantity-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setQuantity((q) => Math.min(99, q + 1));
                  }}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            )}
          </div>
        )}

        <div className="tptb-product-actions">
          <button
            type="button"
            className="tptb-add-to-cart"
            style={{
              backgroundColor: buttonBg,
              color: block.buttonTextColor || "#FFFFFF",
              opacity: currentVariant?.availableForSale === false ? 0.45 : 1,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (onSelectSelf) {
                onSelectSelf();
              } else if (onSelectBlock) {
                onSelectBlock(block.id);
              }
            }}
          >
            {currentVariant?.availableForSale === false
              ? "Sold out"
              : block.buttonLabel || "Add to Cart"}
          </button>
        </div>
      </div>
    </div>
  );
}
