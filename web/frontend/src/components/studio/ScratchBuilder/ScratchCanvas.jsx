import { useState, useRef, useEffect } from "react";
import { Button, Icon } from "@shopify/polaris";
import {
  UploadIcon,
  ImageIcon,
  MagicIcon,
  DeleteIcon,
  DuplicateIcon,
  DragHandleIcon,
  PlusIcon,
  EditIcon,
  RefreshIcon,
  ChevronDownIcon,
} from "@shopify/polaris-icons";
import { addImageToLibrary } from "../../../mock/imageLibraryData";
import { BlockFormattingToolbar } from "./BlockFormattingToolbar";
import { ScratchProductCardBlock } from "./ScratchProductCardBlock";
import { RichEditableText } from "./ScratchSocialIcons";
import { MediaAndCommerceBlock } from "./ScratchMediaAndCommerceBlocks";
import { StructureAndCompanyBlock } from "./ScratchStructureAndCompanyBlocks";
import {
  SOCIAL_ICON_MAP,
  SOCIAL_BRAND_META,
  DEFAULT_SOCIAL_PLATFORM_IDS,
} from "../../../utils/socialIcons";
import "./ScratchCanvas.css";

const TEXT_TOOLBAR_TYPES = new Set([
  "heading",
  "paragraph",
  "quote",
  "callout",
  "list",
  "image-text",
  "faq",
  "faq-accordion",
  "fact-highlight",
  "company-hero",
  "table",
]);

function getSpbTypeClass(type) {
  if (type === "heading") return "type_text";
  if (type === "faq" || type === "faq-accordion") return "type_faq_accordion";
  if (type === "image-text") return "type_text_with_image";
  if (type === "image-gallery") return "type_gallery";
  if (type === "product-grid") return "type_product_grid";
  if (type === "collection" || type === "collection-card") return "type_collection_card";
  if (type === "fact-highlight") return "type_fact_card";
  if (type === "company-hero") return "type_company_hero";
  if (type === "contact-grid") return "type_company_contact_grid";
  if (type === "social-strip") return "type_company_social_channels";
  return `type_${type || "paragraph"}`;
}

