import { Button, Select } from "@shopify/polaris";
import { LanguageTranslateIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../../i18n/I18nContext";
import "./scratchSidebar.scss";

export const SIDEBAR_LANGUAGE_OPTIONS = [
  { label: "English (Primary)", value: "en" },
  { label: "Vietnamese (Tiếng Việt)", value: "vi" },
  { label: "French (Français)", value: "fr" },
  { label: "German (Deutsch)", value: "de" },
  { label: "Spanish (Español)", value: "es" },
];

export function SidebarLanguageBar({
  value = "en",
  onChange,
  onTranslateClick,
  disableWrapper = false,
}) {
  const { t } = useI18n();

  const bar = (
    <div className="sb-translation-bar">
      <div className="sb-translation-bar__select">
        <Select
          label={t("studio.editor.language", "Language")}
          labelHidden
          options={SIDEBAR_LANGUAGE_OPTIONS}
          value={value || "en"}
          onChange={onChange}
        />
      </div>

      <Button
        icon={LanguageTranslateIcon}
        onClick={onTranslateClick}
        accessibilityLabel={t("common.translate", "Translate")}
      >
        {t("common.translate", "Translate")}
      </Button>
    </div>
  );

  if (disableWrapper) {
    return bar;
  }

  return <div className="sb-translation-slot">{bar}</div>;
}

export default SidebarLanguageBar;
