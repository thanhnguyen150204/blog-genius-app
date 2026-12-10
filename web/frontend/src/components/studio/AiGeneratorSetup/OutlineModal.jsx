import { useEffect, useRef, useState } from "react";
import { Modal, Text, BlockStack, Spinner, Badge, InlineStack } from "@shopify/polaris";
import Quill from "quill";
import "quill/dist/quill.snow.css";

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeHtml(html) {
  if (!html) return "";
  // Strip any existing ql-ui spans to prevent duplicate spans during HTML paste
  let clean = html.replace(/<span class="ql-ui"[^>]*><\/span>/gi, "");

  // Strip leading bullet characters, HTML bullet entities, and excessive whitespace from li text
  clean = clean.replace(/<li([^>]*)>([\s\S]*?)<\/li>/gi, (match, attrs, innerText) => {
    const textCleaned = innerText
      .replace(/^(\s*(&bull;|&#8226;|&#x2022;|[•\-\*\u2022\u25E6\u25AA\u25CF\u2013\u2014])\s*)+/gi, "")
      .trim();
    return `<li${attrs}>${textCleaned}</li>`;
  });
  return clean;
}

function convertTextToHtml(text) {
  if (!text || !text.trim()) return "";
  if (text.trim().startsWith("<")) {
    return sanitizeHtml(text);
  }

  const lines = text.split("\n");
  let html = "";
  let inList = false;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      return;
    }

    const isH1 =
      /^heading\s*1\s*:/i.test(trimmed) ||
      /^h1\s*:/i.test(trimmed) ||
      trimmed.startsWith("# ");

    const isH2 =
      /^heading\s*2\s*:/i.test(trimmed) ||
      /^h2\s*:/i.test(trimmed) ||
      trimmed.startsWith("## ");

    const isH3 =
      /^heading\s*3\s*:/i.test(trimmed) ||
      /^h3\s*:/i.test(trimmed) ||
      trimmed.startsWith("### ");

    if (isH1) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      const title = trimmed.replace(/^(?:heading\s*1\s*:|h1\s*:|#)\s*/i, "").trim();
      html += `<h1>${escapeHtml(title)}</h1>`;
    } else if (isH2) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      const title = trimmed.replace(/^(?:heading\s*2\s*:|h2\s*:|##)\s*/i, "").trim();
      html += `<h2>${escapeHtml(title)}</h2>`;
    } else if (isH3) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      const title = trimmed.replace(/^(?:heading\s*3\s*:|h3\s*:|###)\s*/i, "").trim();
      html += `<h3>${escapeHtml(title)}</h3>`;
    } else {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      const item = trimmed
        .replace(/^(\s*(&bull;|&#8226;|&#x2022;|[•\-\*\u2022\u25E6\u25AA\u25CF\u2013\u2014])\s*)+/gi, "")
        .trim();
      html += `<li>${escapeHtml(item)}</li>`;
    }
  });

  if (inList) {
    html += "</ul>";
  }

  return sanitizeHtml(html);
}

export function OutlineModal({
  open,
  onClose,
  outlineContent = "",
  onSave,
  postTitle = "",
  keywords = "",
  briefContext = null,
  onGeneratingProgress,
  onValidationError,
}) {
  const editorContainerRef = useRef(null);
  const quillInstanceRef = useRef(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [outlineProgress, setOutlineProgress] = useState(0);

  useEffect(() => {
    if (!open) {
      quillInstanceRef.current = null;
      setIsGenerating(false);
      setValidationError("");
      return;
    }

    const timer = setTimeout(() => {
      if (editorContainerRef.current && !quillInstanceRef.current) {
        editorContainerRef.current.innerHTML = "";

        const quill = new Quill(editorContainerRef.current, {
          theme: "snow",
          placeholder: "Enter your article outline (H2 sections, H3 subpoints, and FAQ questions)...",
          modules: {
            toolbar: [
              [{ header: [2, 3, false] }],
              [{ list: "bullet" }],
            ],
          },
        });

        if (outlineContent) {
          const htmlContent = convertTextToHtml(outlineContent);
          quill.clipboard.dangerouslyPasteHTML(htmlContent);
        }

        quillInstanceRef.current = quill;
      }
    }, 50);

    return () => {
      clearTimeout(timer);
    };
  }, [open]);

  const handleGenerateAiOutline = async () => {
    const kwList = Array.isArray(keywords)
      ? keywords.map((s) => String(s).trim()).filter(Boolean)
      : String(keywords || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    const cleanTitle = (postTitle || "").trim();
    const primaryKw = (briefContext?.primary_keyword || kwList[0] || "").trim();

    if (!cleanTitle || !primaryKw) {
      setValidationError("Please enter both Post Title and Keywords to generate outline.");
      if (onValidationError) onValidationError();
      return;
    }
    setValidationError("");
    setIsGenerating(true);
    setOutlineProgress(15);
    if (onGeneratingProgress) onGeneratingProgress(true, 15, "Connecting to AI outline engine...");

    try {
      const secondaryKws = kwList.filter(
        (k) => k.toLowerCase() !== primaryKw.toLowerCase()
      );
      const response = await fetch("/api/ai/generate-outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: {
            title: cleanTitle,
            h1_title: cleanTitle,
            keyword: primaryKw,
            primary_keyword: primaryKw,
            secondary_keywords: secondaryKws,
            search_intent: briefContext?.search_intent || "Informational",
            recommended_content_type:
              briefContext?.recommended_content_type || "Informational",
            target_audience: briefContext?.target_audience || "General Readers",
            tone_of_voice: briefContext?.tone_of_voice || "Professional & Informative",
            writing_style: briefContext?.writing_style || "Informative",
            complexity: briefContext?.complexity || "Default",
            language: briefContext?.language || "English(US)",
            business_desc: briefContext?.business_desc || "",
            target_word_count: briefContext?.target_word_count || 1800,
            faq_questions: Array.isArray(briefContext?.faq_questions)
              ? briefContext.faq_questions
              : [],
            referenceContext: briefContext?.referenceContext || "",
          },
        }),
      });

      setOutlineProgress(75);
      if (onGeneratingProgress) onGeneratingProgress(true, 75, "Structuring H1/H2/H3 SEO hierarchy...");

      const text = await response.text();
      let data = {};
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text || "Unable to connect to the server. Please try again.");
      }
      if (!response.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to generate outline. Please try again.");
      }

      const outlineArray = data.outline || [];
      let generatedHtml = "";

      outlineArray.forEach((item) => {
        const rawLvl = String(item.level || "h2").toLowerCase();
        // Post Title is already H1; keep outline clean as H2 -> H3 tree
        if (rawLvl === "h1") return;
        const levelTag = rawLvl === "h3" ? "h3" : "h2";
        const headingText = String(item.title || "").trim();
        if (!headingText) return;
        generatedHtml += `<${levelTag}>${escapeHtml(headingText)}</${levelTag}>`;
      });

      const cleanHtml = sanitizeHtml(generatedHtml);

      if (quillInstanceRef.current) {
        quillInstanceRef.current.setText("");
        quillInstanceRef.current.clipboard.dangerouslyPasteHTML(cleanHtml);
      }
      if (onSave) {
        onSave(cleanHtml);
      }

      setOutlineProgress(100);
      if (onGeneratingProgress) onGeneratingProgress(true, 100, "Outline generated successfully!");
    } catch (err) {
      setValidationError(err.message);
    } finally {
      setIsGenerating(false);
      setOutlineProgress(0);
      if (onGeneratingProgress) onGeneratingProgress(false, 0, "");
    }
  };

  const handleSave = () => {
    if (quillInstanceRef.current) {
      const html = quillInstanceRef.current.root.innerHTML;
      const text = quillInstanceRef.current.getText().trim();
      const sanitized = sanitizeHtml(html);
      onSave(text ? sanitized : "");
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Outline"
      size="large"
      primaryAction={{
        content: "Save",
        onAction: handleSave,
      }}
      secondaryActions={[
        {
          content: "Cancel",
          onAction: onClose,
        },
      ]}
    >
      <Modal.Section>
        <BlockStack gap="300">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "4px",
            }}
          >
            <InlineStack gap="200" blockAlign="center">
              <Text variant="bodySm" fontWeight="medium" as="label">
                Outline (H2 → H3 • Post title is H1)
              </Text>
              {briefContext?.hasBrief && (
                <Badge tone="success">Grounded from Content Brief</Badge>
              )}
            </InlineStack>

            {isGenerating ? (
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Spinner size="small" />
                <Text variant="bodyXs" tone="subdued">
                  {outlineProgress > 0 ? `${outlineProgress}%` : "Generating..."}
                </Text>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGenerateAiOutline}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  color: "#2563eb",
                  fontSize: "13px",
                  fontWeight: 500,
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <span>
                  {briefContext?.hasBrief
                    ? "Regenerate with AI (from Brief)"
                    : "Generate outline"}
                </span>
              </button>
            )}
          </div>

          <div className="outline-quill-wrapper">
            <div ref={editorContainerRef} />
          </div>

          {validationError && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                marginTop: "4px",
              }}
            >
              <span
                style={{
                  color: "#9e2a2b",
                  display: "flex",
                  alignItems: "center",
                  width: "15px",
                  height: "15px",
                  flexShrink: 0,
                }}
              >
                <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-11a1 1 0 112 0v4a1 1 0 11-2 0V7zm1 8a1 1 0 100-2 1 1 0 000 2z"
                    clipRule="evenodd"
                  />
                </svg>
              </span>
              <span
                style={{
                  color: "#9e2a2b",
                  fontSize: "12.5px",
                  fontWeight: 400,
                }}
              >
                {validationError}
              </span>
            </div>
          )}

          <style>{`
            .Polaris-Modal-Dialog__Modal {
              max-width: 720px !important;
            }
            .outline-quill-wrapper {
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
            }
            .outline-quill-wrapper .ql-toolbar.ql-snow {
              border: 1px solid #d4d4d8 !important;
              border-top-left-radius: 8px;
              border-top-right-radius: 8px;
              background-color: #fafafa;
              padding: 8px 14px;
              display: flex;
              align-items: center;
              gap: 8px;
            }
            .outline-quill-wrapper .ql-container.ql-snow {
              border: 1px solid #d4d4d8 !important;
              border-top: none !important;
              border-bottom-left-radius: 8px;
              border-bottom-right-radius: 8px;
              background-color: #ffffff;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            }
            .outline-quill-wrapper .ql-editor {
              min-height: 340px;
              max-height: 500px;
              overflow-y: auto;
              line-height: 1.5;
              color: #111827;
              padding: 18px 22px;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
              font-size: 14px;
            }
            .outline-quill-wrapper .ql-editor h1 {
              font-size: 16px !important;
              font-weight: 700 !important;
              color: #111827 !important;
              line-height: 1.45 !important;
              margin-top: 0 !important;
              margin-bottom: 10px !important;
              padding-left: 0 !important;
            }
            .outline-quill-wrapper .ql-editor h2 {
              font-size: 15px !important;
              font-weight: 700 !important;
              color: #111827 !important;
              line-height: 1.45 !important;
              margin-top: 16px !important;
              margin-bottom: 6px !important;
              padding-left: 0 !important;
            }
            .outline-quill-wrapper .ql-editor h2:first-child,
            .outline-quill-wrapper .ql-editor h1:first-child {
              margin-top: 0 !important;
            }
            .outline-quill-wrapper .ql-editor h3 {
              font-size: 14px !important;
              font-weight: 400 !important;
              color: #4b5563 !important;
              line-height: 1.5 !important;
              margin-top: 4px !important;
              margin-bottom: 5px !important;
              margin-left: 4px !important;
              padding: 1px 0 1px 12px !important;
              border-left: 2px solid #d4d4d8 !important;
            }
            .outline-quill-wrapper .ql-editor p {
              font-size: 14px !important;
              font-weight: 400 !important;
              color: #4b5563 !important;
              line-height: 1.5 !important;
              margin-top: 3px !important;
              margin-bottom: 5px !important;
              margin-left: 4px !important;
              padding: 1px 0 1px 12px !important;
              border-left: 2px solid #e5e7eb !important;
            }
            .outline-quill-wrapper .ql-editor ol,
            .outline-quill-wrapper .ql-editor ul {
              list-style: none !important;
              list-style-type: none !important;
              padding-left: 0 !important;
              margin-top: 3px !important;
              margin-bottom: 8px !important;
            }
            .outline-quill-wrapper .ql-editor li {
              list-style: none !important;
              list-style-type: none !important;
              font-size: 14px !important;
              font-weight: 400 !important;
              color: #4b5563 !important;
              line-height: 1.5 !important;
              margin-top: 4px !important;
              margin-bottom: 5px !important;
              margin-left: 4px !important;
              padding: 1px 0 1px 12px !important;
              border-left: 2px solid #d4d4d8 !important;
              position: relative !important;
            }
            .outline-quill-wrapper .ql-editor li::marker,
            .outline-quill-wrapper .ql-editor li::before,
            .outline-quill-wrapper .ql-editor li > .ql-ui,
            .outline-quill-wrapper .ql-editor li[data-list="bullet"] > .ql-ui:before {
              content: "" !important;
              display: none !important;
            }
            .outline-quill-wrapper .ql-editor.ql-blank::before {
              color: #9ca3af;
              font-style: normal;
              font-size: 14px;
              left: 22px;
            }
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header {
              width: 124px;
            }
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header .ql-picker-label:not([data-value])::before,
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header .ql-picker-item:not([data-value])::before {
              content: 'Paragraph' !important;
            }
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header .ql-picker-label[data-value="2"]::before,
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header .ql-picker-item[data-value="2"]::before {
              content: 'Heading 2' !important;
            }
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header .ql-picker-label[data-value="3"]::before,
            .outline-quill-wrapper .ql-snow .ql-picker.ql-header .ql-picker-item[data-value="3"]::before {
              content: 'Heading 3' !important;
            }
            .outline-quill-wrapper .ql-picker-options {
              background-color: #ffffff !important;
              border-radius: 6px !important;
              box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1) !important;
              padding: 4px 8px !important;
            }
          `}</style>
        </BlockStack>
      </Modal.Section>
    </Modal>
  );
}

export default OutlineModal;
