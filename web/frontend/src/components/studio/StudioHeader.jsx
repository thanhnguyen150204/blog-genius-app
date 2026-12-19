import { BlockStack, InlineStack, Text, Button, Badge } from "@shopify/polaris";
import { RefreshIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";

export function StudioHeader({
  onCreateContent,
  onRefresh,
  isRefreshing = false,
  dataSource = "",
}) {
  const { t } = useI18n();
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        flexWrap: "wrap",
        gap: "16px",
      }}
    >
      <BlockStack gap="100">
        <InlineStack gap="200" blockAlign="center">
          <Text variant="headingLg" as="h1" fontWeight="bold">
            {t("studio.title")}
          </Text>
          {dataSource === "shopify_graphql" && (
            <Badge tone="success">{t("studio.shopifyLive")}</Badge>
          )}
        </InlineStack>
        <Text variant="bodyMd" tone="subdued">
          {t("studio.subtitle")}
        </Text>
      </BlockStack>

      <InlineStack gap="200">
        {onRefresh && (
          <Button
            icon={RefreshIcon}
            loading={isRefreshing}
            onClick={onRefresh}
          >
            {t("studio.syncShopify")}
          </Button>
        )}
        <Button variant="primary" onClick={onCreateContent}>
          {t("studio.createContent")}
        </Button>
      </InlineStack>
    </div>
  );
}

export default StudioHeader;
