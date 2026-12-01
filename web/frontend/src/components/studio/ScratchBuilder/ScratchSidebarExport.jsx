import { useState } from "react";
import {
  BlockStack,
  Text,
  Button,
  Select,
  Banner,
  Tooltip,
} from "@shopify/polaris";
import { RefreshIcon, LanguageIcon } from "@shopify/polaris-icons";
import "./scratchSidebar.scss";

const PLATFORMS = [
  { id: "facebook", label: "Facebook", color: "#1877f2" },
  { id: "twitter", label: "X (Twitter)", color: "#111827" },
  { id: "pinterest", label: "Pinterest", color: "#e60023" },
  { id: "linkedin", label: "LinkedIn", color: "#0a66c2" },
  { id: "copylink", label: "Copy Post Link", color: "#64748b" },
];

export function ScratchSidebarExport({ postData, onChange }) {
  const socialConfig = postData.socialShare || {
    appEmbedEnabled: false,
    showShareButtons: false,
    platforms: ["facebook", "twitter", "pinterest", "linkedin", "copylink"],
    style: "rounded",
    position: "bottom",
  };

  const [appEmbedEnabled, setAppEmbedEnabled] = useState(
    Boolean(socialConfig.appEmbedEnabled)
  );
  const [isChecking, setIsChecking] = useState(false);
  const [showEnableSuccess, setShowEnableSuccess] = useState(false);

  const handleUpdateConfig = (patch) => {
    const updated = {
      ...socialConfig,
      ...patch,
      appEmbedEnabled:
        patch.appEmbedEnabled !== undefined ? patch.appEmbedEnabled : appEmbedEnabled,
    };
    if (onChange) {
      onChange({ socialShare: updated });
    }
  };

  const handleEnableAppEmbed = () => {
    setAppEmbedEnabled(true);
    setShowEnableSuccess(true);
    handleUpdateConfig({ appEmbedEnabled: true, showShareButtons: true });
    setTimeout(() => {
      setShowEnableSuccess(false);
    }, 4000);
  };

  const handleCheckAppEmbed = () => {
    setIsChecking(true);
    setTimeout(() => {
      setIsChecking(false);
    }, 500);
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

  const isToggleChecked = Boolean(socialConfig.showShareButtons && appEmbedEnabled);
  const enabledCount = (socialConfig.platforms || []).length;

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
                value={postData.language || "en"}
                onChange={(val) => onChange && onChange({ language: val })}
              />
            </div>
            <Tooltip content="Translate content" preferredPosition="below">
              <Button
                icon={LanguageIcon}
                variant="tertiary"
                accessibilityLabel="Translate language"
              />
            </Tooltip>
          </div>
        </div>

        {/* Social Share Cards */}
        <div className="sb-cards">
          <div className="sb-section-header">
            <Text variant="headingMd" as="h5">
              Social Share
            </Text>
          </div>

          {showEnableSuccess && appEmbedEnabled && (
            <Banner
              title="Social share buttons app embed enabled successfully!"
              tone="success"
              onDismiss={() => setShowEnableSuccess(false)}
            />
          )}

          {!appEmbedEnabled && (
            <Banner
              title='Please enable "Social share buttons app embed" first.'
              tone="warning"
              action={{
                content: "Enable",
                onAction: handleEnableAppEmbed,
              }}
              secondaryAction={{
                icon: RefreshIcon,
                onAction: handleCheckAppEmbed,
                loading: isChecking,
                accessibilityLabel: "Refresh",
              }}
            />
          )}

          {/* Card 1: Master Toggle + Alignment / Layout */}
          <div className="sb-card">
            <div className="sb-card__header-row">
              <label
                htmlFor="sb-social-share-toggle"
                style={{
                  cursor: appEmbedEnabled ? "pointer" : "not-allowed",
                  userSelect: "none",
                  opacity: appEmbedEnabled ? 1 : 0.6,
                }}
              >
                <Text variant="bodyMd" as="span" fontWeight="medium">
                  Show Social Media Sharing Buttons
                </Text>
              </label>
              <button
                id="sb-social-share-toggle"
                type="button"
                role="switch"
                disabled={!appEmbedEnabled}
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
                    label="Button Layout & Style"
                    options={[
                      { label: "Rounded Pills with Icons & Labels", value: "rounded" },
                      { label: "Compact Circle Icon Badges", value: "circle" },
                      { label: "Minimalist Outline Style", value: "outline" },
                    ]}
                    value={socialConfig.style || "rounded"}
                    onChange={(val) => handleUpdateConfig({ style: val })}
                  />

                  <Select
                    label="Position on Page"
                    options={[
                      { label: "Bottom of Article", value: "bottom" },
                      { label: "Top of Article (under title)", value: "top" },
                      { label: "Both Top & Bottom", value: "both" },
                    ]}
                    value={socialConfig.position || "bottom"}
                    onChange={(val) => handleUpdateConfig({ position: val })}
                  />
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
                    Platforms
                  </Text>
                  <Text variant="bodyXs" as="span" tone="subdued">
                    Toggle channels to show on storefront
                  </Text>
                </div>
                <Text variant="bodyXs" as="span" tone="subdued">
                  {`${enabledCount}/${PLATFORMS.length} active`}
                </Text>
              </div>

              <BlockStack gap="200">
                {PLATFORMS.map((plat) => {
                  const isEnabled = (socialConfig.platforms || []).includes(plat.id);
                  return (
                    <div
                      key={plat.id}
                      className={`sb-social-platform-item ${!isEnabled ? "is-disabled" : ""}`}
                    >
                      <div className="sb-social-platform-item__left">
                        <span
                          className="sb-social-platform-item__dot"
                          style={{ backgroundColor: plat.color }}
                        />
                        <span className="sb-social-platform-item__name">{plat.label}</span>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-label={`Toggle ${plat.label}`}
                        aria-checked={isEnabled}
                        className={`sb-pill-toggle ${isEnabled ? "is-checked" : ""}`}
                        onClick={() => handleTogglePlatform(plat.id)}
                      >
                        <span className="sb-pill-toggle__thumb" />
                      </button>
                    </div>
                  );
                })}
              </BlockStack>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScratchSidebarExport;
