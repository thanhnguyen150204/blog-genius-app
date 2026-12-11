import React, { useState, useEffect, useMemo } from "react";
import {
  Modal,
  BlockStack,
  InlineStack,
  Text,
  Badge,
  Card,
  Banner,
  Button,
  Collapsible,
  Divider,
  TextField,
} from "@shopify/polaris";
import {
  ClipboardIcon,
  ExternalIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  DeleteIcon,
  PlusIcon,
  ResetIcon,
} from "@shopify/polaris-icons";

const labelStyle = {
  fontSize: "11px",
  fontWeight: 600,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#6b7280",
  marginBottom: "4px",
  display: "block",
};

const tagPillStyle = {
  display: "inline-flex",
  alignItems: "center",
  padding: "3px 10px",
  borderRadius: "6px",
  backgroundColor: "#f4f4f5",
  border: "1px solid #e4e4e7",
  color: "#27272a",
  fontSize: "12.5px",
  fontWeight: 500,
  lineHeight: "18px",
};

const subTileStyle = {
  padding: "10px 12px",
  borderRadius: "8px",
  backgroundColor: "#fafafa",
  border: "1px solid #e4e4e7",
  height: "100%",
};

const cloneBrief = (b) => (b ? JSON.parse(JSON.stringify(b)) : null);

