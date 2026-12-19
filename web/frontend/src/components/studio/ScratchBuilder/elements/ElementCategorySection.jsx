import { Text } from "@shopify/polaris";
import { ElementTile } from "./ElementTile";
import { useI18n } from "../../../../i18n/I18nContext";

/**
 * ElementCategorySection renders a category card with title and a 4-column grid of tool elements.
 */
export function ElementCategorySection({
  category,
  tools,
  onSelect,
  isToolDisabled,
  getDisabledReason,
}) {
  const { t } = useI18n();
  if (!tools || tools.length === 0) return null;

  return (
    <div className="sb-card">
      <Text variant="headingSm" as="h6">
        {t(`studio.elements.categories.${category.id}`, category.title)}
      </Text>

      <div className="sb-element-grid">
        {tools.map((tool) => {
          const disabled = Boolean(isToolDisabled && isToolDisabled(tool));
          const disabledReason = getDisabledReason ? getDisabledReason(tool) : "";
          return (
            <ElementTile
              key={tool.id}
              item={tool}
              onSelect={onSelect}
              disabled={disabled}
              disabledReason={disabledReason}
            />
          );
        })}
      </div>
    </div>
  );
}

export default ElementCategorySection;
