import { useState, useEffect, useId } from "react";
import {
  Card,
  BlockStack,
  InlineStack,
  Text,
  Icon,
  Button,
  Collapsible,
  Box,
} from "@shopify/polaris";
import {
  XCircleIcon,
  InfoIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MagicIcon,
} from "@shopify/polaris-icons";
import { isAutoFixableRule, isManualOnlyRule } from "../../utils/seoQuickFixer";
import { getManualFixGuide } from "../../utils/manualFixGuides";
import { translateAuditMessage } from "../../utils/auditMessageI18n";
import { useI18n } from "../../i18n/I18nContext";

const CHECKLIST_DONE_CSS = `
  @keyframes bgDonePop {
    0% { transform: scale(0.72); opacity: 0; }
    65% { transform: scale(1.08); opacity: 1; }
    100% { transform: scale(1); opacity: 1; }
  }
  @keyframes bgDoneStroke {
    0% { stroke-dashoffset: 24; }
    100% { stroke-dashoffset: 0; }
  }
  @keyframes bgDoneHalo {
    0% { transform: scale(0.85); opacity: 0.55; }
    70% { transform: scale(1.45); opacity: 0; }
    100% { transform: scale(1.45); opacity: 0; }
  }
  @keyframes bgDoneCardEnter {
    0% { opacity: 0; transform: translateY(4px); }
    100% { opacity: 1; transform: translateY(0); }
  }
  .bg-done-emblem {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .bg-done-halo {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.28);
    animation: bgDoneHalo 1.6s cubic-bezier(0.22, 1, 0.36, 1) 1 forwards;
    pointer-events: none;
  }
  .bg-done-circle {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
    box-shadow: 0 2px 6px rgba(16, 185, 129, 0.28);
    animation: bgDonePop 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  .bg-done-check-path {
    stroke-dasharray: 24;
    stroke-dashoffset: 24;
    animation: bgDoneStroke 380ms cubic-bezier(0.22, 1, 0.36, 1) 140ms forwards;
  }
  .bg-done-card {
    animation: bgDoneCardEnter 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  .bg-detail-collapse {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transform: translateY(-4px);
    transition:
      grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 220ms ease,
      transform 280ms cubic-bezier(0.22, 1, 0.36, 1),
      margin-top 280ms cubic-bezier(0.22, 1, 0.36, 1);
    margin-top: 0;
    pointer-events: none;
  }
  .bg-detail-collapse.is-open {
    grid-template-rows: 1fr;
    opacity: 1;
    transform: translateY(0);
    margin-top: 6px;
    pointer-events: auto;
  }
  .bg-detail-collapse__inner {
    overflow: hidden;
    min-height: 0;
  }
  .bg-detail-panel {
    padding: 10px 12px;
    background-color: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    font-size: 12px;
    line-height: 1.5;
    color: #334155;
  }
  .bg-show-more-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    background: none;
    border: none;
    padding: 0;
    font-size: 12.5px;
    font-weight: 500;
    color: #005bd3;
    cursor: pointer;
    transition: color 160ms ease, opacity 160ms ease;
  }
  .bg-show-more-btn:hover {
    color: #004299;
    text-decoration: underline;
  }
  .bg-show-more-btn__chevron {
    display: inline-flex;
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .bg-show-more-btn[aria-expanded="true"] .bg-show-more-btn__chevron {
    transform: rotate(180deg);
  }
  @media (prefers-reduced-motion: reduce) {
    .bg-done-halo,
    .bg-done-circle,
    .bg-done-check-path,
    .bg-done-card {
      animation: none !important;
      stroke-dashoffset: 0 !important;
      opacity: 1 !important;
      transform: none !important;
    }
    .bg-detail-collapse,
    .bg-show-more-btn__chevron {
      transition: none !important;
    }
  }
`;