export function ContentBriefModal({ open, onClose, brief, onUseInStudio, loading = false }) {
  const [copied, setCopied] = useState(false);
  const [showWriterNotes, setShowWriterNotes] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftBrief, setDraftBrief] = useState(() => cloneBrief(brief));
  const [newSecKw, setNewSecKw] = useState("");
  const [newFaq, setNewFaq] = useState("");

  useEffect(() => {
    setDraftBrief(cloneBrief(brief));
    setIsEditing(false);
    setNewSecKw("");
    setNewFaq("");
  }, [brief, open]);

  const activeBrief = draftBrief || brief;

  const verificationSummary = useMemo(() => {
    const pts = activeBrief?.key_talking_points;
    if (!Array.isArray(pts)) return activeBrief?.verification_summary || null;
    const verifiedCount = pts.filter((p) => p?.verification_status === "verified").length;
    const unverifiedCount = pts.filter((p) => p?.verification_status === "unverified").length;
    const guidelineCount = pts.length - verifiedCount - unverifiedCount;
    return {
      ...(activeBrief?.verification_summary || {}),
      verified_count: verifiedCount,
      unverified_count: unverifiedCount,
      guideline_count: guidelineCount,
    };
  }, [activeBrief]);

  if (!activeBrief) return null;

  const isModified = JSON.stringify(draftBrief) !== JSON.stringify(brief);

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(activeBrief, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleResetBrief = () => {
    setDraftBrief(cloneBrief(brief));
    setNewSecKw("");
    setNewFaq("");
  };

  const updateField = (key, value) => {
    setDraftBrief((prev) => ({ ...(prev || {}), [key]: value }));
  };

  const updateSeoMeta = (key, value) => {
    setDraftBrief((prev) => ({
      ...(prev || {}),
      seo_meta: { ...((prev && prev.seo_meta) || {}), [key]: value },
    }));
  };

  const updateGeoBlueprint = (key, value) => {
    setDraftBrief((prev) => ({
      ...(prev || {}),
      geo_blueprint: { ...((prev && prev.geo_blueprint) || {}), [key]: value },
    }));
  };

  const handleAddSecondaryKw = () => {
    const clean = newSecKw.trim();
    if (!clean) return;
    const existing = Array.isArray(activeBrief.secondary_keywords)
      ? activeBrief.secondary_keywords
      : [];
    if (!existing.some((k) => String(k).toLowerCase() === clean.toLowerCase())) {
      updateField("secondary_keywords", [...existing, clean]);
    }
    setNewSecKw("");
  };

  const handleRemoveSecondaryKw = (idx) => {
    const existing = Array.isArray(activeBrief.secondary_keywords)
      ? activeBrief.secondary_keywords
      : [];
    updateField(
      "secondary_keywords",
      existing.filter((_, i) => i !== idx)
    );
  };

  const handleUpdateTalkingPoint = (idx, nextText) => {
    const existing = Array.isArray(activeBrief.key_talking_points)
      ? activeBrief.key_talking_points
      : [];
    updateField(
      "key_talking_points",
      existing.map((pt, i) => {
        if (i !== idx) return pt;
        if (typeof pt === "string") return nextText;
        return {
          ...pt,
          point: nextText,
          ...(pt.verification_status === "verified" ? { verification_status: "guideline" } : {}),
        };
      })
    );
  };

  const handleRemoveTalkingPoint = (idx) => {
    const existing = Array.isArray(activeBrief.key_talking_points)
      ? activeBrief.key_talking_points
      : [];
    updateField(
      "key_talking_points",
      existing.filter((_, i) => i !== idx)
    );
  };

  const handleAddTalkingPoint = () => {
    const existing = Array.isArray(activeBrief.key_talking_points)
      ? activeBrief.key_talking_points
      : [];
    updateField("key_talking_points", [
      ...existing,
      { point: "", evidence_type: "expert_guideline", verification_status: "guideline", source_url: null },
    ]);
  };

  const handleAddFaq = () => {
    const clean = newFaq.trim();
    if (!clean) return;
    const existing = Array.isArray(activeBrief.geo_blueprint?.faq_questions)
      ? activeBrief.geo_blueprint.faq_questions
      : [];
    updateGeoBlueprint("faq_questions", [...existing, clean]);
    setNewFaq("");
  };

  const getIntentTone = (intent) => {
    switch (intent?.toLowerCase()) {
      case "transactional":
        return "success";
      case "commercial":
        return "info";
      case "informational":
        return "new";
      case "navigational":
        return "attention";
      default:
        return "subdued";
    }
  };

  const getFunnelTone = (funnel) => {
    switch (funnel?.toUpperCase()) {
      case "BOFU":
        return "attention";
      case "MOFU":
        return "info";
      case "TOFU":
        return "new";
      default:
        return "subdued";
    }
  };

  const getPointMeta = (item) => {
    if (!item || typeof item === "string") {
      return { tone: "info", label: "Guideline", accent: "#94a3b8" };
    }
    if (item.verification_status === "verified") {
      return { tone: "success", label: "Verified Source", accent: "#16a34a" };
    }
    if (item.verification_status === "unverified") {
      return { tone: "warning", label: "Needs Review", accent: "#d97706" };
    }
    return { tone: "info", label: "Guideline", accent: "#94a3b8" };
  };

  const eeat = activeBrief.eeat_and_media_plan || {};
  const hasWriterNotes = Boolean(
    activeBrief.princeton_geo_signals?.expert_quote_or_verdict ||
      eeat.experience_angle ||
      eeat.media_recommendations ||
      eeat.anti_cannibalization_note ||
      eeat.freshness_update_note ||
      (Array.isArray(eeat.internal_link_topics) && eeat.internal_link_topics.length > 0) ||
      (Array.isArray(eeat.store_products) && eeat.store_products.length > 0) ||
      (Array.isArray(eeat.store_internal_links) && eeat.store_internal_links.length > 0)
  );

  const secondaryActions = [
    {
      content: isEditing ? "Done Editing" : "Edit Brief",
      icon: isEditing ? CheckIcon : EditIcon,
      onAction: () => setIsEditing((prev) => !prev),
    },
    ...(isModified
      ? [
          {
            content: "Reset",
            icon: ResetIcon,
            onAction: handleResetBrief,
          },
        ]
      : []),
    {
      content: copied ? "Copied JSON!" : "Copy JSON",
      icon: copied ? CheckIcon : ClipboardIcon,
      onAction: handleCopyJson,
    },
    {
      content: "Close",
      onAction: onClose,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit SEO & GEO Content Brief" : "SEO & GEO Content Brief"}
      primaryAction={{
        content: "Use in Content Studio",
        icon: ExternalIcon,
        loading,
        onAction: () => onUseInStudio && onUseInStudio(activeBrief),
      }}
      secondaryActions={secondaryActions}
      size="large"
    >
      <Modal.Section>
        <BlockStack gap="400">
          {isEditing && (
            <Banner tone="info">
              <Text variant="bodySm">
                Editing mode is active. Your changes to keywords, SEO meta, talking points, or GEO FAQ will be applied directly when you click "Use in Content Studio" or "Copy JSON".
              </Text>
            </Banner>
          )}

          {/* Card 1: Topic Overview & Secondary Keywords */}
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="start" gap="300" wrap>
                <div style={{ flex: 1, minWidth: "240px" }}>
                  <BlockStack gap="100">
                    <span style={{ ...labelStyle, marginBottom: 0 }}>Primary Target Keyword</span>
                    {isEditing ? (
                      <TextField
                        label="Primary Target Keyword"
                        labelHidden
                        value={activeBrief.primary_keyword || ""}
                        onChange={(val) => updateField("primary_keyword", val)}
                        autoComplete="off"
                      />
                    ) : (
                      <Text variant="headingLg" as="h3" fontWeight="bold">
                        {activeBrief.primary_keyword}
                      </Text>
                    )}
                  </BlockStack>
                </div>
                <InlineStack gap="150" blockAlign="center">
                  <Badge tone={getIntentTone(activeBrief.dominant_intent)}>
                    {`${activeBrief.dominant_intent || "Informational"} Intent`}
                  </Badge>
                  <Badge tone={getFunnelTone(activeBrief.funnel_stage)}>
                    {activeBrief.funnel_stage || "TOFU"}
                  </Badge>
                </InlineStack>
              </InlineStack>

              {(isEditing || (Array.isArray(activeBrief.secondary_keywords) && activeBrief.secondary_keywords.length > 0)) && (
                <div>
                  <span style={labelStyle}>Secondary Keywords (Cluster &amp; Fan-Out)</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                    {(activeBrief.secondary_keywords || []).map((sec, idx) => {
                      const kwText = typeof sec === "string" ? sec : sec?.keyword || String(sec);
                      return (
                        <span key={idx} style={{ ...tagPillStyle, gap: "6px" }}>
                          <span>{kwText}</span>
                          {isEditing && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSecondaryKw(idx)}
                              aria-label={`Remove ${kwText}`}
                              style={{
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                color: "#71717a",
                                padding: 0,
                                fontWeight: 700,
                                lineHeight: 1,
                              }}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                  {isEditing && (
                    <div style={{ marginTop: "8px", display: "flex", gap: "8px", alignItems: "center" }}>
                      <div style={{ flex: 1 }}>
                        <TextField
                          label="Add secondary keyword"
                          labelHidden
                          placeholder="Add secondary keyword..."
                          value={newSecKw}
                          onChange={setNewSecKw}
                          autoComplete="off"
                        />
                      </div>
                      <Button icon={PlusIcon} onClick={handleAddSecondaryKw} disabled={!newSecKw.trim()}>
                        Add
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {Array.isArray(eeat.cannibalization_matches) &&
                eeat.cannibalization_matches.length > 0 && (
                  <Banner tone="warning">
                    <Text variant="bodySm">
                      {`Overlapping store post(s) detected (${eeat.cannibalization_matches
                        .map((m) => `"${m.title}"`)
                        .join(", ")}). Differentiate this article's angle or update the existing post to avoid cannibalization.`}
                    </Text>
                  </Banner>
                )}
            </BlockStack>
          </Card>

          {/* Card 2: Strategy, Audience, CTA & Search Preview */}
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center" wrap>
                <Text variant="headingSm" as="h4">
                  Strategy &amp; Studio Setup
                </Text>
                {eeat.recommended_author?.name && (
                  <Badge tone="success">{`Author: ${eeat.recommended_author.name}`}</Badge>
                )}
              </InlineStack>

              {/* 4 Uniform Metric Tiles */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: "10px",
                }}
              >
                <div style={subTileStyle}>
                  <span style={labelStyle}>Content Type</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {activeBrief.recommended_content_type || "Informational"}
                  </Text>
                </div>
                <div style={subTileStyle}>
                  <span style={labelStyle}>Tone &amp; Style</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {`${activeBrief.recommended_tone || "Authoritative"} · ${
                      activeBrief.recommended_style || "Informative"
                    }`}
                  </Text>
                </div>
                <div style={subTileStyle}>
                  <span style={labelStyle}>Reading Depth</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {activeBrief.recommended_complexity || "Default"}
                  </Text>
                </div>
                <div style={subTileStyle}>
                  <span style={labelStyle}>Target Length</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {`~${activeBrief.target_word_count || 1800} words`}
                  </Text>
                </div>
              </div>

              {/* Audience & CTA balanced 2-column row */}
              {(isEditing || activeBrief.target_audience || activeBrief.suggested_cta) && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {(isEditing || activeBrief.target_audience) && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Target Audience Persona</span>
                      {isEditing ? (
                        <TextField
                          label="Target Audience Persona"
                          labelHidden
                          multiline={2}
                          value={activeBrief.target_audience || ""}
                          onChange={(val) => updateField("target_audience", val)}
                          autoComplete="off"
                        />
                      ) : (
                        <Text variant="bodySm">{activeBrief.target_audience}</Text>
                      )}
                    </div>
                  )}
                  {(isEditing || activeBrief.suggested_cta) && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Recommended Call to Action (CTA)</span>
                      {isEditing ? (
                        <TextField
                          label="Recommended Call to Action"
                          labelHidden
                          multiline={2}
                          value={activeBrief.suggested_cta || ""}
                          onChange={(val) => updateField("suggested_cta", val)}
                          autoComplete="off"
                        />
                      ) : (
                        <Text variant="bodySm" fontWeight="medium">
                          {`"${activeBrief.suggested_cta}"`}
                        </Text>
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeBrief.seo_meta && (
                <>
                  <Divider />

                  {/* Clean Google Search Preview */}
                  <BlockStack gap="150">
                    <span style={{ ...labelStyle, marginBottom: 0 }}>
                      Google Search Preview (Syncs to SEO Metafields)
                    </span>
                    <div
                      style={{
                        border: "1px solid #e4e4e7",
                        borderRadius: "8px",
                        padding: "12px 14px",
                        backgroundColor: "#ffffff",
                      }}
                    >
                      <BlockStack gap="150">
                        <InlineStack align="space-between" blockAlign="center" gap="200" wrap>
                          {isEditing ? (
                            <div style={{ flex: 1 }}>
                              <TextField
                                label="SEO Meta Title (32–52 chars)"
                                value={activeBrief.seo_meta.seo_title || ""}
                                onChange={(val) => updateSeoMeta("seo_title", val.replace(/\r?\n/g, " "))}
                                autoComplete="off"
                              />
                            </div>
                          ) : (
                            <span
                              style={{
                                fontSize: "16px",
                                fontWeight: 600,
                                color: "#1a0dab",
                                lineHeight: "22px",
                              }}
                            >
                              {activeBrief.seo_meta.seo_title || activeBrief.primary_keyword}
                            </span>
                          )}
                          {(activeBrief.seo_meta.seo_title || isEditing) && (
                            <Badge
                              tone={
                                (activeBrief.seo_meta.seo_title || "").length >= 30 &&
                                (activeBrief.seo_meta.seo_title || "").length <= 52
                                  ? "success"
                                  : "attention"
                              }
                            >
                              {`${(activeBrief.seo_meta.seo_title || "").length}/52 chars`}
                            </Badge>
                          )}
                        </InlineStack>

                        {isEditing ? (
                          <TextField
                            label="URL Slug (ASCII lowercase, <= 100 chars)"
                            prefix="/blogs/news/"
                            value={activeBrief.seo_meta.url_slug || ""}
                            onChange={(val) => updateSeoMeta("url_slug", val)}
                            autoComplete="off"
                          />
                        ) : (
                          activeBrief.seo_meta.url_slug && (
                            <span style={{ fontSize: "12.5px", color: "#006621", fontWeight: 500 }}>
                              {`/blogs/news/${activeBrief.seo_meta.url_slug}`}
                            </span>
                          )
                        )}

                        {(isEditing || activeBrief.seo_meta.meta_description) && (
                          <InlineStack
                            align="space-between"
                            blockAlign="start"
                            gap="200"
                            wrap={false}
                          >
                            {isEditing ? (
                              <div style={{ flex: 1 }}>
                                <TextField
                                  label="Meta Description (120–158 chars)"
                                  multiline={2}
                                  value={activeBrief.seo_meta.meta_description || ""}
                                  onChange={(val) => updateSeoMeta("meta_description", val)}
                                  autoComplete="off"
                                />
                              </div>
                            ) : (
                              <span
                                style={{
                                  fontSize: "13px",
                                  color: "#4d5156",
                                  lineHeight: "19px",
                                }}
                              >
                                {activeBrief.seo_meta.meta_description}
                              </span>
                            )}
                            <Badge
                              tone={
                                (activeBrief.seo_meta.meta_description || "").length >= 50 &&
                                (activeBrief.seo_meta.meta_description || "").length <= 158
                                  ? "success"
                                  : "attention"
                              }
                            >
                              {`${(activeBrief.seo_meta.meta_description || "").length}/158`}
                            </Badge>
                          </InlineStack>
                        )}
                      </BlockStack>
                    </div>
                  </BlockStack>

                  {/* 2x2 Pre-filled Article & Media Assets Grid */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    {(isEditing || activeBrief.seo_meta.h1_title) && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>
                          {`Post Title · H1 (${(activeBrief.seo_meta.h1_title || "").length}/70)`}
                        </span>
                        {isEditing ? (
                          <TextField
                            label="Post Title H1"
                            labelHidden
                            value={activeBrief.seo_meta.h1_title || ""}
                            onChange={(val) => updateSeoMeta("h1_title", val)}
                            autoComplete="off"
                          />
                        ) : (
                          <Text variant="bodySm" fontWeight="medium">
                            {activeBrief.seo_meta.h1_title}
                          </Text>
                        )}
                      </div>
                    )}
                    {(isEditing || activeBrief.excerpt) && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>Article Excerpt</span>
                        {isEditing ? (
                          <TextField
                            label="Article Excerpt"
                            labelHidden
                            multiline={2}
                            value={activeBrief.excerpt || ""}
                            onChange={(val) => updateField("excerpt", val)}
                            autoComplete="off"
                          />
                        ) : (
                          <Text variant="bodySm">{activeBrief.excerpt}</Text>
                        )}
                      </div>
                    )}
                    {(isEditing || activeBrief.seo_meta.image_alt_text) && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>
                          {`Featured Image Alt Text (${(activeBrief.seo_meta.image_alt_text || "").length}/125)`}
                        </span>
                        {isEditing ? (
                          <TextField
                            label="Featured Image Alt Text"
                            labelHidden
                            value={activeBrief.seo_meta.image_alt_text || ""}
                            onChange={(val) => updateSeoMeta("image_alt_text", val)}
                            autoComplete="off"
                          />
                        ) : (
                          <Text variant="bodySm">{activeBrief.seo_meta.image_alt_text}</Text>
                        )}
                      </div>
                    )}
                    {(isEditing || activeBrief.featured_image_prompt) && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>AI Hero Visual Prompt</span>
                        {isEditing ? (
                          <TextField
                            label="AI Hero Visual Prompt"
                            labelHidden
                            multiline={2}
                            value={activeBrief.featured_image_prompt || ""}
                            onChange={(val) => updateField("featured_image_prompt", val)}
                            autoComplete="off"
                          />
                        ) : (
                          <Text variant="bodySm" tone="subdued">
                            {activeBrief.featured_image_prompt}
                          </Text>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </BlockStack>
          </Card>

          {/* Card 3: Evidence & Talking Points */}
          {(isEditing || (Array.isArray(activeBrief.key_talking_points) && activeBrief.key_talking_points.length > 0)) && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap>
                  <BlockStack gap="050">
                    <Text variant="headingSm" as="h4">
                      Key Talking Points &amp; Verified Sources
                    </Text>
                    <Text variant="bodyXs" tone="subdued">
                      Verified web sources fact-check claims for E-E-A-T and supply real citation
                      links to AI Writer.
                    </Text>
                  </BlockStack>
                  <InlineStack gap="150" blockAlign="center">
                    {verificationSummary ? (
                      <>
                        {verificationSummary.verified_count > 0 && (
                          <Badge tone="success">
                            {`${verificationSummary.verified_count} Verified`}
                          </Badge>
                        )}
                        {verificationSummary.unverified_count > 0 && (
                          <Badge tone="warning">
                            {`${verificationSummary.unverified_count} Needs Review`}
                          </Badge>
                        )}
                      </>
                    ) : (
                      <Badge tone="info">Citations &amp; Data</Badge>
                    )}
                  </InlineStack>
                </InlineStack>

                {verificationSummary?.unverified_count > 0 && (
                  <Banner tone="warning">
                    <Text variant="bodySm">
                      {`${verificationSummary.unverified_count} point(s) include metrics or claims that did not match the linked source — verify or edit before publishing.`}
                    </Text>
                  </Banner>
                )}

                <BlockStack gap="200">
                  {(activeBrief.key_talking_points || []).map((pointItem, idx) => {
                    const isString = typeof pointItem === "string";
                    const pointText = isString ? pointItem : pointItem?.point || "";
                    const meta = getPointMeta(pointItem);
                    const sourceUrl = !isString ? pointItem?.source_url : null;
                    const sourceLabel = !isString
                      ? pointItem?.source_title || pointItem?.source_domain || sourceUrl
                      : null;
                    const isUnverified =
                      !isString && pointItem?.verification_status === "unverified";

                    return (
                      <div
                        key={idx}
                        style={{
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: "1px solid #e4e4e7",
                          borderLeft: `3px solid ${meta.accent}`,
                          backgroundColor: "#ffffff",
                        }}
                      >
                        <BlockStack gap="150">
                          {isEditing ? (
                            <InlineStack align="space-between" blockAlign="start" gap="200" wrap={false}>
                              <div style={{ flex: 1 }}>
                                <TextField
                                  label={`Talking point ${idx + 1}`}
                                  labelHidden
                                  multiline={2}
                                  value={pointText}
                                  onChange={(val) => handleUpdateTalkingPoint(idx, val)}
                                  autoComplete="off"
                                />
                              </div>
                              <Button
                                icon={DeleteIcon}
                                tone="critical"
                                variant="plain"
                                accessibilityLabel={`Delete talking point ${idx + 1}`}
                                onClick={() => handleRemoveTalkingPoint(idx)}
                              />
                            </InlineStack>
                          ) : (
                            <Text variant="bodyMd">{pointText}</Text>
                          )}

                          <InlineStack gap="200" blockAlign="center" wrap>
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                            {sourceUrl && (
                              <a
                                href={sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  fontSize: "12.5px",
                                  color: "#005bd3",
                                  fontWeight: 500,
                                  textDecoration: "none",
                                }}
                              >
                                {`${sourceLabel} ↗`}
                              </a>
                            )}
                          </InlineStack>

                          {isUnverified && pointItem?.verification_note && (
                            <Text variant="bodyXs" tone="caution">
                              {pointItem.verification_note}
                            </Text>
                          )}
                        </BlockStack>
                      </div>
                    );
                  })}
                  {isEditing && (
                    <div>
                      <Button icon={PlusIcon} size="slim" onClick={handleAddTalkingPoint}>
                        Add Talking Point
                      </Button>
                    </div>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>
          )}

          {/* Card 4: GEO Blueprint & Writer Guidelines */}
          {activeBrief.geo_blueprint && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap>
                  <Text variant="headingSm" as="h4">
                    GEO Blueprint (AI Search &amp; Schema Plan)
                  </Text>
                  <span style={tagPillStyle}>Answer Block · Table · FAQ</span>
                </InlineStack>

                {(isEditing || activeBrief.geo_blueprint.answer_block_focus) && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "8px",
                      backgroundColor: "#f0f7ff",
                      border: "1px solid #dbeafe",
                      borderLeft: "3px solid #2563eb",
                    }}
                  >
                    <span style={{ ...labelStyle, color: "#1d4ed8" }}>
                      Direct Answer Block Focus (40–60 words)
                    </span>
                    {isEditing ? (
                      <TextField
                        label="Direct Answer Block Focus"
                        labelHidden
                        multiline={2}
                        value={activeBrief.geo_blueprint.answer_block_focus || ""}
                        onChange={(val) => updateGeoBlueprint("answer_block_focus", val)}
                        autoComplete="off"
                      />
                    ) : (
                      <Text variant="bodySm">{activeBrief.geo_blueprint.answer_block_focus}</Text>
                    )}
                  </div>
                )}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {(isEditing || activeBrief.geo_blueprint.comparison_table_idea) && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Comparison Table Idea</span>
                      {isEditing ? (
                        <TextField
                          label="Comparison Table Idea"
                          labelHidden
                          multiline={2}
                          value={activeBrief.geo_blueprint.comparison_table_idea || ""}
                          onChange={(val) => updateGeoBlueprint("comparison_table_idea", val)}
                          autoComplete="off"
                        />
                      ) : (
                        <Text variant="bodySm">{activeBrief.geo_blueprint.comparison_table_idea}</Text>
                      )}
                    </div>
                  )}

                  {(isEditing ||
                    (Array.isArray(activeBrief.geo_blueprint.faq_questions) &&
                      activeBrief.geo_blueprint.faq_questions.length > 0)) && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Target FAQ Questions</span>
                      <BlockStack gap="150">
                        {(activeBrief.geo_blueprint.faq_questions || []).map((faq, idx) => {
                          const faqText = typeof faq === "string" ? faq : JSON.stringify(faq);
                          if (!isEditing) {
                            return (
                              <Text key={idx} variant="bodySm">
                                {`${idx + 1}. ${faqText}`}
                              </Text>
                            );
                          }
                          return (
                            <InlineStack key={idx} gap="100" blockAlign="center" wrap={false}>
                              <div style={{ flex: 1 }}>
                                <TextField
                                  label={`FAQ ${idx + 1}`}
                                  labelHidden
                                  value={faqText}
                                  onChange={(val) =>
                                    updateGeoBlueprint(
                                      "faq_questions",
                                      (activeBrief.geo_blueprint.faq_questions || []).map((q, i) =>
                                        i === idx ? val : q
                                      )
                                    )
                                  }
                                  autoComplete="off"
                                />
                              </div>
                              <Button
                                icon={DeleteIcon}
                                tone="critical"
                                variant="plain"
                                accessibilityLabel={`Remove FAQ ${idx + 1}`}
                                onClick={() =>
                                  updateGeoBlueprint(
                                    "faq_questions",
                                    (activeBrief.geo_blueprint.faq_questions || []).filter(
                                      (_, i) => i !== idx
                                    )
                                  )
                                }
                              />
                            </InlineStack>
                          );
                        })}
                        {isEditing && (
                          <InlineStack gap="100" blockAlign="center" wrap={false}>
                            <div style={{ flex: 1 }}>
                              <TextField
                                label="Add FAQ"
                                labelHidden
                                placeholder="Add FAQ question..."
                                value={newFaq}
                                onChange={setNewFaq}
                                autoComplete="off"
                              />
                            </div>
                            <Button icon={PlusIcon} size="slim" onClick={handleAddFaq} disabled={!newFaq.trim()}>
                              Add
                            </Button>
                          </InlineStack>
                        )}
                      </BlockStack>
                    </div>
                  )}
                </div>

                {Array.isArray(activeBrief.princeton_geo_signals?.domain_technical_terms) &&
                  activeBrief.princeton_geo_signals.domain_technical_terms.length > 0 && (
                    <div>
                      <span style={labelStyle}>Domain Technical Terms</span>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {activeBrief.princeton_geo_signals.domain_technical_terms.map((term, idx) => (
                          <span key={idx} style={tagPillStyle}>
                            {term}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {hasWriterNotes && (
                  <BlockStack gap="200">
                    <InlineStack align="start">
                      <Button
                        variant="plain"
                        icon={showWriterNotes ? ChevronUpIcon : ChevronDownIcon}
                        onClick={() => setShowWriterNotes((prev) => !prev)}
                      >
                        {showWriterNotes
                          ? "Hide AI Writer & E-E-A-T Guidelines"
                          : "Show AI Writer & E-E-A-T Guidelines"}
                      </Button>
                    </InlineStack>

                    <Collapsible open={showWriterNotes} id="brief-writer-notes">
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                          gap: "10px",
                        }}
                      >
                        {activeBrief.princeton_geo_signals?.expert_quote_or_verdict && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>Authoritative Insight</span>
                            <Text variant="bodySm">
                              {activeBrief.princeton_geo_signals.expert_quote_or_verdict}
                            </Text>
                          </div>
                        )}

                        {eeat.experience_angle && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>First-Hand Experience &amp; Gap</span>
                            <Text variant="bodySm">{eeat.experience_angle}</Text>
                          </div>
                        )}

                        {eeat.media_recommendations && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>Media &amp; Core Web Vitals</span>
                            <Text variant="bodySm">{eeat.media_recommendations}</Text>
                          </div>
                        )}

                        {eeat.freshness_update_note && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>Content Freshness &amp; Quality</span>
                            <Text variant="bodySm">{eeat.freshness_update_note}</Text>
                          </div>
                        )}

                        {eeat.anti_cannibalization_note && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>Anti-Cannibalization Strategy</span>
                            <Text variant="bodySm">{eeat.anti_cannibalization_note}</Text>
                          </div>
                        )}

                        {Array.isArray(eeat.internal_link_topics) &&
                          eeat.internal_link_topics.length > 0 && (
                            <div style={subTileStyle}>
                              <span style={labelStyle}>Internal Link Targets</span>
                              <BlockStack gap="050">
                                {eeat.internal_link_topics.map((lnk, idx) => (
                                  <Text key={idx} variant="bodySm">
                                    {`• ${lnk}`}
                                  </Text>
                                ))}
                              </BlockStack>
                            </div>
                          )}

                        {Array.isArray(eeat.store_products) && eeat.store_products.length > 0 && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>Matched Shopify Products</span>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                              {eeat.store_products.map((prod, idx) => (
                                <Badge key={idx} tone="success">
                                  {prod.title}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}

                        {Array.isArray(eeat.store_internal_links) &&
                          eeat.store_internal_links.length > 0 && (
                            <div style={subTileStyle}>
                              <span style={labelStyle}>Existing Store Blog Links</span>
                              <BlockStack gap="050">
                                {eeat.store_internal_links.map((blog, idx) => (
                                  <Text key={idx} variant="bodySm">
                                    {`• ${blog.title} (${blog.url})`}
                                  </Text>
                                ))}
                              </BlockStack>
                            </div>
                          )}
                      </div>
                    </Collapsible>
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          )}
        </BlockStack>
      </Modal.Section>
    </Modal>
  );
}

export default ContentBriefModal;
