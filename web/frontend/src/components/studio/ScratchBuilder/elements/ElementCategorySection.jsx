import { Text } from "@shopify/polaris";
import { ElementTile } from "./ElementTile";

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
  if (!tools || tools.length === 0) return null;

  return (
    <div className="sb-card">
      <Text variant="headingSm" as="h6">
        {category.title}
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
