import { useEffect, useRef, useState } from "react";
import {
  Badge, BlockStack, Box, Card, Divider, Icon, InlineGrid, InlineStack, Link, Tabs, Text,
} from "@shopify/polaris";
import {
  CheckCircleIcon, ChevronDownIcon, ChevronRightIcon, InfoIcon, XCircleIcon,
} from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";
import { AuditScoreGauge, getAuditRank } from "./AuditScoreGauge";
import { AuditChecklistView } from "./AuditChecklistView";
import { GeoCriteriaSummary } from "./GeoCriteriaSummary";
import "./AuditResults.scss";

const categories = ["seo", "geo"];
const groups = [
  { key: "common", label: "seoPanel.commonErrors", icon: XCircleIcon, tone: "critical" },
  { key: "other", label: "seoPanel.otherErrors", icon: InfoIcon, tone: "warning" },
  { key: "good", label: "seoPanel.goodResults", icon: CheckCircleIcon, tone: "success" },
];
const rankTones = { good: "success", need_improve: "attention", bad: "critical" };

function ScoreCard({ category, data, onSelect }) {
  const { t } = useI18n();
  const label = category.toUpperCase();
  const rank = data.rank || getAuditRank(data.score, label);

  return (
    <Card>
      <BlockStack gap="300">
        <InlineStack align="space-between" blockAlign="center" gap="200">
          <Text as="h2" variant="headingMd">{t(`researchPage.${category}CardTitle`)}</Text>
          <Badge tone={rankTones[rank]}>{t(`researchPage.rank.${rank}`, t("researchPage.checkedBadge"))}</Badge>
        </InlineStack>
        <div className="audit-results__score">
          <AuditScoreGauge label={label} score={data.score} rank={rank} size={136} />
          <div>
            {groups.map((group) => {
              const count = data.checklist?.[group.key]?.length ?? 0;
              return (
                <button
                  key={group.key}
                  type="button"
                  className="audit-results__group"
                  onClick={() => onSelect(category, group.key)}
                  aria-label={`${label} · ${t(group.label)} (${count})`}
                >
                  <Icon source={group.icon} tone={group.tone} />
                  <Text as="span" variant="bodyMd">{t(group.label)}</Text>
                  <Text as="span" variant="headingSm" numeric>{count}</Text>
                  <Icon source={ChevronRightIcon} tone="subdued" />
                </button>
              );
            })}
          </div>
        </div>
      </BlockStack>
    </Card>
  );
}

