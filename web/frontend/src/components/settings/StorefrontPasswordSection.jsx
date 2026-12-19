import { useState } from "react";
import {
  Layout,
  Card,
  BlockStack,
  InlineStack,
  TextField,
  Button,
  Text,
  Banner,
} from "@shopify/polaris";
import { ViewIcon, HideIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";

export default function StorefrontPasswordSection({
  storefrontPassword,
  setStorefrontPassword,
  onSave,
  saving = false,
  saveStatus = null,
  onDismissStatus,
}) {
  const { t } = useI18n();
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Layout.AnnotatedSection
      id="storefront-password"
      title={t("settings.storefrontPassword.title")}
      description={t("settings.storefrontPassword.description")}
    >
      <Card>
        <BlockStack gap="300">
          <BlockStack gap="100">
            <Text variant="headingSm" as="h3">
              {t("settings.storefrontPassword.fieldLabel")}
            </Text>
            <Text variant="bodySm" tone="subdued">
              {t("settings.storefrontPassword.helper")}
            </Text>
          </BlockStack>

          {saveStatus && (
            <Banner tone={saveStatus.tone} onDismiss={onDismissStatus}>
              <p>{saveStatus.message}</p>
            </Banner>
          )}

          <TextField
            label={t("settings.storefrontPassword.fieldLabel")}
            labelHidden
            type={showPassword ? "text" : "password"}
            value={storefrontPassword}
            onChange={setStorefrontPassword}
            placeholder={t("settings.storefrontPassword.placeholder")}
            autoComplete="off"
            connectedRight={
              <Button
                icon={showPassword ? HideIcon : ViewIcon}
                onClick={() => setShowPassword((v) => !v)}
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              />
            }
          />

          <InlineStack align="end">
            <Button
              variant="primary"
              loading={saving}
              onClick={() => onSave && onSave()}
            >
              {t("settings.storefrontPassword.button")}
            </Button>
          </InlineStack>
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}

