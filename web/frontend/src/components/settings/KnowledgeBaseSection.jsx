import { useState } from "react";
import {
  Layout,
  Card,
  BlockStack,
  InlineStack,
  Text,
  Icon,
  TextField,
  Collapsible,
  Box,
} from "@shopify/polaris";
import { ChevronDownIcon, ChevronUpIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";

export default function KnowledgeBaseSection({
  knowledgeBase,
  setKnowledgeBase,
}) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(true);

  return (
    <Layout.AnnotatedSection
      id="knowledge-base"
      title={t("settings.knowledgeBase.title")}
      description={t("settings.knowledgeBase.description")}
    >
      <Card>
        <BlockStack gap="300">
          <div
            role="button"
            tabIndex={0}
            onClick={() => setIsOpen(!isOpen)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIsOpen(!isOpen);
              }
            }}
            style={{ cursor: "pointer", userSelect: "none" }}
          >
            <InlineStack align="space-between" blockAlign="start">
              <BlockStack gap="050">
                <Text variant="bodyMd" fontWeight="semibold">
                  {t("settings.knowledgeBase.fieldLabel")}
                </Text>
                <Text variant="bodySm" tone="subdued">
                  {t("settings.knowledgeBase.helper")}
                </Text>
              </BlockStack>
              <Icon
                source={isOpen ? ChevronUpIcon : ChevronDownIcon}
                tone="subdued"
              />
            </InlineStack>
          </div>

          <Collapsible
            id="knowledge-base-collapsible"
            open={isOpen}
            transition={{ duration: "200ms", timingFunction: "ease-in-out" }}
          >
            <Box paddingBlockStart="200">
              <TextField
                label={t("settings.knowledgeBase.fieldLabel")}
                labelHidden
                value={knowledgeBase}
                onChange={setKnowledgeBase}
                multiline={8}
                autoComplete="off"
                placeholder={t("settings.knowledgeBase.placeholder")}
              />
            </Box>
          </Collapsible>
        </BlockStack>
      </Card>
    </Layout.AnnotatedSection>
  );
}
