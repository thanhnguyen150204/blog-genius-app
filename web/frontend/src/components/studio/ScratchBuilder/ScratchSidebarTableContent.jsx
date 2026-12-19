import { useState, useRef } from "react";
import {
  BlockStack,
  InlineStack,
  Text,
  Button,
  Select,
  TextField,
  Checkbox,
  Modal,
  Badge,
  Banner,
  Tooltip,
} from "@shopify/polaris";
import {
  RefreshIcon,
  SaveIcon,
  DuplicateIcon,
  LanguageIcon,
} from "@shopify/polaris-icons";
import { useI18n } from "../../../i18n/I18nContext";
import "./scratchSidebar.scss";

export function ScratchSidebarTableContent({
  postData,
  onChange,
  blocks = [],
}) {
  const { t } = useI18n();
  const colorInputRef = useRef(null);
  const [isExcludeModalOpen, setIsExcludeModalOpen] = useState(false);

  const toc = postData.tableOfContents || {
    enabled: false,
    title: "Table of Contents",
    textColor: "#000000",
    listStyle: "none",
    indentation: "hierarchical",
    layout: "1-col",
    collapsible: false,
    excludedHeadingTypes: [],
  };

  const updateToc = (patch) => {
    onChange({
      tableOfContents: {
        ...toc,
        ...patch,
      },
    });
  };

  const getDetectedHeadings = () => {
    const excluded = (toc.excludedHeadingTypes || []).map((t) => t.toLowerCase());
    return blocks
      .filter(
        (b) =>
          b.type === "heading" &&
          b.text?.trim() &&
          !excluded.includes((b.level || "h2").toLowerCase())
      )
      .map((b, i) => ({
        id: b.id || `h-${i}`,
        level: b.level || "h2",
        text: b.text,
      }));
  };

  const detectedHeadings = getDetectedHeadings();
  const [statusFeedback, setStatusFeedback] = useState(null);

  const handleScanHeadings = () => {
    const scanned = getDetectedHeadings();
    updateToc({ detectedHeadings: scanned });
    setStatusFeedback(t("studio.toc.feedbackRefreshed", "Table of Contents headings refreshed!"));
    setTimeout(() => setStatusFeedback(null), 2500);
  };

  const handleSaveGlobalType = () => {
    try {
      const globalPreset = {
        title: toc.title || "Table of Contents",
        textColor: toc.textColor || "#000000",
        listStyle: toc.listStyle || "none",
        indentation: toc.indentation || "hierarchical",
        layout: toc.layout || "1-col",
        collapsible: Boolean(toc.collapsible),
        excludedHeadingTypes: toc.excludedHeadingTypes || [],
      };
      localStorage.setItem("bloggenius_global_toc_style", JSON.stringify(globalPreset));
      setStatusFeedback(
        t("studio.toc.feedbackGlobalSaved", "Global Table of Contents style saved successfully!")
      );
      setTimeout(() => setStatusFeedback(null), 3000);
    } catch (e) {
      console.error("Failed to save global TOC style:", e);
    }
  };

  const handleApplyGlobalType = () => {
    try {
      const raw = localStorage.getItem("bloggenius_global_toc_style");
      if (raw) {
        const parsed = JSON.parse(raw);
        updateToc({
          enabled: true,
          ...parsed,
        });
        setStatusFeedback(
          t("studio.toc.feedbackGlobalApplied", "Applied Global Table of Contents style!")
        );
      } else {
        const defaultGlobal = {
          enabled: true,
          title: "Table of Contents",
          textColor: "#000000",
          listStyle: "numbered",
          indentation: "hierarchical",
          layout: "1-col",
          collapsible: false,
          excludedHeadingTypes: ["h1"],
        };
        updateToc(defaultGlobal);
        localStorage.setItem("bloggenius_global_toc_style", JSON.stringify(defaultGlobal));
        setStatusFeedback(
          t("studio.toc.feedbackDefaultApplied", "Applied default Global Table of Contents style!")
        );
      }
      setTimeout(() => setStatusFeedback(null), 3000);
    } catch (e) {
      console.error("Failed to apply global TOC style:", e);
    }
  };

  const languageOptions = [
    { label: "English (Primary)", value: "en" },
    { label: "Vietnamese (Tiếng Việt)", value: "vi" },
    { label: "French (Français)", value: "fr" },
    { label: "German (Deutsch)", value: "de" },
    { label: "Spanish (Español)", value: "es" },
  ];

  const listStyleOptions = [
    { label: t("studio.toc.listStyleOptions.none", "None (Text only)"), value: "none" },
    { label: t("studio.toc.listStyleOptions.numbered", "Numbered (1, 2, 3...)"), value: "numbered" },
    { label: t("studio.toc.listStyleOptions.bulleted", "Bulleted (•, •, •...)"), value: "bulleted" },
    { label: t("studio.toc.listStyleOptions.roman", "Roman (I, II, III...)"), value: "roman" },
  ];

  const indentationOptions = [
    { label: t("studio.toc.indentationOptions.hierarchical", "Hierarchical (Indented)"), value: "hierarchical" },
    { label: t("studio.toc.indentationOptions.flat", "Flat (No indent)"), value: "flat" },
  ];

  const layoutOptions = [
    { label: t("studio.toc.layoutOptions.1-col", "1 Column"), value: "1-col" },
    { label: t("studio.toc.layoutOptions.2-col", "2 Columns"), value: "2-col" },
    { label: t("studio.toc.layoutOptions.3-col", "3 Columns"), value: "3-col" },
  ];

  const headingTypesList = ["h1", "h2", "h3", "h4", "h5", "h6"];

  const toggleExcludeType = (type) => {
    const current = toc.excludedHeadingTypes || [];
    const isExcluded = current.includes(type);
    const updated = isExcluded
      ? current.filter((t) => t !== type)
      : [...current, type];
    updateToc({ excludedHeadingTypes: updated });
  };

  const tocEnabled = Boolean(toc.enabled);

  return (
    <div className="sb-sidebar-shell">
      <div className="sb-sidebar-scroll">
        {/* Top Floating Language Card */}
        <div className="sb-translation-slot">
          <div className="sb-translation-bar">
            <div className="sb-translation-bar__select">
              <Select
                label={t("studio.toc.languageLabel", "Language")}
                labelHidden
                options={languageOptions}
                value={postData.language || "en"}
                onChange={(val) => onChange({ language: val })}
              />
            </div>
            <Tooltip content={t("studio.toc.translateContent", "Translate content")} preferredPosition="below">
              <Button
                icon={LanguageIcon}
                variant="tertiary"
                accessibilityLabel={t("studio.toc.translateLanguageLabel", "Translate language")}
              />
            </Tooltip>
          </div>
        </div>

        {/* Main Card Container */}
        <div className="sb-cards">
          <div className="sb-section-header">
            <Text variant="headingMd" as="h5">
              {t("studio.toc.heading", "Table Content")}
            </Text>
            {tocEnabled && (
              <InlineStack gap="100">
                <Tooltip content={t("studio.toc.refreshTooltip", "Refresh table of content")}>
                  <Button
                    size="slim"
                    icon={RefreshIcon}
                    variant="plain"
                    onClick={handleScanHeadings}
                    accessibilityLabel={t("studio.toc.refreshAria", "Refresh Table of Contents")}
                  />
                </Tooltip>
                <Tooltip content={t("studio.toc.saveGlobalTooltip", "Set as global style")}>
                  <Button
                    size="slim"
                    icon={SaveIcon}
                    variant="plain"
                    onClick={handleSaveGlobalType}
                    accessibilityLabel={t("studio.toc.saveGlobalTooltip", "Set as global style")}
                  />
                </Tooltip>
                <Tooltip content={t("studio.toc.applyGlobalTooltip", "Use global style")}>
                  <Button
                    size="slim"
                    icon={DuplicateIcon}
                    variant="plain"
                    onClick={handleApplyGlobalType}
                    accessibilityLabel={t("studio.toc.applyGlobalTooltip", "Use global style")}
                  />
                </Tooltip>
              </InlineStack>
            )}
          </div>

          {statusFeedback && (
            <Banner tone="success" onDismiss={() => setStatusFeedback(null)}>
              <p>{statusFeedback}</p>
            </Banner>
          )}

          {/* Card 1: Visibility Toggle + Settings */}
          <div className="sb-card">
            <div className="sb-card__header-row">
              <label
                htmlFor="sb-toc-visibility-toggle"
                style={{ cursor: "pointer", userSelect: "none" }}
              >
                <Text variant="bodyMd" as="span" fontWeight="medium">
                  {t("studio.toc.showInArticle", "Show Table of Content in article")}
                </Text>
              </label>
              <button
                id="sb-toc-visibility-toggle"
                type="button"
                role="switch"
                aria-checked={tocEnabled}
                className={`sb-pill-toggle ${tocEnabled ? "is-checked" : ""}`}
                onClick={() => updateToc({ enabled: !tocEnabled })}
              >
                <span className="sb-pill-toggle__thumb" />
              </button>
            </div>

            {tocEnabled && (
              <div className="sb-card__divider-top">
                <BlockStack gap="300">
                  <TextField
                    label={t("studio.toc.titleLabel", "Title")}
                    value={toc.title !== undefined ? toc.title : "Table of Contents"}
                    onChange={(val) => updateToc({ title: val })}
                    placeholder={t("studio.toc.titlePlaceholder", "Table of Contents")}
                    autoComplete="off"
                  />

                  <BlockStack gap="100">
                    <Text variant="bodySm" tone="subdued">
                      {t("studio.toc.textColor", "Text color")}
                    </Text>
                    <InlineStack gap="200" blockAlign="center">
                      <div
                        onClick={() => colorInputRef.current?.click()}
                        style={{
                          width: "36px",
                          height: "36px",
                          backgroundColor: toc.textColor || "#000000",
                          borderRadius: "6px",
                          border: "1px solid #d4d4d8",
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                        title={t("studio.toc.chooseTextColor", "Choose text color")}
                      />
                      <input
                        type="color"
                        ref={colorInputRef}
                        value={toc.textColor || "#000000"}
                        onChange={(e) => updateToc({ textColor: e.target.value })}
                        style={{ display: "none" }}
                      />
                      <div style={{ flex: 1 }}>
                        <TextField
                          label={t("studio.toc.textColor", "Text color")}
                          labelHidden
                          value={toc.textColor || "#000000"}
                          onChange={(val) => updateToc({ textColor: val })}
                          placeholder="#000000"
                          autoComplete="off"
                        />
                      </div>
                    </InlineStack>
                  </BlockStack>

                  <Select
                    label={t("studio.toc.listStyle", "Numbering / List style")}
                    options={listStyleOptions}
                    value={toc.listStyle || "none"}
                    onChange={(val) => updateToc({ listStyle: val })}
                  />

                  <Select
                    label={t("studio.toc.indentation", "Indentation")}
                    options={indentationOptions}
                    value={toc.indentation || "hierarchical"}
                    onChange={(val) => updateToc({ indentation: val })}
                  />

                  <Select
                    label={t("studio.toc.layout", "Layout")}
                    options={layoutOptions}
                    value={toc.layout || "1-col"}
                    onChange={(val) => updateToc({ layout: val })}
                  />

                  <Checkbox
                    label={t("studio.toc.collapsible", "Collapsible")}
                    checked={Boolean(toc.collapsible)}
                    onChange={(val) => updateToc({ collapsible: val })}
                  />

                  <TextField
                    label={t("studio.toc.excludeHeadingTypes", "Exclude heading types")}
                    value={
                      toc.excludedHeadingTypes && toc.excludedHeadingTypes.length > 0
                        ? toc.excludedHeadingTypes.map((t) => t.toUpperCase()).join(", ")
                        : ""
                    }
                    placeholder={t("studio.toc.excludePlaceholder", "Select heading types to exclude")}
                    readOnly
                    autoComplete="off"
                    connectedRight={
                      <Button onClick={() => setIsExcludeModalOpen(true)}>
                        {t("studio.toc.select", "Select")}
                      </Button>
                    }
                  />
                </BlockStack>
              </div>
            )}
          </div>

          {/* Card 2: Detected Headings Outline */}
          {tocEnabled && (
            <div className="sb-card">
              <div className="sb-card__header-row">
                <InlineStack gap="200" blockAlign="center">
                  <Text variant="headingSm" as="h6">
                    {t("studio.toc.headings", "Headings")}
                  </Text>
                  <Badge tone="info">{String(detectedHeadings.length)}</Badge>
                </InlineStack>
                <Button variant="plain" icon={RefreshIcon} onClick={handleScanHeadings}>
                  {t("studio.toc.update", "Update")}
                </Button>
              </div>

              {detectedHeadings.length > 0 ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  {detectedHeadings.map((h, i) => (
                    <div
                      key={h.id || i}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "8px",
                        padding: "7px 9px",
                        borderRadius: "8px",
                        backgroundColor: "#f9fafb",
                        border: "1px solid #e5e7eb",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          color: "#475569",
                          backgroundColor: "#e5e7eb",
                          borderRadius: "4px",
                          padding: "1px 5px",
                          lineHeight: "16px",
                          flexShrink: 0,
                          marginTop: "1px",
                        }}
                      >
                        {h.level.toUpperCase()}
                      </span>
                      <span
                        style={{
                          fontSize: "12.5px",
                          color: "#111827",
                          lineHeight: "1.4",
                          wordBreak: "break-word",
                        }}
                      >
                        {h.text}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <Text variant="bodyXs" tone="subdued">
                  {t(
                    "studio.toc.emptyHeadings",
                    "No headings found in article yet. Headings added to your article will appear here automatically."
                  )}
                </Text>
              )}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={isExcludeModalOpen}
        onClose={() => setIsExcludeModalOpen(false)}
        title={t("studio.toc.excludeHeadingTypes", "Exclude heading types")}
        primaryAction={{
          content: t("studio.toc.done", "Done"),
          onAction: () => setIsExcludeModalOpen(false),
        }}
      >
        <Modal.Section>
          <BlockStack gap="200">
            <Text variant="bodySm" tone="subdued">
              {t(
                "studio.toc.excludeModalDesc",
                "Select heading levels to omit from the Table of Contents:"
              )}
            </Text>
            <InlineStack gap="300" wrap>
              {headingTypesList.map((tag) => {
                const isExcluded = (toc.excludedHeadingTypes || []).includes(tag);
                return (
                  <Checkbox
                    key={tag}
                    label={tag.toUpperCase()}
                    checked={isExcluded}
                    onChange={() => toggleExcludeType(tag)}
                  />
                );
              })}
            </InlineStack>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </div>
  );
}

export default ScratchSidebarTableContent;
