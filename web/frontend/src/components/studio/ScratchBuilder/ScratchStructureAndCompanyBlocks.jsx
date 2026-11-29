/* eslint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */
import { useState } from "react";
import {
  SOCIAL_PLATFORM_CONFIG,
  renderSocialSvgIcon,
  renderContactChannelIcon,
  RichEditableText,
} from "./ScratchSocialIcons";

export function StructureAndCompanyBlock({
  block,
  index,
  viewport,
  isSelected,
  onSelectBlock,
  onFocusEditing,
  onBlurEditing,
  onUpdateBlock,
}) {
  const [openFaqIndices, setOpenFaqIndices] = useState([0, 1, 2, 3, 4]);
  const [activeFaqIdx, setActiveFaqIdx] = useState(0);
  const [activeFaqField, setActiveFaqField] = useState("answer");
  const [activeCell, setActiveCell] = useState(null);
  const [hoveredSocialIdx, setHoveredSocialIdx] = useState(null);

  if (block.type === "faq-accordion" || block.type === "faq") {
    const faqItems =
      Array.isArray(block.items) && block.items.length > 0
        ? block.items
        : [
            {
              question: block.question || "What is your return policy?",
              answer:
                block.answer || "We offer a 30-day money-back guarantee on all items.",
            },
          ];

    const toggleFaq = (i, e) => {
      e.stopPropagation();
      setOpenFaqIndices((prev) =>
        prev.includes(i) ? prev.filter((idx) => idx !== i) : [...prev, i]
      );
    };

    const updateFaqItem = (itemIdx, field, newVal) => {
      const prevItem = faqItems[itemIdx] || {};
      const prevHtml = prevItem[`${field}Html`] ?? prevItem[field] ?? "";
      if (newVal === prevHtml) return;
      const cleanVal = newVal.replace(/<[^>]+>/g, "");
      const nextItems = faqItems.map((it, i) =>
        i === itemIdx
          ? {
              ...it,
              [field]: cleanVal,
              [`${field}Html`]: newVal,
            }
          : it
      );
      const patch = {
        ...block,
        items: nextItems,
      };
      if (itemIdx === 0) {
        patch[field] = cleanVal;
      }
      onUpdateBlock(index, patch);
    };

    const addFaqItem = (e) => {
      e.stopPropagation();
      const nextIdx = faqItems.length;
      const nextItems = [
        ...faqItems,
        { question: "New Frequently Asked Question?", answer: "Add your detailed answer here." },
      ];
      setOpenFaqIndices((prev) => (prev.includes(nextIdx) ? prev : [...prev, nextIdx]));
      setActiveFaqIdx(nextIdx);
      setActiveFaqField("question");
      onUpdateBlock(index, { ...block, items: nextItems });
    };

    return (
      <div className={`tptb-faq-wrapper ${isSelected ? "is-editing" : ""}`}>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", width: "100%" }}>
          {faqItems.map((faq, idx) => {
            const isOpen = openFaqIndices.includes(idx);
            const isEditingCard = isOpen && isSelected && activeFaqIdx === idx;
            const isEditingQuestion = isEditingCard && activeFaqField === "question";
            const isEditingAnswer = isEditingCard && activeFaqField === "answer";

            return (
              <div
                key={idx}
                className={`tptb-faq-item-card ${isOpen ? "is-open" : ""} ${
                  isEditingCard ? "is-editing-card" : ""
                }`}
                style={{
                  border: isEditingCard
                    ? "1px solid #d2d5d8"
                    : isOpen
                    ? `1px solid ${block.activeBorderColor || "#111827"}`
                    : `1px solid ${block.borderColor || "#e5e7eb"}`,
                  backgroundColor: block.bgColor || "#ffffff",
                  boxShadow: isEditingCard
                    ? "0 4px 12px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04)"
                    : isOpen
                    ? "0 4px 6px -1px rgba(0, 0, 0, 0.05)"
                    : "none",
                }}
              >
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isOpen) {
                      setOpenFaqIndices((prev) => [...prev, idx]);
                    }
                    setActiveFaqIdx(idx);
                    setActiveFaqField("question");
                    if (onSelectBlock) onSelectBlock(index);
                  }}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    padding: isEditingCard
                      ? "10px 14px"
                      : viewport === "mobile"
                      ? "12px 16px"
                      : "14px 18px",
                    cursor: "text",
                    transition: "padding 0.2s ease",
                  }}
                >
                  <div
                    className={`tptb-faq-field-box tptb-faq-question-box ${
                      isEditingCard ? "is-edit-mode" : ""
                    } ${isEditingQuestion ? "is-active-field" : ""}`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: isEditingCard ? "6px 10px" : "0px",
                    }}
                  >
                    <RichEditableText
                      html={faq.questionHtml || faq.question}
                      placeholder="Enter question..."
                      onChange={(newHtml) => updateFaqItem(idx, "question", newHtml)}
                      onFocus={() => {
                        setActiveFaqIdx(idx);
                        setActiveFaqField("question");
                        onFocusEditing && onFocusEditing();
                        onSelectBlock && onSelectBlock(index);
                      }}
                      onBlur={onBlurEditing}
                      style={{
                        fontWeight: 600,
                        fontSize: viewport === "mobile" ? "14.5px" : "16px",
                        color: block.questionColor || "#111827",
                        lineHeight: "1.45",
                      }}
                    />
                  </div>

                  {!isSelected && (
                    <span className="tptb-faq-edit-hint" title="Click question or answer to edit">
                      <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M13.94 3.23a2.25 2.25 0 0 1 3.18 3.18l-8.95 8.95a2.5 2.5 0 0 1-1.06.62l-3.04.87a.75.75 0 0 1-.93-.93l.87-3.04a2.5 2.5 0 0 1 .62-1.06l8.95-8.95Zm2.12 1.06a.75.75 0 0 0-1.06 0l-.97.97 1.77 1.77.97-.97a.75.75 0 0 0 0-1.06l-.71-.71Zm-1.35 3.44-1.77-1.77-6.77 6.77a1 1 0 0 0-.25.43l-.55 1.92 1.92-.55a1 1 0 0 0 .43-.25l6.77-6.77Z" />
                      </svg>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={(e) => toggleFaq(idx, e)}
                    title={isOpen ? "Collapse" : "Expand"}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "6px",
                      border: "none",
                      background: "transparent",
                      cursor: "pointer",
                      borderRadius: "6px",
                      flexShrink: 0,
                    }}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={isOpen ? block.activeBorderColor || "#111827" : "#6b7280"}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{
                        transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                        transition: "transform 0.25s ease",
                      }}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                </div>

                <div className={`tptb-faq-answer-grid ${isOpen ? "is-open" : ""}`}>
                  <div>
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFaqIdx(idx);
                        setActiveFaqField("answer");
                        onSelectBlock && onSelectBlock(index);
                      }}
                      style={{
                        paddingLeft: isEditingCard ? "14px" : viewport === "mobile" ? "16px" : "18px",
                        paddingRight: isEditingCard ? "14px" : viewport === "mobile" ? "16px" : "18px",
                        paddingBottom: isEditingCard ? "10px" : "14px",
                        paddingTop: isEditingCard ? "8px" : "10px",
                        borderTop: "1px solid #f1f2f4",
                        fontSize: viewport === "mobile" ? "13.5px" : "15px",
                        lineHeight: "1.6",
                        color: block.answerColor || "#374151",
                        cursor: "text",
                        transition: "padding 0.2s ease",
                      }}
                    >
                      <div
                        className={`tptb-faq-field-box tptb-faq-answer-box ${
                          isEditingCard ? "is-edit-mode" : ""
                        } ${isEditingAnswer ? "is-active-field" : ""}`}
                        style={{ padding: isEditingCard ? "6px 10px" : "0px" }}
                      >
                        <RichEditableText
                          html={faq.answerHtml || faq.answer}
                          placeholder="Enter answer..."
                          onChange={(newHtml) => updateFaqItem(idx, "answer", newHtml)}
                          onFocus={() => {
                            setActiveFaqIdx(idx);
                            setActiveFaqField("answer");
                            onFocusEditing && onFocusEditing();
                            onSelectBlock && onSelectBlock(index);
                          }}
                          onBlur={onBlurEditing}
                          style={{
                            fontSize: viewport === "mobile" ? "13.5px" : "15px",
                            color: block.answerColor || "#374151",
                            lineHeight: "1.65",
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

        {isSelected && (
          <div style={{ marginTop: "10px", display: "flex", justifyContent: "flex-start" }}>
            <button
              type="button"
              onClick={addFaqItem}
              style={{
                border: "1px dashed #cbd5e1",
                backgroundColor: "#ffffff",
                color: "#2c6ecb",
                borderRadius: "6px",
                padding: "5px 12px",
                fontSize: "12.5px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + Add FAQ item
            </button>
          </div>
        )}
      </div>
    );
  }

  if (block.type === "table") {
    const rawData = Array.isArray(block.data)
      ? block.data
      : Array.isArray(block.rows) && typeof block.rows[0] === "object"
      ? block.rows
      : [];
    const numCols = Number(block.colCount || block.cols || block.headers?.length || 2);
    const numRows = Number(block.rowCount || (Array.isArray(block.rows) ? block.rows.length : block.rows) || rawData.length || 1);

    const headers = Array.from({ length: numCols }, (_, cIdx) =>
      Array.isArray(block.headers) && block.headers[cIdx] !== undefined
        ? block.headers[cIdx]
        : `Heading ${cIdx + 1}`
    );

    const rowsData = Array.from({ length: numRows }, (_, rIdx) => {
      const rowCells = rawData[rIdx] || [];
      return Array.from({ length: numCols }, (_, cIdx) =>
        rowCells[cIdx] !== undefined ? rowCells[cIdx] : "Your text go here"
      );
    });

    const borderCss =
      block.borderStyle === "None"
        ? "none"
        : block.borderStyle === "Dashed"
        ? "1px dashed #d1d5db"
        : "1px solid #e5e7eb";
    const cellPadding = `${block.cellPadding !== undefined ? block.cellPadding : 10}px`;

    const addRow = (e) => {
      e.stopPropagation();
      const emptyRow = Array.from({ length: numCols }, () => "New cell");
      const nextData = [...rowsData, emptyRow];
      onUpdateBlock(index, {
        ...block,
        rowCount: nextData.length,
        data: nextData,
        rows: nextData,
      });
    };

    const removeLastRow = (e) => {
      e.stopPropagation();
      if (rowsData.length <= 1) return;
      const nextData = rowsData.slice(0, -1);
      onUpdateBlock(index, {
        ...block,
        rowCount: nextData.length,
        data: nextData,
        rows: nextData,
      });
    };

    const addCol = (e) => {
      e.stopPropagation();
      const nextHeaders = [...headers, `Heading ${numCols + 1}`];
      const nextData = rowsData.map((r) => [...r, "New cell"]);
      onUpdateBlock(index, {
        ...block,
        colCount: nextHeaders.length,
        headers: nextHeaders,
        data: nextData,
        rows: nextData,
      });
    };

    const removeLastCol = (e) => {
      e.stopPropagation();
      if (numCols <= 1) return;
      const nextHeaders = headers.slice(0, -1);
      const nextData = rowsData.map((r) => r.slice(0, -1));
      onUpdateBlock(index, {
        ...block,
        colCount: nextHeaders.length,
        headers: nextHeaders,
        data: nextData,
        rows: nextData,
      });
    };

    return (
      <div className="ba-table-canvas-container">
        {isSelected && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              flexWrap: "wrap",
              marginBottom: "8px",
            }}
          >
            <button
              type="button"
              onClick={addRow}
              style={{
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11.5px",
                fontWeight: 600,
                color: "#334155",
                cursor: "pointer",
              }}
            >
              + Row
            </button>
            <button
              type="button"
              onClick={removeLastRow}
              disabled={rowsData.length <= 1}
              style={{
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11.5px",
                fontWeight: 600,
                color: rowsData.length <= 1 ? "#cbd5e1" : "#334155",
                cursor: rowsData.length <= 1 ? "not-allowed" : "pointer",
              }}
            >
              - Row
            </button>
            <button
              type="button"
              onClick={addCol}
              style={{
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11.5px",
                fontWeight: 600,
                color: "#334155",
                cursor: "pointer",
              }}
            >
              + Col
            </button>
            <button
              type="button"
              onClick={removeLastCol}
              disabled={numCols <= 1}
              style={{
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11.5px",
                fontWeight: 600,
                color: numCols <= 1 ? "#cbd5e1" : "#334155",
                cursor: numCols <= 1 ? "not-allowed" : "pointer",
              }}
            >
              - Col
            </button>
          </div>
        )}
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: viewport === "mobile" ? "13.5px" : "15px",
              lineHeight: "1.6",
              border: borderCss,
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: block.headerTransparent ? "transparent" : block.headerBg || "#f9fafb",
                  color: block.headerText || "#111827",
                }}
              >
                {headers.map((h, hi) => {
                  const isCellActive = activeCell?.r === -1 && activeCell?.c === hi;
                  return (
                    <th
                      key={hi}
                      className={isCellActive ? "is-active-cell" : ""}
                      style={{
                        padding: cellPadding,
                        textAlign: "left",
                        fontWeight: 600,
                        border: borderCss,
                      }}
                    >
                      <RichEditableText
                        tagName="span"
                        html={h}
                        onChange={(newHtml) => {
                          const nextHeaders = [...headers];
                          nextHeaders[hi] = newHtml;
                          onUpdateBlock(index, { ...block, headers: nextHeaders });
                        }}
                        onFocus={() => {
                          setActiveCell({ r: -1, c: hi });
                          onFocusEditing && onFocusEditing();
                          onSelectBlock && onSelectBlock(index);
                        }}
                        onBlur={() => {
                          setActiveCell(null);
                          onBlurEditing && onBlurEditing();
                        }}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rowsData.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    backgroundColor: block.bodyTransparent ? "transparent" : block.bodyBg || "#ffffff",
                    color: block.bodyText || "#374151",
                  }}
                >
                  {row.map((cell, ci) => {
                    const isCellActive = activeCell?.r === ri && activeCell?.c === ci;
                    return (
                      <td
                        key={ci}
                        className={isCellActive ? "is-active-cell" : ""}
                        style={{ padding: cellPadding, border: borderCss }}
                      >
                        <RichEditableText
                          tagName="span"
                          html={cell}
                          onChange={(newHtml) => {
                            const nextData = rowsData.map((r, r_i) =>
                              r_i === ri ? r.map((c, c_i) => (c_i === ci ? newHtml : c)) : [...r]
                            );
                            onUpdateBlock(index, { ...block, data: nextData, rows: nextData });
                          }}
                          onFocus={() => {
                            setActiveCell({ r: ri, c: ci });
                            onFocusEditing && onFocusEditing();
                            onSelectBlock && onSelectBlock(index);
                          }}
                          onBlur={() => {
                            setActiveCell(null);
                            onBlurEditing && onBlurEditing();
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.type === "company-hero") {
    const facts = block.facts || [
      { label: "Legal Name", value: "Company Corp Inc." },
      { label: "Founded", value: "Established Online Brand" },
      { label: "Headquarters", value: "Global Operations Center" },
      { label: "Team Scale", value: "Specialized Professional Team" },
      { label: "Markets", value: "Worldwide Delivery Network" },
    ];
    const isMobile = viewport === "mobile";

    return (
      <div
        style={{
          padding: isMobile ? "20px 16px" : "32px 28px",
          borderRadius: "14px",
          border: `1px solid ${block.borderColor || "#E2E8F0"}`,
          backgroundColor: block.cardBg || "#F8FAFC",
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "1.35fr 1fr",
          gap: isMobile ? "20px" : "28px",
          alignItems: "center",
          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
          transition: "all 0.2s ease",
        }}
      >
        <div>
          <div
            style={{
              fontSize: "12px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: block.badgeColor || "#64748B",
              marginBottom: "6px",
            }}
          >
            <RichEditableText
              html={block.badge || "COMPANY NAME"}
              placeholder="COMPANY NAME"
              onChange={(html) =>
                onUpdateBlock(index, { ...block, badge: html.replace(/<[^>]+>/g, "") })
              }
              onFocus={() => {
                onFocusEditing && onFocusEditing();
                onSelectBlock && onSelectBlock(index);
              }}
              onBlur={onBlurEditing}
            />
          </div>

          <div
            style={{
              fontSize: isMobile ? "24px" : `${block.titleSize || 34}px`,
              fontWeight: 800,
              color: block.titleColor || "#0F172A",
              lineHeight: "1.18",
              letterSpacing: "-0.02em",
            }}
          >
            <RichEditableText
              html={block.html || block.title || "Organization Fact Sheet"}
              placeholder="Organization Fact Sheet"
              onChange={(newHtml) =>
                onUpdateBlock(index, {
                  ...block,
                  html: newHtml,
                  title: newHtml.replace(/<[^>]+>/g, ""),
                })
              }
              onFocus={() => {
                onFocusEditing && onFocusEditing();
                onSelectBlock && onSelectBlock(index);
              }}
              onBlur={onBlurEditing}
            />
          </div>

          {block.showAccentLine !== false && (
            <div
              style={{
                width: "48px",
                height: "3px",
                backgroundColor: block.accentColor || "#0F172A",
                margin: "12px 0 12px 0",
                borderRadius: "2px",
              }}
            />
          )}

          <div
            style={{
              fontSize: `${block.taglineSize || 15}px`,
              color: block.taglineColor || "#475569",
              lineHeight: "1.6",
              marginBottom: "16px",
            }}
          >
            <RichEditableText
              html={block.tagline || "Quality You Trust, Service You Deserve."}
              placeholder="Quality You Trust, Service You Deserve."
              onChange={(html) =>
                onUpdateBlock(index, { ...block, tagline: html.replace(/<[^>]+>/g, "") })
              }
              onFocus={() => {
                onFocusEditing && onFocusEditing();
                onSelectBlock && onSelectBlock(index);
              }}
              onBlur={onBlurEditing}
            />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {facts.map((fact, fi) => (
              <div
                key={fi}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "5px 10px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  fontSize: "12.5px",
                }}
              >
                <span style={{ fontWeight: 700, color: block.labelColor || "#0F172A" }}>
                  {fact.label}:
                </span>
                <span style={{ color: block.valueColor || "#64748B" }}>{fact.value}</span>
                {isSelected && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateBlock(index, {
                        ...block,
                        facts: facts.filter((_, i) => i !== fi),
                      });
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#94a3b8",
                      cursor: "pointer",
                      padding: "0 2px",
                      fontSize: "14px",
                      lineHeight: 1,
                    }}
                    title="Remove fact"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {isSelected && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateBlock(index, {
                    ...block,
                    facts: [...facts, { label: "Key Fact", value: "Verified Information" }],
                  });
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "4px 10px",
                  backgroundColor: "#ffffff",
                  border: "1px dashed #cbd5e1",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#059669",
                  cursor: "pointer",
                }}
              >
                + Add Fact
              </button>
            )}
          </div>
        </div>

        <div>
          <img
            src={
              block.imageUrl ||
              "https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=600&auto=format&fit=crop&q=80"
            }
            alt={block.title || "Company Profile"}
            style={{
              width: "100%",
              maxHeight: "320px",
              borderRadius: "12px",
              objectFit: "cover",
              display: "block",
              boxShadow: "0 4px 14px rgba(0,0,0,0.06)",
            }}
          />
        </div>
      </div>
    );
  }

  if (block.type === "fact-highlight") {
    return (
      <div
        style={{
          borderRadius: "8px",
          overflow: "hidden",
          border: "1px solid #e2e8f0",
          backgroundColor: block.cardBg || "#FFFFFF",
          boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
        }}
      >
        <div
          style={{
            backgroundColor: block.headerBg || "#008060",
            color: block.headerTextColor || "#FFFFFF",
            padding: "10px 16px",
            fontWeight: 700,
            fontSize: "13.5px",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          <RichEditableText
            html={block.headerTitle || "FACT HIGHLIGHT"}
            placeholder="FACT HIGHLIGHT"
            onChange={(html) =>
              onUpdateBlock(index, {
                ...block,
                headerTitle: html.replace(/<[^>]+>/g, ""),
              })
            }
            onFocus={() => {
              onFocusEditing && onFocusEditing();
              onSelectBlock && onSelectBlock(index);
            }}
            onBlur={onBlurEditing}
          />
        </div>
        <div style={{ padding: "16px 18px" }}>
          <RichEditableText
            html={
              block.html ||
              block.text ||
              "Lorem ipsum dolor sit amet, consectetur adipiscing elit."
            }
            placeholder="Enter fact highlight content..."
            onChange={(newHtml) =>
              onUpdateBlock(index, {
                ...block,
                html: newHtml,
                text: newHtml.replace(/<[^>]+>/g, ""),
              })
            }
            onFocus={() => {
              onFocusEditing && onFocusEditing();
              onSelectBlock && onSelectBlock(index);
            }}
            onBlur={onBlurEditing}
            style={{
              fontSize: "14.5px",
              color: block.cardTextColor || "#202223",
              lineHeight: "1.65",
            }}
          />
        </div>
      </div>
    );
  }

  if (block.type === "contact-grid") {
    const channels = block.channels || [
      { type: "Email", label: "EMAIL", value: "support@store.com" },
      { type: "Phone", label: "PHONE", value: "Available via website" },
      { type: "Website", label: "WEBSITE", value: "Official Store" },
      { type: "Headquarters", label: "HEADQUARTERS", value: "Global Operations" },
    ];
    const isMobile = viewport === "mobile";

    return (
      <div
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: "10px",
          padding: isMobile ? "22px 16px" : "30px 24px",
          backgroundColor: block.cardBg || "#FFFFFF",
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontSize: isMobile ? "24px" : "30px",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            color: block.textColor || "#0F172A",
            marginBottom: block.subtitle ? "8px" : "24px",
          }}
        >
          {block.title || "LET'S GET IN TOUCH"}
        </div>
        {block.subtitle && (
          <p
            style={{
              fontSize: "14px",
              color: "#64748b",
              maxWidth: "580px",
              margin: isMobile ? "0 auto 20px auto" : "0 auto 28px auto",
              lineHeight: "1.6",
            }}
          >
            {block.subtitle}
          </p>
        )}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "flex-start",
            gap: isMobile ? "16px 12px" : "24px 32px",
            width: "100%",
          }}
        >
          {channels.map((ch, ci) => (
            <div
              key={ci}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                minWidth: isMobile ? "130px" : "165px",
                maxWidth: isMobile ? "100%" : "230px",
                flex: isMobile ? "1 1 calc(50% - 12px)" : "1 1 180px",
                padding: isMobile ? "8px 4px" : "10px",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: isMobile ? "40px" : "48px",
                  height: isMobile ? "40px" : "48px",
                  marginBottom: "8px",
                }}
              >
                {renderContactChannelIcon(ch.type, block.iconColor || "#1E293B")}
              </div>
              <div
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  color: "#475569",
                  marginBottom: "4px",
                }}
              >
                {ch.label || ch.type}
              </div>
              <div
                style={{
                  fontSize: isMobile ? "13.5px" : "14.5px",
                  fontWeight: 500,
                  color: block.textColor || "#0F172A",
                  lineHeight: "1.45",
                  wordBreak: "break-word",
                }}
              >
                {ch.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (block.type === "social-strip") {
    const channels = block.channels || [
      { name: "LinkedIn", platform: "linkedin", url: "https://linkedin.com" },
      { name: "Instagram", platform: "instagram", url: "https://instagram.com" },
      { name: "Facebook", platform: "facebook", url: "https://facebook.com" },
      { name: "X", platform: "twitter", url: "https://x.com" },
      { name: "YouTube", platform: "youtube", url: "https://youtube.com" },
    ];
    const isMobile = viewport === "mobile";
    const iconTheme = block.theme || "Brand Colors on Hover";

    return (
      <div
        style={{
          display: "flex",
          justifyContent:
            block.align === "Left"
              ? "flex-start"
              : block.align === "Right"
              ? "flex-end"
              : "center",
          width: "100%",
          padding: "8px 0",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: isMobile ? "center" : "space-evenly",
            flexWrap: isMobile ? "wrap" : "nowrap",
            gap: isMobile ? "8px 12px" : "14px",
            padding: isMobile ? "10px 16px" : "10px 24px",
            borderRadius: "9999px",
            backgroundColor: block.capsuleBg || "#F8FAFC",
            border: `1px solid ${block.borderColor || "#E2E8F0"}`,
            boxShadow: "0 2px 8px -2px rgba(0, 0, 0, 0.05)",
            width: isMobile ? "100%" : `${block.capsuleWidth || 320}px`,
            minWidth: isMobile ? "unset" : "max-content",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          {block.showLabel !== false && (
            <span
              style={{
                fontSize: isMobile ? "13px" : "14px",
                fontWeight: 600,
                color: block.labelColor || "#334155",
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              {block.label || "Follow us:"}
            </span>
          )}

          <div
            style={{
              display: isMobile ? "inline-flex" : "contents",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            {channels.map((ch, ci) => {
              const platKey = (ch.platform || "website").toLowerCase();
              const cfg = SOCIAL_PLATFORM_CONFIG[platKey] || SOCIAL_PLATFORM_CONFIG.website;
              const isHov = hoveredSocialIdx === ci;

              let currentBg = "#ffffff";
              let currentStroke = "#1e293b";
              if (iconTheme === "Color Fill") {
                currentBg = cfg.brandGradient || cfg.brandColor;
                currentStroke = cfg.textColor || "#ffffff";
              } else if (iconTheme === "Brand Colors on Hover" && isHov) {
                currentBg = cfg.brandGradient || cfg.brandColor;
                currentStroke = cfg.textColor || "#ffffff";
              } else if (iconTheme === "Monochrome" && isHov) {
                currentBg = "#0f172a";
                currentStroke = "#ffffff";
              }

              return (
                <a
                  key={ci}
                  href={ch.url || "#"}
                  title={ch.name || cfg.name}
                  onClick={(e) => e.preventDefault()}
                  onMouseEnter={() => setHoveredSocialIdx(ci)}
                  onMouseLeave={() => setHoveredSocialIdx(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: isMobile ? "34px" : "38px",
                    height: isMobile ? "34px" : "38px",
                    borderRadius: "50%",
                    background: currentBg,
                    border: isHov ? "none" : `1px solid ${block.borderColor || "#E2E8F0"}`,
                    color: currentStroke,
                    transform: isHov ? "scale(1.15) translateY(-2px)" : "scale(1)",
                    boxShadow: isHov
                      ? "0 6px 14px rgba(0,0,0,0.14)"
                      : "0 1px 3px rgba(0,0,0,0.04)",
                    transition: "all 0.22s cubic-bezier(0.34, 1.56, 0.64, 1)",
                    textDecoration: "none",
                    flexShrink: 0,
                  }}
                >
                  {renderSocialSvgIcon(platKey, currentStroke, isMobile ? 17 : 19)}
                </a>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