function QuickElementInsertMenu({ onSelect, onClose }) {
  const menuRef = useRef(null);

  useEffect(() => {
    const handleDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleDown);
    return () => document.removeEventListener("mousedown", handleDown);
  }, [onClose]);

  const items = [
    {
      type: "heading",
      title: "Heading",
      shortcut: "/h3",
      iconText: "T",
      payload: { type: "heading", level: "h3", text: "Heading 3", align: "left" },
    },
    {
      type: "paragraph",
      title: "Paragraph",
      shortcut: "/p",
      iconText: "≡",
      payload: { type: "paragraph", text: "Your text goes here.", align: "left" },
    },
    {
      type: "quote",
      title: "Quote",
      shortcut: "/q",
      iconText: "❝",
      payload: { type: "quote", text: "Your quote text goes here." },
    },
    {
      type: "table",
      title: "Table",
      shortcut: "/t",
      iconText: "⊞",
      payload: {
        type: "table",
        rows: 2,
        cols: 2,
        headers: ["Heading 1", "Heading 2"],
        data: [["Your text go here", "Your text go here"]],
      },
    },
    {
      type: "list",
      title: "List",
      shortcut: "/l",
      iconText: "⁝≡",
      payload: { type: "list", style: "bullet", items: ["List item 1", "List item 2"] },
    },
    {
      type: "image-text",
      title: "Image & Text",
      shortcut: "/it",
      iconText: "🖼",
      payload: {
        type: "image-text",
        text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
        imagePosition: "left",
      },
    },
  ];

  return (
    <div
      ref={menuRef}
      style={{
        position: "absolute",
        top: "calc(100% + 6px)",
        left: 0,
        zIndex: 150,
        width: "270px",
        backgroundColor: "#ffffff",
        borderRadius: "10px",
        border: "1px solid #e4e4e7",
        boxShadow: "0 10px 25px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.05)",
        padding: "6px",
        userSelect: "none",
        animation: "toolbarFadeIn 0.12s ease-out forwards",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        style={{
          fontSize: "11px",
          color: "#9ca3af",
          padding: "4px 8px 6px 8px",
          fontWeight: 500,
        }}
      >
        Select an element to insert below
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        {items.map((item) => (
          <div
            key={item.type}
            onClick={() => onSelect(item.payload)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "6px 8px",
              borderRadius: "6px",
              cursor: "pointer",
              transition: "background-color 0.12s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f4f4f5")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "6px",
                  border: "1px solid #e4e4e7",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "#18181b",
                  backgroundColor: "#fafafa",
                }}
              >
                {item.iconText}
              </div>
              <span style={{ fontSize: "13.5px", fontWeight: 500, color: "#18181b" }}>
                {item.title}
              </span>
            </div>
            <span style={{ fontSize: "11.5px", color: "#9ca3af", fontFamily: "monospace" }}>
              {item.shortcut}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AutoGrowTextarea({
  value,
  onChange,
  onFocus,
  onBlur,
  placeholder,
  style = {},
  className = "",
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr", width: "100%", position: "relative" }}>
      <div
        aria-hidden="true"
        style={{
          gridArea: "1 / 1 / 2 / 2",
          visibility: "hidden",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          overflowWrap: "break-word",
          fontFamily: "inherit",
          fontSize: style.fontSize || "inherit",
          fontWeight: style.fontWeight || "inherit",
          lineHeight: style.lineHeight || "inherit",
          letterSpacing: style.letterSpacing || "inherit",
          padding: style.padding || 0,
          margin: 0,
          boxSizing: "border-box",
          minHeight: "1.4em",
        }}
      >
        {(value || placeholder || " ") + " "}
      </div>
      <textarea
        value={value || ""}
        onChange={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        className={className}
        style={{
          gridArea: "1 / 1 / 2 / 2",
          width: "100%",
          height: "100%",
          display: "block",
          boxSizing: "border-box",
          border: "none",
          outline: "none",
          backgroundColor: "transparent",
          resize: "none",
          overflow: "hidden",
          fontFamily: "inherit",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          overflowWrap: "break-word",
          margin: 0,
          padding: 0,
          ...style,
        }}
      />
    </div>
  );
}

export function ScratchCanvas({
  postData,
  onPostDataChange,
  blocks = [],
  onUpdateBlock,
  onHydrateBlock,
  onDeleteBlock,
  onInsertBlock,
  onDuplicateBlock,
  onMoveUp,
  onMoveDown,
  onReorderBlock,
  onOpenLibraryModal,
  onOpenAiImageModal,
  viewport = "desktop",
  selectedBlockIndex = null,
  onSelectBlock,
  isTocSelected = false,
  onSelectToc,
}) {
  const [editingBlockId, setEditingBlockId] = useState(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingFeaturedImage, setIsEditingFeaturedImage] = useState(false);
  const [isTocCollapsed, setIsTocCollapsed] = useState(false);
  const [insertMenuTargetIndex, setInsertMenuTargetIndex] = useState(null);
  const [draggingIndex, setDraggingIndex] = useState(null);
  const draggingIndexRef = useRef(null);
  const mainColRef = useRef(null);
  const sortableRef = useRef(null);
  const dragCleanupRef = useRef(null);
  const fileInputRef = useRef(null);

  const resetDragState = () => {
    if (dragCleanupRef.current) {
      const cleanup = dragCleanupRef.current;
      dragCleanupRef.current = null;
      cleanup();
    }
    draggingIndexRef.current = null;
    setDraggingIndex(null);
  };

  useEffect(() => {
    return () => {
      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
    };
  }, []);

  const handlePointerDownDrag = (e, index) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();

    resetDragState();

    const wrapperEl = e.currentTarget.closest(".ba-sortitem-wrapper");
    const listEl = sortableRef.current;
    const container = mainColRef.current;
    if (!wrapperEl || !listEl) return;

    const startY = e.clientY;
    let lastClientY = e.clientY;
    let hasMoved = false;
    let ghostEl = null;
    let autoScrollRaf = null;
    let snapshot = [];
    let fromPos = -1;
    let toPos = -1;
    let listGap = 14;
    let dragSlotHeight = 0;

    const rect = wrapperEl.getBoundingClientRect();

    const buildSnapshot = () => {
      const scrollTop = container ? container.scrollTop : 0;
      const computedGap = parseFloat(window.getComputedStyle(listEl).rowGap || "14");
      listGap = Number.isNaN(computedGap) ? 14 : computedGap;
      dragSlotHeight = rect.height + listGap;

      const els = Array.from(
        listEl.querySelectorAll(":scope > .ba-sortitem-wrapper[data-block-index]")
      );
      snapshot = els.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          el,
          blockIndex: Number(el.getAttribute("data-block-index")),
          height: r.height,
          midDocY: r.top + scrollTop + r.height / 2,
        };
      });
      fromPos = snapshot.findIndex((item) => item.blockIndex === index);
      toPos = fromPos;
    };

    const applyLiveDisplacement = (clientY) => {
      if (fromPos === -1 || snapshot.length === 0) return;
      const scrollTop = container ? container.scrollTop : 0;
      const pointerDocY = clientY + scrollTop;

      let rawPos = snapshot.length;
      for (let p = 0; p < snapshot.length; p++) {
        if (pointerDocY < snapshot[p].midDocY) {
          rawPos = p;
          break;
        }
      }
      const nextToPos = fromPos < rawPos ? rawPos - 1 : rawPos;
      if (nextToPos === toPos) return;
      toPos = nextToPos;

      let placeholderShift = 0;
      for (let p = 0; p < snapshot.length; p++) {
        if (p === fromPos) continue;
        if (toPos > fromPos && p > fromPos && p <= toPos) {
          snapshot[p].el.style.transform = `translate3d(0, ${-dragSlotHeight}px, 0)`;
          placeholderShift += snapshot[p].height + listGap;
        } else if (toPos < fromPos && p >= toPos && p < fromPos) {
          snapshot[p].el.style.transform = `translate3d(0, ${dragSlotHeight}px, 0)`;
          placeholderShift -= snapshot[p].height + listGap;
        } else {
          snapshot[p].el.style.transform = "";
        }
      }

      snapshot[fromPos].el.style.transform =
        placeholderShift !== 0 ? `translate3d(0, ${placeholderShift}px, 0)` : "";
    };

    const createGhost = () => {
      const clone = wrapperEl.cloneNode(true);
      clone.classList.remove("is-selected", "is-text-editing", "is-menu-open", "is-dragging");
      clone.classList.add("ba-drag-ghost");
      clone.removeAttribute("id");
      clone.removeAttribute("data-block-index");
      clone.querySelectorAll(".drag-and-add, .ba-formatting-toolbar").forEach((node) => node.remove());
      clone.style.position = "fixed";
      clone.style.left = `${rect.left}px`;
      clone.style.top = `${rect.top}px`;
      clone.style.width = `${rect.width}px`;
      clone.style.height = `${Math.min(rect.height, 260)}px`;
      clone.style.margin = "0";
      clone.style.overflow = "hidden";
      clone.style.pointerEvents = "none";
      clone.style.zIndex = "9999";
      clone.style.transform = "translate3d(0, 0, 0) scale(1.015)";
      document.body.appendChild(clone);
      return clone;
    };

    const stopAutoScroll = () => {
      if (autoScrollRaf !== null) {
        cancelAnimationFrame(autoScrollRaf);
        autoScrollRaf = null;
      }
    };

    const tickAutoScroll = () => {
      if (!container || draggingIndexRef.current === null) {
        autoScrollRaf = null;
        return;
      }
      const cRect = container.getBoundingClientRect();
      const edgeThreshold = 80;
      let delta = 0;
      if (lastClientY < cRect.top + edgeThreshold) {
        const ratio = Math.min(1, (cRect.top + edgeThreshold - lastClientY) / edgeThreshold);
        delta = -Math.ceil(4 + ratio * 18);
      } else if (lastClientY > cRect.bottom - edgeThreshold) {
        const ratio = Math.min(1, (lastClientY - (cRect.bottom - edgeThreshold)) / edgeThreshold);
        delta = Math.ceil(4 + ratio * 18);
      }
      if (delta !== 0) {
        container.scrollTop += delta;
        applyLiveDisplacement(lastClientY);
      }
      autoScrollRaf = requestAnimationFrame(tickAutoScroll);
    };

    const clearTransforms = () => {
      for (const item of snapshot) {
        item.el.style.transform = "";
      }
    };

    const cleanup = () => {
      stopAutoScroll();
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("pointercancel", onPointerCancel, true);
      window.removeEventListener("keydown", onKeyDown, true);
      document.body.classList.remove("is-ba-block-dragging");
      clearTransforms();
      if (ghostEl && ghostEl.parentNode) {
        ghostEl.parentNode.removeChild(ghostEl);
        ghostEl = null;
      }
    };

    const activateDrag = () => {
      hasMoved = true;
      buildSnapshot();
      draggingIndexRef.current = index;
      setInsertMenuTargetIndex(null);
      setEditingBlockId(null);
      setDraggingIndex(index);
      document.body.classList.add("is-ba-block-dragging");
      ghostEl = createGhost();
      autoScrollRaf = requestAnimationFrame(tickAutoScroll);
    };

    const onPointerMove = (moveEvent) => {
      lastClientY = moveEvent.clientY;
      const dy = moveEvent.clientY - startY;

      if (!hasMoved) {
        if (Math.abs(dy) < 4) return;
        activateDrag();
      }

      moveEvent.preventDefault();
      if (ghostEl) {
        ghostEl.style.transform = `translate3d(0, ${dy}px, 0) scale(1.015)`;
      }
      applyLiveDisplacement(moveEvent.clientY);
    };

    const onPointerUp = () => {
      const fromIndex = draggingIndexRef.current;
      const finalIndex =
        toPos >= 0 && snapshot[toPos] ? snapshot[toPos].blockIndex : fromIndex;
      cleanup();
      dragCleanupRef.current = null;
      draggingIndexRef.current = null;
      setDraggingIndex(null);

      if (hasMoved && fromIndex !== null && finalIndex !== null && finalIndex !== fromIndex) {
        if (onReorderBlock) {
          onReorderBlock(fromIndex, finalIndex);
        } else if (finalIndex < fromIndex && onMoveUp) {
          onMoveUp(fromIndex);
        } else if (finalIndex > fromIndex && onMoveDown) {
          onMoveDown(fromIndex);
        }
      }
    };

    const onPointerCancel = () => {
      resetDragState();
    };

    const onKeyDown = (keyEvent) => {
      if (keyEvent.key === "Escape") {
        resetDragState();
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerCancel, true);
    window.addEventListener("keydown", onKeyDown, true);
  };

  const toRoman = (num) => {
    const romanNumerals = [
      { value: 10, symbol: "X" },
      { value: 9, symbol: "IX" },
      { value: 5, symbol: "V" },
      { value: 4, symbol: "IV" },
      { value: 1, symbol: "I" },
    ];
    let result = "";
    for (const { value, symbol } of romanNumerals) {
      while (num >= value) {
        result += symbol;
        num -= value;
      }
    }
    return result || String(num);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target.result;
        onPostDataChange({ featuredImage: dataUrl });
        addImageToLibrary({ url: dataUrl, filename: file.name, title: file.name });
      };
      reader.readAsDataURL(file);
    }
  };

  const deviceClass =
    viewport === "mobile" ? "device_f_m_" : viewport === "tablet" ? "device_f_t_" : "device_f_l_";
  const titleFontSize =
    viewport === "mobile" ? "24px" : viewport === "tablet" ? "28px" : "32px";

  return (
    <div
      ref={mainColRef}
      className="ba-main-col"
      onClick={() => {
        setIsEditingFeaturedImage(false);
        setInsertMenuTargetIndex(null);
        if (onSelectBlock) onSelectBlock(null);
      }}
    >
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFileUpload}
      />

      <div
        className={`ba-canvas ${deviceClass}`}
        onClick={(e) => {
          e.stopPropagation();
          setIsEditingFeaturedImage(false);
          setInsertMenuTargetIndex(null);
          if (onSelectBlock) onSelectBlock(null);
        }}
      >
        {/* Article H1 Title matching b-article-heading.is-editing */}
        <div
          className={`b-article-heading ${isEditingTitle ? "is-editing" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            setIsEditingFeaturedImage(false);
            if (onSelectBlock) onSelectBlock(null);
          }}
        >
          <AutoGrowTextarea
            value={postData.title || ""}
            onChange={(e) => onPostDataChange({ title: e.target.value })}
            onFocus={() => setIsEditingTitle(true)}
            onBlur={() => setIsEditingTitle(false)}
            placeholder="Article title"
            style={{
              fontSize: titleFontSize,
              fontWeight: 700,
              color: "#111827",
              lineHeight: "1.25",
              letterSpacing: "-0.015em",
              transition: "font-size 0.35s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          />
        </div>

        {/* Featured Image matching b-article-image-ctn.is-editing */}
        <div
          className={`b-article-image-ctn ${isEditingFeaturedImage ? "is-editing" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            setIsEditingFeaturedImage(true);
            setIsEditingTitle(false);
            if (onSelectBlock) onSelectBlock(null);
          }}
        >
          {postData.featuredImage ? (
            <div className="b-article-image-wrap">
              <img
                src={postData.featuredImage}
                alt={postData.imageAlt || "Featured image"}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (postData.imageFallbackUrl && e.target.src !== postData.imageFallbackUrl) {
                    e.target.src = postData.imageFallbackUrl;
                    return;
                  }
                  e.target.onerror = null;
                }}
                style={{
                  width: "100%",
                  maxWidth: "100%",
                  height: "auto",
                  display: "block",
                  margin: "0 auto",
                }}
              />
              <div className="b-article-image-actions" onClick={(e) => e.stopPropagation()}>
                <Button size="slim" icon={EditIcon} onClick={() => fileInputRef.current?.click()}>
                  Replace
                </Button>
                <Button
                  size="slim"
                  icon={DeleteIcon}
                  tone="critical"
                  variant="plain"
                  onClick={() => onPostDataChange({ featuredImage: null })}
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <div
              className="b-article-image-wrap"
              style={{
                border: "1.5px dashed #cbd5e1",
                padding: "32px 20px",
                backgroundColor: "#fafafa",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
              }}
            >
              <div
                style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center" }}
                onClick={(e) => e.stopPropagation()}
              >
                <Button icon={UploadIcon} size="slim" onClick={() => fileInputRef.current?.click()}>
                  Upload file
                </Button>
                <Button
                  icon={ImageIcon}
                  size="slim"
                  onClick={() => onOpenLibraryModal && onOpenLibraryModal(null)}
                >
                  Select from library
                </Button>
                <Button
                  icon={MagicIcon}
                  size="slim"
                  onClick={() => onOpenAiImageModal && onOpenAiImageModal(null)}
                >
                  Generate with AI
                </Button>
              </div>
            </div>
          )}
        </div>

        {(() => {
          const summaryEntries = blocks
            .map((b, i) => ({ block: b, index: i }))
            .filter(({ block }) => block?.type === "answer-block");
          if (summaryEntries.length === 0) return null;

          return (
            <div className="ba-sortable" style={{ marginTop: "14px", marginBottom: "6px" }}>
              {summaryEntries.map(({ block, index }) => {
                const blockKey = block.id || index;
                const isEditing = editingBlockId === blockKey;
                const isSelected = selectedBlockIndex === index;
                const isHiddenOnCurrentViewport =
                  (block.hideDesktop && viewport === "desktop") ||
                  (block.hideTablet && viewport === "tablet") ||
                  (block.hideMobile && viewport === "mobile");

                const variantStyle = block.variantStyle || "blog-builder";
                const bgColor = block.bgColor || "#f4f6f8";
                const borderColor = block.borderColor || "#e2e8f0";
                const accentColor = block.accentColor || "#2563eb";
                const titleColor = block.titleColor || "#111827";
                const textColor = block.textColor || "#202223";
                const borderRadius = block.borderRadius ?? 6;
                const paddingV = block.paddingVertical ?? 14;
                const paddingH = block.paddingHorizontal ?? 18;
                const fontSize = block.fontSize ?? 15;

                return (
                  <div
                    key={blockKey}
                    id={block.id || `b-${index}`}
                    className={`ba-sortitem-wrapper ${isSelected ? "is-selected" : ""} ${
                      isEditing ? "is-text-editing" : ""
                    }`}
                    style={{ opacity: isHiddenOnCurrentViewport ? 0.4 : 1 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsEditingTitle(false);
                      setIsEditingFeaturedImage(false);
                      setInsertMenuTargetIndex(null);
                      if (onSelectBlock) onSelectBlock(index);
                    }}
                  >
                    <div className="drag-and-add" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="ba-gutter-btn is-danger"
                        title="Delete summary block"
                        onClick={() => onDeleteBlock && onDeleteBlock(index)}
                      >
                        <Icon source={DeleteIcon} />
                      </button>
                    </div>

                    <div className="ba-sortitem">
                      <div
                        className={`spb-item type_answer_block ${
                          isSelected || isEditing ? "editing-item" : ""
                        }`}
                      >
                        <div className="spb-item-inner">
                          <div
                            className="tp-answer-block geo-answer-block"
                            style={{
                              backgroundColor: bgColor,
                              border: `1px solid ${borderColor}`,
                              ...(variantStyle === "left-accent"
                                ? { borderLeft: `4px solid ${accentColor}` }
                                : {}),
                              borderRadius: `${borderRadius}px`,
                              padding:
                                viewport === "mobile"
                                  ? `${Math.max(10, paddingV - 2)}px ${Math.max(12, paddingH - 4)}px`
                                  : `${paddingV}px ${paddingH}px`,
                            }}
                          >
                            {block.showTitle !== false && (
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  color: titleColor,
                                  fontWeight: 700,
                                  fontSize: "13.5px",
                                  marginBottom: "6px",
                                }}
                              >
                                {variantStyle === "ai-green" && (
                                  <Icon source={MagicIcon} tone="success" />
                                )}
                                <span>{block.title || "Direct Answer Summary"}</span>
                              </div>
                            )}
                            <AutoGrowTextarea
                              value={block.text || ""}
                              onChange={(e) =>
                                onUpdateBlock(index, { ...block, text: e.target.value })
                              }
                              onFocus={() => {
                                setEditingBlockId(blockKey);
                                if (onSelectBlock) onSelectBlock(index);
                              }}
                              onBlur={() => setEditingBlockId(null)}
                              placeholder="Enter direct answer summary..."
                              style={{
                                fontSize:
                                  viewport === "mobile"
                                    ? `${Math.max(13, fontSize - 1)}px`
                                    : `${fontSize}px`,
                                color: textColor,
                                lineHeight: "1.6",
                                fontWeight: 400,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {postData.tableOfContents?.enabled && (() => {
          const toc = postData.tableOfContents;
          const excluded = (toc.excludedHeadingTypes || []).map((t) => t.toLowerCase());
          const detectedHeadings = blocks
            .filter(
              (b) =>
                b.type === "heading" &&
                b.text?.trim() &&
                !excluded.includes((b.level || "h2").toLowerCase())
            )
            .map((b, i) => ({
              id: b.id || `h-${i}`,
              level: b.level || "h2",
              text: b.text,
            }));

          const layoutClass =
            toc.layout === "3-col"
              ? "toc-columns-3"
              : toc.layout === "2-col"
              ? "toc-columns-2"
              : "";

          return (
            <div
              className={`tpt-toc-card-outer ${isTocSelected ? "is-editing" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsEditingFeaturedImage(false);
                setIsEditingTitle(false);
                setInsertMenuTargetIndex(null);
                if (onSelectToc) onSelectToc();
              }}
            >
              <div className="tpt-toc-canvas-wrapper">
                {detectedHeadings.length === 0 ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      padding: "4px 0",
                    }}
                  >
                    <span style={{ fontStyle: "italic", fontSize: "13px", color: "#64748b" }}>
                      Table of contents is empty. Click <strong>Update ToC</strong> to add headings.
                    </span>
                    <Button
                      size="slim"
                      icon={RefreshIcon}
                      onClick={() => {
                        onInsertBlock({
                          type: "heading",
                          level: "h2",
                          text: "1. Strategic Overview & Objectives",
                        });
                        onInsertBlock({
                          type: "heading",
                          level: "h2",
                          text: "2. Key Ecommerce Tactics for 2026",
                        });
                      }}
                    >
                      Update ToC
                    </Button>
                  </div>
                ) : (
                  <div>
                    <div
                      className={`tpt-toc-collapsible ${toc.collapsible ? "is-collapsible" : ""}`}
                      onClick={() => toc.collapsible && setIsTocCollapsed((prev) => !prev)}
                    >
                      <span>{toc.title || "Table of Contents"}</span>
                      {toc.collapsible && (
                        <span className={`tpt-toc-chevron ${isTocCollapsed ? "is-collapsed" : ""}`}>
                          <Icon source={ChevronDownIcon} tone="base" />
                        </span>
                      )}
                    </div>

                    <div className={`tpt-toc-collapse-body ${isTocCollapsed ? "is-collapsed" : ""}`}>
                      <div className="tpt-toc-collapse-inner">
                        <div className={`tpt-toc-list ${layoutClass}`}>
                          {detectedHeadings.map((h, i) => {
                            let prefix = "";
                            if (toc.listStyle === "numbered") prefix = `${i + 1}. `;
                            else if (toc.listStyle === "bulleted") prefix = "• ";
                            else if (toc.listStyle === "roman") prefix = `${toRoman(i + 1)}. `;

                            const indentPadding =
                              toc.indentation === "hierarchical"
                                ? h.level === "h3"
                                  ? "20px"
                                  : h.level === "h4"
                                  ? "36px"
                                  : h.level === "h5"
                                  ? "52px"
                                  : "0px"
                                : "0px";

                            const linkColor =
                              toc.textColor && toc.textColor !== "#000000"
                                ? toc.textColor
                                : h.level === "h2" || h.level === "h1"
                                ? "#1f2937"
                                : "#4b5563";

                            return (
                              <div key={h.id || i} style={{ paddingLeft: indentPadding }}>
                                <a
                                  href={`#${h.id}`}
                                  className="tpt-toc-link"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    const el = document.getElementById(h.id);
                                    if (el) {
                                      el.scrollIntoView({ behavior: "smooth", block: "center" });
                                    }
                                  }}
                                  style={{
                                    color: linkColor,
                                    fontWeight: h.level === "h2" || h.level === "h1" ? 500 : 400,
                                  }}
                                >
                                  {prefix && (
                                    <span style={{ color: "#6b7280", marginRight: "4px" }}>
                                      {prefix}
                                    </span>
                                  )}
                                  <span>{h.text}</span>
                                </a>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <div
          ref={sortableRef}
          className={`ba-sortable ${draggingIndex !== null ? "is-dragging-active" : ""}`}
        >
          {blocks.map((block, index) => {
            if (!block || block.type === "answer-block") return null;
            const blockKey = block.id || index;
            const isEditing = editingBlockId === blockKey;
            const isSelected = selectedBlockIndex === index;
            const isMenuOpen = insertMenuTargetIndex === index;
            const isDragging = draggingIndex === index;
            const isHiddenOnCurrentViewport =
              (block.hideDesktop && viewport === "desktop") ||
              (block.hideTablet && viewport === "tablet") ||
              (block.hideMobile && viewport === "mobile");
            const showFormattingToolbar =
              isSelected && draggingIndex === null && TEXT_TOOLBAR_TYPES.has(block.type);

            return (
              <div
                key={blockKey}
                id={block.id || `b-${index}`}
                data-block-index={index}
                className={`ba-sortitem-wrapper ${isSelected ? "is-selected" : ""} ${
                  isEditing ? "is-text-editing" : ""
                } ${isMenuOpen ? "is-menu-open" : ""} ${isDragging ? "is-dragging" : ""}`}
                style={{ opacity: isHiddenOnCurrentViewport ? 0.4 : 1 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsEditingTitle(false);
                  setIsEditingFeaturedImage(false);
                  setInsertMenuTargetIndex(null);
                  if (onSelectBlock) onSelectBlock(index);
                }}
              >
                <div className="drag-and-add" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="ba-gutter-btn ba-drag-handle"
                    title="Drag to reorder"
                    aria-label="Drag to reorder section"
                    onPointerDown={(e) => handlePointerDownDrag(e, index)}
                  >
                    <Icon source={DragHandleIcon} />
                  </button>

                  <div style={{ position: "relative" }}>
                    <button
                      type="button"
                      className="ba-gutter-btn"
                      title="Add element below"
                      onClick={() =>
                        setInsertMenuTargetIndex(insertMenuTargetIndex === index ? null : index)
                      }
                    >
                      <Icon source={PlusIcon} />
                    </button>

                    {insertMenuTargetIndex === index && (
                      <QuickElementInsertMenu
                        onSelect={(elementPayload) => {
                          onInsertBlock(elementPayload, index);
                          setInsertMenuTargetIndex(null);
                        }}
                        onClose={() => setInsertMenuTargetIndex(null)}
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    className="ba-gutter-btn"
                    title="Duplicate section"
                    onClick={() => onDuplicateBlock && onDuplicateBlock(index)}
                  >
                    <Icon source={DuplicateIcon} />
                  </button>

                  <button
                    type="button"
                    className="ba-gutter-btn is-danger"
                    title="Delete section"
                    onClick={() => onDeleteBlock && onDeleteBlock(index)}
                  >
                    <Icon source={DeleteIcon} />
                  </button>
                </div>

                {/* Inner Block Item */}
                <div className="ba-sortitem">
                  {showFormattingToolbar && (
                    <BlockFormattingToolbar
                      block={block}
                      onUpdateBlock={(updated) => onUpdateBlock(index, updated)}
                      onClose={() => onSelectBlock && onSelectBlock(null)}
                    />
                  )}

                  <div
                    className={`spb-item ${getSpbTypeClass(block.type)} ${
                      isSelected || isEditing ? "editing-item" : ""
                    }`}
                  >
                    <div className="spb-item-inner">
                      {block.type === "heading" && (
                        <RichEditableText
                          html={block.html || block.text}
                          onChange={(newHtml) =>
                            onUpdateBlock(index, {
                              ...block,
                              html: newHtml,
                              text: newHtml.replace(/<[^>]+>/g, ""),
                            })
                          }
                          onFocus={() => {
                            setEditingBlockId(blockKey);
                            if (onSelectBlock) onSelectBlock(index);
                          }}
                          onBlur={() => setEditingBlockId(null)}
                          onSlashTrigger={() => setInsertMenuTargetIndex(index)}
                          placeholder="Enter heading..."
                          style={{
                            fontSize:
                              block.level === "h1"
                                ? viewport === "mobile"
                                  ? "24px"
                                  : viewport === "tablet"
                                  ? "28px"
                                  : "32px"
                                : block.level === "h3"
                                ? viewport === "mobile"
                                  ? "18px"
                                  : viewport === "tablet"
                                  ? "20px"
                                  : "22px"
                                : block.level === "h4"
                                ? "18px"
                                : viewport === "mobile"
                                ? "20px"
                                : viewport === "tablet"
                                ? "24px"
                                : "26px",
                            fontWeight:
                              block.isBold !== undefined ? (block.isBold ? 800 : 400) : 700,
                            fontStyle: block.isItalic ? "italic" : "normal",
                            textDecoration:
                              [
                                block.isUnderline ? "underline" : "",
                                block.isStrike ? "line-through" : "",
                              ]
                                .filter(Boolean)
                                .join(" ") || "none",
                            textAlign: block.align || "left",
                            color: block.textColor || "#111827",
                            backgroundColor:
                              block.highlightColor && block.highlightColor !== "transparent"
                                ? block.highlightColor
                                : "transparent",
                            lineHeight: "1.32",
                            letterSpacing: "-0.015em",
                          }}
                        />
                      )}

                      {block.type === "paragraph" && (
                        <RichEditableText
                          html={block.html || block.text}
                          onChange={(newHtml) =>
                            onUpdateBlock(index, {
                              ...block,
                              html: newHtml,
                              text: newHtml.replace(/<[^>]+>/g, ""),
                            })
                          }
                          onFocus={() => {
                            setEditingBlockId(blockKey);
                            if (onSelectBlock) onSelectBlock(index);
                          }}
                          onBlur={() => setEditingBlockId(null)}
                          onSlashTrigger={() => setInsertMenuTargetIndex(index)}
                          placeholder="Type '/' to add elements"
                          style={{
                            fontSize:
                              block.fontSizeTreatment === "compact"
                                ? "13.5px"
                                : block.fontSizeTreatment === "large"
                                ? "17px"
                                : block.fontSizeTreatment === "featured"
                                ? "20px"
                                : viewport === "mobile"
                                ? "14.5px"
                                : "16px",
                            fontWeight: block.isBold ? 700 : 400,
                            fontStyle: block.isItalic ? "italic" : "normal",
                            textDecoration:
                              [
                                block.isUnderline ? "underline" : "",
                                block.isStrike ? "line-through" : "",
                              ]
                                .filter(Boolean)
                                .join(" ") || "none",
                            textAlign: block.align || "left",
                            color: block.textColor || "#1f2937",
                            backgroundColor:
                              block.highlightColor && block.highlightColor !== "transparent"
                                ? block.highlightColor
                                : "transparent",
                            lineHeight: "1.75",
                            letterSpacing: "0.004em",
                          }}
                        />
                      )}

                      {block.type === "quote" && (
                        <blockquote
                          style={{
                            margin:
                              viewport === "mobile" ? "6px 8px" : "8px 24px",
                            paddingLeft: "18px",
                            borderLeft: "3px solid #18181b",
                          }}
                        >
                          <RichEditableText
                            html={block.html || block.text}
                            placeholder="Enter quote..."
                            onChange={(newHtml) =>
                              onUpdateBlock(index, {
                                ...block,
                                html: newHtml,
                                text: newHtml.replace(/<[^>]+>/g, ""),
                              })
                            }
                            onFocus={() => {
                              setEditingBlockId(blockKey);
                              if (onSelectBlock) onSelectBlock(index);
                            }}
                            onBlur={() => setEditingBlockId(null)}
                            style={{
                              fontSize: viewport === "mobile" ? "14.5px" : "15.5px",
                              lineHeight: "1.7",
                              color: block.textColor || "#18181b",
                              fontStyle: "italic",
                            }}
                          />
                          {(block.author || isSelected) && (
                            <div
                              style={{
                                marginTop: "6px",
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                                fontSize: "13px",
                                fontWeight: 600,
                                color: "#64748b",
                                fontStyle: "normal",
                              }}
                            >
                              <span>—</span>
                              <RichEditableText
                                tagName="span"
                                html={block.author || ""}
                                placeholder="Author or source..."
                                onChange={(newHtml) =>
                                  onUpdateBlock(index, {
                                    ...block,
                                    author: newHtml.replace(/<[^>]+>/g, "").trim(),
                                  })
                                }
                                onFocus={() => {
                                  setEditingBlockId(blockKey);
                                  if (onSelectBlock) onSelectBlock(index);
                                }}
                                onBlur={() => setEditingBlockId(null)}
                              />
                            </div>
                          )}
                        </blockquote>
                      )}

                      {block.type === "list" && (
                        <div
                          style={{
                            padding: "2px 4px",
                            backgroundColor:
                              block.highlightColor && block.highlightColor !== "transparent"
                                ? block.highlightColor
                                : "transparent",
                            borderRadius: "6px",
                            textAlign: block.align || "left",
                          }}
                        >
                          {block.style === "numbered" ? (
                            <ol
                              style={{
                                margin: 0,
                                paddingLeft: "26px",
                                color: block.textColor || "#1f2937",
                                fontSize: viewport === "mobile" ? "14.5px" : "15.5px",
                                lineHeight: "1.75",
                                fontWeight: block.isBold ? 700 : 400,
                                fontStyle: block.isItalic ? "italic" : "normal",
                              }}
                            >
                              {(block.items || []).map((liItem, liIdx) => (
                                <li key={liIdx} style={{ marginBottom: "4px" }}>
                                  <RichEditableText
                                    tagName="span"
                                    html={
                                      typeof liItem === "string"
                                        ? liItem
                                        : liItem.html || liItem.text || ""
                                    }
                                    onChange={(newHtml) => {
                                      const newItems = [...(block.items || [])];
                                      newItems[liIdx] = newHtml;
                                      onUpdateBlock(index, { ...block, items: newItems });
                                    }}
                                    onFocus={() => {
                                      setEditingBlockId(blockKey);
                                      if (onSelectBlock) onSelectBlock(index);
                                    }}
                                    onBlur={() => setEditingBlockId(null)}
                                  />
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <ul
                              style={{
                                margin: 0,
                                paddingLeft: "26px",
                                color: block.textColor || "#1f2937",
                                fontSize: viewport === "mobile" ? "14.5px" : "15.5px",
                                lineHeight: "1.75",
                                fontWeight: block.isBold ? 700 : 400,
                                fontStyle: block.isItalic ? "italic" : "normal",
                              }}
                            >
                              {(block.items || []).map((liItem, liIdx) => (
                                <li key={liIdx} style={{ marginBottom: "4px" }}>
                                  <RichEditableText
                                    tagName="span"
                                    html={
                                      typeof liItem === "string"
                                        ? liItem
                                        : liItem.html || liItem.text || ""
                                    }
                                    onChange={(newHtml) => {
                                      const newItems = [...(block.items || [])];
                                      newItems[liIdx] = newHtml;
                                      onUpdateBlock(index, { ...block, items: newItems });
                                    }}
                                    onFocus={() => {
                                      setEditingBlockId(blockKey);
                                      if (onSelectBlock) onSelectBlock(index);
                                    }}
                                    onBlur={() => setEditingBlockId(null)}
                                  />
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {block.type === "image-text" && (
                        <div
                          className="tptb-text-with-image"
                          style={{
                            flexDirection:
                              viewport === "mobile"
                                ? "column"
                                : block.imagePosition === "right"
                                ? "row-reverse"
                                : "row",
                            gap:
                              viewport === "mobile"
                                ? "18px"
                                : viewport === "tablet"
                                ? "24px"
                                : "36px",
                            alignItems:
                              viewport === "mobile"
                                ? "stretch"
                                : block.verticalAlign === "top"
                                ? "flex-start"
                                : block.verticalAlign === "bottom"
                                ? "flex-end"
                                : "center",
                          }}
                        >
                          <div
                            className="tptb-text-with-image-img"
                            style={{
                              flex: viewport === "mobile" ? "none" : "0 0 42%",
                              width: viewport === "mobile" ? "100%" : "42%",
                              minWidth: 0,
                            }}
                          >
                            {block.imageUrl ? (
                              <img
                                src={block.imageUrl}
                                alt={block.imageAlt || ""}
                                style={{
                                  width: "100%",
                                  height: "auto",
                                  maxHeight: viewport === "mobile" ? "320px" : "none",
                                  borderRadius: "12px",
                                  objectFit: "cover",
                                  display: "block",
                                }}
                              />
                            ) : (
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectBlock && onSelectBlock(index);
                                  onOpenLibraryModal &&
                                    onOpenLibraryModal({
                                      blockIndex: index,
                                      field: "imageUrl",
                                    });
                                }}
                                style={{
                                  width: "100%",
                                  height: "180px",
                                  border: "1.5px dashed #cbd5e1",
                                  borderRadius: "12px",
                                  backgroundColor: "#f8fafc",
                                  display: "flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: "8px",
                                  cursor: "pointer",
                                  color: "#64748b",
                                }}
                              >
                                <Icon source={ImageIcon} tone="subdued" />
                                <span style={{ fontSize: "13px", fontWeight: 500 }}>
                                  Add Image
                                </span>
                              </div>
                            )}
                          </div>

                          <div
                            className="tptb-text-with-image-text"
                            style={{
                              flex: 1,
                              minWidth: 0,
                              textAlign: block.align || block.horizontalAlign || "left",
                            }}
                          >
                            <RichEditableText
                              html={block.html || block.text}
                              placeholder="Type '/' to add elements"
                              onChange={(newHtml) =>
                                onUpdateBlock(index, {
                                  ...block,
                                  html: newHtml,
                                  text: newHtml.replace(/<[^>]+>/g, ""),
                                })
                              }
                              onFocus={() => {
                                setEditingBlockId(blockKey);
                                if (onSelectBlock) onSelectBlock(index);
                              }}
                              onBlur={() => setEditingBlockId(null)}
                              style={{
                                fontSize: viewport === "mobile" ? "14.5px" : "15.5px",
                                lineHeight: "1.7",
                                color: block.textColor || "#1f2937",
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {block.type === "callout" && (
                        <div
                          className="callout-box"
                          style={{
                            borderLeft: "4px solid #0ea5e9",
                            backgroundColor: "#f0f9ff",
                            borderRadius: "4px 10px 10px 4px",
                            padding: viewport === "mobile" ? "12px 14px" : "16px 20px",
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: "14px",
                              color: "#0f172a",
                              marginBottom: "6px",
                            }}
                          >
                            <RichEditableText
                              tagName="div"
                              html={block.title || "Practical Tip"}
                              placeholder="Callout title..."
                              onChange={(newHtml) =>
                                onUpdateBlock(index, {
                                  ...block,
                                  title: newHtml.replace(/<[^>]+>/g, "").trim(),
                                })
                              }
                              onFocus={() => {
                                setEditingBlockId(blockKey);
                                if (onSelectBlock) onSelectBlock(index);
                              }}
                              onBlur={() => setEditingBlockId(null)}
                            />
                          </div>
                          <RichEditableText
                            html={block.html || block.text || ""}
                            placeholder="Enter callout insight or tip..."
                            onChange={(newHtml) =>
                              onUpdateBlock(index, {
                                ...block,
                                html: newHtml,
                                text: newHtml.replace(/<[^>]+>/g, ""),
                              })
                            }
                            onFocus={() => {
                              setEditingBlockId(blockKey);
                              if (onSelectBlock) onSelectBlock(index);
                            }}
                            onBlur={() => setEditingBlockId(null)}
                            style={{
                              fontSize: viewport === "mobile" ? "13.5px" : "14.5px",
                              color: "#334155",
                              lineHeight: "1.65",
                            }}
                          />
                        </div>
                      )}

                      {(block.type === "product" || block.type === "product-card") && (
                        <ScratchProductCardBlock
                          block={block}
                          viewport={viewport}
                          onSelectSelf={() => onSelectBlock && onSelectBlock(index)}
                          onSelectBlock={onSelectBlock}
                          onUpdateBlock={(updated) =>
                            onHydrateBlock
                              ? onHydrateBlock(index, updated)
                              : onUpdateBlock && onUpdateBlock(index, updated)
                          }
                        />
                      )}

                      {(block.type === "image" ||
                        block.type === "video" ||
                        block.type === "image-gallery" ||
                        block.type === "collection" ||
                        block.type === "collection-card" ||
                        block.type === "product-grid" ||
                        block.type === "button" ||
                        block.type === "custom-html") && (
                        <MediaAndCommerceBlock
                          block={block}
                          index={index}
                          viewport={viewport}
                          isSelected={isSelected}
                          onSelectBlock={onSelectBlock}
                          onUpdateBlock={onUpdateBlock}
                          onOpenLibraryModal={onOpenLibraryModal}
                          onOpenAiImageModal={onOpenAiImageModal}
                        />
                      )}

                      {(block.type === "faq-accordion" ||
                        block.type === "faq" ||
                        block.type === "table" ||
                        block.type === "company-hero" ||
                        block.type === "fact-highlight" ||
                        block.type === "contact-grid" ||
                        block.type === "social-strip") && (
                        <StructureAndCompanyBlock
                          block={block}
                          index={index}
                          viewport={viewport}
                          isSelected={isSelected}
                          onSelectBlock={onSelectBlock}
                          onFocusEditing={() => setEditingBlockId(blockKey)}
                          onBlurEditing={() => setEditingBlockId(null)}
                          onUpdateBlock={onUpdateBlock}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom quick-add row */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            onInsertBlock(
              { type: "paragraph", text: "", html: "", align: "left" },
              blocks.length - 1
            );
          }}
          style={{
            marginTop: "10px",
            padding: "10px 14px",
            color: "#9ca3af",
            fontSize: "15px",
            borderRadius: "8px",
            border: "1.5px dashed transparent",
            backgroundColor: "transparent",
            cursor: "text",
            display: "flex",
            alignItems: "center",
            transition: "all 0.15s ease",
            userSelect: "none",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = "#d1d5db";
            e.currentTarget.style.backgroundColor = "#fafafa";
            e.currentTarget.style.color = "#6b7280";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = "transparent";
            e.currentTarget.style.backgroundColor = "transparent";
            e.currentTarget.style.color = "#9ca3af";
          }}
        >
          Type &apos;/&apos; to add elements
        </div>

        {/* Social Share Storefront Preview */}
        {postData.socialShare?.showShareButtons && (() => {
          const shareAlignment = postData.socialShare.alignment || "left";
          const shareStyle = postData.socialShare.style || "rounded";
          const isOutline = shareStyle === "outline";
          const isCircle = shareStyle === "circle";
          const alignItems =
            shareAlignment === "center"
              ? "center"
              : shareAlignment === "right"
              ? "flex-end"
              : "flex-start";
          const justifyContent =
            shareAlignment === "center"
              ? "center"
              : shareAlignment === "right"
              ? "flex-end"
              : "flex-start";
          const btnRadius =
            shareStyle === "square"
              ? "4px"
              : shareStyle === "rounded" || isCircle || shareStyle === "pill"
              ? "9999px"
              : "8px";
          const btnPadding = isCircle ? "6px 10px" : "6px 14px";

          return (
            <div
              style={{
                marginTop: "24px",
                paddingTop: "20px",
                borderTop: "1px solid #f1f2f4",
                display: "flex",
                flexDirection: "column",
                alignItems,
                gap: "10px",
                transition: "align-items 180ms ease",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#475569" }}>
                Share this article:
              </div>
              <div
                className="bg-social-share-row"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent,
                  gap: "8px",
                  width: "100%",
                }}
              >
                {(
                  (postData.socialShare.platforms || DEFAULT_SOCIAL_PLATFORM_IDS).filter(
                    (plat) => plat !== "copylink" && Boolean(SOCIAL_ICON_MAP[plat])
                  )
                ).map((plat) => {
                  const info = SOCIAL_BRAND_META[plat] || {
                    name: plat,
                    bg: "#475569",
                    glow: "rgba(71, 85, 105, 0.3)",
                    tint: "#f1f5f9",
                  };
                  const iconSrc = SOCIAL_ICON_MAP[plat];
                  return (
                    <div
                      key={plat}
                      title={info.name}
                      className={`bg-social-share-btn${isCircle ? " is-circle" : ""}`}
                      style={{
                        "--brand-color": info.bg,
                        "--brand-glow": info.glow,
                        padding: isCircle ? 0 : btnPadding,
                        width: isCircle ? "40px" : undefined,
                        height: isCircle ? "40px" : undefined,
                        borderRadius: btnRadius,
                        backgroundColor: isOutline ? "transparent" : "#ffffff",
                        color: isOutline ? info.bg : "#0f172a",
                        border: isOutline
                          ? `1.5px solid ${info.bg}`
                          : "none",
                        fontSize: "12.5px",
                        fontWeight: 600,
                        boxShadow: isOutline
                          ? "none"
                          : "0 1px 4px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(15, 23, 42, 0.05)",
                      }}
                    >
                      <span
                        className="bg-social-share-btn__icon-wrap"
                        style={{
                          width: isCircle ? "24px" : "20px",
                          height: isCircle ? "24px" : "20px",
                          borderRadius: isCircle ? "9999px" : "5px",
                          overflow: "hidden",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <img
                          src={iconSrc}
                          alt={info.name}
                          className="bg-social-share-btn__icon"
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            display: "block",
                            mixBlendMode: "multiply",
                            transform: "scale(1.12)",
                          }}
                        />
                      </span>
                      {!isCircle && <span className="bg-social-share-btn__label">{info.name}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}

export default ScratchCanvas;
