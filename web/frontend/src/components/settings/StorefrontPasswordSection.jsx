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

export default function StorefrontPasswordSection({
  storefrontPassword,
  setStorefrontPassword,
  onSave,
  saving = false,
  saveStatus = null,
  onDismissStatus,
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Layout.AnnotatedSection
      id="storefront-password"
      title="Storefront Password"
      description="Used to scan live storefront pages for SEO & GEO audit when your Online Store has password protection enabled."
    >
      <Card>
        <BlockStack gap="300">
          <BlockStack gap="100">
            <Text variant="headingSm" as="h3">
              Online Store password
            </Text>
            <Text variant="bodySm" tone="subdued">
              Find this in Shopify Admin → Online Store → Preferences → Password protection.
            </Text>
          </BlockStack>

          {saveStatus && (
            <Banner tone={saveStatus.tone} onDismiss={onDismissStatus}>
              <p>{saveStatus.message}</p>
            </Banner>
          )}

          <TextField
            label="Storefront password"
            labelHidden
            type={showPassword ? "text" : "password"}
            value={storefrontPassword}
            onChange={setStorefrontPassword}
            placeholder="Enter your Shopify storefront password..."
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
              Save password
            </Button>
          </InlineStack>
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}

