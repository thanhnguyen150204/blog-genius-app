import { useState, useEffect, useMemo, useRef } from "react";
import { PREVIEW_GENERATION, playGenerationPreview, previewTitles } from "./generationPreview";
import { GenerationProgress } from "./GenerationProgress";
import { buildWritingSections, updateLiveProgress } from "./generationPlan";
import { notifyAiUsageChanged } from "../../../utils/aiUsage";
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
import { useShopBusinessInfo } from "../../common/ShopBusinessInfo";
import { articleKeywords, selectArticleTitle } from "../../../../../shared/articleKeywords.js";
import { BusinessContextCard } from "./BusinessContextCard";
import { TypeSpecificSettingsCard } from "./TypeSpecificSettingsCard";
import { KeywordAndScheduleSettings } from "./KeywordAndScheduleSettings";
import { PostTitleAndOutlineSettings } from "./PostTitleAndOutlineSettings";
import { getEditorFaqSchema, withoutFaqSections } from "../../../utils/faq";
import { getSavedKeywords } from "../../../utils/savedKeywordsStorage";
import { useI18n } from "../../../i18n/I18nContext";
import { ProductPicker, CollectionPicker } from "../../common";

function escapeOutlineHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function outlineToHtml(sections) {
  if (!Array.isArray(sections)) return "";
  return sections.map((section) => {
    const level = section.level === "h3" ? "h3" : "h2";
    const text = String(section.title || section.text || "").trim();
    if (section.level === "h1" || !text) return "";
    return `<${level}>${escapeOutlineHtml(text)}</${level}>`;
  }).join("");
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
  const { t, isVi } = useI18n();
  const stopPreview = useRef(null);
  useEffect(() => () => stopPreview.current?.(), []);
  const [language, setLanguage] = useState("Vietnamese");
  const [writingStyle, setWritingStyle] = useState("Default");
  const [voiceTone, setVoiceTone] = useState("Default");
  const [complexity, setComplexity] = useState("Default");

  // Brief, product and collection edits belong to this article only.
  const { businessDesc, setBusinessDesc, targetCustomer, setTargetCustomer } = useShopBusinessInfo();

  const [insertSectionSummary, setInsertSectionSummary] = useState(true);
  const [includeFaq, setIncludeFaq] = useState(true);

  const [keywords, setKeywords] = useState([]);
  const [publishDate, setPublishDate] = useState("05 Oct 2026");
  const [refreshReminder, setRefreshReminder] = useState("30 days");

  const [title, setTitle] = useState("");
  const [outline, setOutline] = useState("");
  const visibleOutline = useMemo(
    () => (includeFaq ? outline : withoutFaqSections(outline)),
    [includeFaq, outline]
  );
  const [generateFeaturedImage, setGenerateFeaturedImage] = useState(true);
  const [productImage, setProductImage] = useState(null);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [selectedCollections, setSelectedCollections] = useState([]);
  const [featuredImagePrompt, setFeaturedImagePrompt] = useState("");
  const [featuredImageQuality, setFeaturedImageQuality] = useState("Medium");

  const [generation, setGeneration] = useState(null);
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  const [titleCandidates, setTitleCandidates] = useState([]);
  const [showKeywordModal, setShowKeywordModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [defaultStoreAuthor, setDefaultStoreAuthor] = useState(null);

  const [errors, setErrors] = useState({ keywords: false, title: false });

  useEffect(() => {
    if (PREVIEW_GENERATION) return;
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
      setOutline(outlineToHtml(initialBrief.outline));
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
      const response = PREVIEW_GENERATION
        ? await previewTitles(kwArr[0], language)
        : await fetch("/api/ai/generate-title", {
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
        .filter((pt) => pt?.verification_status !== "unverified")
        .map((pt) => typeof pt === "string" ? pt : pt?.point)
        .filter(Boolean)
        .join("\n");
      if (pointsText) {
        sections.push(`Topic suggestions only. Sources will be checked separately:\n${pointsText}`);
      }
    }

    if (initialBrief?.geo_blueprint) {
      const gb = initialBrief.geo_blueprint;
      const geoLines = [];
      if (gb.answer_block_focus) geoLines.push(`- Direct Answer Block Focus: ${gb.answer_block_focus}`);
      if (gb.comparison_table_idea) geoLines.push(`- Comparison Table Plan: ${gb.comparison_table_idea}`);
      if (includeFaq && Array.isArray(gb.faq_questions) && gb.faq_questions.length > 0) {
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
    insertSectionSummary,
    publishDate,
    refreshReminder,
    generateFeaturedImage,
    featuredImagePrompt,
    featuredImageQuality,
    hasReferenceImage: Boolean(productImage),
    target_word_count: initialBrief?.target_word_count || 1800,
    answer_block_focus: initialBrief?.geo_blueprint?.answer_block_focus || "",
    comparison_table_idea: initialBrief?.geo_blueprint?.comparison_table_idea || "",
    includeFaq,
    faq_questions: includeFaq && Array.isArray(initialBrief?.geo_blueprint?.faq_questions)
      ? initialBrief.geo_blueprint.faq_questions
      : [],
    referenceContext: buildBriefReferenceContext(),
  };

  const handleGenerate = async () => {
    if (generation) return;

    const hasKw = Array.isArray(keywords)
      ? keywords.length > 0
      : Boolean(keywords && keywords.trim());
    const hasTitle = Boolean(title && title.trim());

    if (!PREVIEW_GENERATION && (!hasKw || !hasTitle)) {
      setErrors({
        keywords: !hasKw,
        title: !hasTitle,
      });
      return;
    }

    try {
      let parsedSections = [];
      if (visibleOutline.trim()) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(visibleOutline, "text/html");
        const headings = doc.querySelectorAll("h1, h2, h3");

        if (!headings.length) {
          parsedSections = Array.from(doc.querySelectorAll("p, li"))
            .map((el) => ({ level: "h2", title: el.textContent.trim() }))
            .filter((item) => item.title);
        }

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

      const hasExplicitOutline = parsedSections.some((item) => item.title && item.level !== "h1");
      const postTitle = title.trim() || parsedSections.find((s) => s.level === "h1")?.title || primaryKwValue;
      const plan = {
        title: postTitle || t("aiGeneratorSetup.progress.untitled"),
        sections: hasExplicitOutline || PREVIEW_GENERATION
          ? buildWritingSections(parsedSections, postTitle, includeFaq, t)
          : [],
        hasReview: !PREVIEW_GENERATION,
        withImage: generateFeaturedImage && !productImage,
        includeFaq,
        stage: 0,
        section: -1,
        percent: 0,
      };
      setGeneration(plan);
      if (PREVIEW_GENERATION) {
        setErrors({ keywords: false, title: false });
        stopPreview.current = playGenerationPreview(plan, setGeneration, () => setGeneration(null));
        return;
      }

      const kwArray = articleKeywords(keywords);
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
            ...outlineBriefContext,
            title: title.trim(),
            keyword: primaryKeyword,
            primary_keyword: primaryKeyword,
            secondary_keywords: kwArray.slice(1),
            dominant_intent: outlineBriefContext.search_intent,
            excerpt: initialBrief?.excerpt || "",
            imageAltText: initialBrief?.seo_meta?.image_alt_text || "",
            mediaRecommendations: initialBrief?.eeat_and_media_plan?.media_recommendations || "",
            answerBlockFocus: outlineBriefContext.answer_block_focus,
            comparisonTableIdea: outlineBriefContext.comparison_table_idea,
            keyTalkingPoints: Array.isArray(initialBrief?.key_talking_points)
              ? initialBrief.key_talking_points
              : [],
            domainTechnicalTerms: Array.isArray(
              initialBrief?.princeton_geo_signals?.domain_technical_terms
            )
              ? initialBrief.princeton_geo_signals.domain_technical_terms
              : [],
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
            storeCollections: selectedCollections,
            storeProducts: Array.isArray(initialBrief?.eeat_and_media_plan?.store_products)
              ? initialBrief.eeat_and_media_plan.store_products
              : [],
            suggestedCta: initialBrief?.suggested_cta || "",
          },
          outline: hasExplicitOutline ? parsedSections : [],
        }),
      });

      const data = await readArticleGenerationStream(response, (evt) => {
        if (evt.generatedOutline) {
          const generatedHtml = outlineToHtml(evt.generatedOutline);
          setOutline((current) => current === outline ? generatedHtml : current);
        }
        setGeneration((previous) => updateLiveProgress(previous, evt));
      }).finally(notifyAiUsageChanged);

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || data?.error || "Failed to generate article from AI.");
      }

      setGeneration((prev) => ({ ...prev, stage: prev.hasReview ? 5 : 4, percent: Math.max(prev.percent, 95) }));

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
        const matchingTitle = selectArticleTitle({
          seoTitle: briefSeo.seo_title, title: generatedPostTitle, keyword: primaryKeyword,
        });
        if (matchingTitle) return matchingTitle;
        if (primaryKeyword.length >= 30 && primaryKeyword.length <= 70) {
          return primaryKeyword.charAt(0).toUpperCase() + primaryKeyword.slice(1);
        }
        if (primaryKeyword.length > 70) return clampStr(briefSeo.seo_title || generatedPostTitle, 60);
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
        status: "Draft",
        visibility: "hidden",
        keyword: kwString,
        tags: kwArray.slice(0, 5).join(", ") || "SEO, GEO, Blog",
        hasAnswerBlock: Boolean(data.blocks?.some((b) => b?.type === "answer-block")),
        hasFaqSchema: Boolean(getEditorFaqSchema(data.blocks)),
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
        outline: data.normalizedOutline || parsedSections,
      };

      await Promise.resolve(onCompleteGeneration(generatedPost));
    } catch (err) {
      setGeneration(null);
      alert(err.message);
    } finally {
      if (!PREVIEW_GENERATION) setGeneration(null);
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
              accessibilityLabel={t("aiGeneratorSetup.backAria", "Back to Content Studio")}
            />
            <Text variant="headingLg" as="h1" fontWeight="bold">
              {t("aiGeneratorSetup.pageTitle", "Create blog post")}
            </Text>
            {PREVIEW_GENERATION && <Badge>{isVi ? "Xem thử" : "Preview"}</Badge>}
          </InlineStack>
        </div>

        <Card>
          <BlockStack gap="500">
            <Text variant="headingMd" as="h2" fontWeight="bold">
              {t("aiGeneratorSetup.cardTitle", "AI Generate")}
            </Text>

            {initialBrief && (
              <Banner tone="success" title={t("aiGeneratorSetup.briefAppliedTitle", "Content Brief applied")}>
                <p>
                  {initialBrief.dominant_intent || "Informational"} ({initialBrief.funnel_stage || "TOFU"}) •{" "}
                  <strong>~{initialBrief.target_word_count || 1800} {t("aiGeneratorSetup.wordsUnit", "words")}</strong> •{" "}
                  <strong>
                    {Array.isArray(initialBrief.key_talking_points)
                      ? initialBrief.key_talking_points.length
                      : 0}{" "}
                    {t("aiGeneratorSetup.keyPointsUnit", "key points")}
                  </strong>
                  {initialBrief.featured_image_prompt ? ` • ${t("aiGeneratorSetup.coverImageReady", "Cover image idea ready")}` : ""}
                  {Array.isArray(initialBrief.eeat_and_media_plan?.store_products) &&
                  initialBrief.eeat_and_media_plan.store_products.length > 0
                    ? ` • ${initialBrief.eeat_and_media_plan.store_products.length} ${t("aiGeneratorSetup.storeProductsUnit", "store product(s)")}`
                    : ""}
                  {initialBrief.eeat_and_media_plan?.recommended_author?.name
                    ? ` • ${t("aiGeneratorSetup.authorPrefix", "Author")}: ${initialBrief.eeat_and_media_plan.recommended_author.name}`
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
              includeFaq={includeFaq}
              onToggleFaq={() => setIncludeFaq((enabled) => !enabled)}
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
              outline={visibleOutline}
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
              generationProgress={
                generation && <GenerationProgress progress={generation} preview={PREVIEW_GENERATION} />
              }
              error={errors.title}
              onOutlineValidationError={handleOutlineValidationError}
            />
          </BlockStack>
        </Card>
      </BlockStack>

      <Modal
        open={showKeywordModal}
        onClose={() => setShowKeywordModal(false)}
        title={t("aiGeneratorSetup.keywordModalTitle", "AI Keyword Suggestions")}
        primaryAction={{
          content: t("common.close", "Done"),
          onAction: () => setShowKeywordModal(false),
        }}
      >
        <Modal.Section>
          <BlockStack gap="300">
            <Text variant="bodySm" tone="subdued">
              {t("aiGeneratorSetup.keywordModalDesc", "Click on high-opportunity keyword sets discovered by our GEO & SEO intelligence engine:")}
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
                  {t("aiGeneratorSetup.noSavedKeywordsBefore", "No saved keywords found. You can discover, analyze, and save keywords from the ")}
                  <strong>{t("aiGeneratorSetup.noSavedKeywordsModule", "Keywords Suggestion")}</strong>
                  {t("aiGeneratorSetup.noSavedKeywordsAfter", " module to use them here.")}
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
              prev.some((p) => p.id === item.id || (p.handle && p.handle === item.handle)) ? prev : [...prev, item]
            );
            setBusinessDesc((prev) =>
              `${prev ? prev + " " : ""}Featured Product: ${item.title}${item.price ? ` (${item.price})` : ""}.`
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
            setSelectedCollections((prev) =>
              prev.some((collection) => collection.id === item.id) ? prev : [...prev, item]
            );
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
