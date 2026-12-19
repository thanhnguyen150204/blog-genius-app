import { useState, useEffect } from "react";
import {
  BlockStack,
  InlineStack,
  Text,
  Badge,
  Card,
  Button,
  Modal,
  Banner,
} from "@shopify/polaris";
import { ArrowLeftIcon } from "@shopify/polaris-icons";
import { AiStyleToneSettings } from "./AiStyleToneSettings";
import { BusinessContextCard } from "./BusinessContextCard";
import { TypeSpecificSettingsCard } from "./TypeSpecificSettingsCard";
import { KeywordAndScheduleSettings } from "./KeywordAndScheduleSettings";
import { PostTitleAndOutlineSettings } from "./PostTitleAndOutlineSettings";
import { getSavedKeywords } from "../../../utils/savedKeywordsStorage";
import { ProductPicker, CollectionPicker } from "../../common";

function escapeOutlineHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clampBriefText(str = "", max = 95) {
  const clean = String(str || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sliced = clean.slice(0, max);
  const sp = sliced.lastIndexOf(" ");
  return (sp >= Math.floor(max * 0.6) ? sliced.slice(0, sp) : sliced)
    .replace(/[,;:\-–—]+$/, "")
    .trim();
}

function buildOutlineHtmlFromBrief(brief) {
  if (!brief || !brief.primary_keyword) return "";
  const isVi = String(brief.language || "").toLowerCase().startsWith("vi");
  const kwShort = clampBriefText(brief.primary_keyword, 55);

  const talkingPoints = Array.isArray(brief.key_talking_points)
    ? brief.key_talking_points
        .map((pt) => (typeof pt === "string" ? pt : pt?.point || ""))
        .map((s) => clampBriefText(s, 78))
        .filter(Boolean)
    : [];

  let html = "";

  const h2Core = isVi
    ? `Điều gì làm nên giá trị cốt lõi của ${kwShort}?`
    : `What makes ${kwShort} meaningful and worth choosing?`;
  html += `<h2>${escapeOutlineHtml(h2Core)}</h2>`;

  const h2Eval = isVi
    ? `Cách đánh giá chất lượng và chọn ${kwShort} phù hợp?`
    : `How can you evaluate quality and match your needs?`;
  html += `<h2>${escapeOutlineHtml(h2Eval)}</h2>`;
  const sub1 =
    talkingPoints[0] ||
    (isVi ? "Kiểm tra tiêu chí chất lượng và thông số cốt lõi" : "Check core quality standards and specifications");
  const sub2 =
    talkingPoints[1] ||
    (isVi ? "Đối chiếu nhu cầu thực tế và độ bền khi sử dụng" : "Match options to real-world use cases");
  html += `<h3>${escapeOutlineHtml(sub1)}</h3>`;
  html += `<h3>${escapeOutlineHtml(sub2)}</h3>`;

  if (talkingPoints[2] || brief.eeat_and_media_plan?.experience_angle) {
    const h2Tips = isVi
      ? `Cần lưu ý những gì trước khi quyết định chọn mua?`
      : `What should you check before deciding?`;
    html += `<h2>${escapeOutlineHtml(h2Tips)}</h2>`;
    html += `<h3>${escapeOutlineHtml(
      talkingPoints[2] || clampBriefText(brief.eeat_and_media_plan.experience_angle, 78)
    )}</h3>`;
    if (talkingPoints[3]) {
      html += `<h3>${escapeOutlineHtml(talkingPoints[3])}</h3>`;
    }
  }

  const h2Compare = isVi
    ? `Các lựa chọn ${kwShort} khác nhau thế nào về ngân sách và giá trị?`
    : `How do ${kwShort} options compare on price and value?`;
  html += `<h2>${escapeOutlineHtml(h2Compare)}</h2>`;

  const h2Faq = isVi
    ? `Cần biết thêm gì trước khi chọn ${kwShort}?`
    : `What should you know before choosing ${kwShort}?`;
  const rawFaqs = Array.isArray(brief.geo_blueprint?.faq_questions)
    ? brief.geo_blueprint.faq_questions.map((q) => clampBriefText(q, 85)).filter(Boolean)
    : [];
  const defaultFaqs = isVi
    ? [
        `Tiêu chí quan trọng nhất khi chọn ${kwShort} là gì?`,
        `Người mới nên bắt đầu với lựa chọn nào?`,
        `Cần tránh những sai lầm phổ biến nào?`,
      ]
    : [
        `What matters most when choosing ${kwShort}?`,
        `Which option is best for first-time buyers?`,
        `What common mistakes should you avoid?`,
      ];
  const faqQuestions = (rawFaqs.length >= 2 ? rawFaqs : [...rawFaqs, ...defaultFaqs])
    .slice(0, 4)
    .map((q) => (q.endsWith("?") ? q : `${q}?`));

  html += `<h2>${escapeOutlineHtml(h2Faq)}</h2>`;
  faqQuestions.forEach((q) => {
    html += `<h3>${escapeOutlineHtml(q)}</h3>`;
  });

  return html;
}

async function readArticleGenerationStream(response, onProgress) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/x-ndjson") || !response.body?.getReader) {
    return response.json();
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let result = null;

  const parseLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const evt = JSON.parse(trimmed);
    if (evt.type === "progress") {
      if (onProgress) onProgress(evt);
    } else if (evt.type === "result") {
      result = evt;
    } else if (evt.type === "error") {
      throw new Error(evt.message || evt.error || "Failed to generate article from AI.");
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      if (buffer.trim()) parseLine(buffer);
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      parseLine(line);
    }
  }

  return result;
}

