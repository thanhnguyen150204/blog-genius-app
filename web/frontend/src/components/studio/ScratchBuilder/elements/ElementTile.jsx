import { Icon, Tooltip } from "@shopify/polaris";
import { useI18n } from "../../../../i18n/I18nContext";

/**
 * ElementTile renders an individual tool button in the element toolbox grid.
 * Matches Tapita Blog Builder's 36x36 rounded icon badge style.
 */
export function ElementTile({ item, onSelect, disabled = false, disabledReason = "" }) {
  const { t } = useI18n();
  const label = t(`studio.elements.tools.${item.id}`, item.label);
  const handleClick = () => {
    if (disabled) return;
    if (onSelect) {
      onSelect(item);
    }
  };

  return (
    <Tooltip
      content={
        disabled
          ? disabledReason || `${label} is already added to this post`
          : label
      }
      preferredPosition="above"
    >
      <button
        type="button"
        className={`sb-element-tile ${disabled ? "is-disabled" : ""}`}
        onClick={handleClick}
        disabled={disabled}
        aria-disabled={disabled}
        aria-label={label}
      >
        <div className="sb-element-tile__icon">
          <Icon source={item.icon} tone="base" />
        </div>
        <span className="sb-element-tile__label">{label}</span>
      </button>
    </Tooltip>
  );
}

export default ElementTile;
