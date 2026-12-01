import { Icon, Tooltip } from "@shopify/polaris";

/**
 * ElementTile renders an individual tool button in the element toolbox grid.
 * Matches Tapita Blog Builder's 36x36 rounded icon badge style.
 */
export function ElementTile({ item, onSelect, disabled = false, disabledReason = "" }) {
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
          ? disabledReason || `${item.label} is already added to this post`
          : item.description || item.label
      }
      preferredPosition="above"
    >
      <button
        type="button"
        className={`sb-element-tile ${disabled ? "is-disabled" : ""}`}
        onClick={handleClick}
        disabled={disabled}
        aria-disabled={disabled}
        aria-label={item.label}
      >
        <div className="sb-element-tile__icon">
          <Icon source={item.icon} tone="base" />
        </div>
        <span className="sb-element-tile__label">{item.label}</span>
      </button>
    </Tooltip>
  );
}

export default ElementTile;
