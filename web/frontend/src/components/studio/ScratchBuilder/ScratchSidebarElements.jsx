import { useState } from "react";
import { Button, Select, Text, Tooltip } from "@shopify/polaris";
import { LanguageIcon } from "@shopify/polaris-icons";
import {
  ELEMENT_CATEGORIES,
  ELEMENT_TOOLS,
  ElementCategorySection,
} from "./elements";
import { useI18n } from "../../../i18n/I18nContext";
import "./scratchSidebar.scss";

export function ScratchSidebarElements({ onInsertBlock, onSelectTool, blocks = [] }) {
  const { t } = useI18n();
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const hasSummaryBlock = blocks.some((b) => b?.type === "answer-block");

  const languageOptions = [
    { value: "en", label: "English (Primary)" },
    { value: "vi", label: "Vietnamese" },
    { value: "fr", label: "French" },
    { value: "de", label: "German" },
    { value: "es", label: "Spanish" },
  ];

  const isToolDisabled = (tool) =>
    tool?.type === "answer-block" && hasSummaryBlock;

  const getDisabledReason = (tool) =>
    tool?.type === "answer-block" && hasSummaryBlock
      ? t("studio.elements.summaryLimit")
      : "";

  const handleToolClick = (tool) => {
    if (isToolDisabled(tool)) return;
    if (onSelectTool) {
      onSelectTool(tool);
    }
    if (onInsertBlock && tool.defaultPayload) {
      onInsertBlock({
        ...tool.defaultPayload,
        id: `block-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      });
    }
  };

  return (
    <div className="sb-sidebar-shell">
      <div className="sb-sidebar-scroll">
        {/* Top Floating Language Card */}
        <div className="sb-translation-slot">
          <div className="sb-translation-bar">
            <div className="sb-translation-bar__select">
              <Select
                label="Language"
                labelHidden
                options={languageOptions}
                value={selectedLanguage}
                onChange={setSelectedLanguage}
              />
            </div>
            <Tooltip content={t("studio.elements.translateContent")} preferredPosition="below">
              <Button
                icon={LanguageIcon}
                variant="tertiary"
                accessibilityLabel={t("studio.elements.translateContent")}
              />
            </Tooltip>
          </div>
        </div>

        {/* Element Cards */}
        <div className="sb-cards">
          <div className="sb-section-header">
            <Text variant="headingMd" as="h5">
              {t("studio.elements.title")}
            </Text>
            <Text variant="bodyXs" as="span" tone="subdued">
              {t("studio.elements.subtitle")}
            </Text>
          </div>

          {ELEMENT_CATEGORIES.map((category) => {
            const categoryTools = ELEMENT_TOOLS.filter(
              (tool) => tool.category === category.id
            );

            return (
              <ElementCategorySection
                key={category.id}
                category={category}
                tools={categoryTools}
                onSelect={handleToolClick}
                isToolDisabled={isToolDisabled}
                getDisabledReason={getDisabledReason}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default ScratchSidebarElements;
