import { useState, useRef, useEffect, useMemo } from "react";
import {
  Page,
  Layout,
  InlineGrid,
  Card,
  BlockStack,
  InlineStack,
  Text,
  TextField,
  Select,
  Checkbox,
  Button,
  Banner,
} from "@shopify/polaris";
import { RefreshIcon } from "@shopify/polaris-icons";
import { useAppBridge } from "@shopify/app-bridge-react";
import { AuditResults } from "../components/audit/AuditResults";
import { loadSessionDraft, saveSessionDraft } from "../utils/sessionDraftStorage";
import { useI18n } from "../i18n/I18nContext";
import { normalizeInputUrl, isAuditHtml, MAX_AUDIT_HTML_BYTES } from "../../../shared/auditInput.js";
import { getBlockedScanMessage } from "../utils/auditMessageI18n";

const RESEARCH_AUDIT_SESSION_KEY = "bg_research_audit_workspace_v1";

export default function Research() {
  const shopify = useAppBridge();
  const { t } = useI18n();
  const initialDraft = useMemo(() => loadSessionDraft(RESEARCH_AUDIT_SESSION_KEY, {}), []);

  const pageTypeOptions = useMemo(
    () => [
      { label: t("researchPage.pageTypes.blog", "Blog / Article"), value: "blog" },
      { label: t("researchPage.pageTypes.product", "Product Page"), value: "product" },
      { label: t("researchPage.pageTypes.about", "About / Company Facts"), value: "about" },
      { label: t("researchPage.pageTypes.landing", "Landing / General Page"), value: "landing" },
    ],
    [t]
  );

  const scoringModeOptions = useMemo(
    () => [
      { label: t("researchPage.scoringModes.full"), value: "full" },
      { label: t("researchPage.scoringModes.core6"), value: "core6" },
    ],
    [t]
  );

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
  const [auditResult, setAuditResult] = useState(() => initialDraft?.auditResult?.success ? initialDraft.auditResult : null);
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
      { ...formState, auditResult: auditResult?.mode === "html" ? null : auditResult },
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

  const [htmlMode, setHtmlMode] = useState(false);
  const [html, setHtml] = useState("");
  const [file, setFile] = useState(null);
  const fileInput = useRef(null);
  const currentScan = useRef(null);

  useEffect(() => () => currentScan.current?.abort(), []);

  const resetResult = () => {
    setErrorMsg(null);
    setAuditResult(null);
  };

  const changeMode = () => {
    resetResult();
    setHtmlMode(!htmlMode);
    setFile(null);
    setHtml("");
  };

  const cancelScan = () => {
    currentScan.current?.abort();
    currentScan.current = null;
    setIsScanning(false);
  };

  const handleScan = async (event) => {
    event.preventDefault();
    if (currentScan.current) return;
    resetResult();
    const url = normalizeInputUrl(targetUrl);
    if (!url) {
      setErrorMsg(t("researchPage.errInvalidUrl"));
      return;
    }
    setTargetUrl(url);
    const controller = new AbortController();
    currentScan.current = controller;
    const timeout = window.setTimeout(() => controller.abort("timeout"), 60000);
    setIsScanning(true);

    try {
      let source;
      if (htmlMode) {
        if ((file?.size ?? new Blob([html]).size) > MAX_AUDIT_HTML_BYTES) {
          setErrorMsg(t("researchPage.invalidHtml"));
          return;
        }
        source = file ? await file.text() : html;
        if (controller.signal.aborted) return;
        if (!isAuditHtml(source)) {
          setErrorMsg(t("researchPage.invalidHtml"));
          return;
        }
      }

      const response = await fetch("/api/audit/scan", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          html: source,
          focusKeyword: focusKeyword.trim(),
          pageType,
          scoringMode,
          includeBrokenLinks: !htmlMode && includeBrokenLinks,
          includeCwv: !htmlMode && includeCwv,
        }),
      });
      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok || !data?.success || !data.seo || !data.geo) {
        const errors = {
          INVALID_URL: "errInvalidUrl",
          INVALID_HTML: "invalidHtml",
          TIMEOUT: "timeout",
          FETCH_ERROR: "errUnableToScan",
          REDIRECT_ERROR: "redirectError",
          HTTP_ERROR: "httpError",
          NOT_HTML: "notHtml",
        };
        const label = errors[data?.code];
        setErrorMsg(data?.blocked
          ? getBlockedScanMessage(data, t)
          : label
            ? t(`researchPage.${label}`, { status: data.httpStatus })
            : t("researchPage.errScanFailed", { status: response.status }));
        return;
      }

      setAuditResult(data);
      setActiveTab("seo");
      shopify.toast?.show(t("researchPage.toastComplete", { seo: data.seo.score, geo: data.geo.score }));
    } catch {
      if (!controller.signal.aborted) setErrorMsg(t("researchPage.errUnableToScan"));
    } finally {
      window.clearTimeout(timeout);
      if (currentScan.current === controller) {
        if (controller.signal.reason === "timeout") setErrorMsg(t("researchPage.timeout"));
        currentScan.current = null;
        setIsScanning(false);
      }
    }
  };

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
      title={t("researchPage.title", "SEO & GEO URL Scanner")}
      subtitle={t(
        "researchPage.subtitle",
        "Check the SEO and GEO of a public page or a saved HTML copy."
      )}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <form onSubmit={handleScan}>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center" gap="200">
                  <Text variant="headingMd" as="h2">
                    {htmlMode ? t("researchPage.htmlTitle") : t("researchPage.configTitle")}
                  </Text>
                  <Button variant="plain" disabled={isScanning} onClick={changeMode}>
                    {htmlMode ? t("researchPage.useUrl") : t("researchPage.useHtml")}
                  </Button>
                </InlineStack>

                <InlineGrid columns={{ xs: 1, sm: "2fr 1fr" }} gap="300">
                  <TextField
                    label={t("researchPage.targetUrlLabel", "Target URL")}
                    placeholder="https://example.com/blogs/news/sample-article"
                    value={targetUrl}
                    disabled={isScanning}
                    onChange={(value) => { setTargetUrl(value); resetResult(); }}
                    autoComplete="off"
                  />
                  <TextField
                    label={t("researchPage.focusKeywordLabel", "Focus Keyword (optional)")}
                    placeholder={t("researchPage.focusKeywordPlaceholder", "e.g. snowboard gear")}
                    value={focusKeyword}
                    disabled={isScanning}
                    onChange={(value) => { setFocusKeyword(value); resetResult(); }}
                    autoComplete="off"
                  />
                </InlineGrid>

                {htmlMode && (
                  <BlockStack gap="200">
                    <Text variant="bodySm" tone="subdued">{t("researchPage.htmlHelp")}</Text>
                    <input
                      hidden
                      type="file"
                      accept=".htm,.html,text/html"
                      ref={fileInput}
                      onChange={(event) => {
                        const selected = event.target.files?.[0];
                        event.target.value = "";
                        if (!selected) return;
                        resetResult();
                        if (selected.size > MAX_AUDIT_HTML_BYTES) {
                          setErrorMsg(t("researchPage.invalidHtml"));
                          return;
                        }
                        setFile(selected);
                        setHtml("");
                      }}
                    />
                    {file ? (
                      <InlineStack gap="200" blockAlign="center">
                        <Text as="span">{file.name}</Text>
                        <Button variant="plain" disabled={isScanning} onClick={() => { setFile(null); resetResult(); }}>
                          {t("researchPage.removeFile")}
                        </Button>
                      </InlineStack>
                    ) : (
                      <TextField
                        label={t("researchPage.htmlLabel")}
                        labelAction={isScanning || html ? undefined : {
                          content: t("researchPage.uploadHtml"),
                          onAction: () => fileInput.current?.click(),
                        }}
                        value={html}
                        disabled={isScanning}
                        onChange={(value) => { setHtml(value); resetResult(); }}
                        multiline={4}
                        maxHeight={200}
                        autoComplete="off"
                      />
                    )}
                  </BlockStack>
                )}

                <InlineGrid columns={{ xs: 1, sm: "1fr 1fr" }} gap="300">
                  <Select
                    label={t("researchPage.pageTypeLabel", "Page Type")}
                    options={pageTypeOptions}
                    value={pageType}
                    disabled={isScanning}
                    onChange={(value) => { setPageType(value); resetResult(); }}
                  />
                  <Select
                    label={t("researchPage.scoringModeLabel", "GEO Scoring Mode")}
                    helpText={t(scoringMode === "core6" ? "geoCriteria.coreHelp" : "geoCriteria.fullHelp")}
                    options={scoringModeOptions}
                    value={scoringMode}
                    disabled={isScanning}
                    onChange={(value) => { setScoringMode(value); resetResult(); }}
                  />
                </InlineGrid>

                {!htmlMode && (
                  <InlineStack gap="400">
                    <Checkbox
                      label={t("researchPage.checkBrokenLinks", "Check broken links (up to 25 links)")}
                      checked={includeBrokenLinks}
                      disabled={isScanning}
                      onChange={(value) => { setIncludeBrokenLinks(value); resetResult(); }}
                    />
                    <Checkbox
                      label={t("researchPage.includeCwv", "Include Core Web Vitals (Google PageSpeed API)")}
                      checked={includeCwv}
                      disabled={isScanning}
                      onChange={(value) => { setIncludeCwv(value); resetResult(); }}
                    />
                  </InlineStack>
                )}

                {errorMsg && (
                  <Banner tone="critical" onDismiss={() => setErrorMsg(null)}
                    action={!htmlMode && normalizeInputUrl(targetUrl) ? { content: t("researchPage.useHtml"), onAction: changeMode } : undefined}>
                    <p>{errorMsg}</p>
                  </Banner>
                )}

                <InlineStack gap="200">
                  <Button
                    variant="primary"
                    icon={RefreshIcon}
                    loading={isScanning}
                    submit
                  >
                    {t("researchPage.scanButton", "Scan SEO & GEO")}
                  </Button>
                  {isScanning && <Button onClick={cancelScan}>{t("common.cancel")}</Button>}
                  {auditResult && (
                    <Button onClick={handleDownloadJson}>
                      {t("researchPage.exportJson", "Export JSON Report")}
                    </Button>
                  )}
                </InlineStack>
              </BlockStack>
            </form>
          </Card>
        </Layout.Section>

        {auditResult && (
          <Layout.Section>
            <BlockStack gap="400">
              {auditResult.mode === "html" && (
                <Banner tone="info"><p>{t("researchPage.htmlReport")}</p></Banner>
              )}
              <AuditResults result={auditResult} activeTab={activeTab} onTabChange={setActiveTab} />
            </BlockStack>
          </Layout.Section>
        )}
      </Layout>
    </Page>
  );
}
