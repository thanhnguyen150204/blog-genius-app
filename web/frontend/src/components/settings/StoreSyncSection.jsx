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
import { RefreshIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";

export default function StoreSyncSection({
  shopDomain,
  setShopDomain,
  onSync,
  syncing = false,
  syncStatus = null,
  onDismissStatus,
}) {
  const { t } = useI18n();
  return (
    <Layout.AnnotatedSection
      id="store-sync"
      title={t("settings.storeSync.title")}
      description={t("settings.storeSync.description")}
    >
      <Card>
        <BlockStack gap="300">
          <BlockStack gap="100">
            <Text variant="headingSm" as="h3">
              {t("settings.storeSync.domainLabel")}
            </Text>
          </BlockStack>

          {syncStatus && (
            <Banner tone={syncStatus.tone} onDismiss={onDismissStatus}>
              <p>{syncStatus.message}</p>
            </Banner>
          )}

          <TextField
            label={t("settings.storeSync.domainLabel")}
            labelHidden
            value={shopDomain}
            onChange={setShopDomain}
            placeholder="your-store.myshopify.com"
            autoComplete="off"
          />

          <InlineStack align="end">
            <Button
              variant="primary"
              icon={RefreshIcon}
              loading={syncing}
              onClick={() => onSync && onSync()}
            >
              {t("settings.storeSync.button")}
            </Button>
          </InlineStack>
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}
