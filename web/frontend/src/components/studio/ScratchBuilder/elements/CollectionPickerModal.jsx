import { useState, useEffect, useMemo } from "react";
import {
  Modal,
  TextField,
  Spinner,
  Text,
  Badge,
  Icon,
  Banner,
} from "@shopify/polaris";
import { SearchIcon, CollectionIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../../../i18n/I18nContext";

export function CollectionPickerModal({
  open,
  onClose,
  onSelectCollection,
  selectedId = null,
}) {
  const { isVi } = useI18n();
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [currentSelectedId, setCurrentSelectedId] = useState(selectedId);

  useEffect(() => {
    if (open) {
      setCurrentSelectedId(selectedId);
      setErrorMsg("");
      fetchCollections();
    }
  }, [open, selectedId]);

  const fetchCollections = async () => {
    try {
      setLoading(true);
      setErrorMsg("");
      const res = await fetch("/api/shop/collections");
      const rawText = await res.text();
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }
      if (!res.ok) {
        throw new Error(
          data?.message ||
            (isVi
              ? "Không thể tải danh sách bộ sưu tập từ Shopify."
              : "Failed to load collections from Shopify.")
        );
      }
      if (data?.success && Array.isArray(data.collections)) {
        setCollections(data.collections);
      } else {
        setCollections([]);
      }
    } catch (err) {
      console.error("Failed to load collections from Shopify GraphQL:", err);
      setErrorMsg(
        err?.message ||
          (isVi
            ? "Lỗi kết nối Shopify GraphQL. Vui lòng đồng bộ cửa hàng ở Settings."
            : "Shopify GraphQL connection error. Please sync store in Settings.")
      );
    } finally {
      setLoading(false);
    }
  };

  const filteredCollections = useMemo(() => {
    if (!search.trim()) return collections;
    const q = search.toLowerCase().trim();
    return collections.filter(
      (c) =>
        (c.title || "").toLowerCase().includes(q) ||
        (c.handle || "").toLowerCase().includes(q)
    );
  }, [collections, search]);

  const handleConfirm = () => {
    const chosen = collections.find((c) => c.id === currentSelectedId);
    if (chosen && onSelectCollection) {
      onSelectCollection(chosen);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isVi
          ? "Chọn bộ sưu tập từ cửa hàng Shopify"
          : "Select Collection from Shopify Store"
      }
      primaryAction={{
        content: isVi ? "Chọn bộ sưu tập" : "Select collection",
        onAction: handleConfirm,
        disabled: !currentSelectedId,
      }}
      secondaryActions={[
        {
          content: isVi ? "Hủy" : "Cancel",
          onAction: onClose,
        },
      ]}
    >
      <Modal.Section>
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <TextField
            prefix={<Icon source={SearchIcon} tone="subdued" />}
            placeholder={
              isVi
                ? "Tìm bộ sưu tập theo tên hoặc handle..."
                : "Search collections by title or handle..."
            }
            value={search}
            onChange={setSearch}
            clearButton
            onClearButtonClick={() => setSearch("")}
            autoComplete="off"
          />

          {errorMsg && (
            <Banner tone="critical" onDismiss={() => setErrorMsg("")}>
              <p>{errorMsg}</p>
            </Banner>
          )}

          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "40px 0" }}>
              <Spinner
                accessibilityLabel={
                  isVi
                    ? "Đang tải bộ sưu tập từ Shopify"
                    : "Loading collections from Shopify"
                }
                size="large"
              />
            </div>
          ) : filteredCollections.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "36px 16px",
                color: "#6b7280",
                fontSize: "13px",
              }}
            >
              {search.trim()
                ? isVi
                  ? `Không tìm thấy bộ sưu tập khớp với "${search}".`
                  : `No collections found matching "${search}".`
                : isVi
                ? "Chưa có bộ sưu tập nào trong cửa hàng Shopify."
                : "No collections found in this Shopify store."}
            </div>
          ) : (
            <div
              style={{
                maxHeight: "380px",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                paddingRight: "4px",
              }}
            >
              {filteredCollections.map((c) => {
                const isSelected = currentSelectedId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setCurrentSelectedId(c.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      border: isSelected ? "1.5px solid #09090b" : "1px solid #e4e4e7",
                      backgroundColor: isSelected ? "#f4f4f5" : "#ffffff",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <input
                      type="radio"
                      checked={isSelected}
                      onChange={() => setCurrentSelectedId(c.id)}
                      style={{ cursor: "pointer", accentColor: "#09090b" }}
                    />

                    {c.imageUrl ? (
                      <img
                        src={c.imageUrl}
                        alt={c.title}
                        style={{
                          width: "52px",
                          height: "52px",
                          borderRadius: "6px",
                          objectFit: "cover",
                          border: "1px solid #e4e4e7",
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "52px",
                          height: "52px",
                          borderRadius: "6px",
                          backgroundColor: "#f4f4f5",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Icon source={CollectionIcon} tone="subdued" />
                      </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="bodySm" fontWeight="bold" truncate>
                        {c.title}
                      </Text>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          marginTop: "3px",
                          flexWrap: "wrap",
                        }}
                      >
                        {c.handle && (
                          <span style={{ fontSize: "12px", color: "#6b7280" }}>
                            /collections/{c.handle}
                          </span>
                        )}
                        <Badge tone="info" size="small">
                          {isVi
                            ? `${c.productsCount || 0} sản phẩm`
                            : `${c.productsCount || 0} product(s)`}
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal.Section>
    </Modal>
  );
}
