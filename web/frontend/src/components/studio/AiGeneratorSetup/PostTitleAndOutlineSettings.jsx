import { useState, useRef, useEffect } from "react";
import {
  BlockStack,
  InlineStack,
  Text,
  Button,
  Checkbox,
  Banner,
  Icon,
  Modal,
  Spinner,
} from "@shopify/polaris";
import {
  MagicIcon,
  UploadIcon,
  ImageIcon,
  DeleteIcon,
} from "@shopify/polaris-icons";
import { OutlineModal } from "./OutlineModal";
import { useI18n } from "../../../i18n/I18nContext";
import { useShopCatalog } from "../../common/useShopCatalog";

export function PostTitleAndOutlineSettings({
  title = "",
  onTitleChange,
  onGenerateTitle,
  isGeneratingTitle = false,
  titleCandidates = [],
  outline = [],
  onOutlineChange,
  keywords = "",
  briefContext = null,
  generateFeaturedImage = true,
  onToggleGenerateFeaturedImage,
  productImage = null,
  onProductImageChange,
  featuredImagePrompt = "",
  onFeaturedImagePromptChange,
  featuredImageQuality = "Medium",
  onFeaturedImageQualityChange,
  onGenerate,
  generationProgress = null,
  error = false,
  onOutlineValidationError,
}) {
  const { t, isVi } = useI18n();
  const [isOutlineModalOpen, setIsOutlineModalOpen] = useState(false);
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const library = useShopCatalog(isLibraryModalOpen, "products");
  const libraryImages = library.items.flatMap((product) => {
    const urls = product.images?.length ? product.images : [product.imageUrl];
    return urls.filter(Boolean).map((url) => ({ id: product.id, title: product.title, url }));
  });
  const formatOutlineProp = (val) => {
    if (typeof val === "string") return val;
    if (Array.isArray(val) && val.length > 0) {
      return val
        .map((o) => {
          const level = o.level || (o.type === "heading" ? o.level : "");
          const prefix =
            level === "h1"
              ? "Heading 1: "
              : level === "h2"
              ? "Heading 2: "
              : level === "h3"
              ? "Heading 3: "
              : "";
          return `${prefix}${o.title || o.text || ""}`;
        })
        .join("\n");
    }
    return "";
  };

  const [outlineText, setOutlineText] = useState(() => formatOutlineProp(outline));

  useEffect(() => {
    const next = formatOutlineProp(outline);
    if (next !== outlineText) {
      setOutlineText(next);
    }
  }, [outline]);

  const [isInputFocused, setIsInputFocused] = useState(false);
  const fileInputRef = useRef(null);

  const handleSaveOutline = (savedText) => {
    setOutlineText(savedText);
    if (onOutlineChange) {
      onOutlineChange(savedText);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (onProductImageChange) {
          onProductImageChange(event.target.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSelectLibraryImage = (item) => {
    if (onProductImageChange) {
      onProductImageChange(item.url);
    }
    setIsLibraryModalOpen(false);
  };

  const hasOutline = Boolean(
    outlineText && outlineText.replace(/<[^>]*>/g, "").trim()
  );

  return (
    <BlockStack gap="400">
      <BlockStack gap="100">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text variant="bodySm" fontWeight="medium" as="label">
            {t("aiGeneratorSetup.postTitle", "Post title")} <span style={{ color: "#9e2a2b" }}>*</span>
          </Text>
          <button
            type="button"
            disabled={isGeneratingTitle}
            onClick={onGenerateTitle}
            style={{
              background: "none",
              border: "none",
              cursor: isGeneratingTitle ? "not-allowed" : "pointer",
              padding: "2px 0",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              color: "#64748b",
              fontSize: "12px",
              fontWeight: 400,
              opacity: isGeneratingTitle ? 0.7 : 1,
              transition: "color 0.15s ease",
            }}
            onMouseEnter={(e) => {
              if (!isGeneratingTitle) e.currentTarget.style.color = "#18181b";
            }}
            onMouseLeave={(e) => (e.currentTarget.style.color = "#64748b")}
          >
            {isGeneratingTitle ? (
              <>
                <Spinner size="small" />
                <span>{t("aiGeneratorSetup.generating", "Generating...")}</span>
              </>
            ) : (
              <>
                <span>{t("aiGeneratorSetup.generateTitle", "Generate title")}</span>
                <Icon source={MagicIcon} tone="subdued" />
              </>
            )}
          </button>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: "36px",
            padding: "0 12px",
            borderRadius: "8px",
            border: error
              ? "1px solid #9e2a2b"
              : isInputFocused
              ? "2px solid #005bd3"
              : "1px solid #8c9196",
            backgroundColor: error ? "#fbf2f2" : "#ffffff",
            boxShadow: isInputFocused && !error ? "0 0 0 1px #005bd3" : "none",
            transition: "border-color 0.15s ease, background-color 0.15s ease",
          }}
        >
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            onFocus={() => setIsInputFocused(true)}
            onBlur={() => setIsInputFocused(false)}
            placeholder={t(
              "aiGeneratorSetup.postTitlePlaceholder",
              "e.g. 10 Essential SEO & GEO Tactics for Shopify Success in 2026"
            )}
            style={{
              width: "100%",
              border: "none",
              outline: "none",
              backgroundColor: "transparent",
              fontSize: "13px",
              color: "#18181b",
              fontFamily: "inherit",
            }}
          />
        </div>

        {titleCandidates.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
            {titleCandidates.slice(0, 5).map((cand, idx) => {
              const isSelected = cand.title === title;
              return (
                <button
                  key={cand.title}
                  type="button"
                  onClick={() => onTitleChange && onTitleChange(cand.title)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: isSelected ? "1px solid #005bd3" : "1px solid #d4d4d8",
                    backgroundColor: isSelected ? "#eff6ff" : "#fafafa",
                    color: isSelected ? "#005bd3" : "#3f3f46",
                    fontSize: "12px",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  #{idx + 1} {cand.title} ({cand.seoScore} SEO • {cand.length} {t("aiGeneratorSetup.charsUnit", "chars")})
                </button>
              );
            })}
          </div>
        )}

        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginTop: "4px",
            }}
          >
            <span
              style={{
                color: "#9e2a2b",
                display: "flex",
                alignItems: "center",
                width: "15px",
                height: "15px",
              }}
            >
              <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-11a1 1 0 112 0v4a1 1 0 11-2 0V7zm1 8a1 1 0 100-2 1 1 0 000 2z"
                  clipRule="evenodd"
                />
              </svg>
            </span>
            <span
              style={{
                color: "#9e2a2b",
                fontSize: "12px",
                fontWeight: 400,
              }}
            >
              {t("aiGeneratorSetup.postTitleRequired", "Post title is required!")}
            </span>
          </div>
        )}
      </BlockStack>

      <Button
        variant="secondary"
        fullWidth
        onClick={() => setIsOutlineModalOpen(true)}
      >
        {hasOutline
          ? briefContext?.hasBrief
            ? t("aiGeneratorSetup.editOutlineBrief", "Edit outline (From Content Brief)")
            : t("aiGeneratorSetup.addedOutline", "Added outline")
          : t("aiGeneratorSetup.addOutline", "Add outline")}
      </Button>

      <BlockStack gap="300">
        <Checkbox
          label={t("aiGeneratorSetup.generateFeaturedImage", "Generate featured image")}
          checked={generateFeaturedImage}
          onChange={onToggleGenerateFeaturedImage}
        />

        {generateFeaturedImage && (
          <BlockStack gap="300">
            <BlockStack gap="150">
              <Text variant="bodySm" as="span" tone="base">
                {t("aiGeneratorSetup.productRefImage", "Product Reference Image (Optional)")}
              </Text>

              {productImage ? (
                <InlineStack gap="300" align="start" blockAlign="center">
                  <img
                    src={productImage}
                    alt="Product reference"
                    style={{
                      width: "56px",
                      height: "56px",
                      borderRadius: "8px",
                      objectFit: "cover",
                      border: "1px solid #d4d4d8",
                    }}
                  />
                  <Button
                    icon={DeleteIcon}
                    tone="critical"
                    variant="secondary"
                    onClick={() => onProductImageChange && onProductImageChange(null)}
                  >
                    {t("aiGeneratorSetup.removeProductImage", "Remove product image")}
                  </Button>
                </InlineStack>
              ) : (
                <InlineStack gap="200" align="start">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={handleFileUpload}
                  />
                  <Button
                    icon={UploadIcon}
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {t("aiGeneratorSetup.uploadImage", "Upload image")}
                  </Button>
                  <Button
                    icon={ImageIcon}
                    variant="secondary"
                    onClick={() => setIsLibraryModalOpen(true)}
                  >
                    {t("aiGeneratorSetup.selectFromLibrary", "Select from library")}
                  </Button>
                </InlineStack>
              )}
            </BlockStack>

            <BlockStack gap="150">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text variant="bodySm" as="span">
                  {t("aiGeneratorSetup.describeFeaturedImage", "Describe the featured image (optional)")}
                </Text>

                <InlineStack gap="200" align="center">
                  <Text variant="bodySm" as="span">
                    {t("aiGeneratorSetup.featuredImageQuality", "Featured image quality")}
                  </Text>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      border: "1px solid #d4d4d8",
                      borderRadius: "8px",
                      backgroundColor: "#ffffff",
                      overflow: "hidden",
                    }}
                  >
                    {["Low", "Medium", "High"].map((q) => {
                      const isSelected = featuredImageQuality === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() =>
                            onFeaturedImageQualityChange &&
                            onFeaturedImageQualityChange(q)
                          }
                          style={{
                            border: "none",
                            padding: "4px 12px",
                            fontSize: "12px",
                            fontWeight: isSelected ? "600" : "400",
                            backgroundColor: isSelected ? "#8c9196" : "transparent",
                            color: isSelected ? "#ffffff" : "#18181b",
                            cursor: "pointer",
                            transition: "background-color 0.15s ease",
                          }}
                        >
                          {q === "Low"
                            ? t("aiGeneratorSetup.qualityLow", "Low")
                            : q === "Medium"
                            ? t("aiGeneratorSetup.qualityMedium", "Medium")
                            : t("aiGeneratorSetup.qualityHigh", "High")}
                        </button>
                      );
                    })}
                  </div>
                </InlineStack>
              </div>

              <div
                style={{
                  border: "1px solid #8c9196",
                  borderRadius: "8px",
                  backgroundColor: "#ffffff",
                  padding: "8px 12px",
                }}
              >
                <textarea
                  rows={3}
                  value={featuredImagePrompt}
                  onChange={(e) =>
                    onFeaturedImagePromptChange &&
                    onFeaturedImagePromptChange(e.target.value.slice(0, 300))
                  }
                  placeholder={t(
                    "aiGeneratorSetup.featuredImagePromptPlaceholder",
                    "Describe the featured image, or leave empty for AI to generate automatically based on post title..."
                  )}
                  style={{
                    width: "100%",
                    border: "none",
                    outline: "none",
                    resize: "none",
                    fontSize: "13px",
                    color: "#18181b",
                    fontFamily: "inherit",
                    backgroundColor: "transparent",
                    lineHeight: "1.5",
                  }}
                />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    color: "#8c9196",
                    fontSize: "12px",
                    marginTop: "4px",
                  }}
                >
                  {featuredImagePrompt ? featuredImagePrompt.length : 0}/300
                </div>
              </div>
            </BlockStack>
          </BlockStack>
        )}
      </BlockStack>

      {generationProgress}

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          paddingTop: "12px",
        }}
      >
        <Button
          variant="primary"
          icon={MagicIcon}
          loading={Boolean(generationProgress)}
          onClick={onGenerate}
          size="large"
        >
          {generationProgress
            ? t("aiGeneratorSetup.generating", "Generating...")
            : t("aiGeneratorSetup.generateBtn", "Generate")}
        </Button>
      </div>

      <OutlineModal
        open={isOutlineModalOpen}
        onClose={() => setIsOutlineModalOpen(false)}
        outlineContent={outlineText}
        onSave={handleSaveOutline}
        postTitle={title}
        keywords={Array.isArray(keywords) ? keywords.join(", ") : keywords}
        briefContext={briefContext}
        onValidationError={onOutlineValidationError}
      />

      <Modal
        open={isLibraryModalOpen}
        onClose={() => setIsLibraryModalOpen(false)}
        title={t("aiGeneratorSetup.selectLibraryModalTitle", "Select Product Image from Library")}
        secondaryActions={[
          {
            content: t("common.cancel", "Cancel"),
            onAction: () => setIsLibraryModalOpen(false),
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="300">
            <Text variant="bodySm" tone="subdued">
              {t(
                "aiGeneratorSetup.selectLibraryModalDesc",
                "Choose a reference product image to guide the AI generated featured image composition:"
              )}
            </Text>
            {library.loading && <Spinner size="small" accessibilityLabel={t("common.loading")} />}
            {library.failed && (
              <Banner tone="critical" action={{ content: t("common.refresh"), onAction: library.retry }}>
                {t("catalog.error")}
              </Banner>
            )}
            {!library.loading && !library.failed && !libraryImages.length && (
              <Text tone="subdued">{t("catalog.empty.images")}</Text>
            )}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "12px",
              }}
            >
              {libraryImages.map((item) => (
                <button
                  type="button"
                  key={`${item.id}-${item.url}`}
                  onClick={() => handleSelectLibraryImage(item)}
                  style={{
                    padding: 0,
                    border: "1px solid #e4e4e7",
                    borderRadius: "8px",
                    overflow: "hidden",
                    cursor: "pointer",
                    transition: "transform 0.15s ease, box-shadow 0.15s ease",
                    backgroundColor: "#ffffff",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-2px)";
                    e.currentTarget.style.boxShadow =
                      "0 4px 12px rgba(0, 0, 0, 0.1)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "none";
                    e.currentTarget.style.boxShadow = "none";
                  }}
                >
                  <img
                    src={item.url}
                    loading="lazy"
                    alt={item.title}
                    style={{
                      width: "100%",
                      height: "110px",
                      objectFit: "cover",
                    }}
                  />
                  <div style={{ padding: "8px" }}>
                    <Text variant="bodySm" fontWeight="medium">
                      {item.title}
                    </Text>
                  </div>
                </button>
              ))}
            </div>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </BlockStack>
  );
}

export default PostTitleAndOutlineSettings;
