/* eslint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */
import { useState, useRef } from "react";
import { Button, Icon } from "@shopify/polaris";
import {
  UploadIcon,
  ImageIcon,
  MagicIcon,
  PlayCircleIcon,
  CollectionIcon,
  ProductIcon,
  LayoutColumns3Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@shopify/polaris-icons";
import { ProductPickerModal } from "./elements/ProductPickerModal";

function extractYoutubeId(url = "") {
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
    if (u.pathname.includes("/shorts/")) return u.pathname.split("/shorts/")[1]?.split("/")[0] || "";
    if (u.pathname.includes("/embed/")) return u.pathname.split("/embed/")[1]?.split("/")[0] || "";
    return u.searchParams.get("v") || "";
  } catch {
    return "";
  }
}

function getCollectionLayoutClass(layout = "Side by Side") {
  const norm = String(layout).toLowerCase();
  if (norm.includes("overlay")) return "overlay";
  if (norm.includes("reverse") || norm.includes("right")) return "side-by-side-reverse";
  if (norm.includes("bottom")) return "stacked-image-bottom";
  if (norm.includes("top")) return "stacked-image-top";
  return "side-by-side";
}

export function MediaAndCommerceBlock({
  block,
  index,
  viewport,
  isSelected,
  onSelectBlock,
  onUpdateBlock,
  onOpenLibraryModal,
  onOpenAiImageModal,
}) {
  const blockFileRef = useRef(null);
  const carouselRef = useRef(null);
  const productGridSliderRef = useRef(null);
  const [urlInputOpen, setUrlInputOpen] = useState(false);
  const [tempUrl, setTempUrl] = useState("");
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [productPickerOpen, setProductPickerOpen] = useState(false);

  const handleLocalFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = ev.target?.result;
      if (url) {
        onUpdateBlock(index, { ...block, url, imageUrl: url });
      }
    };
    reader.readAsDataURL(file);
  };

  if (block.type === "image") {
    const src = block.url || block.imageUrl;
    if (!src) {
      return (
        <div
          style={{
            border: "1.5px dashed #cbd5e1",
            borderRadius: "10px",
            padding: "32px 20px",
            backgroundColor: "#fafafa",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (onSelectBlock) onSelectBlock(index);
          }}
        >
          <input
            ref={blockFileRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleLocalFilePick}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "center" }}>
            <Button
              icon={UploadIcon}
              size="slim"
              onClick={() => blockFileRef.current?.click()}
            >
              Upload image
            </Button>
            <Button size="slim" onClick={() => setUrlInputOpen((prev) => !prev)}>
              Insert from URL
            </Button>
            <Button
              icon={ImageIcon}
              size="slim"
              onClick={() =>
                onOpenLibraryModal && onOpenLibraryModal({ blockIndex: index, field: "url" })
              }
            >
              Select from library
            </Button>
            <Button
              icon={MagicIcon}
              size="slim"
              onClick={() =>
                onOpenAiImageModal && onOpenAiImageModal({ blockIndex: index, field: "url" })
              }
            >
              Generate with AI
            </Button>
          </div>
          {urlInputOpen && (
            <div style={{ display: "flex", gap: "6px", width: "100%", maxWidth: "420px" }}>
              <input
                type="url"
                value={tempUrl}
                onChange={(e) => setTempUrl(e.target.value)}
                placeholder="https://..."
                style={{
                  flex: 1,
                  padding: "6px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                }}
              />
              <Button
                size="slim"
                variant="primary"
                onClick={() => {
                  if (tempUrl.trim()) {
                    onUpdateBlock(index, { ...block, url: tempUrl.trim(), imageUrl: tempUrl.trim() });
                    setUrlInputOpen(false);
                    setTempUrl("");
                  }
                }}
              >
                Apply
              </Button>
            </div>
          )}
          <div style={{ fontSize: "12.5px", color: "#64748b", textAlign: "center" }}>
            Upload an image file, paste a URL, or pick one from your media library.
          </div>
        </div>
      );
    }

    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems:
            block.align === "left"
              ? "flex-start"
              : block.align === "right"
              ? "flex-end"
              : "center",
          width: "100%",
        }}
      >
        <img
          src={src}
          alt={block.alt || block.imageAlt || ""}
          style={{
            width:
              block.sameSize === "Small" || block.sameSize === "Small (25%)"
                ? "25%"
                : block.sameSize === "Medium" || block.sameSize === "Medium (50%)"
                ? "50%"
                : block.sameSize === "Large" || block.sameSize === "Large (75%)"
                ? "75%"
                : "100%",
            height: "auto",
            maxHeight: viewport === "mobile" ? "280px" : "none",
            objectFit: (block.objectFit || "cover").toLowerCase(),
            objectPosition: (block.objectPosition || "center").toLowerCase(),
            borderRadius: "8px",
            display: "block",
            transition: "width 0.25s ease, border-radius 0.2s ease",
          }}
        />
        {block.caption && (
          <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: "6px", textAlign: "center" }}>
            {block.caption}
          </div>
        )}
      </div>
    );
  }

  if (block.type === "video") {
    const ytId = extractYoutubeId(block.videoUrl);
    const thumb =
      block.coverUrl || (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : "");
    const isDirectMp4 =
      block.videoUrl &&
      !ytId &&
      /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(block.videoUrl.trim());

    if (!block.videoUrl && !block.coverUrl) {
      return (
        <div
          style={{
            border: "1.5px dashed #cbd5e1",
            borderRadius: "10px",
            padding: "32px 20px",
            backgroundColor: "#fafafa",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (onSelectBlock) onSelectBlock(index);
          }}
        >
          <Button size="slim" onClick={() => setUrlInputOpen((prev) => !prev)}>
            Insert video URL
          </Button>
          {urlInputOpen && (
            <div style={{ display: "flex", gap: "6px", width: "100%", maxWidth: "420px" }}>
              <input
                type="url"
                value={tempUrl}
                onChange={(e) => setTempUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or MP4 URL"
                style={{
                  flex: 1,
                  padding: "6px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                }}
              />
              <Button
                size="slim"
                variant="primary"
                onClick={() => {
                  if (tempUrl.trim()) {
                    onUpdateBlock(index, { ...block, videoUrl: tempUrl.trim() });
                    setUrlInputOpen(false);
                    setTempUrl("");
                  }
                }}
              >
                Apply
              </Button>
            </div>
          )}
          <div style={{ fontSize: "12.5px", color: "#64748b" }}>
            Paste a YouTube or direct video URL to embed a responsive player.
          </div>
        </div>
      );
    }

    if (isPlayingVideo && (ytId || isDirectMp4)) {
      return (
        <div
          style={{
            position: "relative",
            borderRadius: "10px",
            overflow: "hidden",
            backgroundColor: "#000000",
            aspectRatio: "16 / 9",
          }}
        >
          {ytId ? (
            <iframe
              src={`https://www.youtube.com/embed/${ytId}?autoplay=${block.autoplay ? 1 : 0}&mute=${
                block.mute ? 1 : 0
              }`}
              title={block.title || "YouTube Video"}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{ width: "100%", height: "100%", border: "none", display: "block" }}
            />
          ) : (
            <video
              src={block.videoUrl}
              controls
              autoPlay
              muted={Boolean(block.mute)}
              style={{ width: "100%", height: "100%", display: "block" }}
            >
              <track kind="captions" />
            </video>
          )}
        </div>
      );
    }

    return (
      <div
        style={{
          position: "relative",
          borderRadius: "10px",
          overflow: "hidden",
          backgroundColor: "#0f172a",
          aspectRatio: "16 / 9",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {thumb && (
          <img
            src={thumb}
            alt={block.title || "Video cover"}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "brightness(0.65)",
            }}
          />
        )}
        <div
          style={{
            position: "relative",
            zIndex: 2,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            color: "#ffffff",
            textAlign: "center",
            padding: "16px",
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (ytId || isDirectMp4) setIsPlayingVideo(true);
            }}
            style={{
              width: "58px",
              height: "58px",
              borderRadius: "50%",
              border: "none",
              backgroundColor: "rgba(255,255,255,0.92)",
              color: "#111827",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              boxShadow: "0 6px 20px rgba(0,0,0,0.3)",
              transition: "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            title="Play video preview"
          >
            <Icon source={PlayCircleIcon} tone="base" />
          </button>
          {block.title && (
            <div style={{ fontWeight: 600, fontSize: "15.5px", textShadow: "0 2px 8px rgba(0,0,0,0.5)" }}>
              {block.title}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (block.type === "image-gallery") {
    const images = block.images || [];
    if (images.length === 0) {
      return (
        <div className="tptb-gallery-placeholder">
          <span>No images in gallery. Select images from the right inspector or library.</span>
        </div>
      );
    }

    const layoutMode = (block.layoutStyle || "Grid").toLowerCase();
    const aspectCss =
      block.aspectRatio === "Standard (4:3)"
        ? "4 / 3"
        : block.aspectRatio === "Widescreen (16:9)"
        ? "16 / 9"
        : block.aspectRatio === "Portrait (3:4)"
        ? "3 / 4"
        : block.aspectRatio === "Original"
        ? "auto"
        : "1 / 1";

    const updateCaption = (imgIdx, newCaption) => {
      const nextImages = images.map((img, i) =>
        i === imgIdx ? { ...img, title: newCaption, alt: newCaption || img.alt } : img
      );
      onUpdateBlock(index, { ...block, images: nextImages });
    };

    const renderGalleryFigure = (img, gi) => (
      <figure key={gi} className="tptb-gallery-item" style={{ margin: 0 }}>
        <div className="tptb-gallery-image-wrapper" style={{ aspectRatio: aspectCss }}>
          <img
            src={img.url}
            alt={img.alt || `Gallery image ${gi + 1}`}
            style={{
              height: aspectCss === "auto" ? "auto" : "100%",
              objectFit: aspectCss === "auto" ? "contain" : "cover",
            }}
          />
        </div>
        {block.showCaption && (
          <input
            type="text"
            className="tptb-gallery-caption-editable"
            value={img.title !== undefined ? img.title : img.alt || ""}
            placeholder="Add image caption..."
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => updateCaption(gi, e.target.value)}
          />
        )}
      </figure>
    );

    if (layoutMode === "carousel") {
      const scrollToSlide = (targetIdx) => {
        const clamped = Math.max(0, Math.min(images.length - 1, targetIdx));
        setActiveSlide(clamped);
        if (carouselRef.current) {
          carouselRef.current.scrollTo({
            left: clamped * carouselRef.current.offsetWidth,
            behavior: "smooth",
          });
        }
      };

      return (
        <div className="tptb-gallery-carousel-wrapper">
          <div className="tptb-gallery-carousel-container">
            {images.length > 1 && (
              <button
                type="button"
                className="arrow-btn prev"
                aria-label="Previous slide"
                onClick={(e) => {
                  e.stopPropagation();
                  scrollToSlide(activeSlide - 1);
                }}
              >
                <Icon source={ChevronLeftIcon} />
              </button>
            )}
            <div
              ref={carouselRef}
              className="tptb-gallery-carousel-slider"
              onScroll={(e) => {
                const w = e.currentTarget.offsetWidth || 1;
                setActiveSlide(Math.round(e.currentTarget.scrollLeft / w));
              }}
            >
              {images.map((img, gi) => (
                <div key={gi} className="tptb-gallery-carousel-slide">
                  {renderGalleryFigure(img, gi)}
                </div>
              ))}
            </div>
            {images.length > 1 && (
              <button
                type="button"
                className="arrow-btn next"
                aria-label="Next slide"
                onClick={(e) => {
                  e.stopPropagation();
                  scrollToSlide(activeSlide + 1);
                }}
              >
                <Icon source={ChevronRightIcon} />
              </button>
            )}
          </div>
          {images.length > 1 && (
            <div className="tptb-gallery-carousel-dots">
              {images.map((_, di) => (
                <button
                  key={di}
                  type="button"
                  className={`dot ${activeSlide === di ? "active" : ""}`}
                  aria-label={`Go to slide ${di + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    scrollToSlide(di);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    if (layoutMode === "masonry") {
      return (
        <div
          className="tptb-gallery-masonry"
          style={{ columnCount: viewport === "mobile" ? 1 : block.columns || 3 }}
        >
          {images.map((img, gi) => renderGalleryFigure(img, gi))}
        </div>
      );
    }

    return (
      <div
        className="tptb-gallery-grid"
        style={{
          gridTemplateColumns:
            viewport === "mobile" ? "repeat(2, 1fr)" : `repeat(${block.columns || 3}, 1fr)`,
        }}
      >
        {images.map((img, gi) => renderGalleryFigure(img, gi))}
      </div>
    );
  }

  if (block.type === "collection" || block.type === "collection-card") {
    if (!block.collectionHandle && !block.title) {
      return (
        <div
          className="tptb-collection-card"
          style={{
            flexDirection: viewport === "mobile" ? "column" : "row",
            padding: "18px",
            gap: "20px",
            background: "#ffffff",
            border: "1.5px dashed #d1d5db",
            borderRadius: "12px",
            boxShadow: "0 1px 3px rgba(17, 24, 39, 0.04)",
          }}
        >
          <div
            style={{
              flex: "0 0 42%",
              minHeight: "160px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #f3f4f6 0%, #f9fafb 100%)",
              border: "1px solid #e5e7eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                backgroundColor: "#ffffff",
                border: "1px solid #e5e7eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon source={CollectionIcon} tone="subdued" />
            </div>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: "8px" }}>
            <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "#4b5563" }}>
              Collection Card
            </span>
            <h4 style={{ margin: 0, fontSize: "17px", fontWeight: 600, color: "#111827" }}>
              Select a collection to display
            </h4>
            <p style={{ margin: 0, fontSize: "13px", color: "#6b7280" }}>
              Highlight your collection cover, description, and direct shop link.
            </p>
          </div>
        </div>
      );
    }

    const layoutMode = getCollectionLayoutClass(block.layout);
    const cardRadius = block.cardRadius !== undefined ? block.cardRadius : 12;
    const contentAlign = block.align || "left";
    const imageRatio =
      block.imageRatio === "Square 1:1"
        ? "1 / 1"
        : block.imageRatio === "Widescreen 16:9"
        ? "16 / 9"
        : block.imageRatio === "Original"
        ? "auto"
        : "4 / 3";

    if (layoutMode === "overlay") {
      const overlayImage =
        block.imageUrl ||
        "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop&q=80";
      return (
        <div
          className="tptb-collection-card"
          style={{
            borderRadius: `${cardRadius}px`,
            minHeight: "300px",
            backgroundImage: `url(${overlayImage})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            padding: viewport === "mobile" ? "24px 18px" : "40px 32px",
            flexDirection: "column",
            justifyContent: "center",
            alignItems:
              contentAlign === "center"
                ? "center"
                : contentAlign === "right"
                ? "flex-end"
                : "flex-start",
            textAlign: contentAlign,
          }}
        >
          <div style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.42)", zIndex: 1 }} />
          <div style={{ position: "relative", zIndex: 2, width: "100%" }}>
            <h3
              style={{
                margin: "0 0 10px 0",
                fontSize: `${block.titleSize || 24}px`,
                fontWeight: 700,
                color: block.titleColor && block.titleColor !== "#000000" ? block.titleColor : "#ffffff",
                textShadow: "0 2px 8px rgba(0,0,0,0.4)",
              }}
            >
              {block.title || "Collection Title"}
            </h3>
            {block.showDescription !== false && (
              <div
                style={{
                  fontSize: `${block.descSize || 14}px`,
                  color: block.descColor && block.descColor !== "#555555" ? block.descColor : "#f1f5f9",
                  lineHeight: 1.6,
                  marginBottom: "18px",
                }}
              >
                {block.description ||
                  "Discover curated products tailored for every condition."}
              </div>
            )}
            <button
              type="button"
              className="tptb-open-collection-btn"
              style={{
                borderRadius: `${block.buttonRadius !== undefined ? block.buttonRadius : 6}px`,
                backgroundColor: block.buttonBg || "#000000",
                color: block.buttonTextColor || "#FFFFFF",
                width: block.buttonWidth === "full" ? "100%" : "auto",
              }}
            >
              {block.ctaText || "Shop Collection"}
            </button>
          </div>
        </div>
      );
    }

    const isSideBySide = layoutMode === "side-by-side" || layoutMode === "side-by-side-reverse";
    const flexDirection =
      viewport === "mobile"
        ? "column"
        : layoutMode === "side-by-side-reverse"
        ? "row-reverse"
        : layoutMode === "stacked-image-bottom"
        ? "column-reverse"
        : layoutMode === "stacked-image-top"
        ? "column"
        : "row";

    return (
      <div
        className="tptb-collection-card"
        style={{
          borderRadius: `${cardRadius}px`,
          flexDirection,
          backgroundColor: block.transparentBg ? "transparent" : "#ffffff",
          border: block.transparentBg ? "none" : "1px solid #e2e8f0",
          boxShadow: block.transparentBg ? "none" : undefined,
        }}
      >
        <div
          className="tptb-collection-image-wrapper"
          style={{
            flex: isSideBySide && viewport !== "mobile" ? `0 0 ${block.imageWidth || 50}%` : "1 1 auto",
            maxWidth: isSideBySide && viewport !== "mobile" ? `${block.imageWidth || 50}%` : "100%",
            aspectRatio: imageRatio,
            borderRadius: `${block.imageRadius !== undefined ? block.imageRadius : 8}px`,
          }}
        >
          <img
            src={
              block.imageUrl ||
              "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80"
            }
            alt={block.title || "Collection"}
          />
        </div>
        <div
          style={{
            flex: 1,
            padding: viewport === "mobile" ? "18px" : "28px 30px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems:
              contentAlign === "center"
                ? "center"
                : contentAlign === "right"
                ? "flex-end"
                : "flex-start",
            textAlign: contentAlign,
          }}
        >
          <h3
            style={{
              margin: "0 0 10px 0",
              fontSize: `${block.titleSize || 24}px`,
              fontWeight: 700,
              color: block.titleColor || "#000000",
              lineHeight: 1.25,
            }}
          >
            {block.title || "All-Mountain Snowboards Collection"}
          </h3>
          {block.showDescription !== false && (
            <div
              style={{
                fontSize: `${block.descSize || 14}px`,
                color: block.descColor || "#555555",
                lineHeight: 1.6,
                marginBottom: "18px",
              }}
            >
              {block.description ||
                "Discover premium snowboards, boots, and bindings designed for every slope and mountain condition."}
            </div>
          )}
          <button
            type="button"
            className="tptb-open-collection-btn"
            style={{
              borderRadius: `${block.buttonRadius !== undefined ? block.buttonRadius : 6}px`,
              backgroundColor: block.buttonBg || "#000000",
              color: block.buttonTextColor || "#FFFFFF",
              width: block.buttonWidth === "full" ? "100%" : "auto",
            }}
          >
            {block.ctaText || "Shop Collection"}
          </button>
        </div>
      </div>
    );
  }

  if (block.type === "product-grid") {
    const visibleProducts = (block.products || []).slice(0, block.limit || 4);
    const animMode = (block.hoverAnimation || "Slide Up").toLowerCase();
    const animClass =
      animMode === "zoom" ? "anim-zoom" : animMode === "fade in" ? "" : "anim-slide-up";

    return (
      <div
        className={`tptb-product-grid-card1 ${block.transparentBg ? "is-transparent" : ""}`}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div
            style={{
              fontSize: viewport === "mobile" ? "19px" : "22px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: block.titleColor || "#0f172a",
            }}
          >
            {block.title || "Featured Products"}
          </div>
          {block.titleLink && (
            <a
              href={block.titleLink}
              target={block.openInNewTab ? "_blank" : "_self"}
              rel="noreferrer"
              className="tptb-product-grid-view-all"
              onClick={(e) => e.preventDefault()}
            >
              <span>View all</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </a>
          )}
        </div>

        {visibleProducts.length === 0 ? (
          <div
            style={{
              border: "1.5px dashed #d1d5db",
              borderRadius: "12px",
              padding: "24px 20px",
              backgroundColor: "#f9fafb",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Icon source={LayoutColumns3Icon} tone="subdued" />
              <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                Select products to showcase in a responsive grid
              </span>
            </div>
            <Button
              variant="primary"
              icon={ProductIcon}
              onClick={(e) => {
                e.stopPropagation();
                setProductPickerOpen(true);
              }}
            >
              Select Products
            </Button>
          </div>
        ) : (
          <div
            ref={productGridSliderRef}
            style={{
              display: "grid",
              gridTemplateColumns:
                viewport === "mobile"
                  ? "repeat(2, minmax(0, 1fr))"
                  : `repeat(${Math.min(visibleProducts.length, block.columns || 3)}, minmax(0, 1fr))`,
              gap: "14px",
            }}
          >
            {visibleProducts.map((prod, pIdx) => {
              const priceNum = parseFloat(String(prod.price || "").replace(/[^0-9.]/g, "")) || 0;
              const compareNum = parseFloat(String(prod.compareAtPrice || "").replace(/[^0-9.]/g, "")) || 0;
              const hasSale = compareNum > priceNum && priceNum > 0;
              const discountPct = hasSale
                ? Math.round(((compareNum - priceNum) / compareNum) * 100)
                : 0;

              return (
                <div
                  key={pIdx}
                  className="tptb-product-in-grid"
                  style={{
                    textAlign: block.contentAlign || "center",
                    alignItems: block.contentAlign === "left" ? "flex-start" : "center",
                  }}
                >
                  <div className="tptb-product-image-container">
                    {hasSale && discountPct > 0 && (
                      <span className="tptb-product-badge-sale">-{discountPct}%</span>
                    )}
                    <img src={prod.imageUrl} alt={prod.title} loading="lazy" />
                    <div
                      className={`tptb-product-grid-atc-wrapper ${
                        block.showButtonOnHover ? "only-hover" : ""
                      }`}
                    >
                      <button
                        type="button"
                        className={`tptb-product-grid-atc-btn ${animClass}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          borderRadius: `${block.buttonRadius !== undefined ? block.buttonRadius : 6}px`,
                          backgroundColor: block.buttonBg || "#000000",
                          color: block.buttonTextColor || "#FFFFFF",
                        }}
                      >
                        {block.buttonLabel || "Add to Cart"}
                      </button>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                      padding: "10px 4px 2px",
                      width: "100%",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "14px",
                        color: "#1e293b",
                        lineHeight: 1.4,
                      }}
                    >
                      {prod.title}
                    </div>
                    {block.showPrice !== false && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: block.contentAlign === "left" ? "flex-start" : "center",
                          gap: "6px",
                        }}
                      >
                        <span style={{ fontWeight: 700, color: hasSale ? "#e11d48" : "#0f172a", fontSize: "14.5px" }}>
                          {prod.price}
                        </span>
                        {hasSale && (
                          <span
                            style={{
                              fontSize: "12.5px",
                              color: "#94a3b8",
                              textDecoration: "line-through",
                            }}
                          >
                            {prod.compareAtPrice}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <ProductPickerModal
          open={productPickerOpen}
          onClose={() => setProductPickerOpen(false)}
          multiSelect={true}
          onSelectProducts={(chosen) => {
            onUpdateBlock(index, {
              ...block,
              products: chosen.map((p) => ({
                title: p.title,
                price: p.price,
                compareAtPrice: p.compareAtPrice || "",
                imageUrl: p.imageUrl,
                tag: p.handle,
              })),
            });
          }}
        />
      </div>
    );
  }

  if (block.type === "button") {
    const label = block.buttonLabel || block.text || "Shop now";
    const isFullWidth = block.widthMode === "Full Width";
    const paddingV = block.paddingVertical !== undefined ? block.paddingVertical : 10;
    const paddingH = block.paddingHorizontal !== undefined ? block.paddingHorizontal : 22;
    const radius = block.borderRadius !== undefined ? block.borderRadius : 6;
    const borderWidth = block.borderWidth !== undefined ? block.borderWidth : 1;
    const styleType = block.buttonStyle || "Fill";

    const bg =
      styleType === "Outline" || styleType === "Text Only"
        ? "transparent"
        : block.bgColor || "#008060";
    const textCol =
      styleType === "Outline" || styleType === "Text Only"
        ? block.borderColor || block.bgColor || "#008060"
        : block.textColor || "#FFFFFF";
    const borderCss =
      styleType === "Fill"
        ? `${borderWidth}px solid ${block.borderColor || block.bgColor || "#008060"}`
        : styleType === "Outline"
        ? `${Math.max(1, borderWidth)}px solid ${block.borderColor || block.bgColor || "#008060"}`
        : "none";

    return (
      <div
        style={{
          display: "flex",
          justifyContent:
            block.align === "left"
              ? "flex-start"
              : block.align === "right"
              ? "flex-end"
              : "center",
          padding: "6px 0",
          width: "100%",
        }}
      >
        <button
          type="button"
          className="simi-item-button"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent:
              block.textAlign === "left"
                ? "flex-start"
                : block.textAlign === "right"
                ? "flex-end"
                : "center",
            width: isFullWidth ? "100%" : "auto",
            padding: `${paddingV}px ${paddingH}px`,
            borderRadius: `${radius}px`,
            backgroundColor: bg,
            color: textCol,
            border: borderCss,
            fontWeight: 600,
            fontSize: "14px",
            letterSpacing: `${block.letterSpacing || 0}px`,
            textTransform: (block.textTransform || "Normal").toLowerCase(),
            cursor: "pointer",
            boxShadow: styleType === "Fill" ? "0 1px 3px rgba(0,0,0,0.12)" : "none",
          }}
          onMouseEnter={(e) => {
            if (block.hoverBgColor && styleType === "Fill")
              e.currentTarget.style.backgroundColor = block.hoverBgColor;
            else if (styleType === "Outline")
              e.currentTarget.style.backgroundColor = block.bgColor || "#008060";
            if (block.hoverTextColor) e.currentTarget.style.color = block.hoverTextColor;
            else if (styleType === "Outline") e.currentTarget.style.color = "#ffffff";
            if (block.hoverBorderColor) e.currentTarget.style.borderColor = block.hoverBorderColor;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = bg;
            e.currentTarget.style.color = textCol;
            if (styleType !== "Text Only") e.currentTarget.style.border = borderCss;
          }}
        >
          {label}
        </button>
      </div>
    );
  }

  if (block.type === "custom-html") {
    return (
      <div
        style={{
          border: isSelected ? "none" : "1px dashed #cbd5e1",
          borderRadius: "6px",
          padding: "12px",
          backgroundColor: "#ffffff",
        }}
      >
        <div
          dangerouslySetInnerHTML={{
            __html: block.html || block.code || "<div>Your HTML</div>",
          }}
        />
      </div>
    );
  }

  return null;
}
