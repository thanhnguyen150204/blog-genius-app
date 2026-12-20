import { BlockStack, Text } from "@shopify/polaris";
import { useI18n } from "../../../i18n/I18nContext";

function SettingSwitch({ label, description, checked, onToggle }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "16px",
      }}
    >
      <BlockStack gap="050">
        <Text variant="bodySm" fontWeight="medium">
          {label}
        </Text>
        <Text variant="bodyXs" tone="subdued">
          {description}
        </Text>
      </BlockStack>

      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        onClick={onToggle}
        style={{
          position: "relative",
          width: "34px",
          height: "20px",
          borderRadius: "9999px",
          backgroundColor: checked ? "#15803d" : "#e4e4e7",
          border: "none",
          cursor: "pointer",
          transition: "background-color 0.2s ease",
          padding: "2px",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: "16px",
            height: "16px",
            borderRadius: "50%",
            backgroundColor: "#ffffff",
            transform: checked ? "translateX(14px)" : "translateX(0px)",
            transition: "transform 0.2s ease",
            boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
          }}
        />
      </button>
    </div>
  );
}

export function TypeSpecificSettingsCard({
  insertSectionSummary = false,
  onToggleSectionSummary,
  includeFaq,
  onToggleFaq,
}) {
  const { t } = useI18n();
  return (
    <div
      style={{
        border: "1px solid #d4d4d8",
        borderRadius: "8px",
        padding: "16px 20px",
        backgroundColor: "#ffffff",
        width: "100%",
      }}
    >
      <BlockStack gap="200">
        <Text variant="bodySm" fontWeight="semibold" as="h4">
          {t("aiGeneratorSetup.blogPostSettings", "Blog post settings")}
        </Text>

        <SettingSwitch
          label={t("aiGeneratorSetup.insertSummaryLabel", "Insert summary at top of each section")}
          description={t("aiGeneratorSetup.insertSummaryDesc", "A short direct summary / answer before the full explanation")}
          checked={insertSectionSummary}
          onToggle={onToggleSectionSummary}
        />
        <SettingSwitch
          label={t("aiGeneratorSetup.includeFaqLabel", "Add frequently asked questions (FAQ)")}
          description={t("aiGeneratorSetup.includeFaqDesc", "Add a Q&A section at the end of the post and keep its FAQPage schema in sync.")}
          checked={includeFaq}
          onToggle={onToggleFaq}
        />
      </BlockStack>
    </div>
  );
}

export default TypeSpecificSettingsCard;
