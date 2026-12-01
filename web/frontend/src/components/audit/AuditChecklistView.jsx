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
import { isAutoFixableRule } from "../../utils/seoQuickFixer";

const TARGET_BADGE_STYLES = {
  both: { label: "Both", bg: "#ede9fe", color: "#6d28d9" },
  seo: { label: "SEO", bg: "#dbeafe", color: "#1d4ed8" },
  geo: { label: "GEO", bg: "#dcfce7", color: "#15803d" },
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
        maxHeight: "160px",
        overflowY: "auto",
      }}
    >
      {values.slice(0, 12).map((entry, idx) => {
        let display = "";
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
            display = `<${String(entry.tagName || "h2").toLowerCase()}> ${entry.text || ""}${entry.isSequence === false ? " (skipped level)" : ""}`;
          } else if (tagType === "img") {
            display = `<img src="${entry.src || ""}"${entry.alt ? ` alt="${entry.alt}"` : " (missing alt)"}>`;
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
              lineHeight: "1.4",
              padding: "3px 6px",
              backgroundColor: "#f1f5f9",
              borderRadius: "4px",
              color: "#334155",
              wordBreak: "break-all",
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
  compact = false,
  onQuickFix = null,
  fixingKey = null,
  renderInlineFix = null,
  canInlineFix = null,
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen && items.length > 0);
  const [expandedDetails, setExpandedDetails] = useState({});
  const [openFixKey, setOpenFixKey] = useState(null);
  const collapsibleId = useId();

  useEffect(() => {
    setIsOpen(defaultOpen && items.length > 0);
  }, [defaultOpen, items.length]);

  const toggleDetail = (key) => {
    setExpandedDetails((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleInlineFix = (key) => {
    setOpenFixKey((prev) => (prev === key ? null : key));
  };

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

  return (
    <Card padding="400">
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
          outline: "none",
        }}
      >
        <InlineStack gap="200" blockAlign="center">
          <Icon source={iconSource} tone={polarisTone} />
          <Text variant="headingSm" as="span">
            {title} ({items.length})
          </Text>
        </InlineStack>
        <Icon source={isOpen ? ChevronUpIcon : ChevronDownIcon} />
      </div>

      <Collapsible
        open={isOpen}
        id={collapsibleId}
        transition={{ duration: "300ms", timingFunction: "ease-in-out" }}
        expandOnPrint
      >
        <Box paddingBlockStart="300" paddingInlineStart={compact ? "200" : "400"}>
          {items.length === 0 ? (
            <Text variant="bodySm" tone="subdued">
              No items in this category.
            </Text>
          ) : (
            <BlockStack gap="300">
              {items.map((item, idx) => {
                const itemKey = item.key || item.id || `${title}-${idx}`;
                const badge = TARGET_BADGE_STYLES[item.targetType];
                const hasDetails = Boolean(item.hint || item.detail || item.data?.value);
                const msg = item.message || item.summary || "";
                const label = item.label || item.title || "";
                const isSameText =
                  label && msg && label.toLowerCase() === msg.toLowerCase();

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
                            backgroundColor: dotColor,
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
                      </div>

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
                            flexShrink: 0,
                            marginTop: "1px",
                          }}
                        >
                          {badge.label}
                        </span>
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
                        ((renderInlineFix && (!canInlineFix || canInlineFix(itemKey))) ||
                          (onQuickFix && isAutoFixableRule(itemKey))))) && (
                      <div style={{ paddingLeft: "14px", marginTop: "2px" }}>
                        <InlineStack gap="300" blockAlign="center">
                          {hasDetails && (
                            <Button
                              variant="plain"
                              size="slim"
                              onClick={() => toggleDetail(itemKey)}
                            >
                              {expandedDetails[itemKey] ? "Show less" : "Show more"}
                            </Button>
                          )}
                          {tone !== "success" &&
                            renderInlineFix &&
                            (!canInlineFix || canInlineFix(itemKey)) ? (
                            <Button
                              size="micro"
                              icon={MagicIcon}
                              pressed={openFixKey === itemKey}
                              loading={fixingKey === itemKey}
                              onClick={() => toggleInlineFix(itemKey)}
                            >
                              {openFixKey === itemKey ? "Close fix" : "Fix"}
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
                                Quick fix
                              </Button>
                            )
                          )}
                        </InlineStack>
                      </div>
                    )}

                    {tone !== "success" &&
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
                                marginLeft: "14px",
                                marginTop: "6px",
                                padding: "10px 12px",
                                backgroundColor: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "8px",
                              }}
                            >
                              {renderInlineFix(item, {
                                close: () => setOpenFixKey(null),
                              })}
                            </div>
                          )}
                        </Collapsible>
                      )}

                    {expandedDetails[itemKey] && (
                      <div
                        style={{
                          marginLeft: "14px",
                          padding: "8px 10px",
                          backgroundColor: "#f3f4f6",
                          borderRadius: "6px",
                          fontSize: "12.5px",
                          color: "#374151",
                        }}
                      >
                        {(item.hint || item.detail) && (
                          <div>{item.hint || item.detail}</div>
                        )}
                        {renderEvidenceItems(item.data)}
                      </div>
                    )}
                  </div>
                );
              })}
            </BlockStack>
          )}
        </Box>
      </Collapsible>
    </Card>
  );
}

export function AuditChecklistView({
  checklist,
  compact = false,
  onQuickFix = null,
  fixingKey = null,
  renderInlineFix = null,
  canInlineFix = null,
}) {
  const common = checklist?.common || [];
  const other = checklist?.other || [];
  const good = checklist?.good || [];

  return (
    <BlockStack gap="300">
      <ChecklistBucket
        title="Common errors"
        items={common}
        tone="critical"
        defaultOpen={common.length > 0}
        compact={compact}
        onQuickFix={onQuickFix}
        fixingKey={fixingKey}
        renderInlineFix={renderInlineFix}
        canInlineFix={canInlineFix}
      />
      <ChecklistBucket
        title="Other errors"
        items={other}
        tone="warning"
        defaultOpen={common.length === 0 && other.length > 0}
        compact={compact}
        onQuickFix={onQuickFix}
        fixingKey={fixingKey}
        renderInlineFix={renderInlineFix}
        canInlineFix={canInlineFix}
      />
      <ChecklistBucket
        title="Good"
        items={good}
        tone="success"
        defaultOpen={common.length === 0 && other.length === 0}
        compact={compact}
      />
    </BlockStack>
  );
}

export default AuditChecklistView;

