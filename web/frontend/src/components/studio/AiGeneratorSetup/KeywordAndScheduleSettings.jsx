import { BlockStack, Text, Button, Select, Icon } from "@shopify/polaris";
import { QuestionCircleIcon, AlertCircleIcon } from "@shopify/polaris-icons";
import { StudioDatePicker } from "./StudioDatePicker";
import { KeywordTagCombobox } from "./KeywordTagCombobox";
import { useI18n } from "../../../i18n/I18nContext";

export function KeywordAndScheduleSettings({
  keywords = [],
  onKeywordsChange,
  publishDate = "05 Oct 2026",
  onPublishDateChange,
  refreshReminder = "30 days",
  onRefreshReminderChange,
  onOpenKeywordSuggestions,
  error = false,
}) {
  const { t } = useI18n();
  const refreshOptions = [
    { label: t("aiGeneratorSetup.refresh30", "30 days"), value: "30 days" },
    { label: t("aiGeneratorSetup.refresh60", "60 days"), value: "60 days" },
    { label: t("aiGeneratorSetup.refresh90", "90 days (Recommended for GEO)"), value: "90 days" },
    { label: t("aiGeneratorSetup.refresh180", "180 days"), value: "180 days" },
    { label: t("aiGeneratorSetup.refreshNever", "Never"), value: "Never" },
  ];

  return (
    <BlockStack gap="400">
      <BlockStack gap="100">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="bodySm" fontWeight="medium" as="label">
            {t("aiGeneratorSetup.keywords", "Keywords")} <span style={{ color: "#9e2a2b" }}>*</span>
          </Text>
          <button
            type="button"
            onClick={onOpenKeywordSuggestions}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "2px 0",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              color: "#64748b",
              fontSize: "12px",
              fontWeight: 400,
              transition: "color 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "#18181b")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "#64748b")}
          >
            <span>{t("aiGeneratorSetup.getKeywordSuggestions", "Get keyword suggestions")}</span>
            <Icon source={QuestionCircleIcon} tone="subdued" />
          </button>
        </div>

        <KeywordTagCombobox
          tags={keywords}
          onChange={onKeywordsChange}
          hasError={Boolean(error)}
        />

        {error && (
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "4px" }}>
            <span style={{ color: "#9e2a2b", display: "flex", alignItems: "center", width: "15px", height: "15px" }}>
              <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-11a1 1 0 112 0v4a1 1 0 11-2 0V7zm1 8a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
              </svg>
            </span>
            <span style={{ color: "#9e2a2b", fontSize: "12px", fontWeight: 400 }}>
              {t("aiGeneratorSetup.keywordRequired", "Keyword is required!")}
            </span>
          </div>
        )}
      </BlockStack>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "16px",
          width: "100%",
        }}
      >
        <BlockStack gap="100">
          <Text variant="bodySm" fontWeight="medium" as="label">
            {t("aiGeneratorSetup.publishDate", "Publish date")}
          </Text>
          <StudioDatePicker
            value={publishDate}
            onChange={onPublishDateChange}
          />
        </BlockStack>

        <Select
          label={t("aiGeneratorSetup.remindRefreshAfter", "Remind me to refresh after")}
          options={refreshOptions}
          value={refreshReminder}
          onChange={onRefreshReminderChange}
        />
      </div>
    </BlockStack>
  );
}

export default KeywordAndScheduleSettings;
