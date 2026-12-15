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

export default function StoreSyncSection({
  shopDomain,
  setShopDomain,
  onSync,
  syncing = false,
  syncStatus = null,
  onDismissStatus,
}) {
  return (
    <Layout.AnnotatedSection
      id="store-sync"
      title="Connected Shopify Store"
      description="Sync your active Shopify store connection when switching between development stores or local environments."
    >
      <Card>
        <BlockStack gap="300">
          <BlockStack gap="100">
            <Text variant="headingSm" as="h3">
              Store domain
            </Text>
          </BlockStack>

          {syncStatus && (
            <Banner tone={syncStatus.tone} onDismiss={onDismissStatus}>
              <p>{syncStatus.message}</p>
            </Banner>
          )}

          <TextField
            label="Store domain"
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
              Sync Store
            </Button>
          </InlineStack>
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}
