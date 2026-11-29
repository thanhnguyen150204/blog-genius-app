import { BlockStack, InlineStack, Text, Button, Badge } from "@shopify/polaris";
import { RefreshIcon } from "@shopify/polaris-icons";

export function StudioHeader({
  onCreateContent,
  onRefresh,
  isRefreshing = false,
  dataSource = "",
}) {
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
            Content Studio
          </Text>
          {dataSource === "shopify_graphql" && (
            <Badge tone="success">Shopify Live</Badge>
          )}
        </InlineStack>
        <Text variant="bodyMd" tone="subdued">
          Everything you&apos;ve created, newest first — no need to know where it &ldquo;lives&rdquo;.
        </Text>
      </BlockStack>

      <InlineStack gap="200">
        {onRefresh && (
          <Button
            icon={RefreshIcon}
            loading={isRefreshing}
            onClick={onRefresh}
          >
            Sync Shopify
          </Button>
        )}
        <Button variant="primary" onClick={onCreateContent}>
          Create content
        </Button>
      </InlineStack>
    </div>
  );
}

export default StudioHeader;
