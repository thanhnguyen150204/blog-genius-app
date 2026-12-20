import { useState, useMemo, useEffect } from "react";
import {
  Modal,
  TextField,
  BlockStack,
  InlineStack,
  Text,
  Badge,
  Thumbnail,
  Box,
  Checkbox,
  RadioButton,
  Spinner,
  Banner,
  Icon,
} from "@shopify/polaris";
import { SearchIcon, ProductIcon, CollectionIcon } from "@shopify/polaris-icons";
import { useAppBridge } from "@shopify/app-bridge-react";
import { useI18n } from "../../i18n/I18nContext";
import { useShopCatalog } from "./useShopCatalog";

const EMPTY_SELECTION = [];
function pickerItem(item) {
  return {
    id: item.id,
    title: item.title,
    handle: item.handle || "",
    vendor: item.vendor || "",
    price: item.price || item.variants?.[0]?.price || "",
    image: item.imageUrl || item.image?.url || item.image?.originalSrc
      || item.images?.[0]?.originalSrc || item.images?.[0]?.url || "",
    productsCount: item.productsCount?.count ?? item.productsCount,
  };
}

export default function ShopifyResourcePicker({
  open,
  onClose,
  onSelect,
  resourceType = "Product",
  multiple = false,
  initialSelection = EMPTY_SELECTION,
  title,
}) {
  const shopify = useAppBridge();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [useFallbackModal, setUseFallbackModal] = useState(false);
  const { t } = useI18n();
  const isCollection = resourceType === "Collection";
  const resource = isCollection ? "collections" : "products";
  const { items, loading, failed, retry } = useShopCatalog(
    open && useFallbackModal, resource, multiple ? "" : searchQuery
  );
  const rawItems = useMemo(() => items.map(pickerItem), [items]);

  useEffect(() => {
    if (open) {
      setSearchQuery("");
      const ids = (initialSelection || []).map((item) =>
        typeof item === "string" ? item : item.id
      );
      setSelectedIds(ids);
    }
  }, [open, initialSelection]);

  useEffect(() => {
    let isCancelled = false;

    if (open && !useFallbackModal) {
      if (typeof shopify?.resourcePicker === "function") {
        shopify
          .resourcePicker({
            type: resourceType.toLowerCase() === "collection" ? "collection" : "product",
            multiple,
            selectionIds: (initialSelection || []).map((item) => ({
              id: typeof item === "string" ? item : item.id,
            })),
          })
          .then((resources) => {
            if (!isCancelled && resources) {
              if (onSelect) onSelect(resources.map(pickerItem));
              if (onClose) onClose();
            } else if (!isCancelled && resources === undefined) {
              if (onClose) onClose();
            }
          })
          .catch((err) => {
            console.warn("App Bridge resourcePicker unavailable, using Polaris modal fallback:", err);
            if (!isCancelled) setUseFallbackModal(true);
          });
      } else {
        setUseFallbackModal(true);
      }
    }

    return () => {
      isCancelled = true;
    };
  }, [open, resourceType, multiple, shopify, useFallbackModal, initialSelection, onSelect, onClose]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!multiple || !q) return rawItems;
    return rawItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.vendor && item.vendor.toLowerCase().includes(q)) ||
        item.handle.toLowerCase().includes(q)
    );
  }, [rawItems, searchQuery, multiple]);

  const handleToggleSelect = (item) => {
    if (multiple) {
      setSelectedIds((prev) =>
        prev.includes(item.id)
          ? prev.filter((id) => id !== item.id)
          : [...prev, item.id]
      );
    } else {
      setSelectedIds([item.id]);
    }
  };

  const chosen = rawItems.filter((item) => selectedIds.includes(item.id));
  const handleConfirm = () => {
    if (loading || failed || !chosen.length) return;
    onSelect?.(chosen);
    onClose?.();
  };

  const modalTitle = title || t(`catalog.${resource}`);

  return (
    <Modal
      open={open && useFallbackModal}
      onClose={onClose}
      title={modalTitle}
      primaryAction={{
        content: t("catalog.select") + (chosen.length ? ` (${chosen.length})` : ""),
        disabled: loading || failed || !chosen.length,
        onAction: handleConfirm,
      }}
      secondaryActions={[
        {
          content: t("common.cancel"),
          onAction: onClose,
        },
      ]}
    >
      <Modal.Section>
        <BlockStack gap="300">
          <TextField
            label={t("common.search")}
            labelHidden
            placeholder={t("common.search")}
            value={searchQuery}
            onChange={setSearchQuery}
            prefix={<Icon source={SearchIcon} tone="subdued" />}
            autoComplete="off"
            clearButton
            onClearButtonClick={() => setSearchQuery("")}
          />

          <Box
            maxHeight="360px"
            overflowY="auto"
            borderWidth="025"
            borderColor="border"
            borderRadius="200"
          >
            {loading ? (
              <Box padding="400"><Spinner size="small" accessibilityLabel={t("common.loading")} /></Box>
            ) : failed ? (
              <Banner tone="critical" action={{ content: t("common.refresh"), onAction: retry }}>
                {t("catalog.error")}
              </Banner>
            ) : filteredItems.length === 0 ? (
              <Box padding="400">
                <Text tone="subdued">{t(searchQuery.trim() ? "catalog.noResults" : `catalog.empty.${resource}`)}</Text>
              </Box>
            ) : (
              <div>
                {filteredItems.map((item, idx) => {
                  const isSelected = selectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggleSelect(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleToggleSelect(item);
                        }
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        padding: "10px 14px",
                        cursor: "pointer",
                        borderBottom: idx < filteredItems.length - 1 ? "1px solid #f1f2f4" : "none",
                        backgroundColor: isSelected ? "#f0f7ff" : "transparent",
                        transition: "background-color 0.15s ease",
                      }}
                    >
                      {multiple ? (
                        <Checkbox
                          checked={isSelected}
                          onChange={() => handleToggleSelect(item)}
                        />
                      ) : (
                        <RadioButton
                          checked={isSelected}
                          onChange={() => handleToggleSelect(item)}
                        />
                      )}

                      <Thumbnail
                        source={item.image || (resourceType === "Collection" ? CollectionIcon : ProductIcon)}
                        alt={item.title}
                        size="small"
                      />

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <InlineStack align="space-between" blockAlign="center">
                          <Text variant="bodyMd" fontWeight="semibold" truncate>
                            {item.title}
                          </Text>
                          {item.price && (
                            <Text variant="bodySm" fontWeight="medium">
                              {item.price}
                            </Text>
                          )}
                          {isCollection && item.productsCount != null && (
                            <Badge tone="info" size="small">
                              {t("catalog.productCount", { count: item.productsCount })}
                            </Badge>
                          )}
                        </InlineStack>

                        <InlineStack gap="200" blockAlign="center">
                          {item.vendor && (
                            <Text variant="bodyXs" tone="subdued">
                              {item.vendor}
                            </Text>
                          )}
                        </InlineStack>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Box>
        </BlockStack>
      </Modal.Section>
    </Modal>
  );
}
