import { BlockStack, Text } from "@shopify/polaris";
import { useI18n } from "../../i18n/I18nContext";

export function GeoCriteriaSummary({ result, preview = false }) {
  const { t } = useI18n();
  const { geo, scoringMode, mode } = result;
  const items = geo.criteriaList ?? Object.values(geo.checklist || {}).flat();
  const keys = new Set(items.map((item) => item.key));
  const core = scoringMode === "core6";
  const match = geo.comparisonMatch;
  const modeLabel = preview ? "preview" : core ? "core" : "full";
  const reasons = [];

  if (!core && keys.has("comparison_transparency")) {
    reasons.push(match
      ? t("geoCriteria.matched", { term: match.term, field: t(`geoCriteria.${match.field}`) })
      : t("geoCriteria.included"));
  } else if (!core && !preview) {
    reasons.push(t("geoCriteria.notApplicable"));
  }

  if (!preview) {
    if (mode === "html") reasons.push(t("geoCriteria.html"));
    else if (mode === "draft" && !keys.has("aiCrawlers")) reasons.push(t("geoCriteria.draft"));
    else if (!keys.has("aiCrawlers")) reasons.push(t("geoCriteria.robots"));
    if (!core && (!keys.has("summaryBlock") || !keys.has("faqSchema"))) {
      reasons.push(t("geoCriteria.about"));
    }
  }

  return (
    <BlockStack gap="100">
      <Text as="p" variant="headingSm">
        {t(`geoCriteria.${modeLabel}`, { count: items.length })}
      </Text>
      {reasons.map((reason) => <Text as="p" key={reason} variant="bodySm">{reason}</Text>)}
      {!preview && (
        <Text as="p" variant="bodySm" tone="subdued">
          {t("researchPage.geoSummaryStats", { full: geo.fullScore ?? "—", core6: geo.core6Score ?? "—" })}
        </Text>
      )}
      {geo.scoreCapped && <Text as="p" tone="caution" variant="bodySm">{t("geoCriteria.capped")}</Text>}
    </BlockStack>
  );
}
