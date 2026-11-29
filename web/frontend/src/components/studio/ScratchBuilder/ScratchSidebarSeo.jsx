import { useState, useMemo, useCallback } from "react";
import {
  Card,
  BlockStack,
  InlineStack,
  InlineGrid,
  Text,
  Button,
  Select,
  TextField,
  Banner,
  Collapsible,
} from "@shopify/polaris";
import { LanguageTranslateIcon, RefreshIcon, MagicIcon } from "@shopify/polaris-icons";
import { AuditChecklistView } from "../../audit/AuditChecklistView";
import { applySeoQuickFix, isAutoFixableRule } from "../../../utils/seoQuickFixer";

const ScoreGaugeCard = ({
  title,
  shortLabel,
  score = 0,
  issueCount = 0,
  active = false,
  onClick,
}) => {
  const radius = 40;
  const strokeWidth = 9;
  const circumference = 2 * Math.PI * radius;
  const arcLength = (270 / 360) * circumference;
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const progressOffset = arcLength - (safeScore / 100) * arcLength;
  const color = safeScore >= 80 ? "#16a34a" : safeScore >= 50 ? "#f59e0b" : "#ef4444";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        width: "100%",
        backgroundColor: active ? "#ffffff" : "#f9fafb",
        border: active ? "1px solid #111827" : "1px solid #e5e7eb",
        borderRadius: "10px",
        padding: "10px 6px 9px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        cursor: "pointer",
        outline: "none",
        transition: "border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease",
        boxShadow: active ? "0 1px 3px rgba(0, 0, 0, 0.08)" : "none",
      }}
    >
      <Text as="span" variant="bodySm" fontWeight="semibold" tone="subdued">
        {title}
      </Text>

      <div style={{ position: "relative", width: "96px", height: "90px" }}>
        <svg
          width="96"
          height="90"
          viewBox="0 0 100 100"
          style={{ transform: "rotate(135deg)", overflow: "visible" }}
        >
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="transparent"
            stroke="#e4e4e7"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="transparent"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={progressOffset}
            strokeLinecap="round"
            style={{
              transition: "stroke-dashoffset 0.45s ease, stroke 0.25s ease",
            }}
          />
        </svg>

        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            paddingTop: "4px",
          }}
        >
          <span
            style={{
              fontSize: "10.5px",
              fontWeight: 600,
              color: "#71717a",
              marginBottom: "1px",
            }}
          >
            {shortLabel}
          </span>
          <span
            style={{
              fontSize: "22px",
              fontWeight: 800,
              color: "#18181b",
              lineHeight: "1",
            }}
          >
            {safeScore}
          </span>
        </div>
      </div>

      <Text
        as="span"
        variant="bodySm"
        fontWeight="medium"
        tone={issueCount > 0 ? "critical" : "success"}
      >
        {issueCount > 0
          ? `${issueCount} ${issueCount === 1 ? "issue" : "issues"}`
          : "All passed"}
      </Text>
    </button>
  );
};

