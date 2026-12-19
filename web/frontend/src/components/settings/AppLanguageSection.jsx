import { useState } from "react";
import { Layout, Card, BlockStack, Select, Text, Banner } from "@shopify/polaris";
import { useI18n } from "../../i18n/I18nContext";

export default function AppLanguageSection() {
  const { locale, setLocale, t } = useI18n();
  const [savedBanner, setSavedBanner] = useState(false);

  const handleChange = async (value) => {
    await setLocale(value, { persist: true });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  return (
    <Layout.AnnotatedSection
      id="app-language"
      title={t("settings.appLanguage.title")}
      description={t("settings.appLanguage.description")}
    >
      <Card>
        <BlockStack gap="300">
          <Text variant="headingSm" as="h3">
            {t("settings.appLanguage.fieldLabel")}
          </Text>

          {savedBanner && (
            <Banner tone="success" onDismiss={() => setSavedBanner(false)}>
              <p>{t("settings.appLanguage.saved")}</p>
            </Banner>
          )}

          <Select
            label={t("settings.appLanguage.fieldLabel")}
            labelHidden
            options={[
              { label: t("settings.appLanguage.options.en"), value: "en" },
              { label: t("settings.appLanguage.options.vi"), value: "vi" },
            ]}
            value={locale}
            onChange={handleChange}
          />

          <Text variant="bodySm" tone="subdued">
            {t("settings.appLanguage.helper")}
          </Text>
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}
