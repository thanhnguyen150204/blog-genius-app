import {
  BlockStack,
  Text,
  Button,
  ButtonGroup,
  Select,
  Tooltip,
} from "@shopify/polaris";
import {
  LanguageIcon,
  TextAlignLeftIcon,
  TextAlignCenterIcon,
  TextAlignRightIcon,
} from "@shopify/polaris-icons";
import {
  SOCIAL_ICON_MAP,
  SOCIAL_BRAND_META,
  SOCIAL_PLATFORMS_LIST,
  DEFAULT_SOCIAL_PLATFORM_IDS,
} from "../../../utils/socialIcons";
import { useI18n } from "../../../i18n/I18nContext";
import "./scratchSidebar.scss";

export function ScratchSidebarExport({ postData, onChange }) {
  const { t } = useI18n();
  const socialConfig = postData.socialShare || {
    showShareButtons: false,
    platforms: DEFAULT_SOCIAL_PLATFORM_IDS,
    style: "rounded",
    alignment: "left",
    position: "bottom",
  };

  const handleUpdateConfig = (patch) => {
    const updated = {
      ...socialConfig,
      ...patch,
      appEmbedEnabled: true,
    };
    if (onChange) {
      onChange({ socialShare: updated });
    }
  };

  const handleTogglePlatform = (platformId) => {
    const currentPlatforms = socialConfig.platforms || [];
    const updated = currentPlatforms.includes(platformId)
      ? currentPlatforms.filter((p) => p !== platformId)
      : [...currentPlatforms, platformId];
    handleUpdateConfig({ platforms: updated });
  };

  const languageOptions = [
    { label: "English (Primary)", value: "en" },
    { label: "Vietnamese (Tiếng Việt)", value: "vi" },
    { label: "French (Français)", value: "fr" },
    { label: "German (Deutsch)", value: "de" },
    { label: "Spanish (Español)", value: "es" },
  ];

  const isToggleChecked = Boolean(socialConfig.showShareButtons);
  const validPlatformSet = new Set(DEFAULT_SOCIAL_PLATFORM_IDS);
  const activePlatforms = (socialConfig.platforms || []).filter((id) =>
    validPlatformSet.has(id)
  );
  const enabledCount = activePlatforms.length;

  return (
    <div className="sb-sidebar-shell">
      <div className="sb-sidebar-scroll">
        {/* Top Floating Language Card */}
        <div className="sb-translation-slot">
          <div className="sb-translation-bar">
            <div className="sb-translation-bar__select">
              <Select
                label={t("studio.socialShare.languageLabel", "Language")}
                labelHidden
                options={languageOptions}
                value={postData.language || "en"}
                onChange={(val) => onChange && onChange({ language: val })}
              />
            </div>
            <Tooltip content={t("studio.socialShare.translateContent", "Translate content")} preferredPosition="below">
              <Button
                icon={LanguageIcon}
                variant="tertiary"
                accessibilityLabel={t("studio.socialShare.translateLanguageLabel", "Translate language")}
              />
            </Tooltip>
          </div>
        </div>

        {/* Social Share Cards */}
        <div className="sb-cards">
          <div className="sb-section-header">
            <Text variant="headingMd" as="h5">
              {t("studio.socialShare.heading", "Social Share")}
            </Text>
          </div>

          {/* Card 1: Master Toggle + Alignment / Layout */}
          <div className="sb-card">
            <div className="sb-card__header-row">
              <label
                htmlFor="sb-social-share-toggle"
                style={{ cursor: "pointer", userSelect: "none" }}
              >
                <Text variant="bodyMd" as="span" fontWeight="medium">
                  {t("studio.socialShare.showButtons", "Show Social Media Sharing Buttons")}
                </Text>
              </label>
              <button
                id="sb-social-share-toggle"
                type="button"
                role="switch"
                aria-checked={isToggleChecked}
                className={`sb-pill-toggle ${isToggleChecked ? "is-checked" : ""}`}
                onClick={() =>
                  handleUpdateConfig({ showShareButtons: !socialConfig.showShareButtons })
                }
              >
                <span className="sb-pill-toggle__thumb" />
              </button>
            </div>

            {isToggleChecked && (
              <div className="sb-card__divider-top">
                <BlockStack gap="300">
                  <Select
                    label={t("studio.socialShare.styleLabel", "Button Layout & Style")}
                    options={[
                      {
                        label: t("studio.socialShare.styleOptions.rounded", "Rounded Pills with Icons & Labels"),
                        value: "rounded",
                      },
                      {
                        label: t("studio.socialShare.styleOptions.circle", "Compact Circle Icon Badges"),
                        value: "circle",
                      },
                      {
                        label: t("studio.socialShare.styleOptions.outline", "Minimalist Outline Style"),
                        value: "outline",
                      },
                    ]}
                    value={socialConfig.style || "rounded"}
                    onChange={(val) => handleUpdateConfig({ style: val })}
                  />

                  <BlockStack gap="150">
                    <Text variant="bodyMd" as="span">
                      {t("studio.socialShare.alignmentLabel", "Alignment")}
                    </Text>
                    <ButtonGroup variant="segmented" fullWidth>
                      <Button
                        icon={TextAlignLeftIcon}
                        pressed={(socialConfig.alignment || "left") === "left"}
                        onClick={() => handleUpdateConfig({ alignment: "left" })}
                      >
                        {t("studio.socialShare.alignLeft", "Left")}
                      </Button>
                      <Button
                        icon={TextAlignCenterIcon}
                        pressed={socialConfig.alignment === "center"}
                        onClick={() => handleUpdateConfig({ alignment: "center" })}
                      >
                        {t("studio.socialShare.alignCenter", "Center")}
                      </Button>
                      <Button
                        icon={TextAlignRightIcon}
                        pressed={socialConfig.alignment === "right"}
                        onClick={() => handleUpdateConfig({ alignment: "right" })}
                      >
                        {t("studio.socialShare.alignRight", "Right")}
                      </Button>
                    </ButtonGroup>
                  </BlockStack>
                </BlockStack>
              </div>
            )}
          </div>

          {/* Card 2: Platforms List */}
          {isToggleChecked && (
            <div className="sb-card">
              <div className="sb-card__header-row">
                <div>
                  <Text variant="headingSm" as="h6">
                    {t("studio.socialShare.platformsTitle", "Platforms")}
                  </Text>
                  <Text variant="bodyXs" as="span" tone="subdued">
                    {t("studio.socialShare.platformsSub", "Toggle channels to show on storefront")}
                  </Text>
                </div>
                <Text variant="bodyXs" as="span" tone="subdued">
                  {t("studio.socialShare.activeCount", "{count}/{total} active", {
                    count: enabledCount,
                    total: SOCIAL_PLATFORMS_LIST.length,
                  })}
                </Text>
              </div>

              <div className="sb-social-platform-list">
                {SOCIAL_PLATFORMS_LIST.map((plat) => {
                  const isEnabled = activePlatforms.includes(plat.id);
                  const platLabel = plat.label;
                  const iconSrc = SOCIAL_ICON_MAP[plat.id];
                  const brand = SOCIAL_BRAND_META[plat.id] || {};
                  return (
                    <div
                      key={plat.id}
                      className={`sb-social-platform-item ${!isEnabled ? "is-disabled" : ""}`}
                      style={{
                        "--brand-color": brand.bg || plat.color,
                        "--brand-glow": brand.glow || "rgba(15, 23, 42, 0.18)",
                        "--brand-tint": brand.tint || "#f8fafc",
                      }}
                    >
                      <div className="sb-social-platform-item__left">
                        <span
                          className="sb-social-platform-item__icon-wrap"
                          style={{
                            width: "24px",
                            height: "24px",
                            minWidth: "24px",
                            maxWidth: "24px",
                            maxHeight: "24px",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                            borderRadius: "6px",
                            border: "none",
                            background: "transparent",
                            flexShrink: 0,
                          }}
                        >
                          {iconSrc && (
                            <img
                              src={iconSrc}
                              alt={platLabel}
                              className="sb-social-platform-item__icon-img"
                              style={{
                                width: "24px",
                                height: "24px",
                                maxWidth: "24px",
                                maxHeight: "24px",
                                objectFit: "cover",
                                display: "block",
                                mixBlendMode: "multiply",
                                transform: "scale(1.12)",
                              }}
                            />
                          )}
                        </span>
                        <span className="sb-social-platform-item__name">{platLabel}</span>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-label={t("studio.socialShare.toggleAria", "Toggle {name}", { name: platLabel })}
                        aria-checked={isEnabled}
                        className={`sb-pill-toggle ${isEnabled ? "is-checked" : ""}`}
                        onClick={() => handleTogglePlatform(plat.id)}
                      >
                        <span className="sb-pill-toggle__thumb" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScratchSidebarExport;