function HeadingOutline({ result }) {
  const { t } = useI18n();
  const evidence = result.seo.criteriaList?.find((item) => item.key === "page_heading")?.data?.value ?? [];
  const contentHeadings = evidence.filter((item) => item.location === "article");
  // The checklist prioritizes errors. Restore document order without changing its evidence.
  const stale = (result.summary.contentHeadingCount == null && evidence.length > 0 && !contentHeadings.length) ||
    contentHeadings.some((item) => item.sourceIndex == null && (item.beforeH1 || item.isSequence === false));
  const headings = stale ? [] : contentHeadings.sort((a, b) => a.sourceIndex - b.sourceIndex);
  const baseUrl = result.mode === "url" && /^https?:\/\//i.test(result.url)
    ? result.url.split("#")[0]
    : null;

  return (
    <details className="audit-outline" open>
      <summary>
        <InlineStack gap="200" blockAlign="center">
          <Text as="span" variant="headingSm">{t("researchPage.headingOutline")}</Text>
          {!stale && <Badge>{String(headings.length)}</Badge>}
        </InlineStack>
        <Icon source={ChevronDownIcon} tone="subdued" />
      </summary>
      {headings.length ? (
        <ol aria-label={t("researchPage.headingOutline")}>
          {headings.map(({ level, text, id }, index) => {
            const href = baseUrl && id && text ? `${baseUrl}#${encodeURIComponent(id)}` : null;
            const row = (
              <>
                <span className="audit-outline__level">{`H${level}`}</span>
                <Text
                  as="span"
                  variant={level === 1 ? "bodyMd" : "bodySm"}
                  fontWeight={level === 1 ? "semibold" : level === 2 ? "medium" : "regular"}
                  breakWord
                >
                  {text || t("researchPage.none")}
                </Text>
              </>
            );
            return (
              <li key={index} data-level={level} style={{ "--depth": level - 1 }}>
                {href ? (
                  <a className="audit-outline__row" href={href} target="_blank" rel="noopener noreferrer">
                    {row}
                  </a>
                ) : (
                  <div className="audit-outline__row">{row}</div>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <Text as="p" variant="bodySm" tone="subdued">
          {t(stale ? "researchPage.rescanHeadings" : "researchPage.noHeadings")}
        </Text>
      )}
    </details>
  );
}

function PageSnapshot({ result }) {
  const { t, locale } = useI18n();
  const { summary, seo, url } = result;
  const live = result.mode === "url";
  const stats = [
    ["words", summary.wordCount],
    ["images", summary.imageCount],
    ["internalLinks", summary.internalLinkCount],
    ["externalLinks", summary.externalLinkCount],
  ];
  const unavailable = t("researchPage.unavailable");
  const technical = [
    [t("researchPage.redirects"), summary.redirectCount],
    ["llms.txt", summary.hasLlmsTxt == null ? unavailable : t(summary.hasLlmsTxt ? "researchPage.found" : "researchPage.missing")],
  ];
  if (summary.robotsBlockedAiBots === null) technical.push(["robots.txt", unavailable]);
  if (summary.faviconFound === null) technical.push(["Favicon", unavailable]);
  if (result.includeCwv) {
    technical.push(["PageSpeed", seo.cwv ? `${seo.cwv.performanceScore}/100` : unavailable]);
  }

  return (
    <Card>
      <BlockStack gap="400">
        <BlockStack gap="200">
          <InlineStack align="space-between" blockAlign="center" gap="200">
            <Text as="h2" variant="headingMd">{t("researchPage.snapshotTitle")}</Text>
            {live && summary.httpStatus && (
              <Badge tone={summary.httpStatus < 300 ? "success" : "attention"}>{`HTTP ${summary.httpStatus}`}</Badge>
            )}
          </InlineStack>
          <Text as="p" breakWord>
            {/^https?:\/\//i.test(url) ? <Link url={url} external>{url}</Link> : url}
          </Text>
        </BlockStack>
        <InlineGrid columns={2} gap="300">
          {stats.map(([name, value]) => (
            <BlockStack key={name} gap="050">
              <Text as="p" variant="bodySm" tone="subdued">{t(`researchPage.${name}`)}</Text>
              <Text as="p" variant="headingLg" numeric>{value?.toLocaleString(locale) ?? "—"}</Text>
            </BlockStack>
          ))}
        </InlineGrid>
        <Divider />
        <BlockStack gap="050">
          <Text as="p" variant="bodySm" tone="subdued">{t("researchPage.titleField")}</Text>
          <Text as="p" breakWord>{summary.title || t("researchPage.none")}</Text>
        </BlockStack>
        <HeadingOutline result={result} />
        {live && (
          <>
            <Divider />
            <BlockStack gap="200">
              {technical.map(([name, value]) => (
                <InlineStack key={name} align="space-between" gap="200">
                  <Text as="span" tone="subdued">{name}</Text>
                  <Text as="span" fontWeight="medium" numeric>{value}</Text>
                </InlineStack>
              ))}
              {seo.linkCheck && (
                <Text as="p" variant="bodySm">{t("researchPage.linkStats", seo.linkCheck)}</Text>
              )}
              {result.includeCwv && !seo.cwv && (
                <Text as="p" variant="bodySm" tone="subdued">{t("researchPage.cwvUnavailable")}</Text>
              )}
            </BlockStack>
          </>
        )}
      </BlockStack>
    </Card>
  );
}

export function AuditResults({ result, activeTab, onTabChange }) {
  const { t } = useI18n();
  const [selection, setSelection] = useState(null);
  const checklist = useRef(null);
  const selected = activeTab === "geo" ? 1 : 0;
  const category = categories[selected];
  const tabs = categories.map((key) => ({
    id: `audit-tab-${key}`,
    content: t(`researchPage.${key}ChecklistTab`),
    badge: String(result[key].criteriaList?.length ?? 0),
  }));

  useEffect(() => {
    if (!selection) return;
    checklist.current?.focus({ preventScroll: true });
    checklist.current?.scrollIntoView({ block: "start" });
  }, [selection]);

  const showGroup = (key, group) => {
    onTabChange(key);
    setSelection({ group });
  };

  return (
    <div className="audit-results">
      <div className="audit-results__scores">
        {categories.map((key) => (
          <ScoreCard key={key} category={key} data={result[key]} onSelect={showGroup} />
        ))}
      </div>
      <div className="audit-results__details">
        <section ref={checklist} tabIndex={-1} aria-label={tabs[selected].content}>
          <Card padding="0">
            <Tabs
              tabs={tabs}
              selected={selected}
              onSelect={(index) => {
                setSelection(null);
                onTabChange(categories[index]);
              }}
            >
              {category === "geo" && (
                <Box paddingInline="400" paddingBlock="300">
                  <GeoCriteriaSummary result={result} />
                </Box>
              )}
              <AuditChecklistView
                key={category}
                embedded
                selection={selection}
                checklist={result[category].checklist}
              />
            </Tabs>
          </Card>
        </section>
        <PageSnapshot result={result} />
      </div>
    </div>
  );
}
