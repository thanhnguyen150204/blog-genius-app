import React, { useState } from "react";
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
} from "@shopify/polaris";
import {
  ClipboardIcon,
  ExternalIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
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

export function ContentBriefModal({ open, onClose, brief, onUseInStudio, loading = false }) {
  const [copied, setCopied] = useState(false);
  const [showWriterNotes, setShowWriterNotes] = useState(false);

  if (!brief) return null;

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(brief, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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

  const verificationSummary = brief.verification_summary;
  const eeat = brief.eeat_and_media_plan || {};
  const hasWriterNotes = Boolean(
    brief.princeton_geo_signals?.expert_quote_or_verdict ||
      eeat.experience_angle ||
      eeat.media_recommendations ||
      eeat.anti_cannibalization_note ||
      eeat.freshness_update_note ||
      (Array.isArray(eeat.internal_link_topics) && eeat.internal_link_topics.length > 0) ||
      (Array.isArray(eeat.store_products) && eeat.store_products.length > 0) ||
      (Array.isArray(eeat.store_internal_links) && eeat.store_internal_links.length > 0)
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="SEO & GEO Content Brief"
      primaryAction={{
        content: "Use in Content Studio",
        icon: ExternalIcon,
        loading,
        onAction: () => onUseInStudio && onUseInStudio(brief),
      }}
      secondaryActions={[
        {
          content: copied ? "Copied JSON!" : "Copy JSON",
          icon: copied ? CheckIcon : ClipboardIcon,
          onAction: handleCopyJson,
        },
        {
          content: "Close",
          onAction: onClose,
        },
      ]}
      size="large"
    >
      <Modal.Section>
        <BlockStack gap="400">
          {/* Card 1: Topic Overview & Secondary Keywords */}
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="start" gap="300" wrap>
                <BlockStack gap="100">
                  <span style={{ ...labelStyle, marginBottom: 0 }}>Primary Target Keyword</span>
                  <Text variant="headingLg" as="h3" fontWeight="bold">
                    {brief.primary_keyword}
                  </Text>
                </BlockStack>
                <InlineStack gap="150" blockAlign="center">
                  <Badge tone={getIntentTone(brief.dominant_intent)}>
                    {`${brief.dominant_intent || "Informational"} Intent`}
                  </Badge>
                  <Badge tone={getFunnelTone(brief.funnel_stage)}>
                    {brief.funnel_stage || "TOFU"}
                  </Badge>
                </InlineStack>
              </InlineStack>

              {Array.isArray(brief.secondary_keywords) && brief.secondary_keywords.length > 0 && (
                <div>
                  <span style={labelStyle}>Secondary Keywords (Cluster &amp; Fan-Out)</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {brief.secondary_keywords.map((sec, idx) => (
                      <span key={idx} style={tagPillStyle}>
                        {typeof sec === "string" ? sec : sec?.keyword || String(sec)}
                      </span>
                    ))}
                  </div>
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
                    {brief.recommended_content_type || "Informational"}
                  </Text>
                </div>
                <div style={subTileStyle}>
                  <span style={labelStyle}>Tone &amp; Style</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {`${brief.recommended_tone || "Authoritative"} · ${
                      brief.recommended_style || "Informative"
                    }`}
                  </Text>
                </div>
                <div style={subTileStyle}>
                  <span style={labelStyle}>Reading Depth</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {brief.recommended_complexity || "Default"}
                  </Text>
                </div>
                <div style={subTileStyle}>
                  <span style={labelStyle}>Target Length</span>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {`~${brief.target_word_count || 1800} words`}
                  </Text>
                </div>
              </div>

              {/* Audience & CTA balanced 2-column row */}
              {(brief.target_audience || brief.suggested_cta) && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {brief.target_audience && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Target Audience Persona</span>
                      <Text variant="bodySm">{brief.target_audience}</Text>
                    </div>
                  )}
                  {brief.suggested_cta && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Recommended Call to Action (CTA)</span>
                      <Text variant="bodySm" fontWeight="medium">
                        {`"${brief.suggested_cta}"`}
                      </Text>
                    </div>
                  )}
                </div>
              )}

              {brief.seo_meta && (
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
                      <BlockStack gap="100">
                        <InlineStack align="space-between" blockAlign="center" gap="200" wrap>
                          <span
                            style={{
                              fontSize: "16px",
                              fontWeight: 600,
                              color: "#1a0dab",
                              lineHeight: "22px",
                            }}
                          >
                            {brief.seo_meta.seo_title || brief.primary_keyword}
                          </span>
                          {brief.seo_meta.seo_title && (
                            <Badge
                              tone={
                                brief.seo_meta.seo_title.length <= 55 ? "success" : "attention"
                              }
                            >
                              {`${brief.seo_meta.seo_title.length}/52 chars`}
                            </Badge>
                          )}
                        </InlineStack>

                        {brief.seo_meta.url_slug && (
                          <span style={{ fontSize: "12.5px", color: "#006621", fontWeight: 500 }}>
                            {`/blogs/news/${brief.seo_meta.url_slug}`}
                          </span>
                        )}

                        {brief.seo_meta.meta_description && (
                          <InlineStack
                            align="space-between"
                            blockAlign="start"
                            gap="200"
                            wrap={false}
                          >
                            <span
                              style={{
                                fontSize: "13px",
                                color: "#4d5156",
                                lineHeight: "19px",
                              }}
                            >
                              {brief.seo_meta.meta_description}
                            </span>
                            <Badge
                              tone={
                                brief.seo_meta.meta_description.length <= 160
                                  ? "success"
                                  : "attention"
                              }
                            >
                              {`${brief.seo_meta.meta_description.length}/158`}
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
                    {brief.seo_meta.h1_title && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>
                          {`Post Title · H1 (${brief.seo_meta.h1_title.length}/70)`}
                        </span>
                        <Text variant="bodySm" fontWeight="medium">
                          {brief.seo_meta.h1_title}
                        </Text>
                      </div>
                    )}
                    {brief.excerpt && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>Article Excerpt</span>
                        <Text variant="bodySm">{brief.excerpt}</Text>
                      </div>
                    )}
                    {brief.seo_meta.image_alt_text && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>Featured Image Alt Text</span>
                        <Text variant="bodySm">{brief.seo_meta.image_alt_text}</Text>
                      </div>
                    )}
                    {brief.featured_image_prompt && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>AI Hero Visual Prompt</span>
                        <Text variant="bodySm" tone="subdued">
                          {brief.featured_image_prompt}
                        </Text>
                      </div>
                    )}
                  </div>
                </>
              )}
            </BlockStack>
          </Card>

          {/* Card 3: Evidence & Talking Points */}
          {Array.isArray(brief.key_talking_points) && brief.key_talking_points.length > 0 && (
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
                      {`${verificationSummary.unverified_count} point(s) include metrics or claims that did not match the linked source — verify before publishing.`}
                    </Text>
                  </Banner>
                )}

                <BlockStack gap="200">
                  {brief.key_talking_points.map((pointItem, idx) => {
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
                          <Text variant="bodyMd">{pointText}</Text>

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
                </BlockStack>
              </BlockStack>
            </Card>
          )}

          {/* Card 4: GEO Blueprint & Writer Guidelines */}
          {brief.geo_blueprint && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap>
                  <Text variant="headingSm" as="h4">
                    GEO Blueprint (AI Search &amp; Schema Plan)
                  </Text>
                  <span style={tagPillStyle}>Answer Block · Table · FAQ</span>
                </InlineStack>

                {brief.geo_blueprint.answer_block_focus && (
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
                    <Text variant="bodySm">{brief.geo_blueprint.answer_block_focus}</Text>
                  </div>
                )}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {brief.geo_blueprint.comparison_table_idea && (
                    <div style={subTileStyle}>
                      <span style={labelStyle}>Comparison Table Idea</span>
                      <Text variant="bodySm">{brief.geo_blueprint.comparison_table_idea}</Text>
                    </div>
                  )}

                  {Array.isArray(brief.geo_blueprint.faq_questions) &&
                    brief.geo_blueprint.faq_questions.length > 0 && (
                      <div style={subTileStyle}>
                        <span style={labelStyle}>Target FAQ Questions</span>
                        <BlockStack gap="100">
                          {brief.geo_blueprint.faq_questions.map((faq, idx) => (
                            <Text key={idx} variant="bodySm">
                              {`${idx + 1}. ${
                                typeof faq === "string" ? faq : JSON.stringify(faq)
                              }`}
                            </Text>
                          ))}
                        </BlockStack>
                      </div>
                    )}
                </div>

                {Array.isArray(brief.princeton_geo_signals?.domain_technical_terms) &&
                  brief.princeton_geo_signals.domain_technical_terms.length > 0 && (
                    <div>
                      <span style={labelStyle}>Domain Technical Terms</span>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {brief.princeton_geo_signals.domain_technical_terms.map((term, idx) => (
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
                        {brief.princeton_geo_signals?.expert_quote_or_verdict && (
                          <div style={subTileStyle}>
                            <span style={labelStyle}>Authoritative Insight</span>
                            <Text variant="bodySm">
                              {brief.princeton_geo_signals.expert_quote_or_verdict}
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
