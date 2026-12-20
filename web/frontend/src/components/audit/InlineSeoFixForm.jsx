import { primaryKeywordOf } from "../../../../shared/articleKeywords.js";
import { useState, useEffect, useMemo } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { notifyAiUsageChanged } from "../../utils/aiUsage";
import { useNavigate } from "react-router-dom";
import {
  BlockStack,
  InlineStack,
  Text,
  TextField,
  Select,
  Checkbox,
  Button,
  ButtonGroup,
  Banner,
} from "@shopify/polaris";
import {
  MagicIcon,
  PlusIcon,
  DeleteIcon,
  CheckIcon,
  RefreshIcon,
  ExternalIcon,
} from "@shopify/polaris-icons";
import { applySeoQuickFix } from "../../utils/seoQuickFixer";

const GENERIC_AUTHORS = new Set([
  "admin",
  "administrator",
  "editorial",
  "editorial team",
  "nhóm biên tập",
  "team",
  "store default",
  "default",
  "default (store default)",
  "bloggenius",
  "staff",
  "guest",
  "author",
]);

const toSlug = (val = "") =>
  String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const stripHtmlTags = (str = "") =>
  String(str || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const ROBOTS_AI_SNIPPET = `{%- comment -%} Allow AI Search Crawlers (GEO) {%- endcomment -%}
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /`;

const THEME_FIX_GUIDES = {
  aiCrawlers: {
    title: "Unblock AI Search Crawlers in Shopify Theme",
    adminPath: "Shopify Admin -> Online Store -> Themes -> ... -> Edit code -> templates/robots.txt.liquid",
    steps: [
      "Open templates/robots.txt.liquid (create template 'robots.txt' if missing).",
      "Append the AI crawler Allow rules below and click Save.",
      "Re-scan your Live URL to verify robots.txt allows GPTBot, ClaudeBot & PerplexityBot.",
    ],
    snippet: ROBOTS_AI_SNIPPET,
    copyLabel: "Copy robots.txt.liquid rules",
  },
  robots_txt: {
    title: "Allow Search Engines in robots.txt",
    adminPath: "Shopify Admin -> Online Store -> Themes -> Edit code -> templates/robots.txt.liquid",
    steps: [
      "Ensure you do not have `Disallow: /` or `Disallow: /blogs/` under `User-agent: *` or `User-agent: Googlebot`.",
      "Verify `Sitemap: {{ 'sitemap.xml' | url }}` is included in robots.txt.liquid.",
      "Remove Storefront Password in Online Store -> Preferences before expecting public crawling.",
    ],
    snippet: `{% for group in robots.default_groups %}\n  {{- group.user_agent -}}\n  {% for rule in group.rules %}\n    {{- rule -}}\n  {% endfor %}\n  {%- if group.sitemap != blank -%}\n    {{ group.sitemap }}\n  {%- endif -%}\n{% endfor %}`,
    copyLabel: "Copy default Shopify robots.txt.liquid",
  },
  ai_meta_directives: {
    title: "Allow AI & Search Snippets in Theme <head>",
    adminPath: "Shopify Admin -> Online Store -> Themes -> Edit code -> layout/theme.liquid",
    steps: [
      "Open layout/theme.liquid and search for `noindex`, `noai`, `noimageai`, `nosnippet`, or `max-snippet:0`.",
      "Remove any restrictive `<meta name=\"robots\">` blocking `/blogs/` or articles.",
      "Make sure this post is Published (not Hidden/Draft) in Post Settings.",
    ],
    snippet: `{% unless template.name == 'search' or template.name == '404' %}\n  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />\n{% endunless %}`,
    copyLabel: "Copy recommended robots meta tag",
  },
  page_meta_robot: {
    title: "Fix Meta Robots / Noindex Directive",
    adminPath: "Shopify Admin -> Online Store -> Themes -> Edit code -> layout/theme.liquid",
    steps: [
      "Search layout/theme.liquid or snippets/meta-tags.liquid for `noindex` or `nofollow`.",
      "Remove `noindex`/`nofollow` conditions applying to `article` templates.",
      "Ensure the article visibility in Shopify is set to Visible.",
    ],
    snippet: `<meta name="robots" content="index, follow" />`,
    copyLabel: "Copy indexable meta tag",
  },
  http_status: {
    title: "Resolve HTTP Error Status (404 / Password / 5xx)",
    adminPath: "Shopify Admin -> Content -> Blog posts (or Online Store -> Preferences)",
    steps: [
      "Confirm this article is published (Visible) and its URL handle matches the live link.",
      "If store is password-protected, unlock Online Store -> Preferences or enter Storefront Password in Audit settings.",
      "Re-save & publish the post, then click Re-scan Live URL.",
    ],
  },
  page_redirect: {
    title: "Avoid Redirect Chains & Loops",
    adminPath: "Shopify Admin -> Content -> Menus -> View URL redirects",
    steps: [
      "Update internal links inside articles and menus to point directly to the final destination URL.",
      "Ensure old handles redirect in a single 301 hop (A -> C) instead of chaining (A -> B -> C).",
    ],
  },
  https_ssl: {
    title: "Fix HTTPS & Mixed Content Assets",
    adminPath: "Shopify Admin -> Settings -> Domains (SSL) + Article Content",
    steps: [
      "Click 'Upgrade http:// links in post' below to convert insecure image/link URLs in this article to https://.",
      "Check layout/theme.liquid for hardcoded `http://` script or stylesheet URLs and change them to `https://`.",
    ],
    autoPostRuleKey: "https_ssl",
    autoPostLabel: "Upgrade http:// in post & Sync",
  },
  page_viewport: {
    title: "Add Mobile Viewport Meta Tag in Theme",
    adminPath: "Shopify Admin -> Online Store -> Themes -> Edit code -> layout/theme.liquid (inside <head>)",
    steps: [
      "Open layout/theme.liquid and locate `<head>`.",
      "Add the standard responsive viewport meta tag right after `<meta charset=\"utf-8\">` and click Save.",
    ],
    snippet: `<meta name="viewport" content="width=device-width,initial-scale=1">`,
    copyLabel: "Copy viewport meta tag",
  },
  favicon: {
    title: "Configure 48x48+ Favicon in Shopify Theme",
    adminPath: "Shopify Admin -> Online Store -> Themes -> Customize -> Theme settings -> Logo / Favicon",
    steps: [
      "Upload a square PNG/ICO/SVG favicon at least 48x48px (recommended 96x96px or 192x192px).",
      "Google Search requires favicons >= 48x48px to show site icons in mobile SERPs.",
      "Save theme settings and Re-scan Live URL.",
    ],
  },
  hreflang: {
    title: "Fix Multilingual Hreflang Alternate Tags",
    adminPath: "Shopify Admin -> Settings -> Markets / Translate & Adapt app (or layout/theme.liquid)",
    steps: [
      "Ensure every `<link rel=\"alternate\" hreflang=\"...\">` uses valid ISO codes (e.g. `en`, `en-US`, `vi-VN`, `x-default`) and non-empty absolute `https://` URLs.",
      "Include a self-referencing hreflang tag pointing to the current language URL.",
    ],
  },
  page_link_status: {
    title: "Fix Broken Outbound / Internal Links",
    adminPath: "Article Editor & Shopify Admin -> Content -> Menus -> URL redirects",
    steps: [
      "Check the broken link evidence list under 'Show more' (4xx/5xx URLs).",
      "Edit or remove dead links directly in your article canvas blocks, or create a 301 redirect in Shopify Admin for moved store URLs.",
    ],
  },
  page_external_link: {
    title: "Reduce Excessive Outbound Links (< 100)",
    adminPath: "Article Editor Canvas",
    steps: [
      "Review external links in this article (and theme footer widgets) and keep only authoritative, helpful references.",
      "Remove redundant external directory/widget links so total outbound links stay cleanly below 100.",
    ],
  },
  missing_blog_article: {
    title: "Add Blog Link to Store Header / Footer Menu",
    adminPath: "Shopify Admin -> Online Store -> Navigation (Main menu / Footer menu)",
    steps: [
      "Open your Main menu or Footer menu in Shopify Admin -> Navigation.",
      "Click 'Add menu item', label it 'Blog' (or 'Guides'), and link it to Blogs -> News (`/blogs/news`).",
      "Save menu so Google & visitors can easily discover your blog hub from any page.",
    ],
  },
  non_standard_policy_pages: {
    title: "Publish & Link Privacy & Terms Policies",
    adminPath: "Shopify Admin -> Settings -> Policies + Online Store -> Navigation -> Footer menu",
    steps: [
      "Go to Settings -> Policies and create/save both Privacy policy and Terms of service.",
      "Add both policy pages to your Footer menu in Navigation so E-E-A-T trust links appear sitewide.",
    ],
  },
  page_heading: {
    title: "Fix Heading Order (Article & Theme)",
    adminPath: "Online Store -> Themes -> Customize / Edit code",
    steps: [
      "Inside your article body, keep subheadings sequential under the post H1 title (H2 -> H3 -> H4).",
      "If skipped headings come from Shopify Theme chrome (such as Country/Region H2 in Dawn header/footer), disable the Country/Region selector in Themes -> Customize.",
      "Or edit snippets/country-localization.liquid and replace the <h2> tag with <span class=\"h2\"> below:",
    ],
    snippet: `<span class="h2">{{ 'localization.country_label' | t }}</span>`,
    copyLabel: "Copy Liquid snippet",
    autoPostRuleKey: "page_heading",
    autoPostLabel: "Normalize Article Headings & Sync",
  },
  duplicate_article_schema: {
    title: "Remove Duplicate Theme Article Schema",
    steps: [
      "Open Shopify Theme Code Editor and locate the article structured data script.",
      "Delete that <script type=\"application/ld+json\"> block, or wrap it with the guard below so non-BlogGenius posts keep their schema.",
      "Click Save in Shopify Theme Editor, then Re-scan SEO & GEO.",
    ],
    snippet: `{%- unless article.content contains 'author="blog-genus"' -%}\n<script type="application/ld+json">\n  {{ article | structured_data }}\n</script>\n{%- endunless -%}`,
    snippetFilename: "Theme Liquid guard",
    copyLabel: "Copy",
    isThemeInspectGuide: true,
  },
  image_technical: {
    title: "Fix Image Dimensions (width / height) for CLS",
    adminPath: "Shopify Admin -> Online Store -> Themes -> Edit code (or Article Blocks)",
    steps: [
      "Check each flagged <img> below to see whether it lives in your Shopify Theme (e.g. header logo, article banner) or inside your Article body.",
      "If it's inside your Shopify Theme: copy the class/filename token, find that <img> or image_tag in Online Store -> Themes -> Edit code, and add explicit width & height attributes.",
      "If it's inside your Article blocks, click 'Add width/height to Article Blocks & Sync' below.",
    ],
    snippet: `{{ image | image_url: width: 1200 | image_tag: width: image.width, height: image.height, loading: 'lazy' }}`,
    snippetFilename: "Shopify Liquid image_tag",
    copyLabel: "Copy",
    autoPostRuleKey: "image_technical",
    autoPostLabel: "Add width/height to Article Blocks & Sync",
  },
  core_web_vitals: {
    title: "Improve Core Web Vitals (LCP <= 2.5s, INP <= 200ms, CLS <= 0.1)",
    adminPath: "Shopify Admin -> Online Store -> Themes (App embeds & media optimization)",
    steps: [
      "Click 'Add image width/height & Sync' below to prevent image layout shifts (CLS) inside this article.",
      "Disable unused third-party Shopify App Embeds that inject heavy blocking JS on blog templates.",
      "Serve featured & hero images in WebP/AVIF via Shopify CDN without lazy-loading the main above-the-fold hero image.",
    ],
    autoPostRuleKey: "image_technical",
    autoPostLabel: "Add image width/height & Sync",
  },
};

async function requestGeoAiFix({
  ruleKey,
  postData = {},
  blocks = [],
  headings = [],
}) {
  const res = await fetch("/api/ai/geo-fix", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ruleKey,
      title: postData.title || postData.seoTitle || "",
      keyword: primaryKeywordOf(postData.keyword) || "",
      language: postData.language || "en",
      blocks,
      content: postData.bodyHtml || postData.content || "",
      headings,
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.success) {
    throw new Error(payload?.error || payload?.message || "AI generation failed.");
  }
  return payload;
}

function TitleSuggestionsPanel({
  candidates = [],
  selectedTitle = "",
  source = "",
  onSelect,
  onClear,
}) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const headingLabel =
    source === "finetuned-qwen-qlora" ? "AI suggestions (Qwen)" : "AI suggestions";

  return (
    <div style={{ marginTop: "4px", display: "flex", flexDirection: "column", gap: "8px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#475569" }}>
          {headingLabel}
        </span>
        {onClear && (
          <Button variant="plain" size="micro" onClick={onClear}>
            Hide
          </Button>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {candidates.map((cand, idx) => {
          const isSelected = cand.title === selectedTitle;
          const isStrong = Number(cand.seoScore) >= 90;
          return (
            <button
              key={`${cand.title}-${idx}`}
              type="button"
              onClick={() => onSelect?.(cand)}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: "8px",
                border: isSelected ? "1.5px solid #2563eb" : "1px solid #e2e8f0",
                backgroundColor: isSelected ? "#eff6ff" : "#ffffff",
                boxShadow: isSelected
                  ? "0 1px 3px rgba(37, 99, 235, 0.14)"
                  : "0 1px 2px rgba(15, 23, 42, 0.04)",
                outline: "none",
                cursor: "pointer",
                textAlign: "left",
                transition: "border-color 0.15s ease, background-color 0.15s ease",
              }}
            >
              <div
                style={{
                  fontSize: "12.5px",
                  fontWeight: isSelected ? 600 : 500,
                  color: isSelected ? "#1e40af" : "#0f172a",
                  lineHeight: 1.45,
                  wordBreak: "break-word",
                }}
              >
                {cand.title}
              </div>
              <div
                style={{
                  marginTop: "6px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>
                    #{idx + 1}
                  </span>
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 600,
                      padding: "1px 7px",
                      borderRadius: "999px",
                      backgroundColor: isStrong ? "#dcfce7" : "#f1f5f9",
                      color: isStrong ? "#15803d" : "#475569",
                    }}
                  >
                    {cand.seoScore} SEO
                  </span>
                </div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>
                    {cand.length} chars
                  </span>
                  {isSelected && (
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#2563eb" }}>
                      Selected
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function InlineSeoFixForm({
  item,
  postData = {},
  blocks = [],
  onLiveUpdate,
  onSaveAndSync,
  onRescan,
  onClose,
}) {
  const navigate = useNavigate();
  const { isVi } = useI18n();
  const ruleKey = item?.key || item?.id || "";
  const [saving, setSaving] = useState(false);
  const [themeWarning, setThemeWarning] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [aiSuccessNote, setAiSuccessNote] = useState(null);
  const [titleCandidates, setTitleCandidates] = useState([]);
  const [titleSource, setTitleSource] = useState("");

  const [seoTitle, setSeoTitle] = useState(
    postData.seoTitle || postData.title || ""
  );
  const [metaDescription, setMetaDescription] = useState(
    postData.metaDescription || postData.excerpt || ""
  );
  const [h1Title, setH1Title] = useState(postData.title || "");
  const [handle, setHandle] = useState(
    postData.handle || toSlug(postData.title || "")
  );
  const [createRedirect, setCreateRedirect] = useState(
    Boolean(postData.shopifyArticleId)
  );
  const [authorName, setAuthorName] = useState(
    postData.author && !GENERIC_AUTHORS.has(postData.author.toLowerCase())
      ? postData.author
      : ""
  );
  const [selectedAuthorProfile, setSelectedAuthorProfile] = useState(
    postData.authorProfile || null
  );
  const [imageAlt, setImageAlt] = useState(postData.imageAlt || "");

  const [socialUrls, setSocialUrls] = useState(
    Array.isArray(postData.sameAs) ? postData.sameAs.join(", ") : ""
  );
  const [includeSchemaToggle, setIncludeSchemaToggle] = useState(true);
  const [enableOrgSchemaToggle, setEnableOrgSchemaToggle] = useState(
    postData.enableOrgSchema !== false
  );
  const [enableArticleSchemaToggle, setEnableArticleSchemaToggle] = useState(
    postData.enableArticleSchema !== false
  );

  const existingFaqBlockIdx = useMemo(
    () => blocks.findIndex((b) => b.type === "faq-accordion" || b.type === "faq"),
    [blocks]
  );
  const initialFaqList = useMemo(() => {
    const existing = existingFaqBlockIdx !== -1 ? blocks[existingFaqBlockIdx] : null;
    if (existing) {
      if (Array.isArray(existing.items) && existing.items.length > 0) {
        return existing.items.map((it) => ({
          question: stripHtmlTags(it.questionHtml || it.question || ""),
          answer: stripHtmlTags(it.answerHtml || it.answer || ""),
        }));
      }
      if (existing.question || existing.answer) {
        return [
          {
            question: stripHtmlTags(existing.question || ""),
            answer: stripHtmlTags(existing.answer || ""),
          },
        ];
      }
    }
    return [{ question: "", answer: "" }];
  }, [existingFaqBlockIdx, blocks]);
  const [faqList, setFaqList] = useState(initialFaqList);

  const existingSummaryIdx = useMemo(
    () => blocks.findIndex((b) => b.type === "answer-block" && b.placement !== "section"),
    [blocks]
  );
  const [summaryTitle, setSummaryTitle] = useState(
    existingSummaryIdx !== -1
      ? blocks[existingSummaryIdx]?.title || "Direct Answer Summary"
      : "Direct Answer Summary"
  );
  const [summaryText, setSummaryText] = useState(
    existingSummaryIdx !== -1
      ? stripHtmlTags(blocks[existingSummaryIdx]?.text || "")
      : ""
  );

  const [geoContentMode, setGeoContentMode] = useState("list");
  const [listStyle, setListStyle] = useState("bullet");
  const [listItems, setListItems] = useState(["", "", ""]);
  const [tableHeaders, setTableHeaders] = useState([
    "Criteria",
    "Option A",
    "Option B",
  ]);
  const [tableRows, setTableRows] = useState([
    ["Key Feature", "Standard", "Recommended"],
    ["Best For", "General use", "Primary goal"],
  ]);

  const existingH2Blocks = useMemo(
    () =>
      blocks
        .map((b, idx) => ({ b, idx }))
        .filter(
          ({ b }) =>
            b.type === "heading" &&
            String(b.level || "h2").toLowerCase() === "h2"
        ),
    [blocks]
  );
  const [questionTargetMode, setQuestionTargetMode] = useState(
    existingH2Blocks.length > 0 ? "convert" : "insert"
  );
  const [selectedH2Index, setSelectedH2Index] = useState(
    existingH2Blocks[0]?.idx ?? -1
  );
  const [questionHeadingText, setQuestionHeadingText] = useState(() => {
    const first = existingH2Blocks[0]?.b?.text || "";
    if (first && !first.trim().endsWith("?")) {
      return `${first.trim().replace(/[:.]+$/, "")}?`;
    }
    return primaryKeywordOf(postData.keyword)
      ? `How do you choose the right ${primaryKeywordOf(postData.keyword)}?`
      : "";
  });

  const [webCitation, setWebCitation] = useState(null);
  const [factText, setFactText] = useState("");
  const [citationLabel, setCitationLabel] = useState("");
  const [citationUrl, setCitationUrl] = useState("");

  const [refreshDateWithComparison, setRefreshDateWithComparison] =
    useState(true);

  const [expandHeading, setExpandHeading] = useState(
    primaryKeywordOf(postData.keyword)
      ? `Key Guide to ${primaryKeywordOf(postData.keyword)}`
      : "Key Practical Recommendations"
  );
  const [expandParagraph, setExpandParagraph] = useState("");
  const [expandBulletsText, setExpandBulletsText] = useState("");

  const [copiedRobots, setCopiedRobots] = useState(false);
  const [themeInspect, setThemeInspect] = useState({
    loading: false,
    data: null,
  });

  const [customAuthors, setCustomAuthors] = useState([]);
  const [storeAuthors, setStoreAuthors] = useState([]);
  const [storeProducts, setStoreProducts] = useState([]);
  const [storeCollections, setStoreCollections] = useState([]);
  const [selectedTargetLink, setSelectedTargetLink] = useState("");
  const [anchorText, setAnchorText] = useState(
    primaryKeywordOf(postData.keyword) || postData.title || ""
  );
  const [sxoBlockType, setSxoBlockType] = useState("product-card");
  const [sxoCtaLabel, setSxoCtaLabel] = useState("View Product");
  const [sxoInsertPos, setSxoInsertPos] = useState("end");

  useEffect(() => {
    setTitleCandidates([]);
    setTitleSource("");
    setAiError(null);
    setAiSuccessNote(null);
    if (ruleKey === "duplicate_article_schema") {
      let cancelled = false;
      setThemeInspect({ loading: true, data: null });
      fetch("/api/blogs/theme-article-schema-info")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled) {
            setThemeInspect({ loading: false, data: data || null });
          }
        })
        .catch(() => {
          if (!cancelled) setThemeInspect({ loading: false, data: null });
        });
      return () => {
        cancelled = true;
      };
    }

    if (ruleKey === "author_eeat_signals") {
      Promise.all([
        fetch("/api/authors")
          .then((r) => (r.ok ? r.json() : { authors: [] }))
          .catch(() => ({ authors: [] })),
        fetch("/api/shop/authors")
          .then((r) => (r.ok ? r.json() : { authors: [] }))
          .catch(() => ({ authors: [] })),
      ]).then(([customRes, shopRes]) => {
        const profiles = Array.isArray(customRes?.authors)
          ? customRes.authors.filter(
              (a) =>
                a?.name &&
                !GENERIC_AUTHORS.has(String(a.name).trim().toLowerCase())
            )
          : [];
        setCustomAuthors(profiles);

        const profileNames = new Set(
          profiles.map((p) => String(p.name).trim().toLowerCase())
        );
        const normalizedShopNames = [];
        const seenNames = new Set();
        for (const entry of shopRes?.authors || []) {
          const rawName =
            typeof entry === "string"
              ? entry.trim()
              : entry?.value === "default"
              ? ""
              : String(entry?.name || entry?.label || entry?.value || "").trim();
          const lower = rawName.toLowerCase();
          if (
            !rawName ||
            GENERIC_AUTHORS.has(lower) ||
            profileNames.has(lower) ||
            seenNames.has(lower)
          ) {
            continue;
          }
          seenNames.add(lower);
          normalizedShopNames.push(rawName);
        }
        setStoreAuthors(normalizedShopNames);

        if (!authorName) {
          const defaultProfile = profiles.find((p) => p.isDefault);
          if (defaultProfile) {
            setAuthorName(defaultProfile.name);
            setSelectedAuthorProfile(defaultProfile);
          }
        }
      });
    }

    if (
      ruleKey === "page_internal_link" ||
      ruleKey === "internal_link_discovery" ||
      ruleKey === "sxo_cta_product_link" ||
      ruleKey === "page_link_descriptive_text"
    ) {
      Promise.all([
        fetch("/api/shop/products")
          .then((r) => (r.ok ? r.json() : { products: [] }))
          .catch(() => ({ products: [] })),
        fetch("/api/shop/collections")
          .then((r) => (r.ok ? r.json() : { collections: [] }))
          .catch(() => ({ collections: [] })),
      ]).then(([prodRes, colRes]) => {
        const products = Array.isArray(prodRes?.products) ? prodRes.products : [];
        const collections = Array.isArray(colRes?.collections)
          ? colRes.collections
          : [];
        setStoreProducts(products);
        setStoreCollections(collections);

        const preferredCollection =
          collections.find((c) => c.handle && c.handle !== "frontpage") ||
          collections[0] ||
          null;

        if (ruleKey === "sxo_cta_product_link") {
          if (products[0]?.handle) {
            setSxoBlockType("product-card");
            setSxoCtaLabel("View Product");
            setSelectedTargetLink(`product:${products[0].handle}`);
          } else if (preferredCollection?.handle) {
            setSxoBlockType("collection-card");
            setSxoCtaLabel("Shop Collection");
            setSelectedTargetLink(`collection:${preferredCollection.handle}`);
          } else {
            setSxoBlockType("collection-card");
            setSxoCtaLabel("Shop Collection");
            setSelectedTargetLink("collection:all");
          }
          return;
        }

        if (preferredCollection?.handle) {
          setSelectedTargetLink(`collection:${preferredCollection.handle}`);
          if (!anchorText) setAnchorText(preferredCollection.title || "");
        } else if (products[0]?.handle) {
          setSelectedTargetLink(`product:${products[0].handle}`);
          if (!anchorText) setAnchorText(products[0].title || "");
        } else {
          setSelectedTargetLink("collection:all");
        }
      });
    }
  }, [ruleKey]);

  useEffect(() => {
    if (typeof postData.title === "string") {
      setH1Title(postData.title);
    }
  }, [postData.title]);

  useEffect(() => {
    if (typeof postData.seoTitle === "string") {
      setSeoTitle(postData.seoTitle);
    }
  }, [postData.seoTitle]);

  const submitPatch = async ({
    patchPostData = {},
    nextBlocks = null,
    redirect = false,
    dedupeThemeSchema = false,
    message = "",
  }) => {
    setSaving(true);
    setThemeWarning(null);
    try {
      const res = await onSaveAndSync({
        ruleKey,
        patchPostData,
        nextBlocks,
        createRedirect: redirect,
        dedupeThemeSchema,
        oldHandle: postData.handle || "",
        message,
      });
      if (res?.keepOpen) {
        setThemeWarning(
          res.warning ||
            "Shopify blocked automatic theme edits. Paste the snippet above into sections/main-article.liquid."
        );
        return;
      }
      if (onClose) onClose();
    } finally {
      setSaving(false);
    }
  };

  const buildNextBlocksWithFaq = (list) => {
    const cleanItems = list
      .map((it) => ({
        question: String(it.question || "").trim(),
        answer: String(it.answer || "").trim(),
      }))
      .filter((it) => it.question || it.answer);
    const next = JSON.parse(JSON.stringify(blocks));
    const idx = next.findIndex(
      (b) => b.type === "faq-accordion" || b.type === "faq"
    );
    if (cleanItems.length === 0) {
      return next;
    }
    if (idx !== -1) {
      next[idx] = {
        ...next[idx],
        type: "faq-accordion",
        items: cleanItems,
      };
    } else {
      next.push({
        id: `block-faq-${Date.now()}`,
        type: "faq-accordion",
        items: cleanItems,
      });
    }
    return next;
  };

  const syncFaqLiveToCanvas = (list) => {
    if (!onLiveUpdate) return;
    const hasContent = list.some(
      (it) => String(it.question || "").trim() || String(it.answer || "").trim()
    );
    if (!hasContent) return;
    const nextBlocks = buildNextBlocksWithFaq(list);
    onLiveUpdate({
      patchPostData: { hasFaqSchema: true },
      nextBlocks,
    });
  };

  const buildNextBlocksWithSummary = (titleVal, textVal) => {
    const next = JSON.parse(JSON.stringify(blocks));
    const idx = next.findIndex((b) => b.type === "answer-block" && b.placement !== "section");
    if (idx !== -1) {
      next[idx] = {
        ...next[idx],
        title: titleVal || "Direct Answer Summary",
        text: textVal,
      };
    } else {
      next.unshift({
        id: `block-answer-${Date.now()}`,
        type: "answer-block",
        title: titleVal || "Direct Answer Summary",
        showTitle: true,
        text: textVal,
        variantStyle: "blog-builder",
        bgColor: "#f4f6f8",
        borderColor: "#e2e8f0",
        accentColor: "#111827",
        titleColor: "#111827",
        textColor: "#202223",
        borderRadius: 6,
        paddingVertical: 14,
        paddingHorizontal: 18,
        fontSize: 15,
      });
    }
    return next;
  };

  const syncSummaryLiveToCanvas = (titleVal, textVal) => {
    if (!onLiveUpdate || !String(textVal || "").trim()) return;
    const nextBlocks = buildNextBlocksWithSummary(titleVal, textVal);
    onLiveUpdate({
      patchPostData: { hasAnswerBlock: true },
      nextBlocks,
    });
  };

  if (ruleKey === "faqSchema") {
    const validFaqPairs = faqList.filter(
      (it) => String(it.question || "").trim() && String(it.answer || "").trim()
    );

    const handleAiGenerateFaq = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({ ruleKey: "faqSchema", postData, blocks });
        const generated = Array.isArray(res?.data?.items)
          ? res.data.items
              .map((it) => ({
                question: String(it?.question || "").trim(),
                answer: String(it?.answer || "").trim(),
              }))
              .filter((it) => it.question && it.answer)
          : [];
        if (generated.length > 0) {
          setFaqList(generated);
          syncFaqLiveToCanvas(generated);
          setAiSuccessNote(
            `Generated ${generated.length} FAQ item(s) and updated FAQ Accordion on canvas.`
          );
        }
      } catch (err) {
        setAiError(err.message);
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <Button
          icon={MagicIcon}
          onClick={handleAiGenerateFaq}
          loading={aiLoading}
          fullWidth
          size="slim"
          variant="secondary"
        >
          Auto-generate FAQ with AI
        </Button>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            ✓ {aiSuccessNote}
          </Text>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {faqList.map((faqItem, idx) => (
            <div
              key={idx}
              style={{
                padding: "12px",
                backgroundColor: "#f7f7f7",
                borderRadius: "8px",
                border: "1px solid #e1e3e5",
              }}
            >
            <BlockStack gap="200">
              <InlineStack align="space-between" blockAlign="center">
                <Text variant="bodySm" fontWeight="semibold" as="span">
                  FAQ #{idx + 1}
                </Text>
                <InlineStack gap="100">
                  <Button
                    variant="plain"
                    size="micro"
                    icon={PlusIcon}
                    accessibilityLabel="Add FAQ item"
                    onClick={() =>
                      setFaqList((prev) => [...prev, { question: "", answer: "" }])
                    }
                  />
                  {faqList.length > 1 && (
                    <Button
                      variant="plain"
                      size="micro"
                      tone="critical"
                      icon={DeleteIcon}
                      accessibilityLabel="Remove FAQ item"
                      onClick={() => {
                        const filtered = faqList.filter((_, i) => i !== idx);
                        const next = filtered.length
                          ? filtered
                          : [{ question: "", answer: "" }];
                        setFaqList(next);
                        syncFaqLiveToCanvas(next);
                      }}
                    />
                  )}
                </InlineStack>
              </InlineStack>

              <TextField
                label="Question"
                value={faqItem.question}
                onChange={(val) => {
                  const next = faqList.map((it, i) =>
                    i === idx ? { ...it, question: val } : it
                  );
                  setFaqList(next);
                  syncFaqLiveToCanvas(next);
                }}
                placeholder="Enter a frequently asked question..."
                autoComplete="off"
              />
              <TextField
                label="Answer"
                value={faqItem.answer}
                onChange={(val) => {
                  const next = faqList.map((it, i) =>
                    i === idx ? { ...it, answer: val } : it
                  );
                  setFaqList(next);
                  syncFaqLiveToCanvas(next);
                }}
                placeholder="Write a concise, direct answer..."
                multiline={2}
                autoComplete="off"
              />
            </BlockStack>
          </div>
        ))}
        </div>

        <InlineStack align="space-between" gap="200">
          <Button
            size="micro"
            icon={PlusIcon}
            onClick={() =>
              setFaqList((prev) => [...prev, { question: "", answer: "" }])
            }
          >
            Add Q&amp;A
          </Button>
          <Button
            size="micro"
            variant="primary"
            icon={CheckIcon}
            loading={saving}
            disabled={validFaqPairs.length === 0}
            onClick={() => {
              const nextBlocks = buildNextBlocksWithFaq(validFaqPairs);
              submitPatch({
                patchPostData: { hasFaqSchema: true },
                nextBlocks,
                message: `Saved ${validFaqPairs.length} FAQ item(s) to FAQ Accordion & FAQPage JSON-LD.`,
              });
            }}
          >
            Done &amp; Sync
          </Button>
        </InlineStack>
      </div>
    );
  }

  if (ruleKey === "summaryBlock") {
    const hasExistingSummary = existingSummaryIdx !== -1;

    const handleAiGenerateSummary = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({ ruleKey: "summaryBlock", postData, blocks });
        const nextTitle =
          String(res?.data?.title || "").trim() || "Direct Answer Summary";
        const nextSummary = String(res?.data?.summary || "").trim();
        if (nextSummary) {
          setSummaryTitle(nextTitle);
          setSummaryText(nextSummary);
          syncSummaryLiveToCanvas(nextTitle, nextSummary);
          setAiSuccessNote("Generated Summary Block & displayed it on canvas.");
        }
      } catch (err) {
        setAiError(err.message);
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <Button
          icon={MagicIcon}
          onClick={handleAiGenerateSummary}
          loading={aiLoading}
          fullWidth
          size="slim"
          variant="secondary"
        >
          Auto-generate Summary with AI
        </Button>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            ✓ {aiSuccessNote}
          </Text>
        )}

        <div
          style={{
            padding: "12px",
            backgroundColor: "#f7f7f7",
            borderRadius: "8px",
            border: "1px solid #e1e3e5",
          }}
        >
          <BlockStack gap="200">
            <TextField
              label="Block Heading"
              value={summaryTitle}
              onChange={(val) => {
                setSummaryTitle(val);
                if (summaryText.trim()) syncSummaryLiveToCanvas(val, summaryText);
              }}
              placeholder="Direct Answer Summary"
              autoComplete="off"
            />
            <TextField
              label="Direct Answer / Summary"
              value={summaryText}
              onChange={(val) => {
                setSummaryText(val);
                syncSummaryLiveToCanvas(summaryTitle, val);
              }}
              multiline={3}
              placeholder="Write a 2–3 sentence summary for AI Overviews & LLM citations..."
              autoComplete="off"
              helpText="Appears near top of the article as a Summary Block."
            />
          </BlockStack>
        </div>

        <InlineStack align="space-between" gap="200">
          {hasExistingSummary ? (
            <Button
              size="micro"
              tone="critical"
              icon={DeleteIcon}
              loading={saving}
              onClick={() => {
                const nextBlocks = blocks.filter((b) => b.type !== "answer-block" || b.placement === "section");
                submitPatch({
                  patchPostData: { hasAnswerBlock: nextBlocks.some((b) => b.type === "answer-block") },
                  nextBlocks,
                  message: "Removed Summary Block from article.",
                });
              }}
            >
              Remove
            </Button>
          ) : (
            <span />
          )}

          <Button
            size="micro"
            variant="primary"
            icon={hasExistingSummary ? CheckIcon : PlusIcon}
            loading={saving}
            disabled={!summaryText.trim()}
            onClick={() => {
              const nextBlocks = buildNextBlocksWithSummary(
                summaryTitle.trim() || "Direct Answer Summary",
                summaryText.trim()
              );
              submitPatch({
                patchPostData: { hasAnswerBlock: true },
                nextBlocks,
                message: hasExistingSummary
                  ? "Updated Direct Answer Summary Block & synced."
                  : "Added Direct Answer Summary Block to post & synced.",
              });
            }}
          >
            {hasExistingSummary ? "Update & Sync" : "Add to Post & Sync"}
          </Button>
        </InlineStack>
      </div>
    );
  }

  if (ruleKey === "geoContentTypes") {
    const handleAiGeoContent = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({ ruleKey: "geoContentTypes", postData, blocks });
        if (Array.isArray(res?.data?.items) && res.data.items.length > 0) {
          setListItems(res.data.items.map((x) => String(x || "")));
        }
        if (Array.isArray(res?.data?.headers) && res.data.headers.length >= 2) {
          setTableHeaders(res.data.headers.map((x) => String(x || "")));
        }
        if (Array.isArray(res?.data?.rows) && res.data.rows.length > 0) {
          setTableRows(
            res.data.rows.map((r) =>
              Array.isArray(r) ? r.map((c) => String(c || "")) : []
            )
          );
        }
        setAiSuccessNote("Generated structured content from your article.");
      } catch (err) {
        setAiError(err.message);
      } finally {
        setAiLoading(false);
      }
    };

    const validListItems = listItems.map((it) => it.trim()).filter(Boolean);
    const validTableRows = tableRows.filter((r) =>
      r.some((c) => String(c || "").trim())
    );

    return (
      <BlockStack gap="300">
        <InlineStack align="space-between" blockAlign="center" gap="200">
          <ButtonGroup variant="segmented">
            <Button
              size="micro"
              pressed={geoContentMode === "list"}
              onClick={() => setGeoContentMode("list")}
            >
              Bullet / Step List
            </Button>
            <Button
              size="micro"
              pressed={geoContentMode === "table"}
              onClick={() => setGeoContentMode("table")}
            >
              Data Table
            </Button>
          </ButtonGroup>

          <Button
            size="micro"
            icon={MagicIcon}
            loading={aiLoading}
            onClick={handleAiGeoContent}
          >
            Generate with AI
          </Button>
        </InlineStack>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            ✓ {aiSuccessNote}
          </Text>
        )}

        {geoContentMode === "list" ? (
          <BlockStack gap="200">
            <Select
              label="List style"
              options={[
                { label: "Bulleted list", value: "bullet" },
                { label: "Numbered steps", value: "numbered" },
              ]}
              value={listStyle}
              onChange={setListStyle}
            />
            {listItems.map((val, idx) => (
              <InlineStack key={idx} gap="150" blockAlign="center" wrap={false}>
                <div style={{ flex: 1 }}>
                  <TextField
                    label={`Item ${idx + 1}`}
                    labelHidden
                    value={val}
                    onChange={(nextVal) =>
                      setListItems((prev) =>
                        prev.map((x, i) => (i === idx ? nextVal : x))
                      )
                    }
                    placeholder={`Key point #${idx + 1}...`}
                    autoComplete="off"
                  />
                </div>
                {listItems.length > 2 && (
                  <Button
                    size="micro"
                    variant="plain"
                    tone="critical"
                    icon={DeleteIcon}
                    accessibilityLabel="Remove item"
                    onClick={() =>
                      setListItems((prev) => prev.filter((_, i) => i !== idx))
                    }
                  />
                )}
              </InlineStack>
            ))}
            <InlineStack align="space-between">
              <Button
                size="micro"
                icon={PlusIcon}
                onClick={() => setListItems((prev) => [...prev, ""])}
              >
                Add item
              </Button>
              <Button
                size="micro"
                variant="primary"
                loading={saving}
                disabled={validListItems.length < 2}
                onClick={() => {
                  const nextBlocks = [
                    ...blocks,
                    {
                      id: `block-list-${Date.now()}`,
                      type: "list",
                      style: listStyle,
                      items: validListItems,
                    },
                  ];
                  submitPatch({
                    nextBlocks,
                    message: `Inserted ${listStyle} list (${validListItems.length} items) & synced.`,
                  });
                }}
              >
                Insert List &amp; Sync
              </Button>
            </InlineStack>
          </BlockStack>
        ) : (
          <BlockStack gap="200">
            <InlineStack gap="150">
              {tableHeaders.map((hdr, cIdx) => (
                <div key={cIdx} style={{ flex: 1 }}>
                  <TextField
                    label={`Col ${cIdx + 1}`}
                    value={hdr}
                    onChange={(v) =>
                      setTableHeaders((prev) =>
                        prev.map((h, i) => (i === cIdx ? v : h))
                      )
                    }
                    autoComplete="off"
                  />
                </div>
              ))}
            </InlineStack>
            {tableRows.map((row, rIdx) => (
              <InlineStack key={rIdx} gap="150" blockAlign="center" wrap={false}>
                {tableHeaders.map((_, cIdx) => (
                  <div key={cIdx} style={{ flex: 1 }}>
                    <TextField
                      label={`Row ${rIdx + 1} Col ${cIdx + 1}`}
                      labelHidden
                      value={row[cIdx] || ""}
                      onChange={(v) =>
                        setTableRows((prev) =>
                          prev.map((r, ri) =>
                            ri === rIdx
                              ? tableHeaders.map((__, ci) =>
                                  ci === cIdx ? v : r[ci] || ""
                                )
                              : r
                          )
                        )
                      }
                      placeholder="Cell value..."
                      autoComplete="off"
                    />
                  </div>
                ))}
                {tableRows.length > 1 && (
                  <Button
                    size="micro"
                    variant="plain"
                    tone="critical"
                    icon={DeleteIcon}
                    accessibilityLabel="Delete row"
                    onClick={() =>
                      setTableRows((prev) => prev.filter((_, i) => i !== rIdx))
                    }
                  />
                )}
              </InlineStack>
            ))}
            <InlineStack align="space-between">
              <Button
                size="micro"
                icon={PlusIcon}
                onClick={() =>
                  setTableRows((prev) => [...prev, tableHeaders.map(() => "")])
                }
              >
                Add row
              </Button>
              <Button
                size="micro"
                variant="primary"
                loading={saving}
                disabled={validTableRows.length < 1}
                onClick={() => {
                  const nextBlocks = [
                    ...blocks,
                    {
                      id: `block-table-${Date.now()}`,
                      type: "table",
                      headers: tableHeaders,
                      rows: validTableRows,
                    },
                  ];
                  submitPatch({
                    nextBlocks,
                    message: "Inserted structured table & synced.",
                  });
                }}
              >
                Insert Table &amp; Sync
              </Button>
            </InlineStack>
          </BlockStack>
        )}
      </BlockStack>
    );
  }

  if (ruleKey === "question_headings") {
    const handleAiQuestionHeading = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({
          ruleKey: "question_headings",
          postData,
          blocks,
          headings: existingH2Blocks.map(({ b }) => ({ text: b.text || "" })),
        });
        const suggested =
          questionTargetMode === "convert"
            ? res?.data?.rewriteText || res?.data?.headingText
            : res?.data?.headingText;
        if (suggested) {
          setQuestionHeadingText(String(suggested).trim());
          setAiSuccessNote("Generated question-style H2 heading.");
        }
      } catch (err) {
        setAiError(err.message);
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <BlockStack gap="300">
        <InlineStack align="space-between" blockAlign="center" gap="200">
          {existingH2Blocks.length > 0 ? (
            <ButtonGroup variant="segmented">
              <Button
                size="micro"
                pressed={questionTargetMode === "convert"}
                onClick={() => setQuestionTargetMode("convert")}
              >
                Rewrite H2
              </Button>
              <Button
                size="micro"
                pressed={questionTargetMode === "insert"}
                onClick={() => setQuestionTargetMode("insert")}
              >
                Add New H2
              </Button>
            </ButtonGroup>
          ) : (
            <Text as="span" variant="bodyXs" tone="subdued">
              Add a question-based H2 heading
            </Text>
          )}
          <Button
            size="micro"
            icon={MagicIcon}
            loading={aiLoading}
            onClick={handleAiQuestionHeading}
          >
            Suggest with AI
          </Button>
        </InlineStack>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            ✓ {aiSuccessNote}
          </Text>
        )}

        {questionTargetMode === "convert" && existingH2Blocks.length > 0 && (
          <Select
            label="Select existing H2 to rewrite"
            options={existingH2Blocks.map(({ b, idx }) => ({
              label: stripHtmlTags(b.text || b.html || `Heading #${idx + 1}`),
              value: String(idx),
            }))}
            value={String(selectedH2Index)}
            onChange={(val) => {
              const numIdx = Number(val);
              setSelectedH2Index(numIdx);
              const raw = stripHtmlTags(blocks[numIdx]?.text || "");
              if (raw) {
                setQuestionHeadingText(
                  raw.endsWith("?") ? raw : `${raw.replace(/[:.]+$/, "")}?`
                );
              }
            }}
          />
        )}

        <TextField
          label="Question Heading (H2)"
          value={questionHeadingText}
          onChange={setQuestionHeadingText}
          placeholder="e.g. How do you pick the best option for your store?"
          autoComplete="off"
        />

        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!questionHeadingText.trim()}
            onClick={() => {
              const txt = questionHeadingText.trim();
              const nextBlocks = JSON.parse(JSON.stringify(blocks));
              if (
                questionTargetMode === "convert" &&
                selectedH2Index >= 0 &&
                nextBlocks[selectedH2Index]
              ) {
                nextBlocks[selectedH2Index] = {
                  ...nextBlocks[selectedH2Index],
                  text: txt,
                  html: txt,
                };
              } else {
                nextBlocks.push({
                  id: `block-qh-${Date.now()}`,
                  type: "heading",
                  level: "h2",
                  text: txt,
                  html: txt,
                });
              }
              submitPatch({
                nextBlocks,
                message: "Applied question-driven H2 heading & synced.",
              });
            }}
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "fact_citation_density") {
    const useQuote = webCitation && factText === webCitation.statement &&
      citationUrl === webCitation.sourceUrl && citationLabel === webCitation.sourceLabel;
    const handleAiFact = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({
          ruleKey: "fact_citation_density",
          postData,
          blocks,
        });
        const data = res?.data;
        if (!data?.quote || !data.statement || !data.sourceUrl) {
          throw new Error(isVi
            ? "Chưa tìm được câu trích phù hợp trên trang nguồn. Bạn có thể nhập dẫn chứng và đường dẫn bên dưới."
            : "No suitable quote could be verified. You can enter evidence and a source below.");
        }
        setWebCitation(data);
        setFactText(data.statement);
        setCitationLabel(data.sourceLabel);
        setCitationUrl(data.sourceUrl);
        setAiSuccessNote(isVi ? "Đã đối chiếu câu trích với trang nguồn." : "Quote matched to the source page.");
      } catch (err) {
        setAiError(err.message);
      } finally {
        notifyAiUsageChanged();
        setAiLoading(false);
      }
    };

    return (
      <BlockStack gap="300">
        <Button
          size="slim"
          icon={MagicIcon}
          fullWidth
          variant="secondary"
          loading={aiLoading}
          onClick={handleAiFact}
        >
          {isVi ? "Tìm trích dẫn trên web" : "Find a quote on the web"}
        </Button>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {useQuote && aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            {aiSuccessNote} <a href={webCitation.sourceUrl} target="_blank" rel="noopener noreferrer">{webCitation.sourceLabel}</a>
          </Text>
        )}

        <TextField
          label={isVi ? "Trích dẫn hoặc dữ kiện" : "Quote or verifiable fact"}
          value={factText}
          onChange={setFactText}
          multiline={2}
          autoComplete="off"
          helpText={isVi ? "Giữ nguyên câu trích và nguồn để chèn khối trích dẫn. Nội dung chỉnh sửa sẽ được chèn dưới dạng đoạn văn." : "Keep the original text and source to insert a quote. Edited text is inserted as a paragraph."}
        />

        <InlineStack gap="200">
          <div style={{ flex: 1 }}>
            <TextField
              label={isVi ? "URL nguồn" : "Source URL"}
              value={citationUrl}
              onChange={setCitationUrl}
              placeholder="https://example.org/study"
              autoComplete="off"
            />
          </div>
          <div style={{ flex: 1 }}>
            <TextField
              label={isVi ? "Tên nguồn" : "Source name"}
              value={citationLabel}
              onChange={setCitationLabel}
              placeholder="e.g. Industry Standard Guide"
              autoComplete="off"
            />
          </div>
        </InlineStack>

        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={aiLoading || (!factText.trim() && !citationUrl.trim())}
            onClick={() => {
              const escape = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
                .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
              const cleanFact = escape(factText.trim());
              let cleanUrl = "";
              if (citationUrl.trim()) {
                try {
                  const url = new URL(citationUrl.trim());
                  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error();
                  cleanUrl = escape(url.href);
                } catch {
                  setAiError(postData.language?.startsWith("vi")
                    ? "Vui lòng nhập URL nguồn hợp lệ (http hoặc https)."
                    : "Enter a valid HTTP or HTTPS source URL.");
                  return;
                }
              }
              const cleanSource = escape(citationLabel.trim()) || cleanUrl;
              const linkHtml = cleanUrl
                ? ` <a href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${cleanSource}</a>`
                : "";
              const fullHtml = cleanFact
                ? `${cleanFact}${linkHtml ? ` (Source:${linkHtml})` : ""}`
                : `Reference:${linkHtml}`;
              const nextBlocks = [...blocks];
              const block = useQuote ? webCitation.quote : {
                type: "paragraph", text: factText.trim(), html: fullHtml,
              };
              const position = useQuote && webCitation.afterIndex >= 0
                ? webCitation.afterIndex + 1 : blocks.length;
              nextBlocks.splice(position, 0, { ...block, id: `block-fact-${Date.now()}` });
              submitPatch({
                nextBlocks,
                message: isVi ? "Đã thêm dẫn chứng và đồng bộ." : "Inserted evidence and synced.",
              });
            }}
          >
            {isVi ? "Chèn và đồng bộ" : "Insert & Sync"}
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "comparison_transparency") {
    const handleAiComparison = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({
          ruleKey: "comparison_transparency",
          postData,
          blocks,
        });
        if (Array.isArray(res?.data?.headers) && res.data.headers.length >= 2) {
          setTableHeaders(res.data.headers.map((x) => String(x || "")));
        }
        if (Array.isArray(res?.data?.rows) && res.data.rows.length > 0) {
          setTableRows(
            res.data.rows.map((r) =>
              Array.isArray(r) ? r.map((c) => String(c || "")) : []
            )
          );
        }
        setAiSuccessNote("Generated comparison table from article topic.");
      } catch (err) {
        setAiError(err.message);
      } finally {
        setAiLoading(false);
      }
    };

    const validRows = tableRows.filter((r) =>
      r.some((c) => String(c || "").trim())
    );

    return (
      <BlockStack gap="300">
        <Button
          size="slim"
          icon={MagicIcon}
          fullWidth
          variant="secondary"
          loading={aiLoading}
          onClick={handleAiComparison}
        >
          Auto-generate Comparison Table with AI
        </Button>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            ✓ {aiSuccessNote}
          </Text>
        )}

        <InlineStack gap="150">
          {tableHeaders.map((hdr, cIdx) => (
            <div key={cIdx} style={{ flex: 1 }}>
              <TextField
                label={`Header ${cIdx + 1}`}
                value={hdr}
                onChange={(v) =>
                  setTableHeaders((prev) =>
                    prev.map((h, i) => (i === cIdx ? v : h))
                  )
                }
                autoComplete="off"
              />
            </div>
          ))}
        </InlineStack>

        {tableRows.map((row, rIdx) => (
          <InlineStack key={rIdx} gap="150" blockAlign="center" wrap={false}>
            {tableHeaders.map((_, cIdx) => (
              <div key={cIdx} style={{ flex: 1 }}>
                <TextField
                  label={`Row ${rIdx + 1} Col ${cIdx + 1}`}
                  labelHidden
                  value={row[cIdx] || ""}
                  onChange={(v) =>
                    setTableRows((prev) =>
                      prev.map((r, ri) =>
                        ri === rIdx
                          ? tableHeaders.map((__, ci) =>
                              ci === cIdx ? v : r[ci] || ""
                            )
                          : r
                      )
                    )
                  }
                  autoComplete="off"
                />
              </div>
            ))}
            {tableRows.length > 1 && (
              <Button
                size="micro"
                variant="plain"
                tone="critical"
                icon={DeleteIcon}
                accessibilityLabel="Delete row"
                onClick={() =>
                  setTableRows((prev) => prev.filter((_, i) => i !== rIdx))
                }
              />
            )}
          </InlineStack>
        ))}

        <Checkbox
          label="Also refresh dateModified timestamp"
          checked={refreshDateWithComparison}
          onChange={setRefreshDateWithComparison}
        />

        <InlineStack align="space-between">
          <Button
            size="micro"
            icon={PlusIcon}
            onClick={() =>
              setTableRows((prev) => [...prev, tableHeaders.map(() => "")])
            }
          >
            Add row
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={validRows.length < 1}
            onClick={() => {
              const nextBlocks = [
                ...blocks,
                {
                  id: `block-compare-${Date.now()}`,
                  type: "table",
                  headers: tableHeaders,
                  rows: validRows,
                },
              ];
              submitPatch({
                patchPostData: refreshDateWithComparison
                  ? { updatedAt: new Date().toISOString() }
                  : {},
                nextBlocks,
                message: "Inserted transparent comparison table & synced.",
              });
            }}
          >
            Insert Table &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (
    ruleKey === "ssr_html_readability" ||
    ruleKey === "wordCount" ||
    ruleKey === "non_commodity_depth"
  ) {
    const isNonCommodity = ruleKey === "non_commodity_depth";
    const handleAiExpand = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoAiFix({
          ruleKey: isNonCommodity ? "non_commodity_depth" : "ssr_html_readability",
          postData,
          blocks,
        });
        if (res?.data?.heading) setExpandHeading(String(res.data.heading));
        if (res?.data?.paragraph) setExpandParagraph(String(res.data.paragraph));
        if (Array.isArray(res?.data?.bullets)) {
          setExpandBulletsText(res.data.bullets.join("\n"));
        }
        setAiSuccessNote("Drafted structured section from your topic.");
      } catch (err) {
        setAiError(err.message);
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <BlockStack gap="300">
        <Button
          size="slim"
          icon={MagicIcon}
          fullWidth
          variant="secondary"
          loading={aiLoading}
          onClick={handleAiExpand}
        >
          Draft Helpful Section with AI
        </Button>

        {aiError && (
          <Banner tone="critical" onDismiss={() => setAiError(null)}>
            <p>{aiError}</p>
          </Banner>
        )}
        {aiSuccessNote && (
          <Text as="p" variant="bodyXs" tone="success" fontWeight="medium">
            ✓ {aiSuccessNote}
          </Text>
        )}

        <TextField
          label="Section Heading (H2)"
          value={expandHeading}
          onChange={setExpandHeading}
          autoComplete="off"
        />
        <TextField
          label="Body Paragraph"
          value={expandParagraph}
          onChange={setExpandParagraph}
          multiline={3}
          placeholder="Add substantive, crawlable HTML text..."
          autoComplete="off"
        />
        <TextField
          label="Checklist Bullets (one per line, optional)"
          value={expandBulletsText}
          onChange={setExpandBulletsText}
          multiline={2}
          autoComplete="off"
        />

        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!expandParagraph.trim()}
            onClick={() => {
              const bullets = expandBulletsText
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean);
              const ts = Date.now();
              const added = [];
              if (expandHeading.trim()) {
                added.push({
                  id: `block-exp-h2-${ts}`,
                  type: "heading",
                  level: "h2",
                  text: expandHeading.trim(),
                  html: expandHeading.trim(),
                });
              }
              if (expandParagraph.trim()) {
                added.push({
                  id: `block-exp-p-${ts}`,
                  type: "paragraph",
                  text: expandParagraph.trim(),
                });
              }
              if (bullets.length >= 2) {
                added.push({
                  id: `block-exp-list-${ts}`,
                  type: "list",
                  style: "bullet",
                  items: bullets,
                });
              }
              submitPatch({
                nextBlocks: [...blocks, ...added],
                message: "Expanded article depth with structured HTML & synced.",
              });
            }}
          >
            Insert Section &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "author_eeat_signals") {
    const matchedProfile =
      customAuthors.find(
        (p) =>
          p.name?.trim().toLowerCase() === authorName.trim().toLowerCase()
      ) ||
      (selectedAuthorProfile?.name?.trim().toLowerCase() ===
      authorName.trim().toLowerCase()
        ? selectedAuthorProfile
        : null);

    const authorSelectOptions = [
      { label: "Choose verified author...", value: "" },
      ...customAuthors.map((p) => {
        const idStr = String(p.id || p._id || p.name);
        return {
          label: p.jobTitle
            ? `${p.name} — ${p.jobTitle}${p.isDefault ? " (Default)" : ""}`
            : `${p.name}${p.isDefault ? " (Default)" : ""}`,
          value: `profile:${idStr}`,
        };
      }),
      ...storeAuthors.map((name) => ({
        label: `${name} (Store article author)`,
        value: `name:${name}`,
      })),
    ];

    const currentSelectValue = matchedProfile
      ? `profile:${String(matchedProfile.id || matchedProfile._id || matchedProfile.name)}`
      : storeAuthors.includes(authorName)
      ? `name:${authorName}`
      : "";

    return (
      <BlockStack gap="300">
        {customAuthors.length > 0 || storeAuthors.length > 0 ? (
          <Select
            label="Select verified author"
            labelAction={{
              content: "Manage Authors",
              onAction: () => navigate("/authors"),
            }}
            options={authorSelectOptions}
            value={currentSelectValue}
            onChange={(val) => {
              if (!val) return;
              if (val.startsWith("profile:")) {
                const targetId = val.slice("profile:".length);
                const found = customAuthors.find(
                  (p) => String(p.id || p._id || p.name) === targetId
                );
                if (found) {
                  setAuthorName(found.name);
                  setSelectedAuthorProfile(found);
                }
              } else if (val.startsWith("name:")) {
                const chosenName = val.slice("name:".length);
                setAuthorName(chosenName);
                setSelectedAuthorProfile(null);
              }
            }}
          />
        ) : (
          <BlockStack gap="200">
            <InlineStack align="space-between" blockAlign="center">
              <Text as="span" variant="bodyXs" tone="subdued">
                No author profiles yet.
              </Text>
              <Button
                size="micro"
                variant="plain"
                onClick={() => navigate("/authors")}
              >
                Create in Authors tab →
              </Button>
            </InlineStack>
            <TextField
              label="Quick author name"
              value={authorName}
              onChange={(val) => setAuthorName(val)}
              placeholder="e.g. Sarah Jenkins"
              autoComplete="off"
            />
          </BlockStack>
        )}
        {matchedProfile && (
          <Text as="p" variant="bodyXs" tone="subdued">
            E-E-A-T Person schema linked
            {matchedProfile.jobTitle ? ` · ${matchedProfile.jobTitle}` : ""}
            {matchedProfile.profileUrl ? " · Author URL set" : ""}
            {Array.isArray(matchedProfile.sameAs) &&
            matchedProfile.sameAs.length > 0
              ? ` · ${matchedProfile.sameAs.length} sameAs link(s)`
              : ""}
          </Text>
        )}
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={
              !authorName.trim() ||
              GENERIC_AUTHORS.has(authorName.trim().toLowerCase())
            }
            onClick={() => {
              const cleanName = authorName.trim();
              const profilePayload = matchedProfile
                ? {
                    authorId: matchedProfile._id || matchedProfile.id || null,
                    authorProfile: {
                      name: matchedProfile.name,
                      jobTitle: matchedProfile.jobTitle || "",
                      profileUrl: matchedProfile.profileUrl || "",
                      sameAs: matchedProfile.sameAs || [],
                      knowsAbout: matchedProfile.knowsAbout || [],
                      shortBio: matchedProfile.shortBio || "",
                      avatarUrl: matchedProfile.avatarUrl || "",
                      alumniOf: matchedProfile.alumniOf || "",
                    },
                  }
                : { authorId: null, authorProfile: null };
              submitPatch({
                patchPostData: {
                  author: cleanName,
                  ...profilePayload,
                },
                message: `Assigned verified author "${cleanName}" & synced.`,
              });
            }}
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "org_entity_schema" || ruleKey === "org_schema") {
    return (
      <BlockStack gap="300">
        <TextField
          label="Official Social / Entity sameAs URLs (comma-separated)"
          value={socialUrls}
          onChange={setSocialUrls}
          placeholder="https://instagram.com/yourbrand, https://linkedin.com/company/yourbrand"
          autoComplete="off"
          helpText="Add at least 1 real social, LinkedIn, or Wikipedia URL."
        />
        <Checkbox
          label="Embed Organization JSON-LD schema into article HTML"
          checked={enableOrgSchemaToggle}
          onChange={setEnableOrgSchemaToggle}
        />
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            onClick={() => {
              const sameAsList = socialUrls
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              submitPatch({
                patchPostData: {
                  sameAs: sameAsList,
                  enableOrgSchema: enableOrgSchemaToggle,
                  embedOrgSchema: enableOrgSchemaToggle,
                },
                message: enableOrgSchemaToggle
                  ? "Updated Organization & Entity (sameAs) JSON-LD & synced."
                  : "Disabled inline Organization JSON-LD embed & synced.",
              });
            }}
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "articleSchema" || ruleKey === "page_schema") {
    return (
      <BlockStack gap="300">
        <Checkbox
          label="Embed BlogPosting JSON-LD (headline, author, datePublished, dateModified)"
          checked={enableArticleSchemaToggle}
          onChange={setEnableArticleSchemaToggle}
        />
        <Text as="p" variant="bodyXs" tone="subdued">
          Headline: {postData.title || "(missing title)"}
        </Text>
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            onClick={() =>
              submitPatch({
                patchPostData: {
                  enableArticleSchema: enableArticleSchemaToggle,
                },
                message: enableArticleSchemaToggle
                  ? "Enabled BlogPosting JSON-LD structured data & synced."
                  : "Disabled BlogPosting JSON-LD structured data & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "postRefreshed") {
    const currentDateLabel = postData.updatedAt
      ? new Date(postData.updatedAt).toLocaleString()
      : "Not yet stamped";
    return (
      <BlockStack gap="300">
        <Text as="p" variant="bodyXs" tone="subdued">
          Current dateModified: <strong>{currentDateLabel}</strong>
        </Text>
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            icon={RefreshIcon}
            loading={saving}
            onClick={() =>
              submitPatch({
                patchPostData: { updatedAt: new Date().toISOString() },
                message: "Refreshed dateModified freshness signal & synced.",
              })
            }
          >
            Refresh Date &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  const themeGuide = THEME_FIX_GUIDES[ruleKey];
  if (themeGuide) {
    const autoPreview = themeGuide.autoPostRuleKey
      ? applySeoQuickFix(themeGuide.autoPostRuleKey, postData, blocks)
      : null;
    const flaggedHeadings =
      ruleKey === "page_heading" && Array.isArray(item?.data?.value)
        ? item.data.value.filter((h) => h && (h.isSequence === false || h.beforeH1))
        : [];
    const flaggedImages =
      ruleKey === "image_technical" && Array.isArray(item?.data?.value)
        ? item.data.value.filter((img) => img && (!img.width || !img.height))
        : [];
    const hasArticleFlaggedImages = flaggedImages.some(
      (img) => img.location === "article"
    );
    const hasThemeFlaggedImages = flaggedImages.some(
      (img) => img.location !== "article"
    );
    const showAutoPostButton =
      Boolean(themeGuide.autoPostRuleKey && autoPreview) &&
      (ruleKey !== "image_technical" ||
        hasArticleFlaggedImages ||
        flaggedImages.length === 0);
    const inspectData = themeGuide.isThemeInspectGuide ? themeInspect.data : null;
    const matchedThemeFile = inspectData?.matches?.[0] || null;
    const activeSnippet = matchedThemeFile?.guardedSnippet || themeGuide.snippet;
    const activeSnippetFilename =
      matchedThemeFile?.filename ||
      inspectData?.guardedFiles?.[0] ||
      themeGuide.snippetFilename ||
      "Liquid snippet";
    const themeEditorUrl = inspectData?.editorUrl || "";

    const handleCopySnippet = () => {
      if (!activeSnippet) return;
      navigator.clipboard?.writeText(activeSnippet).then(() => {
        setCopiedRobots(true);
        setTimeout(() => setCopiedRobots(false), 2200);
      });
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
          <Text as="p" variant="bodySm" fontWeight="semibold">
            {themeGuide.title}
          </Text>
          {themeGuide.adminPath && (
            <Text as="p" variant="bodyXs" tone="subdued">
              {themeGuide.adminPath}
            </Text>
          )}
        </div>

        {themeGuide.isThemeInspectGuide && (
          themeInspect.loading ? (
            <div
              style={{
                padding: "7px 10px",
                borderRadius: "7px",
                backgroundColor: "#f1f5f9",
                fontSize: "11.5px",
                color: "#475569",
              }}
            >
              Locating article schema file in your active Shopify theme...
            </div>
          ) : inspectData?.alreadyGuarded ? (
            <div
              style={{
                padding: "8px 10px",
                borderRadius: "7px",
                backgroundColor: "#f0fdf4",
                border: "1px solid #bbf7d0",
                fontSize: "11.5px",
                color: "#15803d",
              }}
            >
              Guard detected in{" "}
              <strong>{inspectData.guardedFiles?.join(", ")}</strong>. Click Re-scan to verify.
            </div>
          ) : matchedThemeFile ? (
            <div
              style={{
                padding: "8px 10px",
                borderRadius: "7px",
                backgroundColor: "#eff6ff",
                border: "1px solid #bfdbfe",
                fontSize: "11.5px",
                lineHeight: 1.45,
                color: "#1e40af",
              }}
            >
              Theme: <strong>{inspectData.themeName}</strong> · Found duplicate schema in{" "}
              <code>{matchedThemeFile.filename}</code>
              {inspectData.matches.length > 1
                ? ` (+${inspectData.matches.length - 1} more)`
                : ""}
            </div>
          ) : null
        )}

        {themeGuide.steps.length === 1 ? (
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              lineHeight: 1.5,
              color: "#334155",
            }}
          >
            {themeGuide.steps[0]}
          </p>
        ) : (
          <ol
            style={{
              margin: 0,
              paddingLeft: "16px",
              fontSize: "12px",
              lineHeight: 1.5,
              color: "#334155",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            {themeGuide.steps.map((step, sIdx) => (
              <li key={sIdx}>{step}</li>
            ))}
          </ol>
        )}

        {flaggedHeadings.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <Text as="p" variant="bodyXs" fontWeight="semibold" tone="subdued">
              Detected misplaced / skipped elements:
            </Text>
            {flaggedHeadings.slice(0, 6).map((h, fIdx) => {
              const tag = String(h.tagName || "h2").toLowerCase();
              const selectorToken =
                h.id
                  ? `#${h.id}`
                  : h.className
                  ? `.${h.className.split(/\s+/)[0]}`
                  : h.parentSelector || h.text || tag;
              const clsAttr = h.className ? ` class="${h.className}"` : "";
              const idAttr = h.id ? ` id="${h.id}"` : "";
              return (
                <div
                  key={`${tag}-${fIdx}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    padding: "6px 8px",
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: "6px",
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <code
                      style={{
                        display: "block",
                        fontSize: "11px",
                        color: "#991b1b",
                        wordBreak: "break-word",
                      }}
                    >
                      {`<${tag}${idAttr}${clsAttr}> ${h.text || ""}`}
                    </code>
                    {h.parentSelector && (
                      <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                        Container: {h.parentSelector}
                      </span>
                    )}
                  </div>
                  <Button
                    size="micro"
                    onClick={() => navigator.clipboard?.writeText(selectorToken)}
                  >
                    Copy
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {flaggedImages.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <Text as="p" variant="bodyXs" fontWeight="semibold" tone="subdued">
              Flagged &lt;img&gt; element(s) missing width/height:
            </Text>
            {flaggedImages.slice(0, 6).map((img, iIdx) => {
              const imgSrc = img.resolvedSrc || img.src || "";
              const fileToken = String(img.src || "")
                .split("?")[0]
                .split("/")
                .pop();
              const copyToken = img.id
                ? `#${img.id}`
                : img.className
                ? img.className.split(/\s+/)[0]
                : fileToken || img.src || "";
              const isThemeImg = img.location !== "article";
              const missingDims = [
                !img.width ? "width" : null,
                !img.height ? "height" : null,
              ]
                .filter(Boolean)
                .join(" & ");
              return (
                <div
                  key={`${fileToken}-${iIdx}`}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                    padding: "8px",
                    backgroundColor: "#ffffff",
                    border: "1px solid #fecaca",
                    borderRadius: "8px",
                  }}
                >
                  {imgSrc && (
                    <img
                      src={imgSrc}
                      alt=""
                      style={{
                        width: "46px",
                        height: "46px",
                        objectFit: "cover",
                        borderRadius: "6px",
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#f8fafc",
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: "999px",
                            backgroundColor: isThemeImg ? "#fef3c7" : "#dbeafe",
                            color: isThemeImg ? "#92400e" : "#1d4ed8",
                          }}
                        >
                          {isThemeImg ? "Shopify Theme" : "Article"}
                        </span>
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: "999px",
                            backgroundColor: "#fee2e2",
                            color: "#991b1b",
                          }}
                        >
                          Missing {missingDims}
                        </span>
                      </div>
                      <Button
                        size="micro"
                        onClick={() => navigator.clipboard?.writeText(copyToken)}
                      >
                        Copy search token
                      </Button>
                    </div>
                    <code
                      style={{
                        display: "block",
                        fontSize: "10.5px",
                        lineHeight: 1.4,
                        padding: "4px 6px",
                        backgroundColor: "#fef2f2",
                        borderRadius: "4px",
                        color: "#991b1b",
                        wordBreak: "break-all",
                      }}
                    >
                      {img.rawTag || `<img src="${img.src || ""}">`}
                    </code>
                    {img.parentSelector && (
                      <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                        Container: <code>{img.parentSelector}</code>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {hasThemeFlaggedImages && !hasArticleFlaggedImages && (
              <div
                style={{
                  padding: "7px 9px",
                  borderRadius: "7px",
                  backgroundColor: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  fontSize: "11.5px",
                  color: "#1e40af",
                }}
              >
                All missing dimensions above come from your Shopify Theme, so update that theme Liquid file and click Re-scan.
              </div>
            )}
          </div>
        )}

        {activeSnippet && (
          <div
            style={{
              borderRadius: "8px",
              overflow: "hidden",
              border: "1px solid #1e293b",
              backgroundColor: "#0f172a",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                padding: "6px 10px",
                backgroundColor: "#1e293b",
                borderBottom: "1px solid #334155",
              }}
            >
              <span
                style={{
                  fontSize: "10.5px",
                  fontWeight: 600,
                  color: "#94a3b8",
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                }}
              >
                {activeSnippetFilename}
              </span>
              <button
                type="button"
                onClick={handleCopySnippet}
                style={{
                  padding: "2px 8px",
                  fontSize: "11px",
                  fontWeight: 600,
                  color: copiedRobots ? "#86efac" : "#e2e8f0",
                  backgroundColor: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  borderRadius: "5px",
                  cursor: "pointer",
                }}
              >
                {copiedRobots ? "Copied!" : themeGuide.copyLabel || "Copy"}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: "10px 12px",
                color: "#e2e8f0",
                fontSize: "11px",
                lineHeight: 1.5,
                whiteSpace: "pre",
                overflowX: "auto",
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              }}
            >
              {activeSnippet}
            </pre>
          </div>
        )}

        {themeWarning && (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              backgroundColor: "#fffbeb",
              border: "1px solid #fde68a",
              fontSize: "11.5px",
              lineHeight: 1.45,
              color: "#92400e",
            }}
          >
            {themeWarning}
          </div>
        )}

        {(themeEditorUrl ||
          (themeGuide.isThemeInspectGuide && onRescan) ||
          (ruleKey === "image_technical" && onRescan) ||
          showAutoPostButton) && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "8px",
              paddingTop: "2px",
            }}
          >
            {(themeGuide.isThemeInspectGuide || ruleKey === "image_technical") &&
              onRescan && (
                <Button
                  size="micro"
                  icon={RefreshIcon}
                  onClick={() => {
                    onRescan();
                  }}
                >
                  Re-scan
                </Button>
              )}
            {themeEditorUrl && (
              <Button
                size="micro"
                variant="primary"
                icon={ExternalIcon}
                url={themeEditorUrl}
                target="_blank"
              >
                Open Theme Code Editor
              </Button>
            )}
            {showAutoPostButton && (
              <Button
                size="micro"
                variant="secondary"
                icon={MagicIcon}
                loading={saving}
                onClick={() => {
                  submitPatch({
                    patchPostData: autoPreview.patchPostData || {},
                    nextBlocks: autoPreview.nextBlocks || null,
                    message: autoPreview.message,
                  });
                }}
              >
                {themeGuide.autoPostLabel}
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (ruleKey === "page_title" || ruleKey === "duplicate_meta_title") {
    const len = seoTitle.trim().length;
    const handleAiMetaTitle = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const primaryKw =
          primaryKeywordOf(postData.keyword) ||
          seoTitle ||
          postData.title ||
          "";
        const res = await fetch("/api/ai/generate-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            keyword: primaryKw,
            language: postData.language || "en",
            mode: "optimize-seo",
            currentTitle: seoTitle || postData.title || "",
            contentSummary: postData.excerpt || postData.metaDescription || "",
            count: 5,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.message || data.error || "Failed to generate title candidates.");
        }
        const candidates = Array.isArray(data.candidates)
          ? data.candidates.slice(0, 5)
          : [];
        const suggested = String(data.recommendedTitle || candidates[0]?.title || "").trim();
        setTitleCandidates(candidates);
        setTitleSource(data.source || "");
        if (suggested) {
          setSeoTitle(suggested);
          onLiveUpdate?.({ patchPostData: { seoTitle: suggested } });
        }
      } catch (err) {
        setAiError(err.message || "Could not optimize SEO title.");
      } finally {
        setAiLoading(false);
      }
    };
    return (
      <BlockStack gap="300">
        {aiError && <Banner tone="critical">{aiError}</Banner>}
        <BlockStack gap="150">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
            }}
          >
            <Text variant="bodySm" fontWeight="medium" as="span">
              Meta title
            </Text>
            <Button
              variant="plain"
              size="slim"
              icon={MagicIcon}
              loading={aiLoading}
              onClick={handleAiMetaTitle}
            >
              Improve with AI
            </Button>
          </div>
          <TextField
            label="Meta title"
            labelHidden
            value={seoTitle}
            onChange={(val) => {
              setSeoTitle(val);
              onLiveUpdate?.({ patchPostData: { seoTitle: val } });
            }}
            autoComplete="off"
            helpText={
              len > 52
                ? `${len} / 52 chars (+store suffix may exceed 600px)`
                : `${len} / 52 chars`
            }
          />
        </BlockStack>
        <TitleSuggestionsPanel
          candidates={titleCandidates}
          selectedTitle={seoTitle}
          source={titleSource}
          onSelect={(cand) => {
            setSeoTitle(cand.title);
            onLiveUpdate?.({ patchPostData: { seoTitle: cand.title } });
          }}
          onClear={() => setTitleCandidates([])}
        />
        <InlineStack gap="200" align="space-between" wrap>
          <Button
            size="micro"
            onClick={() => {
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              if (auto?.patchPostData?.seoTitle) {
                setSeoTitle(auto.patchPostData.seoTitle);
                onLiveUpdate?.({
                  patchPostData: { seoTitle: auto.patchPostData.seoTitle },
                });
              }
            }}
          >
            Auto-suggest
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!seoTitle.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { seoTitle: seoTitle.trim() },
                message: "Updated Meta title & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (
    ruleKey === "page_description" ||
    ruleKey === "duplicate_meta_description"
  ) {
    const len = metaDescription.trim().length;
    return (
      <BlockStack gap="300">
        <TextField
          label="Meta description"
          value={metaDescription}
          onChange={setMetaDescription}
          multiline={2}
          autoComplete="off"
          helpText={`${len} / 160 chars`}
        />
        <InlineStack gap="200" align="space-between">
          <Button
            size="micro"
            onClick={() => {
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              if (auto?.patchPostData?.metaDescription) {
                setMetaDescription(auto.patchPostData.metaDescription);
              }
            }}
          >
            Auto-suggest
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!metaDescription.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { metaDescription: metaDescription.trim() },
                message: "Updated Meta description & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "page_h1" || ruleKey === "title_h1_consistency") {
    const len = h1Title.trim().length;
    const applyLiveH1Patch = (nextH1, nextSeoTitle = seoTitle) => {
      const auto = applySeoQuickFix(
        ruleKey,
        { ...postData, seoTitle: nextSeoTitle, title: nextH1 },
        blocks
      );
      onLiveUpdate?.({
        patchPostData: {
          title: nextH1,
          ...(ruleKey === "title_h1_consistency" && nextSeoTitle
            ? { seoTitle: nextSeoTitle }
            : {}),
        },
        ...(auto?.nextBlocks ? { nextBlocks: auto.nextBlocks } : {}),
      });
    };

    const handleAiH1Rewrite = async () => {
      setAiLoading(true);
      setAiError(null);
      try {
        const primaryKw =
          primaryKeywordOf(postData.keyword) ||
          h1Title ||
          postData.title ||
          "";
        const res = await fetch("/api/ai/generate-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            keyword: primaryKw,
            language: postData.language || "en",
            mode: "optimize-h1",
            currentTitle: h1Title || postData.title || "",
            contentSummary: postData.excerpt || postData.metaDescription || "",
            count: 5,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.message || data.error || "Could not generate H1 title candidates.");
        }
        const candidates = Array.isArray(data.candidates)
          ? data.candidates.slice(0, 5)
          : [];
        const suggested = String(data.recommendedTitle || candidates[0]?.title || "").trim();
        setTitleCandidates(candidates);
        setTitleSource(data.source || "");
        if (suggested) {
          setH1Title(suggested);
          let nextSeo = seoTitle;
          if (ruleKey === "title_h1_consistency") {
            nextSeo =
              suggested.length <= 50
                ? suggested
                : suggested.slice(0, 48).replace(/\s+\S*$/, "").trim();
            setSeoTitle(nextSeo);
          }
          applyLiveH1Patch(suggested, nextSeo);
        }
      } catch (err) {
        setAiError(err.message || "Could not shorten H1 heading.");
      } finally {
        setAiLoading(false);
      }
    };
    return (
      <BlockStack gap="300">
        {aiError && <Banner tone="critical">{aiError}</Banner>}
        {ruleKey === "title_h1_consistency" && (
          <TextField
            label="SEO <title> tag"
            value={seoTitle}
            onChange={(val) => {
              setSeoTitle(val);
              onLiveUpdate?.({ patchPostData: { seoTitle: val } });
            }}
            autoComplete="off"
          />
        )}
        <BlockStack gap="150">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
            }}
          >
            <Text variant="bodySm" fontWeight="medium" as="span">
              Article Title (H1)
            </Text>
            <InlineStack gap="200" blockAlign="center">
              {ruleKey === "title_h1_consistency" && (
                <Button
                  variant="plain"
                  size="slim"
                  onClick={() => {
                    setSeoTitle(h1Title);
                    onLiveUpdate?.({ patchPostData: { seoTitle: h1Title } });
                  }}
                  disabled={!h1Title.trim()}
                >
                  Match SEO Title
                </Button>
              )}
              <Button
                variant="plain"
                size="slim"
                icon={MagicIcon}
                loading={aiLoading}
                onClick={handleAiH1Rewrite}
              >
                Improve with AI
              </Button>
            </InlineStack>
          </div>
          <TextField
            label="Article Title (H1)"
            labelHidden
            value={h1Title}
            onChange={(val) => {
              setH1Title(val);
              onLiveUpdate?.({ patchPostData: { title: val } });
            }}
            autoComplete="off"
            helpText={`${len} / 70 chars`}
          />
        </BlockStack>
        <TitleSuggestionsPanel
          candidates={titleCandidates}
          selectedTitle={h1Title}
          source={titleSource}
          onSelect={(cand) => {
            setH1Title(cand.title);
            let nextSeo = seoTitle;
            if (ruleKey === "title_h1_consistency") {
              nextSeo =
                cand.title.length <= 50
                  ? cand.title
                  : cand.title.slice(0, 48).replace(/\s+\S*$/, "").trim();
              setSeoTitle(nextSeo);
            }
            applyLiveH1Patch(cand.title, nextSeo);
          }}
          onClear={() => setTitleCandidates([])}
        />
      </BlockStack>
    );
  }

  if (ruleKey === "page_url") {
    return (
      <BlockStack gap="300">
        <TextField
          label="Clean URL handle"
          value={handle}
          onChange={(v) => setHandle(toSlug(v))}
          prefix="/blogs/.../"
          autoComplete="off"
        />
        {Boolean(postData.shopifyArticleId) && (
          <Checkbox
            label="Create 301 redirect from old URL on Shopify"
            checked={createRedirect}
            onChange={setCreateRedirect}
          />
        )}
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!handle.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { handle: handle.trim() },
                redirect: createRedirect,
                message: createRedirect
                  ? "Updated URL handle & created 301 redirect."
                  : "Updated URL handle & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (
    ruleKey === "page_image" ||
    ruleKey === "multimedia_support" ||
    ruleKey === "page_meta_og"
  ) {
    return (
      <BlockStack gap="300">
        <TextField
          label="Featured Image Alt Text"
          value={imageAlt}
          onChange={setImageAlt}
          placeholder="Describe image with primary topic..."
          autoComplete="off"
        />
        <InlineStack gap="200" align="space-between">
          <Button
            size="micro"
            onClick={() => {
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              if (auto?.patchPostData?.imageAlt) {
                setImageAlt(auto.patchPostData.imageAlt);
              }
            }}
          >
            Auto-fill
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!imageAlt.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { imageAlt: imageAlt.trim() },
                message: "Updated image alt text & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  if (ruleKey === "sxo_cta_product_link") {
    const productOptions = storeProducts
      .filter((p) => p?.handle)
      .map((p) => ({
        label: `${p.title}${p.price ? ` (${p.price})` : ""}`,
        value: `product:${p.handle}`,
      }));
    const collectionOptions = [
      ...storeCollections
        .filter((c) => c?.handle)
        .map((c) => ({
          label: `${c.title} (/collections/${c.handle})`,
          value: `collection:${c.handle}`,
        })),
      ...(!storeCollections.some((c) => c.handle === "all")
        ? [{ label: "All Products (/collections/all)", value: "collection:all" }]
        : []),
    ];

    const isProductMode = sxoBlockType === "product-card";
    const activeOptions = isProductMode ? productOptions : collectionOptions;
    const activeValue =
      selectedTargetLink && activeOptions.some((o) => o.value === selectedTargetLink)
        ? selectedTargetLink
        : activeOptions[0]?.value || (isProductMode ? "" : "collection:all");

    const selectedProduct = isProductMode
      ? storeProducts.find((p) => `product:${p.handle}` === activeValue) || null
      : null;
    const selectedCollection = !isProductMode
      ? storeCollections.find((c) => `collection:${c.handle}` === activeValue) || {
          handle: "all",
          title: "Featured Collection",
          description: "",
          imageUrl: "",
          productsCount: 0,
        }
      : null;

    const canSubmitSxo = isProductMode
      ? Boolean(selectedProduct?.handle)
      : Boolean(selectedCollection?.handle);

    const handleInsertSxoBlock = () => {
      if (!canSubmitSxo) return;
      const newBlock = isProductMode
        ? {
            id: `block-product-${Date.now()}`,
            type: "product-card",
            title: selectedProduct.title || "Featured Product",
            vendor: selectedProduct.vendor || "",
            subtitle: selectedProduct.description || "",
            descriptionHtml: selectedProduct.descriptionHtml || "",
            price: selectedProduct.price || "",
            compareAtPrice: selectedProduct.compareAtPrice || "",
            imageUrl: selectedProduct.imageUrl || "",
            images: Array.isArray(selectedProduct.images)
              ? selectedProduct.images
              : selectedProduct.imageUrl
              ? [selectedProduct.imageUrl]
              : [],
            variants: Array.isArray(selectedProduct.variants)
              ? selectedProduct.variants
              : [],
            productHandle: selectedProduct.handle,
            buttonLabel: sxoCtaLabel.trim() || "View Product",
            buttonBg: "#111827",
            buttonTextColor: "#FFFFFF",
          }
        : {
            id: `block-collection-${Date.now()}`,
            type: "collection-card",
            title: selectedCollection.title || "Featured Collection",
            description: selectedCollection.description || "",
            itemCount: selectedCollection.productsCount ?? 0,
            imageUrl: selectedCollection.imageUrl || "",
            ctaText: sxoCtaLabel.trim() || "Shop Collection",
            collectionHandle: selectedCollection.handle || "all",
            buttonBg: "#111827",
            buttonTextColor: "#FFFFFF",
          };

      const nextBlocks = [...blocks];
      if (sxoInsertPos === "after-intro" && nextBlocks.length > 0) {
        const firstParaIdx = nextBlocks.findIndex((b) => b.type === "paragraph");
        const insertIdx = firstParaIdx !== -1 ? firstParaIdx + 1 : 1;
        nextBlocks.splice(insertIdx, 0, newBlock);
      } else {
        nextBlocks.push(newBlock);
      }

      submitPatch({
        nextBlocks,
        message: isProductMode
          ? `Added Product Card ("${newBlock.title}") & synced.`
          : `Added Collection Card ("${newBlock.title}") & synced.`,
      });
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <Text as="span" variant="bodyXs" fontWeight="medium" tone="subdued">
            Block type
          </Text>
          <ButtonGroup variant="segmented">
            <Button
              size="micro"
              pressed={isProductMode}
              onClick={() => {
                setSxoBlockType("product-card");
                setSxoCtaLabel("View Product");
                if (productOptions[0]?.value) {
                  setSelectedTargetLink(productOptions[0].value);
                }
              }}
            >
              Product card
            </Button>
            <Button
              size="micro"
              pressed={!isProductMode}
              onClick={() => {
                setSxoBlockType("collection-card");
                setSxoCtaLabel("Shop Collection");
                if (collectionOptions[0]?.value) {
                  setSelectedTargetLink(collectionOptions[0].value);
                }
              }}
            >
              Collection card
            </Button>
          </ButtonGroup>
        </div>

        {isProductMode && productOptions.length === 0 ? (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: "7px",
              backgroundColor: "#f8fafc",
              border: "1px solid #e2e8f0",
              fontSize: "12px",
              color: "#475569",
            }}
          >
            No Shopify products found. Switch to <strong>Collection card</strong> above.
          </div>
        ) : (
          <Select
            label={isProductMode ? "Select Shopify product" : "Select Shopify collection"}
            options={activeOptions}
            value={activeValue}
            onChange={(val) => setSelectedTargetLink(val)}
          />
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
          <TextField
            label="Button text"
            value={sxoCtaLabel}
            onChange={setSxoCtaLabel}
            placeholder={isProductMode ? "View Product" : "Shop Collection"}
            autoComplete="off"
          />
          <Select
            label="Position"
            options={[
              { label: "End of article", value: "end" },
              { label: "After intro", value: "after-intro" },
            ]}
            value={sxoInsertPos}
            onChange={setSxoInsertPos}
          />
        </div>

        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            icon={PlusIcon}
            loading={saving}
            disabled={!canSubmitSxo}
            onClick={handleInsertSxoBlock}
          >
            {isProductMode ? "Insert Product Card & Sync" : "Insert Collection Card & Sync"}
          </Button>
        </InlineStack>
      </div>
    );
  }

  if (
    ruleKey === "page_internal_link" ||
    ruleKey === "internal_link_discovery" ||
    ruleKey === "page_link_descriptive_text"
  ) {
    const linkOptions = [
      ...storeCollections.map((c) => ({
        label: `${c.title} (Collection · /collections/${c.handle})`,
        value: `collection:${c.handle}`,
      })),
      ...storeProducts.map((p) => ({
        label: `${p.title} (Product · /products/${p.handle})`,
        value: `product:${p.handle}`,
      })),
    ];
    if (linkOptions.length === 0) {
      linkOptions.push({
        label: "All Products Collection (/collections/all)",
        value: "collection:all",
      });
    } else if (!storeCollections.some((c) => c.handle === "all")) {
      linkOptions.push({
        label: "All Products Collection (/collections/all)",
        value: "collection:all",
      });
    }

    const activeTargetValue =
      selectedTargetLink && linkOptions.some((o) => o.value === selectedTargetLink)
        ? selectedTargetLink
        : linkOptions[0]?.value || "collection:all";

    return (
      <BlockStack gap="300">
        <Select
          label="Target Shopify collection / product"
          options={linkOptions}
          value={activeTargetValue}
          onChange={(val) => {
            setSelectedTargetLink(val);
            if (val.startsWith("collection:")) {
              const handle = val.slice("collection:".length);
              const found = storeCollections.find((c) => c.handle === handle);
              if (found?.title) setAnchorText(found.title);
            } else if (val.startsWith("product:")) {
              const handle = val.slice("product:".length);
              const found = storeProducts.find((p) => p.handle === handle);
              if (found?.title) setAnchorText(found.title);
            }
          }}
        />
        <TextField
          label="Descriptive anchor text"
          value={anchorText}
          onChange={setAnchorText}
          placeholder="e.g. Featured Product Collection"
          autoComplete="off"
        />
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!anchorText.trim()}
            onClick={() => {
              let targetHref = "/collections/all";
              if (activeTargetValue.startsWith("collection:")) {
                const h = activeTargetValue.slice("collection:".length);
                targetHref = `/collections/${h || "all"}`;
              } else if (activeTargetValue.startsWith("product:")) {
                const h = activeTargetValue.slice("product:".length);
                targetHref = h ? `/products/${h}` : "/collections/all";
              }
              const newBlock = {
                id: `block-link-${Date.now()}`,
                type: "paragraph",
                text: `Recommended: <a href="${targetHref}">${anchorText.trim()}</a>`,
              };
              const nextBlocks = [...blocks, newBlock];
              submitPatch({
                nextBlocks,
                message: `Inserted clean internal link to ${targetHref} & synced.`,
              });
            }}
          >
            Insert Link &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  return (
    <BlockStack gap="300">
      <Checkbox
        label={`Enable & apply fix for "${item?.label || ruleKey}"`}
        checked={includeSchemaToggle}
        onChange={setIncludeSchemaToggle}
      />
      {item?.hint && (
        <Text as="p" variant="bodyXs" tone="subdued">
          {item.hint}
        </Text>
      )}
      <InlineStack align="end">
        <Button
          size="micro"
          variant="primary"
          icon={MagicIcon}
          loading={saving}
          disabled={!includeSchemaToggle}
          onClick={() => {
            const auto = applySeoQuickFix(ruleKey, postData, blocks);
            if (!auto) return;
            submitPatch({
              patchPostData: auto.patchPostData || {},
              nextBlocks: auto.nextBlocks || null,
              message:
                auto.message || `Applied & synced ${item?.label || ruleKey}.`,
            });
          }}
        >
          Apply &amp; Sync
        </Button>
      </InlineStack>
    </BlockStack>
  );
}

export default InlineSeoFixForm;