export function AiGeneratorSetupView({ onBack, onCompleteGeneration, initialBrief }) {
  const [language, setLanguage] = useState("English(US)");
  const [writingStyle, setWritingStyle] = useState("Default");
  const [voiceTone, setVoiceTone] = useState("Default");
  const [complexity, setComplexity] = useState("Default");

  const [businessDesc, setBusinessDesc] = useState("");
  const [targetCustomer, setTargetCustomer] = useState("");

  const [insertSectionSummary, setInsertSectionSummary] = useState(true);

  const [keywords, setKeywords] = useState([]);
  const [publishDate, setPublishDate] = useState("05 Oct 2026");
  const [refreshReminder, setRefreshReminder] = useState("30 days");

  const [title, setTitle] = useState("");
  const [outline, setOutline] = useState([]);
  const [generateFeaturedImage, setGenerateFeaturedImage] = useState(true);
  const [productImage, setProductImage] = useState(null);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [featuredImagePrompt, setFeaturedImagePrompt] = useState("");
  const [featuredImageQuality, setFeaturedImageQuality] = useState("Medium");

  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  const [titleCandidates, setTitleCandidates] = useState([]);
  const [showKeywordModal, setShowKeywordModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [defaultStoreAuthor, setDefaultStoreAuthor] = useState(null);

  const [errors, setErrors] = useState({ keywords: false, title: false });

  useEffect(() => {
    let active = true;
    fetch("/api/authors")
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!active || !res?.success || !Array.isArray(res.authors)) return;
        const picked =
          res.authors.find((a) => a.isDefault && a.name) ||
          res.authors.find((a) => a.name) ||
          null;
        if (picked) setDefaultStoreAuthor(picked);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialBrief) {
      if (initialBrief.language) {
        const isVi = String(initialBrief.language).toLowerCase().startsWith("vi");
        setLanguage(isVi ? "Vietnamese" : "English(US)");
      }
      if (initialBrief.primary_keyword) {
        const kws = [
          initialBrief.primary_keyword,
          ...(initialBrief.secondary_keywords || []),
        ];
        setKeywords(kws);
        setErrors((prev) => ({ ...prev, keywords: false }));
      }
      if (initialBrief.seo_meta?.h1_title) {
        setTitle(initialBrief.seo_meta.h1_title);
        setErrors((prev) => ({ ...prev, title: false }));
      }
      if (initialBrief.business_desc) {
        setBusinessDesc(initialBrief.business_desc);
      }
      if (initialBrief.target_audience) {
        setTargetCustomer(initialBrief.target_audience);
      }
      if (initialBrief.geo_blueprint?.answer_block_focus) {
        setInsertSectionSummary(true);
      }
      if (initialBrief.recommended_style) {
        setWritingStyle(initialBrief.recommended_style);
      }
      if (initialBrief.recommended_tone) {
        setVoiceTone(initialBrief.recommended_tone);
      }
      if (initialBrief.recommended_complexity) {
        setComplexity(initialBrief.recommended_complexity);
      }
      if (initialBrief.featured_image_prompt) {
        setFeaturedImagePrompt(initialBrief.featured_image_prompt);
      }
      if (
        Array.isArray(initialBrief.eeat_and_media_plan?.store_products) &&
        initialBrief.eeat_and_media_plan.store_products.length > 0
      ) {
        setSelectedProducts(initialBrief.eeat_and_media_plan.store_products);
      }
      const briefOutlineHtml = buildOutlineHtmlFromBrief(initialBrief);
      if (briefOutlineHtml) {
        setOutline(briefOutlineHtml);
      }
    }
  }, [initialBrief]);

  const handleKeywordsChange = (newKeywords) => {
    setKeywords(newKeywords);
    const hasKw = Array.isArray(newKeywords)
      ? newKeywords.length > 0
      : Boolean(newKeywords && newKeywords.trim());
    if (hasKw) {
      setErrors((prev) => ({ ...prev, keywords: false }));
    }
  };

  const handleTitleChange = (newTitle) => {
    setTitle(newTitle);
    if (newTitle && newTitle.trim()) {
      setErrors((prev) => ({ ...prev, title: false }));
    }
  };

  const handleGenerateTitle = async () => {
    const kwArr = Array.isArray(keywords)
      ? keywords.map((s) => String(s).trim()).filter(Boolean)
      : String(keywords || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    if (kwArr.length === 0) {
      setErrors((prev) => ({ ...prev, keywords: true }));
      return;
    }

    setIsGeneratingTitle(true);
    try {
      const response = await fetch("/api/ai/generate-title", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyword: kwArr[0],
          secondaryKeywords: kwArr.slice(1),
          language,
          toneOfVoice:
            voiceTone && voiceTone !== "Default"
              ? voiceTone
              : initialBrief?.recommended_tone || "Default",
          contentSummary:
            initialBrief?.geo_blueprint?.answer_block_focus ||
            initialBrief?.excerpt ||
            "",
          mode: "create",
          count: 5,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to generate title.");
      }

      if (data.recommendedTitle) {
        setTitle(data.recommendedTitle);
        setErrors((prev) => ({ ...prev, title: false }));
      }
      setTitleCandidates(Array.isArray(data.candidates) ? data.candidates : []);
    } catch (err) {
      alert(err.message || "Failed to generate title.");
    } finally {
      setIsGeneratingTitle(false);
    }
  };

  const savedPool = getSavedKeywords();
  const briefKeywords = [
    ...(initialBrief?.primary_keyword ? [initialBrief.primary_keyword] : []),
    ...(Array.isArray(initialBrief?.secondary_keywords) ? initialBrief.secondary_keywords : []),
  ];
  const combinedKwPool = Array.from(
    new Set([...savedPool, ...briefKeywords].filter(Boolean))
  );

  const suggestedKeywords = combinedKwPool.map((kw) => ({
    kw,
    volume: "High Intent",
    kd: "Targeted",
  }));

  const handleSelectSuggestedKeyword = (kw) => {
    setKeywords((prev) => {
      const arr = Array.isArray(prev)
        ? prev
        : prev
          ? prev.split(",").map((s) => s.trim()).filter(Boolean)
          : [];
      return arr.includes(kw) ? arr : [...arr, kw];
    });
    setErrors((prev) => ({ ...prev, keywords: false }));
    setShowKeywordModal(false);
  };

  const [generatingProgress, setGeneratingProgress] = useState(0);
  const [generatingStep, setGeneratingStep] = useState("");

  const buildBriefReferenceContext = () => {
    const sections = [];

    if (businessDesc?.trim()) {
      sections.push(`Store / Brand Context: ${businessDesc.trim()}`);
    }

    if (initialBrief) {
      const metaSummary = [
        initialBrief.dominant_intent ? `Intent: ${initialBrief.dominant_intent}` : "",
        initialBrief.funnel_stage ? `Funnel Stage: ${initialBrief.funnel_stage}` : "",
        initialBrief.recommended_content_type
          ? `Content Type: ${initialBrief.recommended_content_type}`
          : "",
        initialBrief.target_word_count
          ? `Target Word Count: ~${initialBrief.target_word_count} words`
          : "",
      ]
        .filter(Boolean)
        .join(" | ");
      if (metaSummary) {
        sections.push(`Content Brief Strategy: ${metaSummary}`);
      }
      if (initialBrief.excerpt) {
        sections.push(`Editorial Excerpt Summary: ${initialBrief.excerpt}`);
      }
    }

    if (selectedProducts.length > 0) {
      sections.push(
        `Featured Shopify Store Products (integrate naturally when relevant):\n${selectedProducts
          .map(
            (p) =>
              `- ${p.title}${p.price ? ` (${p.price})` : ""}${
                p.handle ? ` [Product handle: /products/${p.handle}]` : ""
              }`
          )
          .join("\n")}`
      );
    } else if (
      Array.isArray(initialBrief?.eeat_and_media_plan?.store_products) &&
      initialBrief.eeat_and_media_plan.store_products.length > 0
    ) {
      sections.push(
        `Matched Shopify Store Products (integrate naturally when relevant):\n${initialBrief.eeat_and_media_plan.store_products
          .map((p) => `- ${p.title}${p.url ? ` (${p.url})` : ""}`)
          .join("\n")}`
      );
    }

    if (Array.isArray(initialBrief?.key_talking_points) && initialBrief.key_talking_points.length > 0) {
      const pointsText = initialBrief.key_talking_points
        .map((pt, idx) => {
          if (typeof pt === "string") return `${idx + 1}. ${pt}`;
          const text = pt?.point || "";
          const cite =
            pt?.verification_status === "verified" && pt?.source_url
              ? ` [Verified Source: ${pt.source_title || pt.source_domain || "Reference"} | URL: ${pt.source_url}]`
              : "";
          return `${idx + 1}. ${text}${cite}`;
        })
        .filter(Boolean)
        .join("\n");
      if (pointsText) {
        sections.push(`Verified E-E-A-T Key Talking Points & Citations:\n${pointsText}`);
      }
    }

    if (initialBrief?.geo_blueprint) {
      const gb = initialBrief.geo_blueprint;
      const geoLines = [];
      if (gb.answer_block_focus) geoLines.push(`- Direct Answer Block Focus: ${gb.answer_block_focus}`);
      if (gb.comparison_table_idea) geoLines.push(`- Comparison Table Plan: ${gb.comparison_table_idea}`);
      if (Array.isArray(gb.faq_questions) && gb.faq_questions.length > 0) {
        geoLines.push(`- Target FAQ Questions:\n  * ${gb.faq_questions.join("\n  * ")}`);
      }
      if (geoLines.length > 0) {
        sections.push(`GEO Blueprint Guidance:\n${geoLines.join("\n")}`);
      }
    }

    if (initialBrief?.princeton_geo_signals) {
      const pg = initialBrief.princeton_geo_signals;
      const pgLines = [];
      if (Array.isArray(pg.domain_technical_terms) && pg.domain_technical_terms.length > 0) {
        pgLines.push(`- Accurate Technical Terms to Include Naturally: ${pg.domain_technical_terms.join(", ")}`);
      }
      if (pg.expert_quote_or_verdict) {
        pgLines.push(`- Authoritative Insight / Verdict: ${pg.expert_quote_or_verdict}`);
      }
      if (pgLines.length > 0) {
        sections.push(`Princeton GEO Authority Signals:\n${pgLines.join("\n")}`);
      }
    }

    if (initialBrief?.eeat_and_media_plan) {
      const ep = initialBrief.eeat_and_media_plan;
      const epLines = [];
      if (ep.experience_angle) epLines.push(`- Originality & First-Hand Experience Angle: ${ep.experience_angle}`);
      if (ep.media_recommendations) epLines.push(`- Visual / Media Guidance: ${ep.media_recommendations}`);
      if (ep.anti_cannibalization_note) epLines.push(`- Anti-Cannibalization & Differentiation: ${ep.anti_cannibalization_note}`);
      if (ep.freshness_update_note) epLines.push(`- Freshness & Quality Check: ${ep.freshness_update_note}`);
      if (Array.isArray(ep.store_internal_links) && ep.store_internal_links.length > 0) {
        epLines.push(
          `- Existing Shopify Store Internal Links (link naturally with descriptive anchor text):\n${ep.store_internal_links
            .map((l) =>
              typeof l === "string"
                ? `  * ${l}`
                : `  * ${l.title || l.anchor || "Store Page"}: ${l.url || l.path || ""}`
            )
            .join("\n")}`
        );
      }
      if (Array.isArray(ep.internal_link_topics) && ep.internal_link_topics.length > 0) {
        epLines.push(`- Internal Link Targets (use descriptive anchor text): ${ep.internal_link_topics.join("; ")}`);
      }
      if (epLines.length > 0) {
        sections.push(`E-E-A-T, Media & Internal Linking Plan:\n${epLines.join("\n")}`);
      }
    }

    if (initialBrief?.suggested_cta) {
      sections.push(`Suggested Call-to-Action: ${initialBrief.suggested_cta}`);
    }

    return sections.join("\n\n");
  };

  const primaryKwValue = Array.isArray(keywords)
    ? keywords[0] || ""
    : String(keywords || "").split(",")[0]?.trim() || "";

  const outlineBriefContext = {
    hasBrief: Boolean(initialBrief),
    primary_keyword: primaryKwValue,
    search_intent: initialBrief?.dominant_intent || "Informational",
    funnel_stage: initialBrief?.funnel_stage || "TOFU",
    recommended_content_type: initialBrief?.recommended_content_type || "Informational",
    target_audience: targetCustomer || initialBrief?.target_audience || "General Readers",
    tone_of_voice: voiceTone && voiceTone !== "Default" ? voiceTone : initialBrief?.recommended_tone || "Professional & Informative",
    writing_style: writingStyle && writingStyle !== "Default" ? writingStyle : initialBrief?.recommended_style || "Informative",
    complexity: complexity && complexity !== "Default" ? complexity : initialBrief?.recommended_complexity || "Default",
    language,
    business_desc: businessDesc,
    target_word_count: initialBrief?.target_word_count || 1800,
    answer_block_focus: initialBrief?.geo_blueprint?.answer_block_focus || "",
    comparison_table_idea: initialBrief?.geo_blueprint?.comparison_table_idea || "",
    faq_questions: Array.isArray(initialBrief?.geo_blueprint?.faq_questions)
      ? initialBrief.geo_blueprint.faq_questions
      : [],
    referenceContext: buildBriefReferenceContext(),
  };

  const handleGenerate = async () => {
    const hasKw = Array.isArray(keywords)
      ? keywords.length > 0
      : Boolean(keywords && keywords.trim());
    const hasTitle = Boolean(title && title.trim());

    if (!hasKw || !hasTitle) {
      setErrors({
        keywords: !hasKw,
        title: !hasTitle,
      });
      return;
    }

    const isViUi = String(language || "").toLowerCase().startsWith("vi");
    setIsGenerating(true);
    setGeneratingProgress(0);
    setGeneratingStep(
      isViUi ? "Đang kết nối hệ thống sinh bài..." : "Connecting to article engine..."
    );

    try {
      let parsedSections = [];
      if (typeof outline === "string" && outline.trim()) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(outline, "text/html");
        const headings = doc.querySelectorAll("h1, h2, h3");

        headings.forEach((el, idx) => {
          const noteParts = [];
          let next = el.nextElementSibling;
          while (next && !["H1", "H2", "H3"].includes(next.tagName)) {
            if (next.tagName === "UL" || next.tagName === "OL") {
              next.querySelectorAll("li").forEach((li) => {
                const liText = (li.textContent || "").trim();
                if (liText) noteParts.push(liText);
              });
            } else {
              const t = (next.textContent || "").trim();
              if (t) noteParts.push(t);
            }
            next = next.nextElementSibling;
          }

          parsedSections.push({
            id: `sec-${idx + 1}`,
            level: el.tagName.toLowerCase(),
            title: el.textContent.trim(),
            description: noteParts.join(" | "),
          });
        });
      }


      if (parsedSections.length === 0) {
        const isViDefault = String(language || "").toLowerCase().startsWith("vi");
        const topicName = clampBriefText(primaryKwValue || title.trim(), 52);
        parsedSections = isViDefault
          ? [
              { id: "sec-1", level: "h2", title: `Điều gì làm nên giá trị cốt lõi của ${topicName}?` },
              { id: "sec-2", level: "h2", title: `Làm sao đánh giá chất lượng và chọn ${topicName} phù hợp?` },
              { id: "sec-3", level: "h3", title: "Kiểm tra thông số và chất liệu hoàn thiện" },
              { id: "sec-4", level: "h3", title: "Đối chiếu với nhu cầu sử dụng thực tế" },
              { id: "sec-5", level: "h2", title: `Những sai lầm phổ biến nào cần tránh khi chọn ${topicName}?` },
              { id: "sec-6", level: "h2", title: `Nên phân bổ ngân sách và so sánh các phân khúc ra sao?` },
              { id: "sec-7", level: "h2", isFaqSection: true, title: `Cần biết thêm gì trước khi chọn ${topicName}?` },
              { id: "sec-8", level: "h3", title: `Nên chọn ${topicName} loại nào cho người mới?` },
              { id: "sec-9", level: "h3", title: `Ngân sách hợp lý cho ${topicName} nằm trong khoảng bao nhiêu?` },
              { id: "sec-10", level: "h3", title: "Cần kiểm tra điều gì trước khi quyết định mua?" },
            ]
          : [
              { id: "sec-1", level: "h2", title: `What makes ${topicName} worth choosing?` },
              { id: "sec-2", level: "h2", title: `How can you judge quality when selecting ${topicName}?` },
              { id: "sec-3", level: "h3", title: "Check core materials and workmanship" },
              { id: "sec-4", level: "h3", title: "Match features to your real-world needs" },
              { id: "sec-5", level: "h2", title: "What common buying mistakes should you avoid?" },
              { id: "sec-6", level: "h2", title: "How do the main options compare on price and value?" },
              { id: "sec-7", level: "h2", isFaqSection: true, title: `What should you know before choosing ${topicName}?` },
              { id: "sec-8", level: "h3", title: `Which ${topicName} option is best for beginners?` },
              { id: "sec-9", level: "h3", title: `How much should you budget for ${topicName}?` },
              { id: "sec-10", level: "h3", title: "Are there hidden costs or rules to check beforehand?" },
            ];
      }

      const kwArray = Array.isArray(keywords)
        ? keywords.map((s) => String(s).trim()).filter(Boolean)
        : String(keywords || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
      const primaryKeyword = kwArray[0] || title.trim();

      const response = await fetch("/api/ai/generate-article", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson, application/json",
        },
        body: JSON.stringify({
          stream: true,
          brief: {
            title: title.trim(),
            keyword: primaryKeyword,
            primary_keyword: primaryKeyword,
            secondary_keywords: kwArray.slice(1),
            dominant_intent: initialBrief?.dominant_intent || "Informational",
            funnel_stage: initialBrief?.funnel_stage || "TOFU",
            recommended_content_type: initialBrief?.recommended_content_type || "Informational",
            target_audience: targetCustomer || initialBrief?.target_audience || "General Readers",
            tone_of_voice: voiceTone && voiceTone !== "Default" ? voiceTone : initialBrief?.recommended_tone || "Professional & Informative",
            writing_style: writingStyle && writingStyle !== "Default" ? writingStyle : initialBrief?.recommended_style || "Informative",
            complexity: complexity && complexity !== "Default" ? complexity : initialBrief?.recommended_complexity || "Default",
            language,
            target_word_count: initialBrief?.target_word_count || 1800,
            excerpt: initialBrief?.excerpt || "",
            business_desc: businessDesc,
            referenceContext: buildBriefReferenceContext(),
            insertSectionSummary: insertSectionSummary || Boolean(initialBrief?.geo_blueprint?.answer_block_focus),
            generateFeaturedImage,
            featuredImagePrompt: featuredImagePrompt || initialBrief?.featured_image_prompt || "",
            featured_image_prompt: featuredImagePrompt || initialBrief?.featured_image_prompt || "",
            imageAltText: initialBrief?.seo_meta?.image_alt_text || "",
            mediaRecommendations: initialBrief?.eeat_and_media_plan?.media_recommendations || "",
            answerBlockFocus: initialBrief?.geo_blueprint?.answer_block_focus || "",
            comparisonTableIdea: initialBrief?.geo_blueprint?.comparison_table_idea || "",
            keyTalkingPoints: Array.isArray(initialBrief?.key_talking_points)
              ? initialBrief.key_talking_points
              : [],
            domainTechnicalTerms: Array.isArray(
              initialBrief?.princeton_geo_signals?.domain_technical_terms
            )
              ? initialBrief.princeton_geo_signals.domain_technical_terms
              : [],
            expertQuoteOrVerdict:
              initialBrief?.princeton_geo_signals?.expert_quote_or_verdict || "",
            experienceAngle: initialBrief?.eeat_and_media_plan?.experience_angle || "",
            antiCannibalizationNote:
              initialBrief?.eeat_and_media_plan?.anti_cannibalization_note || "",
            freshnessUpdateNote:
              initialBrief?.eeat_and_media_plan?.freshness_update_note || "",
            storeInternalLinks: Array.isArray(
              initialBrief?.eeat_and_media_plan?.store_internal_links
            )
              ? initialBrief.eeat_and_media_plan.store_internal_links
              : [],
            productImage: productImage,
            selectedProducts,
            storeProducts: Array.isArray(initialBrief?.eeat_and_media_plan?.store_products)
              ? initialBrief.eeat_and_media_plan.store_products
              : [],
            suggestedCta: initialBrief?.suggested_cta || "",
          },
          outline: parsedSections,
        }),
      });

      let latestProgress = 0;
      const data = await readArticleGenerationStream(response, (evt) => {
        if (typeof evt.percent === "number") {
          latestProgress = evt.percent;
          setGeneratingProgress(evt.percent);
        }
        if (evt.step) {
          setGeneratingStep(evt.step);
        }
      });

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || data?.error || "Failed to generate article from AI.");
      }

      setGeneratingProgress((prev) => Math.max(prev, latestProgress || 90));
      setGeneratingStep(
        isViUi
          ? "Đang lưu nháp vào DB & đồng bộ Shopify (Hidden)..."
          : "Saving draft to database & syncing to Shopify (Hidden)..."
      );

      const generatedPostTitle = title.trim();
      const kwString = kwArray.join(", ");
      const isViLang = String(language || "").toLowerCase().startsWith("vi");

      const toCleanSlug = (raw = "") =>
        String(raw || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .replace(/Đ/g, "d")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 64);

      const clampStr = (str = "", max = 52) => {
        const clean = String(str || "").trim();
        if (clean.length <= max) return clean;
        return clean.slice(0, max).replace(/\s+\S*$/, "").trim() || clean.slice(0, max);
      };

      const briefSeo = initialBrief?.seo_meta || {};
      const buildOptimalSeoTitle = () => {
        if (briefSeo.seo_title) return clampStr(briefSeo.seo_title, 54);
        const rawBase =
          primaryKeyword &&
          !generatedPostTitle.toLowerCase().includes(primaryKeyword.toLowerCase())
            ? `${primaryKeyword}: ${generatedPostTitle}`
            : generatedPostTitle;
        let candidate = clampStr(rawBase, 52);
        if (candidate.length < 30) {
          candidate = clampStr(
            isViLang ? `${candidate} — Hướng dẫn 2026` : `${candidate} — Complete 2026 Guide`,
            52
          );
        }
        return candidate;
      };
      const resolvedSeoTitle = buildOptimalSeoTitle();
      const rawMetaCandidate =
        briefSeo.meta_description ||
        (data.autoMetaDescription && data.autoMetaDescription.length >= 60
          ? data.autoMetaDescription
          : "") ||
        (isViLang
          ? `Hướng dẫn chi tiết về ${generatedPostTitle}: tiêu chí lựa chọn, bảng so sánh thực tế và giải đáp câu hỏi thường gặp.`
          : `Practical guide to ${generatedPostTitle} covering key criteria, real-world comparisons, and answers to top questions.`);
      const resolvedMetaDesc = clampStr(rawMetaCandidate, 158);
      const resolvedHandle =
        briefSeo.url_slug ||
        toCleanSlug(generatedPostTitle) ||
        toCleanSlug(primaryKeyword) ||
        `post-${Date.now().toString(36)}`;
      const resolvedImageAlt =
        briefSeo.image_alt_text || data.imageAltText || generatedPostTitle;
      const recommendedAuthor =
        initialBrief?.eeat_and_media_plan?.recommended_author || defaultStoreAuthor;
      const resolvedAuthorId = recommendedAuthor?.id || recommendedAuthor?._id || null;
      const storeLinks = Array.isArray(initialBrief?.eeat_and_media_plan?.store_internal_links)
        ? initialBrief.eeat_and_media_plan.store_internal_links
        : [];
      const nowIso = new Date().toISOString();

      const featuredImgUrl =
        productImage ||
        data.featuredImage ||
        data.imageFallbackUrl ||
        null;

      const rawLangLower = String(language || "").trim().toLowerCase();
      const resolvedLangCode = /^(vi|vietnamese|tiếng việt)/.test(rawLangLower)
        ? "vi"
        : /^(fr|french|français)/.test(rawLangLower)
        ? "fr"
        : /^(de|german|deutsch)/.test(rawLangLower)
        ? "de"
        : /^(es|spanish|español)/.test(rawLangLower)
        ? "es"
        : "en";

      const generatedPost = {
        id: `post-${Date.now()}`,
        title: generatedPostTitle,
        mode: "ai",
        isAiGenerated: true,
        creationMode: "ai",
        language: resolvedLangCode,
        intent: initialBrief?.dominant_intent || "Informational",
        type: initialBrief?.recommended_content_type || "Informational",
        author: recommendedAuthor?.name || "Editorial Specialist",
        ...(resolvedAuthorId ? { authorId: resolvedAuthorId } : {}),
        ...(recommendedAuthor?.name ? { authorProfile: recommendedAuthor } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
        lastModified: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        isNew: true,
        seoScore: 85,
        geoScore: 80,
        status: "Draft",
        visibility: "hidden",
        keyword: kwString,
        tags: kwArray.slice(0, 5).join(", ") || "SEO, GEO, Blog",
        hasAnswerBlock:
          Array.isArray(data.blocks) &&
          data.blocks.some((b) => b?.type === "answer-block")
            ? true
            : insertSectionSummary,
        hasFaqSchema:
          Array.isArray(data.blocks) &&
          data.blocks.some((b) => b?.type === "faq-accordion" || b?.type === "faq"),
        enableArticleSchema: true,
        enableBreadcrumbSchema: true,
        enableSiteNameSchema: true,
        enableOrgSchema: true,
        enableOgTags: true,
        featuredImage: featuredImgUrl,
        featuredImagePrompt:
          featuredImagePrompt || initialBrief?.featured_image_prompt || data.imagePrompt || "",
        imageFallbackUrl: data.imageFallbackUrl || null,
        imageAlt: resolvedImageAlt,
        imageScope: "All devices",
        imageSize: "original",
        seoTitle: resolvedSeoTitle,
        metaDescription: resolvedMetaDesc,
        excerpt: initialBrief?.excerpt || resolvedMetaDesc,
        handle: resolvedHandle,
        internalLinks: storeLinks,
        tableOfContents: {
          enabled: true,
          title: "Table of Contents",
          textColor: "#2563eb",
          listStyle: "none",
          indentation: "hierarchical",
          layout: "1-col",
          collapsible: false,
          excludedHeadingTypes: [],
        },
        blocks: data.blocks,
        outline: parsedSections,
      };

      await Promise.resolve(onCompleteGeneration(generatedPost));
      setGeneratingProgress(100);
      setGeneratingStep(
        isViUi
          ? "Đã lưu nháp & đồng bộ Shopify (Hidden)!"
          : "Saved draft & synced to Shopify (Hidden)!"
      );
    } catch (err) {
      alert(err.message);
    } finally {
      setIsGenerating(false);
      setGeneratingProgress(0);
      setGeneratingStep("");
    }
  };

  const handleOutlineValidationError = () => {
    const hasKw = Array.isArray(keywords)
      ? keywords.length > 0
      : Boolean(keywords && keywords.trim());
    const hasTitle = Boolean(title && title.trim());
    setErrors({
      keywords: !hasKw,
      title: !hasTitle,
    });
  };

  return (
    <div
      style={{
        maxWidth: "960px",
        margin: "0 auto",
        width: "100%",
        paddingBottom: "40px",
      }}
    >
      <BlockStack gap="400">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <InlineStack gap="200" align="center">
            <Button
              icon={ArrowLeftIcon}
              variant="tertiary"
              onClick={onBack}
              accessibilityLabel="Back to Content Studio"
            />
            <Text variant="headingLg" as="h1" fontWeight="bold">
              Create blog post
            </Text>
          </InlineStack>
        </div>

        <Card>
          <BlockStack gap="500">
            <Text variant="headingMd" as="h2" fontWeight="bold">
              AI Generate
            </Text>

            {initialBrief && (
              <Banner tone="success" title="Content Brief applied">
                <p>
                  Your outline, SEO settings, and verified talking points are ready for this post:{" "}
                  <strong>{initialBrief.dominant_intent || "Informational"}</strong> ({initialBrief.funnel_stage || "TOFU"}) •{" "}
                  <strong>~{initialBrief.target_word_count || 1800} words</strong> •{" "}
                  <strong>
                    {Array.isArray(initialBrief.key_talking_points)
                      ? initialBrief.key_talking_points.length
                      : 0}{" "}
                    key points
                  </strong>
                  {initialBrief.featured_image_prompt ? " • Cover image idea ready" : ""}
                  {Array.isArray(initialBrief.eeat_and_media_plan?.store_products) &&
                  initialBrief.eeat_and_media_plan.store_products.length > 0
                    ? ` • ${initialBrief.eeat_and_media_plan.store_products.length} store product(s)`
                    : ""}
                  {initialBrief.eeat_and_media_plan?.recommended_author?.name
                    ? ` • Author: ${initialBrief.eeat_and_media_plan.recommended_author.name}`
                    : ""}
                </p>
              </Banner>
            )}

            <AiStyleToneSettings
              language={language}
              onLanguageChange={setLanguage}
              writingStyle={writingStyle}
              onWritingStyleChange={setWritingStyle}
              voiceTone={voiceTone}
              onVoiceToneChange={setVoiceTone}
              complexity={complexity}
              onComplexityChange={setComplexity}
            />

            <BusinessContextCard
              businessDesc={businessDesc}
              onBusinessDescChange={setBusinessDesc}
              targetCustomer={targetCustomer}
              onTargetCustomerChange={setTargetCustomer}
              onInsertProduct={() => setShowProductModal(true)}
              onInsertCollection={() => setShowCollectionModal(true)}
            />

            <TypeSpecificSettingsCard
              insertSectionSummary={insertSectionSummary}
              onToggleSectionSummary={() =>
                setInsertSectionSummary(!insertSectionSummary)
              }
            />

            <KeywordAndScheduleSettings
              keywords={keywords}
              onKeywordsChange={handleKeywordsChange}
              publishDate={publishDate}
              onPublishDateChange={setPublishDate}
              refreshReminder={refreshReminder}
              onRefreshReminderChange={setRefreshReminder}
              onOpenKeywordSuggestions={() => setShowKeywordModal(true)}
              error={errors.keywords}
            />

            <PostTitleAndOutlineSettings
              title={title}
              onTitleChange={handleTitleChange}
              onGenerateTitle={handleGenerateTitle}
              isGeneratingTitle={isGeneratingTitle}
              titleCandidates={titleCandidates}
              outline={outline}
              onOutlineChange={setOutline}
              keywords={keywords}
              briefContext={outlineBriefContext}
              generateFeaturedImage={generateFeaturedImage}
              onToggleGenerateFeaturedImage={() =>
                setGenerateFeaturedImage(!generateFeaturedImage)
              }
              productImage={productImage}
              onProductImageChange={setProductImage}
              featuredImagePrompt={featuredImagePrompt}
              onFeaturedImagePromptChange={setFeaturedImagePrompt}
              featuredImageQuality={featuredImageQuality}
              onFeaturedImageQualityChange={setFeaturedImageQuality}
              onGenerate={handleGenerate}
              isGenerating={isGenerating}
              generatingProgress={generatingProgress}
              generatingStep={generatingStep}
              error={errors.title}
              onOutlineValidationError={handleOutlineValidationError}
            />
          </BlockStack>
        </Card>
      </BlockStack>

      <Modal
        open={showKeywordModal}
        onClose={() => setShowKeywordModal(false)}
        title="AI Keyword Suggestions"
        primaryAction={{
          content: "Done",
          onAction: () => setShowKeywordModal(false),
        }}
      >
        <Modal.Section>
          <BlockStack gap="300">
            <Text variant="bodySm" tone="subdued">
              Click on high-opportunity keyword sets discovered by our GEO &amp; SEO intelligence engine:
            </Text>
            {suggestedKeywords.length > 0 ? (
              <BlockStack gap="150">
                {suggestedKeywords.map((item) => (
                  <div
                    key={item.kw}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 14px",
                      border: "1px solid #e4e4e7",
                      borderRadius: "8px",
                      backgroundColor: "#fafafa",
                      cursor: "pointer",
                    }}
                    onClick={() => handleSelectSuggestedKeyword(item.kw)}
                  >
                    <Text variant="bodySm" fontWeight="semibold">
                      {item.kw}
                    </Text>
                    <InlineStack gap="200" align="center">
                      <Badge tone="success">{item.kd}</Badge>
                    </InlineStack>
                  </div>
                ))}
              </BlockStack>
            ) : (
              <div style={{ textAlign: "center", padding: "28px 16px", backgroundColor: "#f9fafb", borderRadius: "8px" }}>
                <Text variant="bodySm" tone="subdued">
                  No saved keywords found. You can discover, analyze, and save keywords from the <strong>Keywords Suggestion</strong> module to use them here.
                </Text>
              </div>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>

      <ProductPicker
        open={showProductModal}
        onClose={() => setShowProductModal(false)}
        onSelect={(selected) => {
          const item = selected[0];
          if (item) {
            setSelectedProducts((prev) =>
              prev.some((p) => p.title === item.title) ? prev : [...prev, item]
            );
            setBusinessDesc((prev) =>
              `${prev ? prev + " " : ""}Featured Product: ${item.title} (${item.price || ""}).`
            );
            if (item.image) {
              setProductImage(item.image);
            }
          }
          setShowProductModal(false);
        }}
      />

      <CollectionPicker
        open={showCollectionModal}
        onClose={() => setShowCollectionModal(false)}
        onSelect={(selected) => {
          const item = selected[0];
          if (item) {
            setBusinessDesc((prev) =>
              `${prev ? prev + " " : ""}Featured Collection: ${item.title}.`
            );
          }
          setShowCollectionModal(false);
        }}
      />
    </div>
  );
}

export default AiGeneratorSetupView;
