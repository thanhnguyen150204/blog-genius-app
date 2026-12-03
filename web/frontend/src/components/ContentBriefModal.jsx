import React, { useState } from "react";
import {
  Modal,
  BlockStack,
  InlineStack,
  Text,
  Badge,
  Card,
  Box,
  Banner,
  List,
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
        return "magic";
      case "informational":
        return "info";
      case "navigational":
        return "warning";
      default:
        return "subdued";
    }
  };

  const getFunnelTone = (funnel) => {
    switch (funnel?.toUpperCase()) {
      case "BOFU":
        return "critical";
      case "MOFU":
        return "attention";
      case "TOFU":
        return "info";
      default:
        return "subdued";
    }
  };

  const getEvidenceBadge = (item) => {
    if (!item || typeof item === "string") return null;
    if (item.verification_status === "verified") {
      return { tone: "success", label: "Verified Source" };
    }
    if (item.verification_status === "unverified") {
      return { tone: "warning", label: "Needs Review" };
    }
    return { tone: "info", label: "Guideline" };
  };

  const verificationSummary = brief.verification_summary;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="SEO & GEO Content Brief"
      primaryAction={{
        content: "Use in Content Studio",
        icon: ExternalIcon,
        loading: loading,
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
          {/* Header Overview Card */}
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center" wrap={false}>
                <BlockStack gap="100">
                  <Text variant="bodySm" tone="subdued">
                    PRIMARY TARGET KEYWORD
                  </Text>
                  <Text variant="headingLg" as="h3" fontWeight="bold">
                    {brief.primary_keyword}
                  </Text>
                </BlockStack>
                <InlineStack gap="200" blockAlign="center">
                  <Badge tone={getIntentTone(brief.dominant_intent)}>
                    {brief.dominant_intent || "Informational"} Intent
                  </Badge>
                  <Badge tone={getFunnelTone(brief.funnel_stage)}>
                    {brief.funnel_stage || "TOFU"}
                  </Badge>
                </InlineStack>
              </InlineStack>

              {Array.isArray(brief.secondary_keywords) && brief.secondary_keywords.length > 0 && (
                <BlockStack gap="150">
                  <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                    Secondary Keywords:
                  </Text>
                  <InlineStack gap="150" wrap>
                    {brief.secondary_keywords.map((sec, idx) => (
                      <Badge key={idx} tone="info">
                        {typeof sec === "string" ? sec : sec?.keyword || String(sec)}
                      </Badge>
                    ))}
                  </InlineStack>
                </BlockStack>
              )}
              {Array.isArray(brief.eeat_and_media_plan?.cannibalization_matches) &&
                brief.eeat_and_media_plan.cannibalization_matches.length > 0 && (
                  <Banner tone="warning">
                    <Text variant="bodySm">
                      {`Overlapping store post(s) detected (${brief.eeat_and_media_plan.cannibalization_matches
                        .map((m) => `"${m.title}"`)
                        .join(", ")}). Differentiate this article's angle or update the existing post to avoid cannibalization.`}
                    </Text>
                  </Banner>
                )}
            </BlockStack>
          </Card>

          {/* Strategy, Audience & Google SERP Metadata */}
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center" wrap>
                <Text variant="headingSm" as="h4">
                  Strategy &amp; SEO Search Preview
                </Text>
                {brief.eeat_and_media_plan?.recommended_author?.name && (
                  <Badge tone="success">
                    {`Author: ${brief.eeat_and_media_plan.recommended_author.name}`}
                  </Badge>
                )}
              </InlineStack>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "12px",
                }}
              >
                <Box padding="200" background="bg-surface-secondary" borderRadius="200">
                  <Text variant="bodyXs" tone="subdued">RECOMMENDED CONTENT TYPE</Text>
                  <Text variant="bodyMd" fontWeight="semibold">{brief.recommended_content_type || "Informational"}</Text>
                </Box>
                <Box padding="200" background="bg-surface-secondary" borderRadius="200">
                  <Text variant="bodyXs" tone="subdued">WRITING TONE & STYLE</Text>
                  <Text variant="bodyMd" fontWeight="semibold">
                    {brief.recommended_tone || "Authoritative"} ({brief.recommended_style || "Informative"})
                  </Text>
                </Box>
                <Box padding="200" background="bg-surface-secondary" borderRadius="200">
                  <Text variant="bodyXs" tone="subdued">TARGET WORD COUNT</Text>
                  <Text variant="bodyMd" fontWeight="semibold">{brief.target_word_count || 1800} words</Text>
                </Box>
              </div>

              {brief.target_audience && (
                <BlockStack gap="100">
                  <Text variant="bodySm" fontWeight="semibold" tone="subdued">Target Audience Persona:</Text>
                  <Text variant="bodyMd">{brief.target_audience}</Text>
                </BlockStack>
              )}

              {brief.seo_meta && (
                <>
                  <Divider />
                  <BlockStack gap="200">
                    <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                      Pre-filled SEO Metadata (Syncs to Content Studio)
                    </Text>
                    <div
                      style={{
                        border: "1px solid #e4e4e7",
                        borderRadius: "8px",
                        padding: "12px 14px",
                        backgroundColor: "#fafafa",
                      }}
                    >
                      <BlockStack gap="150">
                        <InlineStack align="space-between" blockAlign="center" wrap>
                          <Text variant="bodyMd" fontWeight="bold" tone="magic">
                            {brief.seo_meta.seo_title || brief.primary_keyword}
                          </Text>
                          {brief.seo_meta.seo_title && (
                            <Badge tone={brief.seo_meta.seo_title.length <= 55 ? "success" : "attention"}>
                              {`Title ${brief.seo_meta.seo_title.length}/52 chars`}
                            </Badge>
                          )}
                        </InlineStack>
                        {brief.seo_meta.url_slug && (
                          <Text variant="bodyXs" tone="success">
                            {`/blogs/news/${brief.seo_meta.url_slug}`}
                          </Text>
                        )}
                        {brief.seo_meta.meta_description && (
                          <InlineStack align="space-between" blockAlign="start" gap="200" wrap={false}>
                            <Text variant="bodySm" tone="subdued">
                              {brief.seo_meta.meta_description}
                            </Text>
                            <Badge tone={brief.seo_meta.meta_description.length <= 160 ? "success" : "attention"}>
                              {`${brief.seo_meta.meta_description.length}/158`}
                            </Badge>
                          </InlineStack>
                        )}
                        <InlineStack gap="300" wrap>
                          {brief.seo_meta.h1_title && (
                            <Text variant="bodyXs" tone="subdued">
                              <strong>H1:</strong> {brief.seo_meta.h1_title} ({brief.seo_meta.h1_title.length}/70)
                            </Text>
                          )}
                          {brief.seo_meta.image_alt_text && (
                            <Text variant="bodyXs" tone="subdued">
                              <strong>Image Alt:</strong> {brief.seo_meta.image_alt_text}
                            </Text>
                          )}
                        </InlineStack>
                      </BlockStack>
                    </div>
                  </BlockStack>
                </>
              )}
            </BlockStack>
          </Card>

          {/* Key Talking Points (E-E-A-T Backed) */}
          {Array.isArray(brief.key_talking_points) && brief.key_talking_points.length > 0 && (
            <Card>
              <BlockStack gap="250">
                <InlineStack align="space-between" blockAlign="center" wrap>
                  <Text variant="headingSm" as="h4">
                    Key Talking Points (E-E-A-T Backed)
                  </Text>
                  <InlineStack gap="150" blockAlign="center">
                    {verificationSummary ? (
                      <>
                        {verificationSummary.verified_count > 0 && (
                          <Badge tone="success">
                            {verificationSummary.verified_count} Verified Source(s)
                          </Badge>
                        )}
                        {verificationSummary.unverified_count > 0 && (
                          <Badge tone="warning">
                            {verificationSummary.unverified_count} Needs Review
                          </Badge>
                        )}
                      </>
                    ) : (
                      <Badge tone="magic">Citations & Data</Badge>
                    )}
                  </InlineStack>
                </InlineStack>

                {verificationSummary?.unverified_count > 0 && (
                  <Banner tone="warning">
                    <Text variant="bodySm">
                      {`Có ${verificationSummary.unverified_count} ý chứa số liệu/dẫn chứng chưa khớp nguồn xác thực — vui lòng kiểm tra lại trước khi xuất bản.`}
                    </Text>
                  </Banner>
                )}

                <List type="bullet">
                  {brief.key_talking_points.map((pointItem, idx) => {
                    const isString = typeof pointItem === "string";
                    const pointText = isString ? pointItem : pointItem?.point || "";
                    const badgeInfo = getEvidenceBadge(pointItem);
                    const sourceUrl = !isString ? pointItem?.source_url : null;
                    const sourceTitle = !isString ? pointItem?.source_title : null;
                    const sourceDomain = !isString ? pointItem?.source_domain : null;
                    const isUnverified = !isString && pointItem?.verification_status === "unverified";

                    return (
                      <List.Item key={idx}>
                        <BlockStack gap="100">
                          <InlineStack gap="150" blockAlign="center" wrap>
                            {badgeInfo && <Badge tone={badgeInfo.tone}>{badgeInfo.label}</Badge>}
                            {sourceUrl && (
                              <a
                                href={sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  fontSize: "12.5px",
                                  color: "#005bd3",
                                  fontWeight: 500,
                                  textDecoration: "underline",
                                }}
                              >
                                {sourceTitle || sourceDomain || sourceUrl}
                              </a>
                            )}
                          </InlineStack>
                          <Text variant="bodyMd">{pointText}</Text>
                          {isUnverified && pointItem?.verification_note && (
                            <Text variant="bodyXs" tone="caution">
                              {pointItem.verification_note}
                            </Text>
                          )}
                        </BlockStack>
                      </List.Item>
                    );
                  })}
                </List>
              </BlockStack>
            </Card>
          )}

          {/* GEO Blueprint Card */}
          {brief.geo_blueprint && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="150" blockAlign="center">
                    <span style={{ fontSize: "18px" }}>🤖</span>
                    <Text variant="headingSm" as="h4">
                      GEO Blueprint (Generative Engine Optimization)
                    </Text>
                  </InlineStack>
                  <Badge tone="magic">AI Overviews Ready</Badge>
                </InlineStack>

                <Banner tone="info">
                  <BlockStack gap="150">
                    <Text variant="bodySm" fontWeight="bold">
                      Answer Block Focus (Recommended for Direct Snippet Extraction):
                    </Text>
                    <Text variant="bodySm">
                      {brief.geo_blueprint.answer_block_focus}
                    </Text>
                  </BlockStack>
                </Banner>

                {brief.geo_blueprint.comparison_table_idea && (
                  <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="100">
                      <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                        Structured Comparison Table Idea:
                      </Text>
                      <Text variant="bodyMd">
                        {brief.geo_blueprint.comparison_table_idea}
                      </Text>
                    </BlockStack>
                  </Box>
                )}

                {Array.isArray(brief.geo_blueprint.faq_questions) && brief.geo_blueprint.faq_questions.length > 0 && (
                  <BlockStack gap="150">
                    <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                      FAQ Questions for Schema Markup:
                    </Text>
                    <List type="number">
                      {brief.geo_blueprint.faq_questions.map((faq, idx) => (
                        <List.Item key={idx}>
                          <Text variant="bodyMd">{typeof faq === "string" ? faq : JSON.stringify(faq)}</Text>
                        </List.Item>
                      ))}
                    </List>
                  </BlockStack>
                )}

                {Array.isArray(brief.princeton_geo_signals?.domain_technical_terms) &&
                  brief.princeton_geo_signals.domain_technical_terms.length > 0 && (
                    <BlockStack gap="100">
                      <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                        Key Domain Terms:
                      </Text>
                      <InlineStack gap="150" wrap>
                        {brief.princeton_geo_signals.domain_technical_terms.map((term, idx) => (
                          <Badge key={idx} tone="info">
                            {term}
                          </Badge>
                        ))}
                      </InlineStack>
                    </BlockStack>
                  )}

                {(brief.princeton_geo_signals?.expert_quote_or_verdict ||
                  brief.eeat_and_media_plan?.experience_angle ||
                  brief.eeat_and_media_plan?.media_recommendations ||
                  (Array.isArray(brief.eeat_and_media_plan?.internal_link_topics) &&
                    brief.eeat_and_media_plan.internal_link_topics.length > 0)) && (
                  <BlockStack gap="200">
                    <InlineStack align="start">
                      <Button
                        variant="plain"
                        icon={showWriterNotes ? ChevronUpIcon : ChevronDownIcon}
                        onClick={() => setShowWriterNotes((prev) => !prev)}
                      >
                        {showWriterNotes
                          ? "Hide AI Writer & E-E-A-T Guidelines"
                          : "View AI Writer & E-E-A-T Guidelines (sent to Studio)"}
                      </Button>
                    </InlineStack>

                    <Collapsible open={showWriterNotes} id="brief-writer-notes">
                      <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                        <BlockStack gap="200">
                          {brief.princeton_geo_signals?.expert_quote_or_verdict && (
                            <BlockStack gap="050">
                              <Text variant="bodyXs" tone="subdued">AUTHORITATIVE INSIGHT</Text>
                              <Text variant="bodySm">
                                {brief.princeton_geo_signals.expert_quote_or_verdict}
                              </Text>
                            </BlockStack>
                          )}
                          {brief.eeat_and_media_plan?.experience_angle && (
                            <BlockStack gap="050">
                              <Text variant="bodyXs" tone="subdued">FIRST-HAND EXPERIENCE ANGLE</Text>
                              <Text variant="bodySm">{brief.eeat_and_media_plan.experience_angle}</Text>
                            </BlockStack>
                          )}
                          {brief.eeat_and_media_plan?.media_recommendations && (
                            <BlockStack gap="050">
                              <Text variant="bodyXs" tone="subdued">MEDIA &amp; CORE WEB VITALS GUIDANCE</Text>
                              <Text variant="bodySm">{brief.eeat_and_media_plan.media_recommendations}</Text>
                            </BlockStack>
                          )}
                          {Array.isArray(brief.eeat_and_media_plan?.internal_link_topics) &&
                            brief.eeat_and_media_plan.internal_link_topics.length > 0 && (
                              <BlockStack gap="050">
                                <Text variant="bodyXs" tone="subdued">INTERNAL LINK TARGETS</Text>
                                <List type="bullet">
                                  {brief.eeat_and_media_plan.internal_link_topics.map((lnk, idx) => (
                                    <List.Item key={idx}>
                                      <Text variant="bodySm">{lnk}</Text>
                                    </List.Item>
                                  ))}
                                </List>
                              </BlockStack>
                            )}
                          {brief.eeat_and_media_plan?.anti_cannibalization_note && (
                            <Text variant="bodyXs" tone="subdued">
                              {brief.eeat_and_media_plan.anti_cannibalization_note}
                            </Text>
                          )}
                          {brief.eeat_and_media_plan?.freshness_update_note && (
                            <BlockStack gap="050">
                              <Text variant="bodyXs" tone="subdued">CONTENT FRESHNESS &amp; QUALITY</Text>
                              <Text variant="bodySm">{brief.eeat_and_media_plan.freshness_update_note}</Text>
                            </BlockStack>
                          )}
                        </BlockStack>
                      </Box>
                    </Collapsible>
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          )}

          {/* Suggested Call-to-Action */}
          {brief.suggested_cta && (
            <Card>
              <BlockStack gap="150">
                <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                  RECOMMENDED CALL TO ACTION (CTA)
                </Text>
                <Box padding="200" background="bg-surface-brand-subdued" borderRadius="150">
                  <Text variant="bodyMd" fontWeight="semibold" tone="brand">
                    "{brief.suggested_cta}"
                  </Text>
                </Box>
              </BlockStack>
            </Card>
          )}
        </BlockStack>
      </Modal.Section>
    </Modal>
  );
}
export default ContentBriefModal;
