import { useState, useCallback, useEffect, useMemo } from "react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  InlineStack,
  Text,
  TextField,
  Select,
  Checkbox,
  Button,
  Banner,
  Badge,
  Divider,
} from "@shopify/polaris";
import { RefreshIcon } from "@shopify/polaris-icons";
import { useAppBridge } from "@shopify/app-bridge-react";
import { AuditChecklistView } from "../components/audit/AuditChecklistView";
import { loadSessionDraft, saveSessionDraft } from "../utils/sessionDraftStorage";

const RESEARCH_AUDIT_SESSION_KEY = "bg_research_audit_workspace_v1";

const PAGE_TYPE_OPTIONS = [
  { label: "Blog / Article", value: "blog" },
  { label: "Product Page", value: "product" },
  { label: "About / Company Facts", value: "about" },
  { label: "Landing / General Page", value: "landing" },
];

const SCORING_MODE_OPTIONS = [
  { label: "Full GEO (16–17 Criteria - 100%)", value: "full" },
  { label: "Core 6 GEO Criteria", value: "core6" },
];

const getScoreTone = (score) => {
  if (score >= 80) return "success";
  if (score >= 50) return "attention";
  return "critical";
};

const getScoreColor = (score) => {
  if (score >= 80) return "#16a34a";
  if (score >= 50) return "#d97706";
  return "#dc2626";
};