function AnimatedDoneCheck({ size = 20, withHalo = false }) {
  const iconPx = Math.round(size * 0.58);
  return (
    <span className="bg-done-emblem" style={{ width: size, height: size }}>
      {withHalo && <span className="bg-done-halo" />}
      <span className="bg-done-circle" style={{ width: size, height: size }}>
        <svg
          width={iconPx}
          height={iconPx}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            className="bg-done-check-path"
            d="M4.5 10.5L8.2 14.2L15.8 6.4"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
}

const TARGET_BADGE_STYLES = {
  both: { label: "Both", bg: "#ede9fe", color: "#6d28d9" },
  seo: { label: "SEO", bg: "#dbeafe", color: "#1d4ed8" },
  geo: { label: "GEO", bg: "#dcfce7", color: "#15803d" },
};

const EVIDENCE_TIER_STYLES = {
  aeo_optional: { label: "AEO Practice", bg: "#f1f5f9", color: "#475569" },
  academic_research: { label: "GEO Research", bg: "#fef3c7", color: "#92400e" },
  sxo_ux: { label: "SXO UX", bg: "#e0f2fe", color: "#0369a1" },
};

const renderEvidenceItems = (data) => {
  if (!data || !data.value) return null;
  const tagType = data.tagType;
  const values = Array.isArray(data.value) ? data.value : [data.value];
  if (values.length === 0) return null;

  return (
    <div
      style={{
        marginTop: "6px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        maxHeight: tagType === "schemaJson" ? "240px" : "160px",
        overflowY: "auto",
      }}
    >
      {values.slice(0, tagType === "heading" ? 20 : 12).map((entry, idx) => {
        if (
          (tagType === "schemaJson" ||
            (tagType === "schema" &&
              (entry?.["@context"] ||
                entry?.itemListElement ||
                entry?.mainEntity ||
                entry?.headline ||
                entry?.url))) &&
          entry &&
          typeof entry === "object"
        ) {
          return (
            <pre
              key={idx}
              style={{
                margin: 0,
                fontSize: "11px",
                lineHeight: "1.45",
                padding: "8px 10px",
                backgroundColor: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                color: "#1e293b",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              }}
            >
              {JSON.stringify(entry, null, 2)}
            </pre>
          );
        }

        let display = "";
        let isHighlightedIssue = false;
        if (typeof entry === "string" || typeof entry === "number") {
          display =
            tagType === "wordCount"
              ? `Word count: ${entry} words`
              : tagType === "metaRobot"
              ? `<meta name="robots" content="${entry}">`
              : tagType === "h1"
              ? `<h1>${entry}</h1>`
              : tagType === "title"
              ? `<title>${entry}</title>`
              : tagType === "description"
              ? `<meta name="description" content="${entry}">`
              : tagType === "canonicalLink"
              ? `<link rel="canonical" href="${entry}">`
              : tagType === "viewport"
              ? `<meta name="viewport" content="${entry}">`
              : String(entry);
        } else if (entry && typeof entry === "object") {
          if (tagType === "heading") {
            const cls = entry.className ? ` class="${entry.className}"` : "";
            const idAttr = entry.id ? ` id="${entry.id}"` : "";
            const where = entry.parentSelector
              ? ` · in ${entry.parentSelector}`
              : entry.location === "theme"
              ? " · in theme"
              : "";
            const flags = [];
            if (entry.isSequence === false) flags.push("skipped level");
            if (entry.beforeH1) flags.push("before H1");
            const flagStr = flags.length > 0 ? ` (${flags.join(", ")})` : "";
            isHighlightedIssue = flags.length > 0;
            display = `<${String(entry.tagName || "h2").toLowerCase()}${idAttr}${cls}> ${entry.text || ""}${where}${flagStr}`;
          } else if (tagType === "img" || tagType === "imgDim") {
            const imgSrc = entry.resolvedSrc || entry.src || "";
            const missingParts = [];
            if (tagType === "imgDim") {
              if (!entry.width) missingParts.push("width");
              if (!entry.height) missingParts.push("height");
            } else {
              missingParts.push("alt");
            }
            const missingLabel = missingParts.length
              ? `Missing ${missingParts.join(" & ")}`
              : "Image";
            const rawImgTag =
              entry.rawTag ||
              `<img${entry.id ? ` id="${entry.id}"` : ""}${
                entry.className ? ` class="${entry.className}"` : ""
              } src="${entry.src || ""}"${
                entry.hasAltAttr ? ` alt="${entry.alt || ""}"` : ""
              }${entry.width ? ` width="${entry.width}"` : ""}${
                entry.height ? ` height="${entry.height}"` : ""
              }>`;
            const fileNameToken = String(entry.src || "")
              .split("?")[0]
              .split("/")
              .pop();
            const searchToken = entry.id
              ? `#${entry.id}`
              : entry.className
              ? `.${entry.className.split(/\s+/)[0]}`
              : fileNameToken || rawImgTag;
            const isThemeImg = entry.location === "theme";

            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "8px 9px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                }}
              >
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt=""
                    style={{
                      width: "44px",
                      height: "44px",
                      objectFit: "cover",
                      borderRadius: "6px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: "#f8fafc",
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }}>
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 600,
                          padding: "1px 6px",
                          borderRadius: "999px",
                          backgroundColor: isThemeImg ? "#fef3c7" : "#dbeafe",
                          color: isThemeImg ? "#92400e" : "#1d4ed8",
                        }}
                      >
                        {isThemeImg ? "Shopify Theme" : "Article"}
                      </span>
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 600,
                          padding: "1px 6px",
                          borderRadius: "999px",
                          backgroundColor: "#fee2e2",
                          color: "#991b1b",
                        }}
                      >
                        {missingLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(searchToken)}
                      style={{
                        padding: "1px 7px",
                        fontSize: "10.5px",
                        fontWeight: 600,
                        color: "#334155",
                        backgroundColor: "#f1f5f9",
                        border: "1px solid #cbd5e1",
                        borderRadius: "4px",
                        cursor: "pointer",
                      }}
                    >
                      Copy token
                    </button>
                  </div>
                  <code
                    style={{
                      display: "block",
                      fontSize: "10.5px",
                      lineHeight: 1.4,
                      padding: "4px 6px",
                      backgroundColor: "#f8fafc",
                      borderRadius: "4px",
                      color: "#0f172a",
                      wordBreak: "break-all",
                    }}
                  >
                    {rawImgTag}
                  </code>
                  {entry.parentSelector && (
                    <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                      Container: <code>{entry.parentSelector}</code>
                    </span>
                  )}
                </div>
              </div>
            );
          } else if (tagType === "link") {
            display = `${entry.href || entry.url || ""} (${entry.text || "empty"})`;
          } else if (tagType === "httpStatus") {
            display = entry.href ? `${entry.href} -> HTTP ${entry.status}` : `HTTP ${entry}`;
          } else if (tagType === "redirect") {
            display = `${entry.from} -> ${entry.to} (${entry.status})`;
          } else if (tagType === "metaOg") {
            const attr = entry.property ? `property="${entry.property}"` : `name="${entry.name || ""}"`;
            display = `<meta ${attr} content="${entry.content || ""}">`;
          } else if (tagType === "schema") {
            display = `@type: ${Array.isArray(entry["@type"]) ? entry["@type"].join(", ") : entry["@type"] || "Schema"}`;
          } else {
            display = JSON.stringify(entry);
          }
        }

        if (!display) return null;
        return (
          <code
            key={idx}
            style={{
              fontSize: "11px",
              lineHeight: "1.45",
              padding: "4px 7px",
              backgroundColor: isHighlightedIssue ? "#fef2f2" : "#f1f5f9",
              border: isHighlightedIssue ? "1px solid #fecaca" : "none",
              borderRadius: "4px",
              color: isHighlightedIssue ? "#991b1b" : "#334155",
              wordBreak: "break-word",
              display: "block",
            }}
          >
            {display}
          </code>
        );
      })}
    </div>
  );
};

