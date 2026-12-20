import {
  Layout,
  Card,
  BlockStack,
  InlineStack,
  Text,
  Button,
  Select,
  TextField,
} from "@shopify/polaris";
import { MagicIcon } from "@shopify/polaris-icons";
import { LANGUAGE_OPTIONS, TARGET_MARKET_OPTIONS } from "./SettingsHelpers";
import { BusinessInfoActions } from "../common/ShopBusinessInfo";
import { useI18n } from "../../i18n/I18nContext";

export default function AiInfoSection({
  businessInfo,
  businessDescLang,
  setBusinessDescLang,
  targetCustomerLang,
  setTargetCustomerLang,
  brandVoice,
  setBrandVoice,
  targetMarket,
  setTargetMarket,
  onAutoSuggestAI,
}) {
  const { t } = useI18n();
  const { businessDesc, setBusinessDesc, targetCustomer, setTargetCustomer, disabled } = businessInfo;
  return (
    <Layout.AnnotatedSection
      id="ai-info"
      title={t("settings.aiInfo.title")}
      description={t("settings.aiInfo.description")}
    >
      <Card>
        <BlockStack gap="400">
          {/* Business description */}
          <BlockStack gap="200">
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="bodyMd" fontWeight="semibold">
                {t("settings.aiInfo.businessDesc")}
              </Text>
              <InlineStack gap="200" blockAlign="center">
                <div style={{ width: "135px" }}>
                  <Select
                    label="Language"
                    labelHidden
                    options={LANGUAGE_OPTIONS}
                    value={businessDescLang}
                    onChange={setBusinessDescLang}
                  />
                </div>
                <Button
                  variant="plain"
                  icon={MagicIcon}
                  disabled={disabled}
                  onClick={() => onAutoSuggestAI("businessDesc")}
                  accessibilityLabel="Generate description with AI"
                />
              </InlineStack>
            </InlineStack>
            <TextField
              label={t("settings.aiInfo.businessDesc")}
              labelHidden
              multiline={3}
              value={businessDesc}
              disabled={disabled}
              onChange={(val) => setBusinessDesc(val.slice(0, 500))}
              placeholder={t("settings.aiInfo.businessDescPlaceholder")}
              autoComplete="off"
              maxLength={500}
              showCharacterCount
            />
          </BlockStack>

          {/* Target customer */}
          <BlockStack gap="200">
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="bodyMd" fontWeight="semibold">
                {t("settings.aiInfo.targetCustomer")}
              </Text>
              <InlineStack gap="200" blockAlign="center">
                <div style={{ width: "135px" }}>
                  <Select
                    label="Language"
                    labelHidden
                    options={LANGUAGE_OPTIONS}
                    value={targetCustomerLang}
                    onChange={setTargetCustomerLang}
                  />
                </div>
                <Button
                  variant="plain"
                  icon={MagicIcon}
                  disabled={disabled}
                  onClick={() => onAutoSuggestAI("targetCustomer")}
                  accessibilityLabel="Generate target customer with AI"
                />
              </InlineStack>
            </InlineStack>
            <TextField
              label={t("settings.aiInfo.targetCustomer")}
              labelHidden
              multiline={3}
              value={targetCustomer}
              disabled={disabled}
              onChange={(val) => setTargetCustomer(val.slice(0, 500))}
              placeholder={t("settings.aiInfo.targetCustomerPlaceholder")}
              autoComplete="off"
              maxLength={500}
              showCharacterCount
            />
          </BlockStack>

          <BusinessInfoActions info={businessInfo} />

          {/* Brand voice */}
          <BlockStack gap="200">
            <Text variant="bodyMd" fontWeight="semibold">
              {t("settings.aiInfo.brandVoice")}
            </Text>
            <TextField
              label={t("settings.aiInfo.brandVoice")}
              labelHidden
              multiline={3}
              value={brandVoice}
              onChange={(val) => setBrandVoice(val.slice(0, 500))}
              placeholder={t("settings.aiInfo.brandVoicePlaceholder")}
              autoComplete="off"
              maxLength={500}
              showCharacterCount
            />
          </BlockStack>

          {/* Target market */}
          <Select
            label={t("settings.aiInfo.targetMarket")}
            options={TARGET_MARKET_OPTIONS}
            value={targetMarket}
            onChange={setTargetMarket}
          />
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}
