import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  Card,
  BlockStack,
  InlineStack,
  InlineGrid,
  Text,
  Button,
  Select,
  TextField,
  Banner,
  Collapsible,
} from "@shopify/polaris";
import { LanguageTranslateIcon, RefreshIcon, MagicIcon } from "@shopify/polaris-icons";
import { useAppBridge } from "@shopify/app-bridge-react";
import { AuditChecklistView } from "../../audit/AuditChecklistView";
import { InlineSeoFixForm } from "../../audit/InlineSeoFixForm";
import {
  applySeoQuickFix,
  isAutoFixableRule,
  isInlineFixableRule,
} from "../../../utils/seoQuickFixer";
import { SkeletonBox, SkeletonCircle, SkeletonPill } from "../../common/Skeleton";
import { useI18n } from "../../../i18n/I18nContext";

const ScoreGaugeCard = ({
  title,
  shortLabel,
  score = 0,
  issueCount = 0,
  active = false,
  onClick,
}) => {
  const radius = 40;
  const strokeWidth = 9;
  const circumference = 2 * Math.PI * radius;
  const arcLength = (270 / 360) * circumference;
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const [displayScore, setDisplayScore] = useState(0);
  const currentScoreRef = useRef(0);

  useEffect(() => {
    const startVal = currentScoreRef.current;
    const endVal = safeScore;
    if (startVal === endVal) return;

    const duration = 850;
    const startTime = performance.now();
    let frameId;

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + (endVal - startVal) * eased);

      currentScoreRef.current = nextVal;
      setDisplayScore(nextVal);

      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      }
    };

    frameId = requestAnimationFrame(animate);
    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [safeScore]);

  const progressOffset = arcLength - (displayScore / 100) * arcLength;
  const color = displayScore >= 80 ? "#16a34a" : displayScore >= 50 ? "#f59e0b" : "#ef4444";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        width: "100%",
        backgroundColor: active ? "#ffffff" : "#f9fafb",
        border: active ? "1px solid #111827" : "1px solid #e5e7eb",
        borderRadius: "10px",
        padding: "10px 6px 9px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        cursor: "pointer",
        outline: "none",
        transition: "border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease",
        boxShadow: active ? "0 1px 3px rgba(0, 0, 0, 0.08)" : "none",
      }}
    >
      <Text as="span" variant="bodySm" fontWeight="semibold" tone="subdued">
        {title}
      </Text>

      <div style={{ position: "relative", width: "96px", height: "90px" }}>
        <svg
          width="96"
          height="90"
          viewBox="0 0 100 100"
          style={{ transform: "rotate(135deg)", overflow: "visible" }}
        >
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="transparent"
            stroke="#e4e4e7"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="transparent"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={progressOffset}
            strokeLinecap="round"
            style={{
              transition: "stroke 0.25s ease",
            }}
          />
        </svg>

        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            paddingTop: "4px",
          }}
        >
          <span
            style={{
              fontSize: "10.5px",
              fontWeight: 600,
              color: "#71717a",
              marginBottom: "1px",
            }}
          >
            {shortLabel}
          </span>
          <span
            style={{
              fontSize: "22px",
              fontWeight: 800,
              color: "#18181b",
              lineHeight: "1",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {displayScore}
          </span>
        </div>
      </div>

      <Text
        as="span"
        variant="bodySm"
        fontWeight="medium"
        tone={issueCount > 0 ? "critical" : "success"}
      >
        {issueCount > 0
          ? `${issueCount} ${issueCount === 1 ? "issue" : "issues"}`
          : "All passed"}
      </Text>
    </button>
  );
};