function ChecklistBucket({
  title,
  items = [],
  tone = "critical",
  defaultOpen = false,
  embedded = false,
  selection,
  compact = false,
  onQuickFix = null,
  fixingKey = null,
  fixedKeys = [],
  renderInlineFix = null,
  canInlineFix = null,
}) {
  const { locale, t, tHint } = useI18n();
  const [isOpen, setIsOpen] = useState(defaultOpen && (items.length > 0 || Boolean(selection)));
  const [expandedDetails, setExpandedDetails] = useState({});
  const [openFixKey, setOpenFixKey] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);
  const collapsibleId = useId();

  const handleCopySnippet = (key, text) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  useEffect(() => {
    setIsOpen(defaultOpen && (items.length > 0 || Boolean(selection)));
  }, [defaultOpen, items.length, selection]);

  const toggleDetail = (key) => {
    setExpandedDetails((prev) => {
      const nextOpen = !prev[key];
      if (nextOpen) {
        setOpenFixKey((cur) => (cur === key ? null : cur));
      }
      return { ...prev, [key]: nextOpen };
    });
  };

  const toggleInlineFix = (key) => {
    setOpenFixKey((prev) => {
      const next = prev === key ? null : key;
      if (next) {
        setExpandedDetails((d) => ({ ...d, [key]: false }));
      }
      return next;
    });
  };

  const isClearIssueBucket = items.length === 0 && tone !== "success";
  const dotColor =
    tone === "critical" ? "#EF4D2F" : tone === "warning" ? "#B28400" : "#29845A";
  const iconSource =
    tone === "critical"
      ? XCircleIcon
      : tone === "warning"
      ? InfoIcon
      : CheckCircleIcon;
  const polarisTone =
    tone === "critical" ? "critical" : tone === "warning" ? "warning" : "success";

  const Container = embedded ? Box : Card;
  const border = embedded ? { borderBlockStartWidth: "025", borderColor: "border" } : {};
  return (
    <Container padding="400" {...border}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsOpen((v) => !v);
          }
        }}
        aria-expanded={isOpen}
        aria-controls={collapsibleId}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          userSelect: "none",
        }}
      >
        <InlineStack gap="200" blockAlign="center">
          {isClearIssueBucket ? (
            <AnimatedDoneCheck size={20} withHalo={false} />
          ) : (
            <Icon source={iconSource} tone={polarisTone} />
          )}
          <Text variant="headingSm" as="span">
            {title} ({items.length})
          </Text>
          {isClearIssueBucket && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "1px 8px",
                borderRadius: "999px",
                fontSize: "11px",
                fontWeight: 600,
                backgroundColor: "#dcfce7",
                color: "#15803d",
                border: "1px solid #bbf7d0",
                lineHeight: 1.4,
              }}
            >
              {t("seoPanel.noIssues", "No issues")}
            </span>
          )}
        </InlineStack>
        <Icon source={isOpen ? ChevronUpIcon : ChevronDownIcon} />
      </div>

      <Collapsible
        open={isOpen}
        id={collapsibleId}
        transition={{ duration: "300ms", timingFunction: "ease-in-out" }}
        expandOnPrint
      >
        <Box paddingBlockStart="300" paddingInlineStart={compact ? "0" : "200"}>
          {items.length === 0 ? (
            isClearIssueBucket ? (
              <div
                key={isOpen ? "done-open" : "done-closed"}
                className="bg-done-card"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background:
                    "linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)",
                  border: "1px solid #bbf7d0",
                }}
              >
                <AnimatedDoneCheck size={28} withHalo={true} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: "#14532d",
                      lineHeight: 1.35,
                    }}
                  >
                    {tone === "critical"
                      ? t("seoPanel.allClearCommon", "All clear — no common errors here")
                      : t("seoPanel.allClearOther", "All clear — no other issues here")}
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#15803d",
                      lineHeight: 1.4,
                      marginTop: "2px",
                    }}
                  >
                    {t("seoPanel.allClearSub", "Every check in this section passed cleanly.")}
                  </div>
                </div>
              </div>
            ) : (
              <Text variant="bodySm" tone="subdued">
                {t("seoPanel.noPassedYet", "No passed checks yet.")}
              </Text>
            )
          ) : (
            <BlockStack gap="300">
              {items.map((item, idx) => {
                const itemKey = item.key || item.id || `${title}-${idx}`;
                const badge = TARGET_BADGE_STYLES[item.targetType];
                const evidenceBadge = EVIDENCE_TIER_STYLES[item.evidenceTier];
                const manualGuide = tone !== "success" ? getManualFixGuide(itemKey, locale) : null;
                const isManualOnly = tone !== "success" && isManualOnlyRule(itemKey);
                const hasDetails = Boolean(
                  item.hint || item.detail || item.data?.value || manualGuide
                );
                const rawMsg = item.message || item.summary || "";
                const msg = translateAuditMessage(rawMsg, locale);
                const label = itemKey === "comparison_transparency"
                  ? t("geoCriteria.comparison")
                  : item.label || item.title || "";
                const isSameText =
                  label && rawMsg && label.toLowerCase() === rawMsg.toLowerCase();

                return (
                  <div
                    key={itemKey}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                      paddingBottom: idx < items.length - 1 ? "10px" : "0",
                      borderBottom:
                        idx < items.length - 1 ? "1px solid #f1f5f9" : "none",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: "6px",
                            height: "6px",
                            minWidth: "6px",
                            borderRadius: "999px",
                            backgroundColor:
                              tone !== "success" && fixedKeys.includes(itemKey)
                                ? "#16a34a"
                                : dotColor,
                          }}
                        />
                        <span
                          style={{
                            fontSize: "13px",
                            fontWeight: 600,
                            color: "#0f172a",
                            lineHeight: "1.35",
                            wordBreak: "break-word",
                          }}
                        >
                          {label || msg}
                        </span>
                        {tone !== "success" && fixedKeys.includes(itemKey) && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              padding: "0 6px",
                              height: "18px",
                              borderRadius: "5px",
                              fontSize: "10px",
                              fontWeight: 600,
                              backgroundColor: "#dcfce7",
                              color: "#15803d",
                              flexShrink: 0,
                            }}
                          >
                            {t("seoPanel.applied", "Applied")}
                          </span>
                        )}
                      </div>

                      {(evidenceBadge || badge) && (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0, marginTop: "1px" }}>
                          {evidenceBadge && (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                padding: "0 6px",
                                height: "18px",
                                borderRadius: "5px",
                                fontSize: "10px",
                                fontWeight: 600,
                                backgroundColor: evidenceBadge.bg,
                                color: evidenceBadge.color,
                              }}
                            >
                              {evidenceBadge.label}
                            </span>
                          )}
                          {badge && (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                padding: "0 6px",
                                height: "18px",
                                borderRadius: "5px",
                                fontSize: "10.5px",
                                fontWeight: 600,
                                backgroundColor: badge.bg,
                                color: badge.color,
                              }}
                            >
                              {badge.label}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {label && msg && !isSameText && (
                      <div
                        style={{
                          paddingLeft: "14px",
                          fontSize: "12px",
                          color: "#64748b",
                          lineHeight: "1.45",
                          wordBreak: "break-word",
                        }}
                      >
                        {msg}
                      </div>
                    )}

                    {(hasDetails ||
                      (tone !== "success" &&
                        !isManualOnly &&
                        ((renderInlineFix && (!canInlineFix || canInlineFix(itemKey))) ||
                          (onQuickFix && isAutoFixableRule(itemKey))))) && (
                      <div style={{ paddingLeft: "14px", marginTop: "2px" }}>
                        <InlineStack gap="300" blockAlign="center">
                          {hasDetails && (
                            <button
                              type="button"
                              className="bg-show-more-btn"
                              aria-expanded={Boolean(expandedDetails[itemKey])}
                              aria-controls={`detail-${collapsibleId}-${idx}`}
                              onClick={() => toggleDetail(itemKey)}
                            >
                              <span>
                                {expandedDetails[itemKey]
                                  ? t("common.showLess")
                                  : t("common.showMore")}
                              </span>
                              <span className="bg-show-more-btn__chevron" aria-hidden="true">
                                <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
                                  <path
                                    d="M6 8l4 4 4-4"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              </span>
                            </button>
                          )}
                          {isManualOnly ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                padding: "1px 7px",
                                borderRadius: "999px",
                                fontSize: "10.5px",
                                fontWeight: 500,
                                backgroundColor: "#f1f5f9",
                                color: "#475569",
                                border: "1px solid #e2e8f0",
                              }}
                            >
                              {t("seoPanel.manualFixBadge", "Manual fix")}
                            </span>
                          ) : tone !== "success" &&
                            renderInlineFix &&
                            (!canInlineFix || canInlineFix(itemKey)) ? (
                            <Button
                              size="micro"
                              icon={MagicIcon}
                              pressed={openFixKey === itemKey}
                              loading={fixingKey === itemKey}
                              onClick={() => toggleInlineFix(itemKey)}
                            >
                              {openFixKey === itemKey ? t("common.closeFix") : t("common.fix")}
                            </Button>
                          ) : (
                            tone !== "success" &&
                            onQuickFix &&
                            isAutoFixableRule(itemKey) && (
                              <Button
                                size="micro"
                                icon={MagicIcon}
                                loading={fixingKey === itemKey}
                                onClick={() => onQuickFix(item)}
                              >
                                {t("common.quickFix")}
                              </Button>
                            )
                          )}
                        </InlineStack>
                      </div>
                    )}

                    {tone !== "success" &&
                      !isManualOnly &&
                      renderInlineFix &&
                      (!canInlineFix || canInlineFix(itemKey)) && (
                        <Collapsible
                          open={openFixKey === itemKey}
                          id={`inline-fix-${collapsibleId}-${idx}`}
                          transition={{ duration: "180ms", timingFunction: "ease-in-out" }}
                        >
                          {openFixKey === itemKey && (
                            <div
                              style={{
                                marginTop: "8px",
                                padding: "12px",
                                backgroundColor: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "10px",
                              }}
                            >
                              {renderInlineFix(item, {
                                close: () => setOpenFixKey(null),
                              })}
                            </div>
                          )}
                        </Collapsible>
                      )}

                    {hasDetails && (
                      <div
                        id={`detail-${collapsibleId}-${idx}`}
                        className={`bg-detail-collapse${expandedDetails[itemKey] ? " is-open" : ""}`}
                        aria-hidden={!expandedDetails[itemKey]}
                      >
                        <div className="bg-detail-collapse__inner">
                          <div className="bg-detail-panel">
                            {(item.hint || item.detail) && (
                              <div>{tHint(itemKey, item.hint || item.detail)}</div>
                            )}
                            {renderEvidenceItems(item.data)}
                            {manualGuide && (
                              <div
                                style={{
                                  marginTop: item.hint || item.detail || item.data?.value ? "10px" : 0,
                                  paddingTop: item.hint || item.detail || item.data?.value ? "9px" : 0,
                                  borderTop:
                                    item.hint || item.detail || item.data?.value
                                      ? "1px dashed #cbd5e1"
                                      : "none",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "6px",
                                }}
                              >
                                <div style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>
                                  {t("seoPanel.manualFixTitle", "How to fix manually (outside app)")}
                                </div>
                                {manualGuide.adminPath && (
                                  <div
                                    style={{
                                      fontSize: "11px",
                                      color: "#334155",
                                      backgroundColor: "#ffffff",
                                      border: "1px solid #e2e8f0",
                                      borderRadius: "6px",
                                      padding: "5px 8px",
                                      wordBreak: "break-word",
                                    }}
                                  >
                                    <strong>{t("seoPanel.adminPathLabel", "Location:")}</strong>{" "}
                                    {manualGuide.adminPath}
                                  </div>
                                )}
                                {Array.isArray(manualGuide.steps) && manualGuide.steps.length > 0 && (
                                  <ol
                                    style={{
                                      margin: 0,
                                      paddingLeft: "18px",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: "3px",
                                      fontSize: "11.5px",
                                      color: "#334155",
                                      lineHeight: 1.45,
                                    }}
                                  >
                                    {manualGuide.steps.map((step, sIdx) => (
                                      <li key={sIdx}>{step}</li>
                                    ))}
                                  </ol>
                                )}
                                {manualGuide.snippet && (
                                  <div style={{ position: "relative", marginTop: "2px" }}>
                                    <pre
                                      style={{
                                        margin: 0,
                                        padding: "8px 10px",
                                        paddingRight: "78px",
                                        backgroundColor: "#0f172a",
                                        color: "#e2e8f0",
                                        borderRadius: "6px",
                                        fontSize: "10.5px",
                                        lineHeight: 1.45,
                                        overflowX: "auto",
                                        whiteSpace: "pre-wrap",
                                        wordBreak: "break-word",
                                        fontFamily:
                                          "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                                      }}
                                    >
                                      {manualGuide.snippet}
                                    </pre>
                                    <button
                                      type="button"
                                      onClick={() => handleCopySnippet(itemKey, manualGuide.snippet)}
                                      style={{
                                        position: "absolute",
                                        top: "6px",
                                        right: "6px",
                                        fontSize: "10.5px",
                                        fontWeight: 600,
                                        color: copiedKey === itemKey ? "#15803d" : "#f8fafc",
                                        backgroundColor:
                                          copiedKey === itemKey ? "#dcfce7" : "rgba(255,255,255,0.16)",
                                        border: "none",
                                        borderRadius: "4px",
                                        padding: "3px 7px",
                                        cursor: "pointer",
                                      }}
                                    >
                                      {copiedKey === itemKey
                                        ? t("seoPanel.copiedSnippet", "Copied!")
                                        : t("seoPanel.copySnippet", "Copy code")}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </BlockStack>
          )}
        </Box>
      </Collapsible>
    </Container>
  );
}

export function AuditChecklistView({
  checklist,
  embedded = false,
  selection,
  compact = false,
  onQuickFix = null,
  fixingKey = null,
  fixedKeys = [],
  renderInlineFix = null,
  canInlineFix = null,
}) {
  const { t } = useI18n();
  const common = checklist?.common || [];
  const other = checklist?.other || [];
  const good = checklist?.good || [];
  const expanded = selection?.group ?? (common.length ? "common" : other.length ? "other" : "good");

  return (
    <BlockStack gap={embedded ? "0" : "300"}>
      <style>{CHECKLIST_DONE_CSS}</style>
      <ChecklistBucket
        title={t("seoPanel.commonErrors")}
        items={common}
        tone="critical"
        embedded={embedded}
        selection={selection}
        defaultOpen={expanded === "common"}
        compact={compact}
        onQuickFix={onQuickFix}
        fixingKey={fixingKey}
        fixedKeys={fixedKeys}
        renderInlineFix={renderInlineFix}
        canInlineFix={canInlineFix}
      />
      <ChecklistBucket
        title={t("seoPanel.otherErrors")}
        items={other}
        tone="warning"
        embedded={embedded}
        selection={selection}
        defaultOpen={expanded === "other"}
        compact={compact}
        onQuickFix={onQuickFix}
        fixingKey={fixingKey}
        fixedKeys={fixedKeys}
        renderInlineFix={renderInlineFix}
        canInlineFix={canInlineFix}
      />
      <ChecklistBucket
        title={t("seoPanel.goodResults")}
        items={good}
        tone="success"
        embedded={embedded}
        selection={selection}
        defaultOpen={expanded === "good"}
        compact={compact}
      />
    </BlockStack>
  );
}

export default AuditChecklistView;