export function ScratchSidebarSeo({
  postData,
  blocks = [],
  onUpdatePostData,
  onAuditPersisted,
  onApplyQuickFix,
}) {
  const [activeTab, setActiveTab] = useState("seo"); // "seo" | "geo"
  const [isScanning, setIsScanning] = useState(false);
  const [fixingKey, setFixingKey] = useState(null);
  const [scanError, setScanError] = useState(null);
  const [scanNotice, setScanNotice] = useState(null);
  const [fixBanner, setFixBanner] = useState(null);
  const [customScanUrl, setCustomScanUrl] = useState(postData.liveUrl || "");
  const [showLiveUrlInput, setShowLiveUrlInput] = useState(false);
  const [serverAudit, setServerAudit] = useState(() => postData?.lastAudit || null);

  // Real-time local preview before/between server scans
  const localPreview = useMemo(() => {
    const title = postData.seoTitle || postData.title || "";
    const titleLength = title.trim().length;
    const metaDesc = postData.metaDescription || "";
    const metaDescLength = metaDesc.trim().length;
    const hasImage = Boolean(postData.featuredImage);
    const hasImageAlt = Boolean(postData.imageAlt?.trim());
    const hasKeyword = Boolean(postData.keyword?.trim());
    const hasHandle = Boolean(postData.handle?.trim());
    const hasH1 =
      blocks.some((b) => b.type === "heading" && b.level === "h1") ||
      titleLength > 0;
    const hasH2 = blocks.some(
      (b) => b.type === "heading" && (b.level === "h2" || !b.level)
    );
    const wordCount = blocks.reduce((acc, b) => {
      const txt = [b.text, b.title, b.question, b.answer]
        .filter(Boolean)
        .join(" ")
        .trim();
      return acc + (txt ? txt.split(/\s+/).filter(Boolean).length : 0);
    }, 0);

    const hasExternalLink = blocks.some(
      (b) =>
        (b.text && (b.text.includes("http://") || b.text.includes("https://"))) ||
        (b.url && /^https?:\/\/.+/.test(b.url))
    );
    const hasInternalLinks =
      Array.isArray(postData.internalLinks) && postData.internalLinks.length > 0;
    const hasAnswerBlock =
      blocks.some((b) => b.type === "answer-block") ||
      Boolean(postData.hasAnswerBlock);
    const hasFaq =
      blocks.some((b) => b.type === "faq" || b.type === "faq-accordion") ||
      Boolean(postData.hasFaqSchema);
    const hasTableOrList = blocks.some(
      (b) => b.type === "table" || b.type === "list"
    );
    const hasAuthor = Boolean(
      postData.author && postData.author !== "Default (Store Default)"
    );

    const seoItems = [
      {
        key: "page_title",
        label: "Meta title",
        bucket: "common",
        lostScore: 12,
        passed: titleLength >= 30 && titleLength <= 60,
        message:
          titleLength >= 30 && titleLength <= 60
            ? `Optimal length (${titleLength} chars)`
            : titleLength === 0
            ? "Missing meta title"
            : titleLength < 30
            ? `Too short (${titleLength} chars, min 30)`
            : `Too long (${titleLength} chars, max 60)`,
        hint: "Keep your <title> between 30 and 60 characters for optimal SERP display.",
      },
      {
        key: "page_description",
        label: "Meta description",
        bucket: "common",
        lostScore: 8,
        passed: metaDescLength >= 70 && metaDescLength <= 160,
        message:
          metaDescLength >= 70 && metaDescLength <= 160
            ? `Optimal length (${metaDescLength} chars)`
            : metaDescLength === 0
            ? "Missing meta description"
            : metaDescLength < 70
            ? `Too short (${metaDescLength} chars, min 70)`
            : `Too long (${metaDescLength} chars, max 160)`,
        hint: "Provide a meta description between 70 and 160 characters.",
      },
      {
        key: "page_h1",
        label: "H1 heading",
        bucket: "common",
        lostScore: 10,
        passed: hasH1,
        message: hasH1 ? "H1 heading present" : "Missing H1 heading",
        hint: "Include exactly one clear H1 heading representing the article topic.",
      },
      {
        key: "page_heading",
        label: "Heading structure",
        bucket: "other",
        lostScore: 5,
        passed: hasH2,
        message: hasH2 ? "Subheadings (H2/H3) present" : "Add H2 section headings",
        hint: "Break content into logical H2/H3 subheadings.",
      },
      {
        key: "wordCount",
        label: "Word count",
        bucket: "other",
        lostScore: 7,
        passed: wordCount >= 300,
        message:
          wordCount >= 300
            ? `Good depth (${wordCount} words)`
            : `Thin content (${wordCount} words, target >= 300)`,
        hint: "Aim for at least 300–600+ words of helpful content.",
      },
      {
        key: "page_image",
        label: "Image alt attributes",
        bucket: "common",
        lostScore: 6,
        passed: !hasImage || hasImageAlt,
        message: !hasImage
          ? "No featured image set"
          : hasImageAlt
          ? "Featured image alt text populated"
          : "Featured image alt text missing",
        hint: "Add descriptive alt text to all images.",
      },
      {
        key: "page_url",
        label: "URL handle",
        bucket: "other",
        lostScore: 4,
        passed: hasHandle && !/[A-Z_\s]/.test(postData.handle || ""),
        message: hasHandle ? "Clean hyphenated URL handle" : "Set custom URL slug",
        hint: "Use lowercase, hyphen-separated handles.",
      },
      {
        key: "page_internal_link",
        label: "Internal links",
        bucket: "other",
        lostScore: 5,
        passed: hasInternalLinks,
        message: hasInternalLinks ? "Internal links configured" : "Add internal links",
        hint: "Link to related store products or blog posts.",
      },
      {
        key: "page_external_link",
        label: "External citations",
        bucket: "other",
        lostScore: 3,
        passed: hasExternalLink,
        message: hasExternalLink
          ? "External link found"
          : "No external citation links found",
        hint: "Cite authoritative external sources where relevant.",
      },
      {
        key: "keyword_optimization",
        label: "Focus keyword",
        bucket: "other",
        lostScore: 5,
        passed: hasKeyword,
        message: hasKeyword
          ? `Target keyword: "${postData.keyword}"`
          : "No focus keyword set",
        hint: "Set a primary focus keyword and include it in title, H1, and intro.",
      },
    ];

    const totalLost = seoItems.reduce(
      (sum, item) => sum + (item.passed ? 0 : item.lostScore),
      0
    );
    const seoScore = Math.max(0, 100 - totalLost);

    const geoItems = [
      {
        key: "articleSchema",
        label: "Article Schema",
        targetType: "both",
        bucket: "common",
        weight: 20,
        passed: titleLength > 0,
        message: titleLength > 0 ? "BlogPosting JSON-LD ready" : "Add title for Article Schema",
        hint: "Article structured data helps AI engines parse title, author, and dates.",
      },
      {
        key: "faqSchema",
        label: "FAQ Schema",
        bucket: "common",
        weight: 25,
        passed: hasFaq,
        message: hasFaq ? "FAQPage structured data ready" : "Missing FAQ block / FAQPage schema",
        hint: "Add an FAQ Accordion block for direct AI Q&A extraction.",
      },
      {
        key: "summaryBlock",
        label: "Summary / Answer Block",
        bucket: "other",
        weight: 20,
        passed: hasAnswerBlock,
        message: hasAnswerBlock
          ? "Direct Answer summary block present"
          : "Missing summary block near top of post",
        hint: "Add a concise 2–3 sentence Answer Block for AI overviews.",
      },
      {
        key: "geoContentTypes",
        label: "GEO Content Types (Tables & Lists)",
        bucket: "other",
        weight: 20,
        passed: hasTableOrList,
        message: hasTableOrList
          ? "Tables or structured lists present"
          : "Add comparison tables or bullet lists",
        hint: "Tables and lists improve LLM fact extraction accuracy.",
      },
      {
        key: "author_eeat_signals",
        label: "Author E-E-A-T Attribution",
        bucket: "other",
        weight: 15,
        passed: hasAuthor,
        message: hasAuthor ? `Credited author: ${postData.author}` : "Set specific verified author",
        hint: "Assign a real author name to strengthen E-E-A-T trust signals.",
      },
    ];

    const maxGeoW = geoItems.reduce((s, c) => s + c.weight, 0);
    const gotGeoW = geoItems.reduce((s, c) => s + (c.passed ? c.weight : 0), 0);
    const geoScore = maxGeoW > 0 ? Math.round((gotGeoW / maxGeoW) * 100) : 100;

    return {
      seo: {
        score: seoScore,
        checklist: {
          common: seoItems.filter((i) => !i.passed && i.bucket === "common"),
          other: seoItems.filter((i) => !i.passed && i.bucket === "other"),
          good: seoItems.filter((i) => i.passed),
        },
      },
      geo: {
        score: geoScore,
        checklist: {
          common: geoItems.filter((i) => !i.passed && i.bucket === "common"),
          other: geoItems.filter((i) => !i.passed && i.bucket === "other"),
          good: geoItems.filter((i) => i.passed),
        },
      },
    };
  }, [postData, blocks]);

  const activeAudit = serverAudit || localPreview;
  const seoChecklist = activeAudit.seo.checklist;
  const geoChecklist = activeAudit.geo.checklist;
  const seoIssueCount =
    (seoChecklist?.common?.length || 0) + (seoChecklist?.other?.length || 0);
  const geoIssueCount =
    (geoChecklist?.common?.length || 0) + (geoChecklist?.other?.length || 0);
  const currentChecklist =
    activeTab === "seo" ? seoChecklist : geoChecklist;

  const handleRunScan = useCallback(
    async ({
      overridePostData = null,
      overrideBlocks = null,
      preferDraft = false,
    } = {}) => {
      setIsScanning(true);
      setScanError(null);
      setScanNotice(null);
      try {
        const effectivePostData = overridePostData || postData;
        const effectiveBlocks = overrideBlocks || blocks;
        const targetUrl = preferDraft ? "" : customScanUrl.trim();
        const response = await fetch("/api/audit/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: targetUrl || undefined,
            postData: effectivePostData,
            blocks: effectiveBlocks,
            focusKeyword: effectivePostData.keyword || "",
            blogId: effectivePostData.id || null,
            shopifyArticleId: effectivePostData.shopifyArticleId || null,
            pageType: effectivePostData.pageType || "blog",
            scoringMode: "full",
            includeBrokenLinks: Boolean(targetUrl),
          }),
        });

        const rawText = await response.text();
        let data = {};
        if (rawText) {
          try {
            data = JSON.parse(rawText);
          } catch {
            data = { message: rawText };
          }
        }
        if (!response.ok) {
          throw new Error(
            data?.message ||
              (response.status >= 500
                ? `Backend server unavailable or restarting (HTTP ${response.status}). Please retry in a second.`
                : `HTTP ${response.status}`)
          );
        }
        if (data.blocked) {
          setScanError(
            data.blockReason || "Target URL is blocked or password-protected."
          );
          return;
        }

        setServerAudit(data);
        const auditPatch = {
          ...(data.persistedBlogId ? { id: data.persistedBlogId } : {}),
          seoScore: data.seo?.score,
          geoScore: data.geo?.score,
          lastAudit: data,
          lastAuditedAt: data.scannedAt || new Date().toISOString(),
          ...(targetUrl ? { liveUrl: targetUrl } : {}),
        };
        if (onAuditPersisted) {
          onAuditPersisted(auditPatch);
        } else if (onUpdatePostData) {
          onUpdatePostData(auditPatch);
        }
        if (data.fallbackNote) {
          setScanNotice(data.fallbackNote);
        }
      } catch (err) {
        setScanError(err.message || "Failed to scan SEO & GEO.");
      } finally {
        setIsScanning(false);
      }
    },
    [customScanUrl, postData, blocks, onAuditPersisted, onUpdatePostData]
  );

  const handleQuickFixItem = useCallback(
    async (item) => {
      const ruleKey = item?.key || item?.id;
      if (!ruleKey) return;
      setFixingKey(ruleKey);
      setFixBanner(null);
      try {
        const result = applySeoQuickFix(ruleKey, postData, blocks);
        if (!result) return;

        const mergedPostData = {
          ...postData,
          ...(result.patchPostData || {}),
        };
        const mergedBlocks = result.nextBlocks || blocks;

        if (onApplyQuickFix) {
          onApplyQuickFix({
            patchPostData: result.patchPostData,
            nextBlocks: result.nextBlocks,
          });
        } else if (result.patchPostData && onUpdatePostData) {
          onUpdatePostData(result.patchPostData);
        }

        setFixBanner(result.message || `Applied quick fix for ${item.label || ruleKey}.`);
        await handleRunScan({
          overridePostData: mergedPostData,
          overrideBlocks: mergedBlocks,
          preferDraft: true,
        });
      } finally {
        setFixingKey(null);
      }
    },
    [postData, blocks, onApplyQuickFix, onUpdatePostData, handleRunScan]
  );

  const fixableActiveItems = useMemo(() => {
    const failed = [
      ...(currentChecklist?.common || []),
      ...(currentChecklist?.other || []),
    ];
    return failed.filter((it) => isAutoFixableRule(it.key || it.id));
  }, [currentChecklist]);

  const handleQuickFixAll = useCallback(async () => {
    if (fixableActiveItems.length === 0) return;
    setFixingKey("__all__");
    setFixBanner(null);
    try {
      let curPost = { ...postData };
      let curBlocks = JSON.parse(JSON.stringify(blocks));
      let combinedPatch = {};
      let fixedCount = 0;

      for (const item of fixableActiveItems) {
        const res = applySeoQuickFix(item.key || item.id, curPost, curBlocks);
        if (res) {
          fixedCount += 1;
          if (res.patchPostData) {
            combinedPatch = { ...combinedPatch, ...res.patchPostData };
            curPost = { ...curPost, ...res.patchPostData };
          }
          if (res.nextBlocks) {
            curBlocks = res.nextBlocks;
          }
        }
      }

      if (fixedCount > 0) {
        if (onApplyQuickFix) {
          onApplyQuickFix({
            patchPostData: combinedPatch,
            nextBlocks: curBlocks,
          });
        } else if (onUpdatePostData) {
          onUpdatePostData(combinedPatch);
        }
        setFixBanner(`Applied ${fixedCount} quick fix(es) to your article draft.`);
        await handleRunScan({
          overridePostData: curPost,
          overrideBlocks: curBlocks,
          preferDraft: true,
        });
      }
    } finally {
      setFixingKey(null);
    }
  }, [fixableActiveItems, postData, blocks, onApplyQuickFix, onUpdatePostData, handleRunScan]);

  const languageOptions = [
    { label: "English (Primary)", value: "en" },
    { label: "Vietnamese (Tiếng Việt)", value: "vi" },
    { label: "French (Français)", value: "fr" },
    { label: "German (Deutsch)", value: "de" },
    { label: "Spanish (Español)", value: "es" },
  ];

  return (
    <div
      style={{
        width: "clamp(400px, 27vw, 450px)",
        backgroundColor: "#f6f7f9",
        borderRight: "1px solid #e4e4e7",
        height: "calc(100vh - 56px)",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        position: "relative",
      }}
    >
      {/* Scrollable Audit Content */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px",
        }}
      >
        <BlockStack gap="400">
          {/* Top Language Polaris Card */}
          <Card padding="300">
            <InlineStack gap="200" blockAlign="center" wrap={false}>
              <div style={{ flex: 1 }}>
                <Select
                  label="Language"
                  labelHidden
                  options={languageOptions}
                  value={postData.language || "en"}
                  onChange={(val) => onUpdatePostData?.({ language: val })}
                />
              </div>

              <Button icon={LanguageTranslateIcon}>Translate</Button>
            </InlineStack>
          </Card>

          {/* Search Optimization Header + Polaris Card */}
          <BlockStack gap="300">
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="headingMd" as="h5">
                Search Optimization
              </Text>
              <Button
                variant="plain"
                size="slim"
                onClick={() => setShowLiveUrlInput((v) => !v)}
                ariaExpanded={showLiveUrlInput}
                ariaControls="seo-live-url-collapsible"
              >
                {showLiveUrlInput ? "Hide URL" : "Live URL"}
              </Button>
            </InlineStack>

            <Collapsible
              open={showLiveUrlInput}
              id="seo-live-url-collapsible"
              transition={{ duration: "200ms", timingFunction: "ease-in-out" }}
            >
              <Card padding="300">
                <TextField
                  label="Live URL to scan (optional)"
                  labelHidden
                  placeholder="https://your-store.com/blogs/news/..."
                  value={customScanUrl}
                  onChange={setCustomScanUrl}
                  autoComplete="off"
                  helpText={
                    customScanUrl.trim()
                      ? "Scans live URL + robots.txt + llms.txt"
                      : "Leave blank to scan current editor draft"
                  }
                />
              </Card>
            </Collapsible>

            {scanError && (
              <Banner tone="warning" onDismiss={() => setScanError(null)}>
                <p>{scanError}</p>
              </Banner>
            )}

            {scanNotice && (
              <Banner tone="info" onDismiss={() => setScanNotice(null)}>
                <p>{scanNotice}</p>
              </Banner>
            )}

            {fixBanner && (
              <Banner tone="success" onDismiss={() => setFixBanner(null)}>
                <p>{fixBanner}</p>
              </Banner>
            )}

            <Card padding="400">
              <BlockStack gap="300">
                <InlineGrid columns={2} gap="300">
                  <ScoreGaugeCard
                    title="Google Search"
                    shortLabel="SEO"
                    score={activeAudit.seo.score}
                    issueCount={seoIssueCount}
                    active={activeTab === "seo"}
                    onClick={() => setActiveTab("seo")}
                  />
                  <ScoreGaugeCard
                    title="AI Search"
                    shortLabel="GEO"
                    score={activeAudit.geo.score}
                    issueCount={geoIssueCount}
                    active={activeTab === "geo"}
                    onClick={() => setActiveTab("geo")}
                  />
                </InlineGrid>

                <Button
                  fullWidth
                  icon={RefreshIcon}
                  loading={isScanning}
                  onClick={handleRunScan}
                >
                  {isScanning ? "Scanning SEO & GEO..." : "Re-scan SEO & GEO"}
                </Button>
              </BlockStack>
            </Card>
          </BlockStack>

          {/* Checklist Section Header + Polaris Card Collapsibles */}
          <BlockStack gap="300">
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                {activeTab === "seo"
                  ? `Google Search Checklist${seoIssueCount > 0 ? ` (${seoIssueCount} ${seoIssueCount === 1 ? "issue" : "issues"})` : ""}`
                  : `AI Search Checklist${geoIssueCount > 0 ? ` (${geoIssueCount} ${geoIssueCount === 1 ? "issue" : "issues"})` : ""}`}
              </Text>
              {fixableActiveItems.length > 0 && (
                <Button
                  size="micro"
                  icon={MagicIcon}
                  loading={fixingKey === "__all__"}
                  onClick={handleQuickFixAll}
                >
                  Quick fix all
                </Button>
              )}
            </InlineStack>

            <AuditChecklistView
              key={activeTab}
              checklist={currentChecklist}
              compact
              onQuickFix={handleQuickFixItem}
              fixingKey={fixingKey}
            />
          </BlockStack>
        </BlockStack>
      </div>
    </div>
  );
}

export default ScratchSidebarSeo;