export default function Research() {
  const shopify = useAppBridge();
  const initialDraft = useMemo(() => loadSessionDraft(RESEARCH_AUDIT_SESSION_KEY, {}), []);

  const [targetUrl, setTargetUrl] = useState(() => initialDraft?.targetUrl || "");
  const [focusKeyword, setFocusKeyword] = useState(() => initialDraft?.focusKeyword || "");
  const [pageType, setPageType] = useState(() => initialDraft?.pageType || "blog");
  const [scoringMode, setScoringMode] = useState(() => initialDraft?.scoringMode || "full");
  const [includeBrokenLinks, setIncludeBrokenLinks] = useState(() =>
    typeof initialDraft?.includeBrokenLinks === "boolean" ? initialDraft.includeBrokenLinks : true
  );
  const [includeCwv, setIncludeCwv] = useState(() => Boolean(initialDraft?.includeCwv));

  const [isScanning, setIsScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [auditResult, setAuditResult] = useState(() => initialDraft?.auditResult || null);
  const [activeTab, setActiveTab] = useState(() => initialDraft?.activeTab || "seo");

  useEffect(() => {
    const formState = {
      targetUrl,
      focusKeyword,
      pageType,
      scoringMode,
      includeBrokenLinks,
      includeCwv,
      activeTab,
    };
    saveSessionDraft(
      RESEARCH_AUDIT_SESSION_KEY,
      { ...formState, auditResult },
      formState
    );
  }, [
    targetUrl,
    focusKeyword,
    pageType,
    scoringMode,
    includeBrokenLinks,
    includeCwv,
    activeTab,
    auditResult,
  ]);

  const handleScan = useCallback(async () => {
    const cleanUrl = targetUrl.trim();
    if (!cleanUrl) {
      setErrorMsg("Please enter a valid URL to scan.");
      return;
    }

    setIsScanning(true);
    setErrorMsg(null);

    try {
      const response = await fetch("/api/audit/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: cleanUrl,
          focusKeyword: focusKeyword.trim(),
          pageType,
          scoringMode,
          includeBrokenLinks,
          includeCwv,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || `Scan failed (HTTP ${response.status})`);
      }

      if (data.blocked) {
        setAuditResult(null);
        setErrorMsg(data.blockReason || "Target URL is blocked or password-protected.");
        return;
      }

      setAuditResult(data);
      shopify.toast?.show(
        `Scan complete — SEO: ${data.seo?.score ?? 0}, GEO: ${data.geo?.score ?? 0}`
      );
    } catch (err) {
      setErrorMsg(err.message || "Unable to scan URL.");
    } finally {
      setIsScanning(false);
    }
  }, [
    targetUrl,
    focusKeyword,
    pageType,
    scoringMode,
    includeBrokenLinks,
    includeCwv,
    shopify,
  ]);

  const handleDownloadJson = () => {
    if (!auditResult) return;
    const blob = new Blob([JSON.stringify(auditResult, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `seo-geo-audit-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Page
      title="SEO & GEO URL Scanner"
      subtitle="Scan any URL directly using your self-hosted SEO (37 rules) and GEO (16–17 rules) audit engine."
    >
      <Layout>
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h2">
                Target URL Configuration
              </Text>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "2fr 1fr",
                  gap: "12px",
                }}
              >
                <TextField
                  label="Target URL"
                  placeholder="https://example.com/blogs/news/sample-article"
                  value={targetUrl}
                  onChange={setTargetUrl}
                  autoComplete="off"
                />
                <TextField
                  label="Focus Keyword (optional)"
                  placeholder="e.g. snowboard gear"
                  value={focusKeyword}
                  onChange={setFocusKeyword}
                  autoComplete="off"
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "12px",
                }}
              >
                <Select
                  label="Page Type"
                  options={PAGE_TYPE_OPTIONS}
                  value={pageType}
                  onChange={setPageType}
                />
                <Select
                  label="GEO Scoring Mode"
                  options={SCORING_MODE_OPTIONS}
                  value={scoringMode}
                  onChange={setScoringMode}
                />
              </div>

              <InlineStack gap="400">
                <Checkbox
                  label="Check broken links (up to 25 links)"
                  checked={includeBrokenLinks}
                  onChange={setIncludeBrokenLinks}
                />
                <Checkbox
                  label="Include Core Web Vitals (Google PageSpeed API)"
                  checked={includeCwv}
                  onChange={setIncludeCwv}
                />
              </InlineStack>

              {errorMsg && (
                <Banner tone="critical" onDismiss={() => setErrorMsg(null)}>
                  <p>{errorMsg}</p>
                </Banner>
              )}

              <InlineStack gap="200">
                <Button
                  variant="primary"
                  icon={RefreshIcon}
                  loading={isScanning}
                  onClick={handleScan}
                >
                  Scan SEO &amp; GEO
                </Button>
                {auditResult && (
                  <Button onClick={handleDownloadJson}>Export JSON Report</Button>
                )}
              </InlineStack>
            </BlockStack>
          </Card>
        </Layout.Section>

        {auditResult && (
          <Layout.Section>
            <BlockStack gap="400">
              {/* Dual Score Cards */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "16px",
                }}
              >
                <Card>
                  <BlockStack gap="200">
                    <InlineStack align="space-between" blockAlign="center">
                      <Text variant="headingMd" as="h3">
                        Google Search (SEO)
                      </Text>
                      <Badge tone={getScoreTone(auditResult.seo?.score ?? 0)}>
                        {auditResult.seo?.rank || "checked"}
                      </Badge>
                    </InlineStack>
                    <div
                      style={{
                        fontSize: "36px",
                        fontWeight: 800,
                        color: getScoreColor(auditResult.seo?.score ?? 0),
                      }}
                    >
                      {auditResult.seo?.score ?? 0} / 100
                    </div>
                    <Text variant="bodySm" tone="subdued">
                      Common errors: {auditResult.seo?.checklist?.common?.length || 0} | Other:{" "}
                      {auditResult.seo?.checklist?.other?.length || 0} | Passed:{" "}
                      {auditResult.seo?.checklist?.good?.length || 0}
                    </Text>
                  </BlockStack>
                </Card>

                <Card>
                  <BlockStack gap="200">
                    <InlineStack align="space-between" blockAlign="center">
                      <Text variant="headingMd" as="h3">
                        AI Search (GEO)
                      </Text>
                      <Badge tone={getScoreTone(auditResult.geo?.score ?? 0)}>
                        {auditResult.geo?.rank || "checked"}
                      </Badge>
                    </InlineStack>
                    <div
                      style={{
                        fontSize: "36px",
                        fontWeight: 800,
                        color: getScoreColor(auditResult.geo?.score ?? 0),
                      }}
                    >
                      {auditResult.geo?.score ?? 0} / 100
                    </div>
                    <Text variant="bodySm" tone="subdued">
                      Full GEO Readiness: {auditResult.geo?.fullScore ?? 0} | Core 6:{" "}
                      {auditResult.geo?.core6Score ?? 0} (Estimated guidance, not Google ranking data)
                    </Text>
                  </BlockStack>
                </Card>
              </div>

              {/* Page Snapshot Summary */}
              <Card>
                <BlockStack gap="200">
                  <Text variant="headingSm" as="h4">
                    Scanned Page Snapshot
                  </Text>
                  <Text variant="bodySm">
                    <strong>URL:</strong> {auditResult.url}
                  </Text>
                  <Text variant="bodySm">
                    <strong>Title:</strong> {auditResult.summary?.title || "(none)"} |{" "}
                    <strong>H1:</strong> {auditResult.summary?.h1 || "(none)"}
                  </Text>
                  <Text variant="bodySm" tone="subdued">
                    HTTP {auditResult.summary?.httpStatus} • Redirects:{" "}
                    {auditResult.summary?.redirectCount} • Words:{" "}
                    {auditResult.summary?.wordCount} • Images:{" "}
                    {auditResult.summary?.imageCount} • Internal links:{" "}
                    {auditResult.summary?.internalLinkCount} • External links:{" "}
                    {auditResult.summary?.externalLinkCount} • llms.txt:{" "}
                    {auditResult.summary?.hasLlmsTxt ? "Found" : "Missing"}
                  </Text>
                </BlockStack>
              </Card>

              {/* Detailed Checklist Tabs */}
              <Card>
                <BlockStack gap="300">
                  <InlineStack gap="200">
                    <Button
                      variant={activeTab === "seo" ? "primary" : "secondary"}
                      onClick={() => setActiveTab("seo")}
                    >
                      SEO Checklist ({auditResult.seo?.criteriaList?.length || 0})
                    </Button>
                    <Button
                      variant={activeTab === "geo" ? "primary" : "secondary"}
                      onClick={() => setActiveTab("geo")}
                    >
                      GEO Checklist ({auditResult.geo?.criteriaList?.length || 0})
                    </Button>
                  </InlineStack>

                  <Divider />

                  <AuditChecklistView
                    checklist={
                      activeTab === "seo"
                        ? auditResult.seo?.checklist
                        : auditResult.geo?.checklist
                    }
                  />
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        )}
      </Layout>
    </Page>
  );
}