export function ScratchSidebarSeo({
  postData,
  blocks = [],
  onUpdatePostData,
  onAuditPersisted,
  onApplyQuickFix,
}) {
  const shopify = useAppBridge();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState("seo"); // "seo" | "geo"
  const [isScanning, setIsScanning] = useState(false);
  const [fixingKey, setFixingKey] = useState(null);
  const [recentlyFixedKeys, setRecentlyFixedKeys] = useState([]);
  const [scanError, setScanError] = useState(null);
  const [showPasswordFix, setShowPasswordFix] = useState(false);
  const [storefrontPasswordInput, setStorefrontPasswordInput] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [scanNotice, setScanNotice] = useState(null);
  const [customScanUrl, setCustomScanUrl] = useState(postData.liveUrl || "");
  const [showLiveUrlInput, setShowLiveUrlInput] = useState(false);
  const [serverAudit, setServerAudit] = useState(() => postData?.lastAudit || null);

  useEffect(() => {
    setServerAudit(postData?.lastAudit || null);
    setCustomScanUrl(postData?.liveUrl || "");
    setRecentlyFixedKeys([]);
  }, [postData?.id]);

  // Real-time local preview before/between server scans
  const localPreview = useMemo(() => {
    const title = postData.seoTitle || postData.title || "";
    const titleLength = title.trim().length;
    const metaDesc = postData.metaDescription || "";
    const metaDescLength = metaDesc.trim().length;
    const hasImage = Boolean(postData.featuredImage);
    const hasImageAlt = Boolean(postData.imageAlt?.trim());
    const hasKeyword = Boolean(postData.keyword?.trim());
    const hasHandle = Boolean(postData.handle?.trim());
    const hasH1 =
      blocks.some((b) => b.type === "heading" && b.level === "h1") ||
      titleLength > 0;
    const hasH2 = blocks.some(
      (b) => b.type === "heading" && (b.level === "h2" || !b.level)
    );
    const stripTags = (s = "") =>
      String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const extractBlockText = (b) => {
      if (!b || typeof b !== "object") return "";
      const chunks = [b.text, stripTags(b.html), b.title, b.tagline, b.question, b.answer];
      if (Array.isArray(b.items)) {
        b.items.forEach((it) => {
          if (typeof it === "string") chunks.push(it);
          else if (it && typeof it === "object") {
            chunks.push(it.question, it.answer, stripTags(it.questionHtml), stripTags(it.answerHtml), it.text);
          }
        });
      }
      if (Array.isArray(b.headers)) chunks.push(...b.headers);
      const rows = Array.isArray(b.rows) ? b.rows : Array.isArray(b.data) ? b.data : [];
      rows.forEach((r) => {
        if (Array.isArray(r)) chunks.push(...r);
      });
      return chunks.filter(Boolean).join(" ").trim();
    };
    const combinedBodyText = blocks.map(extractBlockText).filter(Boolean).join(" ");
    const wordCount = combinedBodyText
      ? combinedBodyText.split(/\s+/).filter(Boolean).length
      : 0;

    const hasExternalLink = blocks.some((b) => {
      const txt = `${b.text || ""} ${b.html || ""}`;
      return (
        txt.includes("http://") ||
        txt.includes("https://") ||
        (b.url && /^https?:\/\/.+/.test(b.url))
      );
    });
    const hasInternalLinks =
      Array.isArray(postData.internalLinks) && postData.internalLinks.length > 0;
    const hasAnswerBlock =
      blocks.some((b) => b.type === "answer-block") ||
      Boolean(postData.hasAnswerBlock);
    const hasFaq =
      blocks.some(
        (b) =>
          (b.type === "faq" && (b.question || b.questionHtml) && (b.answer || b.answerHtml)) ||
          (b.type === "faq-accordion" &&
            Array.isArray(b.items) &&
            b.items.some((it) => (it?.question || it?.questionHtml) && (it?.answer || it?.answerHtml)))
      );
    const hasTableOrList = blocks.some(
      (b) => b.type === "table" || b.type === "list"
    );
    const hasQuestionHeading = blocks.some((b) => {
      if (b.type !== "heading") return false;
      const lvl = String(b.level || "h2").toLowerCase();
      if (lvl !== "h2" && lvl !== "h3") return false;
      const txt = stripTags(b.html || b.text || "");
      return (
        txt.includes("?") ||
        /^(how|what|why|when|where|which|who|can|should|is|are|do|does|cách|tại sao|vì sao|khi nào|làm sao|làm thế nào|như thế nào|bao nhiêu|có nên|nên chọn)\b/i.test(
          txt
        ) ||
        /\b(là gì|thế nào|ở đâu|bao lâu)\b/i.test(txt)
      );
    });
    const numericFactMatches =
      combinedBodyText.match(
        /\b\d+(?:[.,]\d+)?%|\b20[12]\d\b|\$\d+|\d+(?:[.,]\d+)?\s?(?:₫|vnđ|vnd|triệu|nghìn|kg|g|mg|ml|l|cm|mm|km|ms|hours|days|minutes|giờ|ngày|phút|tuần|tháng|năm|°c|spf)\b/gi
      ) || [];
    const hasFactsOrCitations = numericFactMatches.length >= 2 || hasExternalLink;
    const hasOrgEntity =
      Boolean(postData.enableOrgSchema) &&
      Array.isArray(postData.sameAs) &&
      postData.sameAs.length > 0;
    const hasAuthor = Boolean(
      postData.author &&
        postData.author !== "Default (Store Default)" &&
        !["admin", "administrator", "editorial", "editorial team", "store default", "default", "staff", "guest", "author"].includes(
          postData.author.trim().toLowerCase()
        )
    );
    const isComparisonPost =
      /\b(best|top|vs\.?|versus|compare|comparison|review|reviews|alternative|alternatives)\b/i.test(
        `${title} ${postData.keyword || ""}`
      ) ||
      /(so\s+sánh|tốt\s+nhất|đánh\s+giá|nên\s+chọn|top\s+\d+)/i.test(
        `${title} ${postData.keyword || ""}`
      );
    const hasProductCta = blocks.some((b) => {
      const txt = `${b.text || ""} ${b.html || ""} ${b.url || ""}`;
      return (
        b.type === "product-card" ||
        b.type === "product" ||
        b.type === "collection-card" ||
        b.type === "collection" ||
        b.type === "product-grid" ||
        b.type === "button" ||
        /\/(products|collections)\//i.test(txt)
      );
    });
    const hasMultimedia =
      (hasImage && hasImageAlt) ||
      blocks.some((b) => (b.type === "image" && Boolean(b.alt?.trim())) || b.type === "video");
    const hasNonCommodity =
      (wordCount >= 250 || hasTableOrList || hasFactsOrCitations) && hasH2;

    const seoItems = [
      {
        key: "page_title",
        label: "Meta title",
        bucket: "common",
        lostScore: 12,
        passed: titleLength >= 30 && titleLength <= 70,
        message:
          titleLength >= 30 && titleLength <= 70
            ? `Optimal length (${titleLength} chars)`
            : titleLength === 0
            ? "Missing meta title"
            : titleLength < 30
            ? `Too short (${titleLength} chars, min 30)`
            : `Too long (${titleLength} chars, max 70)`,
        hint: "Keep your <title> clear and concise (30–70 chars recommended for SERP fit).",
      },
      {
        key: "page_description",
        label: "Meta description",
        bucket: "common",
        lostScore: 8,
        passed: metaDescLength >= 50 && metaDescLength <= 165,
        message:
          metaDescLength >= 50 && metaDescLength <= 165
            ? `Descriptive summary meta description (${metaDescLength} chars)`
            : metaDescLength === 0
            ? "Missing meta description"
            : metaDescLength < 50
            ? `Too short (${metaDescLength} chars)`
            : `Long (${metaDescLength} chars, likely truncated by device width)`,
        hint: "Google does not set a strict limit, though ~155–160 chars avoids truncation. Write a natural summary rather than keyword lists.",
      },
      {
        key: "page_h1",
        label: "H1 heading",
        bucket: "common",
        lostScore: 10,
        passed: hasH1,
        message: hasH1 ? "H1 heading present" : "Missing H1 heading",
        hint: "Include one clear H1 heading representing the article topic.",
      },
      {
        key: "page_heading",
        label: "Heading structure (Accessibility)",
        bucket: "other",
        lostScore: 2,
        passed: hasH2,
        message: hasH2 ? "Subheadings (H2/H3) present" : "Consider adding H2 section headings",
        hint: "Google Search does not enforce heading order, though sequential headings improve accessibility and readability.",
      },
      {
        key: "wordCount",
        label: "Substantive content",
        bucket: "other",
        lostScore: 5,
        passed: wordCount >= 80,
        message:
          wordCount >= 80
            ? `Readable main content (${wordCount} words)`
            : `Very thin stub content (${wordCount} words)`,
        hint: "Google has no minimum word-count rule, but helpful posts need substantive detail.",
      },
      {
        key: "page_image",
        label: "Image alt attributes",
        bucket: "common",
        lostScore: 6,
        passed: !hasImage || hasImageAlt,
        message: !hasImage
          ? "No featured image set"
          : hasImageAlt
          ? "Featured image alt text populated"
          : "Featured image alt text missing",
        hint: "Add descriptive alt text to all images.",
      },
      {
        key: "page_url",
        label: "URL structure & descriptive words",
        bucket: "other",
        lostScore: 4,
        passed: hasHandle && !/[A-Z_\s]/.test(postData.handle || ""),
        message: hasHandle ? "Clean descriptive URL handle" : "Set custom URL slug",
        hint: "Use readable hyphenated words suitable for Search breadcrumbs.",
      },
      {
        key: "page_internal_link",
        label: "Internal links",
        bucket: "other",
        lostScore: 5,
        passed: hasInternalLinks,
        message: hasInternalLinks ? "Internal links configured" : "Add internal links",
        hint: "Link to related store products or blog posts.",
      },
      {
        key: "page_external_link",
        label: "External citations",
        bucket: "other",
        lostScore: 3,
        passed: hasExternalLink,
        message: hasExternalLink
          ? "External link found"
          : "No external citation links found",
        hint: "Cite authoritative external sources where relevant.",
      },
      {
        key: "keyword_optimization",
        label: "Topic alignment & anti-stuffing",
        bucket: "other",
        lostScore: 4,
        passed: hasKeyword,
        message: hasKeyword
          ? `Topic focus: "${postData.keyword}"`
          : "Set focus topic / keyword",
        hint: "Focus on natural reader phrasing without repetitive keyword stuffing.",
      },
    ];

    const totalLost = seoItems.reduce(
      (sum, item) => sum + (item.passed ? 0 : item.lostScore),
      0
    );
    const seoScore = Math.max(0, 100 - totalLost);

    const geoItems = [
      {
        key: "ssr_html_readability",
        label: "Initial HTML Readability & Headings",
        targetType: "both",
        bucket: "common",
        weight: 7,
        passed: wordCount >= 150 && hasH1,
        message:
          wordCount >= 150 && hasH1
            ? `Content readable in HTML (${wordCount} words, H1 present)`
            : "Insufficient readable content or missing H1",
        hint: "Serve clean semantic HTML with H1 and main text.",
      },
      {
        key: "non_commodity_depth",
        label: "Non-Commodity People-First Value",
        bucket: "common",
        weight: 15,
        passed: hasNonCommodity,
        message: hasNonCommodity
          ? "Original structure and concrete detail present"
          : "Strengthen original takeaways, sections, and concrete detail",
        hint: "Google's AI Optimization Guide stresses original, non-commodity value beyond generic AI summaries.",
      },
      {
        key: "fact_citation_density",
        label: "Statistics & Authoritative Citations",
        evidenceTier: "academic_research",
        bucket: "other",
        weight: 12,
        passed: hasFactsOrCitations,
        message: hasFactsOrCitations
          ? "Facts or external citations detected"
          : "Missing verifiable statistics or authoritative source citations",
        hint: "Academic GEO research (Princeton KDD 2024) links stats & credible citations to stronger AI visibility.",
      },
      {
        key: "author_eeat_signals",
        label: "Author Attribution (Who & Why)",
        bucket: "other",
        weight: 10,
        passed: hasAuthor,
        message: hasAuthor ? `Real named author: ${postData.author}` : "Missing real named author",
        hint: "Assign a real named author to support E-E-A-T trust clarity.",
      },
      {
        key: "internal_link_discovery",
        label: "Internal Links for Discovery",
        targetType: "both",
        bucket: "other",
        weight: 5,
        passed: hasInternalLinks,
        message: hasInternalLinks ? "Internal links connected" : "Add internal links for discovery",
        hint: "Google recommends internal links for Search & AI crawl discovery.",
      },
      {
        key: "multimedia_support",
        label: "Quality Supporting Media (Images/Video)",
        targetType: "both",
        bucket: "other",
        weight: 4,
        passed: hasMultimedia,
        message: hasMultimedia ? "Supporting visual media with alt present" : "Add quality image (with alt) or video",
        hint: "Pair structured text with helpful images or video.",
      },
      {
        key: "articleSchema",
        label: "Article Structured Data (Context)",
        targetType: "both",
        bucket: "other",
        weight: 4,
        passed: titleLength > 0 && postData.enableArticleSchema !== false,
        message:
          titleLength > 0 && postData.enableArticleSchema !== false
            ? "BlogPosting JSON-LD ready"
            : "Add title & enable Article Schema",
        hint: "Optional context for search engines; not a special requirement for Google AI Search.",
      },
      {
        key: "org_entity_schema",
        label: "Brand Entity Identity (sameAs)",
        targetType: "both",
        bucket: "other",
        weight: 4,
        passed: hasOrgEntity,
        message: hasOrgEntity
          ? "Organization schema includes sameAs entity links"
          : "Missing Organization entity schema with sameAs profiles",
        hint: "Connect Organization JSON-LD with verified official social/LinkedIn profiles.",
      },
      {
        key: "sxo_cta_product_link",
        label: "Shopify SXO (Product / CTA Path)",
        evidenceTier: "sxo_ux",
        bucket: "other",
        weight: 4,
        passed: hasProductCta,
        message: hasProductCta ? "Product or CTA link present" : "Add product card or collection CTA for SXO",
        hint: "Connect informational articles to relevant /products/ or /collections/ pages.",
      },
      {
        key: "geoContentTypes",
        label: "Structured Lists & Tables",
        evidenceTier: "academic_research",
        bucket: "other",
        weight: 3,
        passed: hasTableOrList,
        message: hasTableOrList ? "Tables or structured lists present" : "Consider adding structured table or bullet list",
        hint: "Tables and lists improve scannability for readers and LLMs.",
      },
      {
        key: "summaryBlock",
        label: "Summary / TL;DR Box",
        evidenceTier: "aeo_optional",
        bucket: "other",
        weight: 2,
        passed: hasAnswerBlock,
        message: hasAnswerBlock ? "Summary block present below featured image" : "Optional: Add concise Summary block",
        hint: "AEO readability practice (unconfirmed by Google as a ranking factor).",
      },
      {
        key: "faqSchema",
        label: "FAQ Accordion & Markup (Optional AEO)",
        evidenceTier: "aeo_optional",
        bucket: "other",
        weight: 2,
        passed: hasFaq,
        message: hasFaq ? "FAQ Accordion & FAQPage markup ready" : "Optional: No FAQ section / FAQPage schema",
        hint: "Google dropped FAQ rich results on May 7, 2026; keep FAQs when genuinely helpful for readers & AI bots.",
      },
      {
        key: "question_headings",
        label: "Question-Style Headings",
        evidenceTier: "aeo_optional",
        bucket: "other",
        weight: 1,
        passed: hasQuestionHeading,
        message: hasQuestionHeading ? "Question-style H2/H3 heading present" : "Optional: No question-based subheadings",
        hint: "AEO formatting practice (not officially confirmed by Google).",
      },
      ...(isComparisonPost
        ? [
            {
              key: "comparison_transparency",
              label: "Comparison Transparency",
              evidenceTier: "academic_research",
              bucket: "other",
              weight: 5,
              passed: hasTableOrList,
              message: hasTableOrList
                ? "Comparison article includes structured tables/lists"
                : "Comparison/review post missing structured comparison table",
              hint: "Include a clear comparison table on best-of/review posts.",
            },
          ]
        : []),
    ];

    const maxGeoW = geoItems.reduce((s, c) => s + c.weight, 0);
    const gotGeoW = geoItems.reduce((s, c) => s + (c.passed ? c.weight : 0), 0);
    const geoScore = maxGeoW > 0 ? Math.round((gotGeoW / maxGeoW) * 100) : 100;

    return {
      seo: {
        score: seoScore,
        checklist: {
          common: seoItems.filter((i) => !i.passed && i.bucket === "common"),
          other: seoItems.filter((i) => !i.passed && i.bucket === "other"),
          good: seoItems.filter((i) => i.passed),
        },
      },
      geo: {
        score: geoScore,
        checklist: {
          common: geoItems.filter((i) => !i.passed && i.bucket === "common"),
          other: geoItems.filter((i) => !i.passed && i.bucket === "other"),
          good: geoItems.filter((i) => i.passed),
        },
      },
    };
  }, [postData, blocks]);

  const activeAudit = serverAudit || localPreview;
  const seoChecklist = activeAudit.seo.checklist;
  const geoChecklist = activeAudit.geo.checklist;
  const seoIssueCount =
    (seoChecklist?.common?.length || 0) + (seoChecklist?.other?.length || 0);
  const geoIssueCount =
    (geoChecklist?.common?.length || 0) + (geoChecklist?.other?.length || 0);
  const rawChecklist =
    activeTab === "seo" ? seoChecklist : geoChecklist;

  const currentChecklist = useMemo(() => {
    const fixedSet = new Set(recentlyFixedKeys);
    let origin = "https://yourstore.myshopify.com";
    let storeName = "Store";
    if (postData?.liveUrl) {
      try {
        const u = new URL(postData.liveUrl);
        origin = u.origin;
        storeName = u.hostname.replace(/\.myshopify\.com$/i, "") || storeName;
      } catch {
        // Ignore
      }
    }
    const blogSlug = String(postData?.blogHandle || postData?.blogCategory || "news")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-");
    const postHandle = String(postData?.handle || "").trim();
    const articleUrl =
      postData?.liveUrl || (postHandle ? `${origin}/blogs/${blogSlug}/${postHandle}` : origin);

    const buildFallbackSchemaData = (itemKey) => {
      switch (itemKey) {
        case "breadcrumb":
          return {
            dataType: "array",
            tagType: "schemaJson",
            value: [
              {
                "@context": "https://schema.org",
                "@type": "BreadcrumbList",
                itemListElement: [
                  { "@type": "ListItem", position: 1, name: "Home", item: origin },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: postData?.blogCategory || "Blog",
                    item: `${origin}/blogs/${blogSlug}`,
                  },
                  {
                    "@type": "ListItem",
                    position: 3,
                    name: postData?.title || "Article",
                    item: articleUrl,
                  },
                ],
              },
            ],
          };
        case "site_name":
          return {
            dataType: "array",
            tagType: "schemaJson",
            value: [
              {
                "@context": "https://schema.org",
                "@type": "WebSite",
                name: storeName,
                url: origin,
              },
            ],
          };
        case "org_schema":
        case "org_entity_schema": {
          const sameAs = Array.isArray(postData?.sameAs)
            ? postData.sameAs.map((s) => String(s || "").trim()).filter(Boolean)
            : [];
          return {
            dataType: "array",
            tagType: "schemaJson",
            value: [
              {
                "@context": "https://schema.org",
                "@type": "Organization",
                name: storeName,
                url: origin,
                ...(sameAs.length > 0 ? { sameAs } : {}),
              },
            ],
          };
        }
        case "articleSchema":
        case "page_schema":
          return {
            dataType: "array",
            tagType: "schemaJson",
            value: [
              {
                "@context": "https://schema.org",
                "@type": "BlogPosting",
                headline: postData?.title || "Article",
                description: postData?.metaDescription || postData?.excerpt || "",
                author: {
                  "@type": "Person",
                  name: postData?.author || storeName,
                },
                mainEntityOfPage: articleUrl,
              },
            ],
          };
        case "faqSchema": {
          const faqBlocks = (blocks || []).filter(
            (b) => b?.type === "faq" || b?.type === "faq-accordion"
          );
          const faqPairs = faqBlocks.flatMap((b) =>
            Array.isArray(b.items) && b.items.length > 0
              ? b.items
              : b.question || b.answer
              ? [{ question: b.question || "", answer: b.answer || "" }]
              : []
          );
          if (faqPairs.length === 0) return null;
          return {
            dataType: "array",
            tagType: "schemaJson",
            value: [
              {
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faqPairs.slice(0, 6).map((it) => ({
                  "@type": "Question",
                  name: String(it.question || "").replace(/<[^>]+>/g, "").trim(),
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: String(it.answer || "").replace(/<[^>]+>/g, "").trim(),
                  },
                })),
              },
            ],
          };
        }
        default:
          return null;
      }
    };

    const enrichItem = (item) => {
      if (!item || item.data) return item;
      const k = item.key || item.id;
      if (item.passed || fixedSet.has(k)) {
        const fallbackData = buildFallbackSchemaData(k);
        if (fallbackData) {
          return { ...item, data: fallbackData };
        }
      }
      return item;
    };

    return {
      common: (rawChecklist?.common || []).map(enrichItem),
      other: (rawChecklist?.other || []).map(enrichItem),
      good: (rawChecklist?.good || []).map(enrichItem),
    };
  }, [rawChecklist, recentlyFixedKeys, postData, blocks]);

  const handleRunScan = useCallback(
    async ({
      overridePostData = null,
      overrideBlocks = null,
      preferDraft = false,
    } = {}) => {
      setIsScanning(true);
      setScanError(null);
      setScanNotice(null);
      try {
        const effectivePostData = overridePostData || postData;
        const effectiveBlocks = overrideBlocks || blocks;
        const targetUrl = preferDraft ? "" : customScanUrl.trim();
        const response = await fetch("/api/audit/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: targetUrl || undefined,
            postData: effectivePostData,
            blocks: effectiveBlocks,
            focusKeyword: effectivePostData.keyword || "",
            blogId: effectivePostData.id || null,
            shopifyArticleId: effectivePostData.shopifyArticleId || null,
            pageType: effectivePostData.pageType || "blog",
            scoringMode: "full",
            includeBrokenLinks: Boolean(targetUrl),
          }),
        });

        const rawText = await response.text();
        let data = {};
        if (rawText) {
          try {
            data = JSON.parse(rawText);
          } catch {
            data = { message: rawText };
          }
        }
        if (!response.ok) {
          throw new Error(
            data?.message ||
              (response.status >= 500
                ? `Backend server unavailable or restarting (HTTP ${response.status}). Please retry in a second.`
                : `HTTP ${response.status}`)
          );
        }
        if (data.blocked) {
          setScanError(
            data.blockReason || "Target URL is blocked or password-protected."
          );
          return;
        }

        setServerAudit(data);
        setRecentlyFixedKeys([]);
        const auditPatch = {
          ...(data.persistedBlogId ? { id: data.persistedBlogId } : {}),
          seoScore: data.seo?.score,
          geoScore: data.geo?.score,
          lastAudit: data,
          lastAuditedAt: data.scannedAt || new Date().toISOString(),
          ...(targetUrl ? { liveUrl: targetUrl } : {}),
        };
        if (onAuditPersisted) {
          onAuditPersisted(auditPatch);
        } else if (onUpdatePostData) {
          onUpdatePostData(auditPatch);
        }
        if (data.fallbackNote) {
          setScanNotice(data.fallbackNote);
        }
      } catch (err) {
        setScanError(err.message || "Failed to scan SEO & GEO.");
      } finally {
        setIsScanning(false);
      }
    },
    [customScanUrl, postData, blocks, onAuditPersisted, onUpdatePostData]
  );

  const syncFixToBackend = useCallback(
    async ({
      mergedPostData,
      patchPostData = {},
      mergedBlocks,
      createRedirect = false,
      dedupeThemeSchema = false,
      oldHandle = "",
      baseMessage = "",
    }) => {
      let syncMsg = baseMessage;
      try {
        const syncRes = await fetch("/api/blogs/sync-seo-fix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blogId: mergedPostData.id || mergedPostData._id || null,
            shopifyArticleId: mergedPostData.shopifyArticleId || null,
            postData: mergedPostData,
            patchPostData,
            blocks: mergedBlocks,
            createRedirect,
            dedupeThemeSchema,
            oldHandle,
            blogHandle:
              mergedPostData.blogHandle ||
              (mergedPostData.blogCategory || "news").toLowerCase(),
          }),
        });
        const syncData = await syncRes.json().catch(() => ({}));
        if (syncData?.shopifySynced) {
          syncMsg = `${syncMsg} (Saved to DB & synced to Shopify)`;
          await new Promise((r) => setTimeout(r, 600));
        } else if (syncData?.dbSaved && syncData?.shopifyWarning) {
          syncMsg = `${syncMsg} (Saved to DB; Shopify: ${syncData.shopifyWarning})`;
        } else if (syncData?.dbSaved) {
          syncMsg = `${syncMsg} (Saved to DB)`;
        } else if (syncData?.shopifyWarning) {
          syncMsg = `${syncMsg} (${syncData.shopifyWarning})`;
        }

        let themeSchemaFailed = false;
        let themeWarning = null;
        if (syncData?.themeSchemaResult?.patched) {
          syncMsg = `${syncMsg} — Shopify Theme Article schema guarded automatically`;
        } else if (
          dedupeThemeSchema &&
          syncData?.themeSchemaResult?.alreadyGuarded
        ) {
          syncMsg = `${syncMsg} — Theme Liquid guard already active`;
        } else if (dedupeThemeSchema && syncData?.themeSchemaResult?.warning) {
          themeSchemaFailed = true;
          themeWarning = syncData.themeSchemaResult.warning;
          syncMsg = `${syncMsg} (Theme update skipped: ${themeWarning})`;
        } else if (dedupeThemeSchema && !syncData?.themeSchemaResult) {
          themeSchemaFailed = true;
          themeWarning = "Could not verify theme update from server.";
        }

        if ((syncData?.dbSaved || syncData?.shopifySynced) && onAuditPersisted) {
          onAuditPersisted({
            ...(patchPostData || {}),
            ...(syncData.blog?._id ? { id: String(syncData.blog._id) } : {}),
            ...(syncData.shopifyArticle?.title
              ? { title: syncData.shopifyArticle.title }
              : {}),
            ...(syncData.shopifyArticle?.handle
              ? { handle: syncData.shopifyArticle.handle }
              : {}),
            ...(syncData.blog?.bodyHtml
              ? { bodyHtml: syncData.blog.bodyHtml }
              : {}),
            __savedBlocks: mergedBlocks,
            __markSaved: true,
          });
        }
        return { message: syncMsg, themeSchemaFailed, themeWarning };
      } catch {
        return { message: syncMsg, themeSchemaFailed: false, themeWarning: null };
      }
    },
    [onAuditPersisted]
  );

  const handleInlineLiveUpdate = useCallback(
    ({ patchPostData = {}, nextBlocks = null }) => {
      if (onApplyQuickFix) {
        onApplyQuickFix({ patchPostData, nextBlocks });
      } else if (
        patchPostData &&
        Object.keys(patchPostData).length > 0 &&
        onUpdatePostData
      ) {
        onUpdatePostData(patchPostData);
      }
    },
    [onApplyQuickFix, onUpdatePostData]
  );

  const handleInlineSaveAndSync = useCallback(
    async ({
      ruleKey,
      patchPostData = {},
      nextBlocks = null,
      createRedirect = false,
      dedupeThemeSchema = false,
      oldHandle = "",
      message = "",
    }) => {
      setFixingKey(ruleKey);
      try {
        const mergedPostData = {
          ...postData,
          ...(patchPostData || {}),
        };
        const mergedBlocks = nextBlocks || blocks;

        handleInlineLiveUpdate({ patchPostData, nextBlocks });

        const syncResult = await syncFixToBackend({
          mergedPostData,
          patchPostData,
          mergedBlocks,
          createRedirect,
          dedupeThemeSchema,
          oldHandle,
          baseMessage: message || `Saved fix for ${ruleKey}.`,
        });

        const msgText =
          typeof syncResult === "string" ? syncResult : syncResult?.message || "";
        const themeSchemaFailed = Boolean(
          typeof syncResult === "object" && syncResult?.themeSchemaFailed
        );

        if (!themeSchemaFailed) {
          setRecentlyFixedKeys((prev) =>
            prev.includes(ruleKey) ? prev : [...prev, ruleKey]
          );
        }
        shopify.toast?.show(msgText);
        if (themeSchemaFailed) {
          return {
            keepOpen: true,
            warning: syncResult.themeWarning,
          };
        }
        return { keepOpen: false };
      } finally {
        setFixingKey(null);
      }
    },
    [postData, blocks, handleInlineLiveUpdate, syncFixToBackend, shopify]
  );

  const handleSaveStorefrontPassword = useCallback(async () => {
    if (!storefrontPasswordInput.trim()) return;
    setSavingPassword(true);
    try {
      const res = await fetch("/api/shop/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storefrontPassword: storefrontPasswordInput.trim(),
        }),
      });
      if (res.ok) {
        setShowPasswordFix(false);
        shopify.toast?.show("Storefront Password saved. Re-scanning live HTML...");
        await handleRunScan();
      }
    } finally {
      setSavingPassword(false);
    }
  }, [storefrontPasswordInput, handleRunScan, shopify]);

  const handleQuickFixItem = useCallback(
    async (item) => {
      const ruleKey = item?.key || item?.id;
      if (!ruleKey) return;
      setFixingKey(ruleKey);
      try {
        const result = applySeoQuickFix(ruleKey, postData, blocks);
        if (!result) return;

        const mergedPostData = {
          ...postData,
          ...(result.patchPostData || {}),
        };
        const mergedBlocks = result.nextBlocks || blocks;

        handleInlineLiveUpdate({
          patchPostData: result.patchPostData,
          nextBlocks: result.nextBlocks,
        });

        const syncResult = await syncFixToBackend({
          mergedPostData,
          patchPostData: result.patchPostData || {},
          mergedBlocks,
          baseMessage:
            result.message || `Applied quick fix for ${item.label || ruleKey}.`,
        });
        const syncMsg =
          typeof syncResult === "string" ? syncResult : syncResult?.message || "";

        setRecentlyFixedKeys((prev) =>
          prev.includes(ruleKey) ? prev : [...prev, ruleKey]
        );
        shopify.toast?.show(syncMsg);
      } finally {
        setFixingKey(null);
      }
    },
    [postData, blocks, handleInlineLiveUpdate, syncFixToBackend, shopify]
  );

  const fixableActiveItems = useMemo(() => {
    const failed = [
      ...(currentChecklist?.common || []),
      ...(currentChecklist?.other || []),
    ];
    return failed.filter((it) => isAutoFixableRule(it.key || it.id));
  }, [currentChecklist]);

  const handleQuickFixAll = useCallback(async () => {
    if (fixableActiveItems.length === 0) return;
    setFixingKey("__all__");
    try {
      let curPost = { ...postData };
      let curBlocks = JSON.parse(JSON.stringify(blocks));
      let combinedPatch = {};
      let fixedCount = 0;
      const fixedKeysBatch = [];

      for (const item of fixableActiveItems) {
        const k = item.key || item.id;
        const res = applySeoQuickFix(k, curPost, curBlocks);
        if (res) {
          fixedCount += 1;
          if (k) fixedKeysBatch.push(k);
          if (res.patchPostData) {
            combinedPatch = { ...combinedPatch, ...res.patchPostData };
            curPost = { ...curPost, ...res.patchPostData };
          }
          if (res.nextBlocks) {
            curBlocks = res.nextBlocks;
          }
        }
      }

      if (fixedCount > 0) {
        handleInlineLiveUpdate({
          patchPostData: combinedPatch,
          nextBlocks: curBlocks,
        });
        const syncResult = await syncFixToBackend({
          mergedPostData: curPost,
          patchPostData: combinedPatch,
          mergedBlocks: curBlocks,
          baseMessage: `Applied ${fixedCount} quick fix(es) to your article.`,
        });
        const syncMsg =
          typeof syncResult === "string" ? syncResult : syncResult?.message || "";
        setRecentlyFixedKeys((prev) =>
          Array.from(new Set([...prev, ...fixedKeysBatch]))
        );
        shopify.toast?.show(syncMsg);
      }
    } finally {
      setFixingKey(null);
    }
  }, [fixableActiveItems, postData, blocks, handleInlineLiveUpdate, syncFixToBackend, shopify]);

  const languageOptions = [
    { label: "English (Primary)", value: "en" },
    { label: "Vietnamese (Tiếng Việt)", value: "vi" },
    { label: "French (Français)", value: "fr" },
    { label: "German (Deutsch)", value: "de" },
    { label: "Spanish (Español)", value: "es" },
  ];

  return (
    <div
      style={{
        width: "clamp(400px, 27vw, 450px)",
        backgroundColor: "#f6f7f9",
        borderRight: "1px solid #e4e4e7",
        height: "calc(100vh - 56px)",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        position: "relative",
      }}
    >
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          scrollbarGutter: "stable",
          padding: "16px",
        }}
      >
        <BlockStack gap="400">
          <Card padding="300">
            <InlineStack gap="200" blockAlign="center" wrap={false}>
              <div style={{ flex: 1 }}>
                <Select
                  label="Language"
                  labelHidden
                  options={languageOptions}
                  value={postData.language || "en"}
                  onChange={(val) => onUpdatePostData?.({ language: val })}
                />
              </div>

              <Button icon={LanguageTranslateIcon}>Translate</Button>
            </InlineStack>
          </Card>

          <BlockStack gap="300">
            <InlineStack align="space-between" blockAlign="center">
              <Text variant="headingMd" as="h5">
                {t("seoPanel.title")}
              </Text>
              <Button
                variant="plain"
                size="slim"
                onClick={() => setShowLiveUrlInput((v) => !v)}
                ariaExpanded={showLiveUrlInput}
                ariaControls="seo-live-url-collapsible"
              >
                {showLiveUrlInput ? "Hide URL" : "Live URL"}
              </Button>
            </InlineStack>

            <Collapsible
              open={showLiveUrlInput}
              id="seo-live-url-collapsible"
              transition={{ duration: "200ms", timingFunction: "ease-in-out" }}
            >
              <Card padding="300">
                <TextField
                  label="Live URL to scan (optional)"
                  labelHidden
                  placeholder="https://your-store.com/blogs/news/..."
                  value={customScanUrl}
                  onChange={setCustomScanUrl}
                  autoComplete="off"
                  helpText={
                    customScanUrl.trim()
                      ? "Scans live URL + robots.txt + llms.txt"
                      : "Leave blank to scan current editor draft"
                  }
                />
              </Card>
            </Collapsible>

            {scanError && (
              <Banner tone="warning" onDismiss={() => setScanError(null)}>
                <p>{scanError}</p>
              </Banner>
            )}

            {scanNotice && (
              <Banner
                tone="info"
                onDismiss={() => setScanNotice(null)}
                action={
                  /password/i.test(scanNotice)
                    ? {
                        content: showPasswordFix
                          ? "Hide Password"
                          : "Enter Password",
                        onAction: () => setShowPasswordFix((v) => !v),
                      }
                    : undefined
                }
              >
                <p>{scanNotice}</p>
              </Banner>
            )}

            <Collapsible
              open={showPasswordFix}
              id="seo-storefront-password-collapsible"
              transition={{ duration: "180ms", timingFunction: "ease-in-out" }}
            >
              <Card padding="300">
                <BlockStack gap="200">
                  <TextField
                    label="Storefront Password"
                    value={storefrontPasswordInput}
                    onChange={setStorefrontPasswordInput}
                    placeholder="Enter your Shopify storefront password"
                    autoComplete="off"
                  />
                  <InlineStack align="end">
                    <Button
                      size="micro"
                      variant="primary"
                      loading={savingPassword}
                      disabled={!storefrontPasswordInput.trim()}
                      onClick={handleSaveStorefrontPassword}
                    >
                      Save &amp; Re-scan Live HTML
                    </Button>
                  </InlineStack>
                </BlockStack>
              </Card>
            </Collapsible>

            <Card padding="400">
              <BlockStack gap="300">
                {isScanning ? (
                  <InlineGrid columns={2} gap="300">
                    {[0, 1].map((idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "12px 10px",
                          borderRadius: "10px",
                          border: "1px solid #e4e4e7",
                          backgroundColor: "#ffffff",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <SkeletonBox width="84px" height="14px" />
                        <SkeletonCircle size={82} />
                        <SkeletonBox width="56px" height="13px" />
                      </div>
                    ))}
                  </InlineGrid>
                ) : (
                  <InlineGrid columns={2} gap="300">
                    <ScoreGaugeCard
                      title="Google Search"
                      shortLabel="SEO"
                      score={activeAudit.seo.score}
                      issueCount={seoIssueCount}
                      active={activeTab === "seo"}
                      onClick={() => setActiveTab("seo")}
                    />
                    <ScoreGaugeCard
                      title="AI Search"
                      shortLabel="GEO"
                      score={activeAudit.geo.score}
                      issueCount={geoIssueCount}
                      active={activeTab === "geo"}
                      onClick={() => setActiveTab("geo")}
                    />
                  </InlineGrid>
                )}

                <Text as="p" variant="bodyXs" tone="subdued" alignment="center">
                  {t("seoPanel.disclaimer")}
                </Text>

                <Button
                  fullWidth
                  icon={RefreshIcon}
                  loading={isScanning}
                  onClick={handleRunScan}
                >
                {isScanning ? t("seoPanel.scanning") : t("seoPanel.rescan")}
                </Button>
              </BlockStack>
            </Card>
          </BlockStack>

          {isScanning ? (
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center">
                <SkeletonBox width="165px" height="16px" />
                <SkeletonPill width="84px" height="22px" />
              </InlineStack>

              <Card padding="400">
                <BlockStack gap="300">
                  <InlineStack align="space-between" blockAlign="center">
                    <InlineStack gap="200" blockAlign="center">
                      <SkeletonCircle size={18} />
                      <SkeletonBox width="120px" height="15px" />
                    </InlineStack>
                    <SkeletonBox width="16px" height="16px" />
                  </InlineStack>

                  {[0, 1, 2, 3].map((row) => (
                    <div
                      key={row}
                      style={{
                        paddingTop: "8px",
                        borderTop: "1px solid #f1f5f9",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                      }}
                    >
                      <InlineStack gap="200" blockAlign="center">
                        <SkeletonCircle size={8} />
                        <SkeletonPill width="38px" height="18px" />
                        <SkeletonBox width="180px" height="14px" />
                      </InlineStack>
                      <SkeletonBox width="85%" height="12px" />
                      <InlineStack gap="200" blockAlign="center">
                        <SkeletonBox width="64px" height="12px" />
                        <SkeletonPill width="72px" height="22px" />
                      </InlineStack>
                    </div>
                  ))}
                </BlockStack>
              </Card>

              <Card padding="400">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="200" blockAlign="center">
                    <SkeletonCircle size={18} />
                    <SkeletonBox width="110px" height="15px" />
                  </InlineStack>
                  <SkeletonBox width="16px" height="16px" />
                </InlineStack>
              </Card>

              <Card padding="400">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="200" blockAlign="center">
                    <SkeletonCircle size={18} />
                    <SkeletonBox width="130px" height="15px" />
                  </InlineStack>
                  <SkeletonBox width="16px" height="16px" />
                </InlineStack>
              </Card>
            </BlockStack>
          ) : (
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center">
                <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                  {activeTab === "seo"
                    ? `${t("seoPanel.googleChecklist")}${seoIssueCount > 0 ? ` (${seoIssueCount} ${seoIssueCount === 1 ? t("seoPanel.issue") : t("seoPanel.issues")})` : ""}`
                    : `${t("seoPanel.aiChecklist")}${geoIssueCount > 0 ? ` (${geoIssueCount} ${geoIssueCount === 1 ? t("seoPanel.issue") : t("seoPanel.issues")})` : ""}`}
                </Text>
                {fixableActiveItems.length > 0 && (
                  <Button
                    size="micro"
                    icon={MagicIcon}
                    loading={fixingKey === "__all__"}
                    onClick={handleQuickFixAll}
                  >
                    {t("common.quickFixAll")}
                  </Button>
                )}
              </InlineStack>

              <AuditChecklistView
                key={activeTab}
                checklist={currentChecklist}
                compact
                onQuickFix={handleQuickFixItem}
                fixingKey={fixingKey}
                fixedKeys={recentlyFixedKeys}
                canInlineFix={isInlineFixableRule}
                renderInlineFix={(item, { close }) => (
                  <InlineSeoFixForm
                    item={item}
                    postData={postData}
                    blocks={blocks}
                    onLiveUpdate={handleInlineLiveUpdate}
                    onSaveAndSync={handleInlineSaveAndSync}
                    onRescan={handleRunScan}
                    onClose={close}
                  />
                )}
              />
            </BlockStack>
          )}
        </BlockStack>
      </div>
    </div>
  );
}

export default ScratchSidebarSeo;
