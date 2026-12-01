import { useState, useEffect, useMemo } from "react";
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
      keyword: postData.keyword || "",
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
  const ruleKey = item?.key || item?.id || "";
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [aiSuccessNote, setAiSuccessNote] = useState(null);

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
    () => blocks.findIndex((b) => b.type === "answer-block"),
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
    return postData.keyword
      ? `How do you choose the right ${postData.keyword}?`
      : "";
  });

  const [factText, setFactText] = useState("");
  const [citationLabel, setCitationLabel] = useState("");
  const [citationUrl, setCitationUrl] = useState("");

  const [refreshDateWithComparison, setRefreshDateWithComparison] =
    useState(true);

  const [expandHeading, setExpandHeading] = useState(
    postData.keyword
      ? `Key Guide to ${postData.keyword}`
      : "Key Practical Recommendations"
  );
  const [expandParagraph, setExpandParagraph] = useState("");
  const [expandBulletsText, setExpandBulletsText] = useState("");

  const [copiedRobots, setCopiedRobots] = useState(false);

  const [customAuthors, setCustomAuthors] = useState([]);
  const [storeAuthors, setStoreAuthors] = useState([]);
  const [storeProducts, setStoreProducts] = useState([]);
  const [storeCollections, setStoreCollections] = useState([]);
  const [selectedTargetLink, setSelectedTargetLink] = useState("");
  const [anchorText, setAnchorText] = useState(
    postData.keyword || postData.title || ""
  );

  useEffect(() => {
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

        if (collections[0]?.handle) {
          setSelectedTargetLink(`collection:${collections[0].handle}`);
          if (!anchorText) setAnchorText(collections[0].title || "");
        } else if (products[0]?.handle) {
          setSelectedTargetLink(`product:${products[0].handle}`);
          if (!anchorText) setAnchorText(products[0].title || "");
        } else {
          setSelectedTargetLink("collection:all");
        }
      });
    }
  }, [ruleKey]);

  const submitPatch = async ({
    patchPostData = {},
    nextBlocks = null,
    redirect = false,
    message = "",
  }) => {
    setSaving(true);
    try {
      await onSaveAndSync({
        ruleKey,
        patchPostData,
        nextBlocks,
        createRedirect: redirect,
        oldHandle: postData.handle || "",
        message,
      });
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
    const idx = next.findIndex((b) => b.type === "answer-block");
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
                const nextBlocks = blocks.filter((b) => b.type !== "answer-block");
                submitPatch({
                  patchPostData: { hasAnswerBlock: false },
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
        if (res?.data?.statement) setFactText(String(res.data.statement));
        if (res?.data?.sourceLabel) setCitationLabel(String(res.data.sourceLabel));
        if (res?.data?.sourceUrl) setCitationUrl(String(res.data.sourceUrl));
        setAiSuccessNote("Drafted supporting fact block.");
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
          onClick={handleAiFact}
        >
          Draft Supporting Insight with AI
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
          label="Verifiable Fact / Benchmark Statement"
          value={factText}
          onChange={setFactText}
          multiline={2}
          placeholder="e.g. Updated for 2026: Always check weight tolerance (15 kg) and 24-month warranty terms..."
          autoComplete="off"
          helpText="Include real numbers/years/units or add an external authoritative source below."
        />

        <InlineStack gap="200">
          <div style={{ flex: 1 }}>
            <TextField
              label="Citation Source URL (optional)"
              value={citationUrl}
              onChange={setCitationUrl}
              placeholder="https://example.org/study"
              autoComplete="off"
            />
          </div>
          <div style={{ flex: 1 }}>
            <TextField
              label="Source Name (optional)"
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
            disabled={!factText.trim() && !citationUrl.trim()}
            onClick={() => {
              const cleanFact = factText.trim();
              const cleanUrl = citationUrl.trim();
              const cleanSource = citationLabel.trim() || cleanUrl;
              const linkHtml = cleanUrl
                ? ` <a href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${cleanSource}</a>`
                : "";
              const fullHtml = cleanFact
                ? `${cleanFact}${linkHtml ? ` (Source:${linkHtml})` : ""}`
                : `Reference:${linkHtml}`;
              const nextBlocks = [
                ...blocks,
                {
                  id: `block-fact-${Date.now()}`,
                  type: "paragraph",
                  text: fullHtml,
                  html: fullHtml,
                },
              ];
              submitPatch({
                nextBlocks,
                message: "Inserted fact / external citation block & synced.",
              });
            }}
          >
            Insert &amp; Sync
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
    const handleCopySnippet = () => {
      if (!themeGuide.snippet) return;
      navigator.clipboard?.writeText(themeGuide.snippet).then(() => {
        setCopiedRobots(true);
        setTimeout(() => setCopiedRobots(false), 2200);
      });
    };

    return (
      <div
        style={{
          padding: "12px",
          backgroundColor: "#f8fafc",
          borderRadius: "8px",
          border: "1px solid #e2e8f0",
        }}
      >
        <BlockStack gap="200">
          <Text as="p" variant="bodySm" fontWeight="semibold">
            {themeGuide.title}
          </Text>
          {themeGuide.adminPath && (
            <Text as="p" variant="bodyXs" tone="subdued">
              <strong>Where:</strong> {themeGuide.adminPath}
            </Text>
          )}
          <ol
            style={{
              margin: 0,
              paddingLeft: "18px",
              fontSize: "12px",
              lineHeight: 1.5,
              color: "#334155",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            {themeGuide.steps.map((step, sIdx) => (
              <li key={sIdx}>{step}</li>
            ))}
          </ol>

          {themeGuide.snippet && (
            <pre
              style={{
                margin: 0,
                padding: "8px 10px",
                backgroundColor: "#0f172a",
                color: "#e2e8f0",
                borderRadius: "6px",
                fontSize: "11px",
                lineHeight: 1.45,
                overflowX: "auto",
              }}
            >
              {themeGuide.snippet}
            </pre>
          )}

          <InlineStack align="space-between" gap="200" wrap>
            <InlineStack gap="150">
              {themeGuide.snippet && (
                <Button size="micro" onClick={handleCopySnippet}>
                  {copiedRobots ? "Copied!" : themeGuide.copyLabel || "Copy snippet"}
                </Button>
              )}
              {themeGuide.autoPostRuleKey && (
                <Button
                  size="micro"
                  variant="secondary"
                  icon={MagicIcon}
                  loading={saving}
                  onClick={() => {
                    const auto = applySeoQuickFix(
                      themeGuide.autoPostRuleKey,
                      postData,
                      blocks
                    );
                    if (!auto) return;
                    submitPatch({
                      patchPostData: auto.patchPostData || {},
                      nextBlocks: auto.nextBlocks || null,
                      message: auto.message,
                    });
                  }}
                >
                  {themeGuide.autoPostLabel}
                </Button>
              )}
            </InlineStack>
            {onRescan && (
              <Button
                size="micro"
                variant="primary"
                icon={RefreshIcon}
                onClick={() => onRescan()}
              >
                Re-scan Live URL
              </Button>
            )}
          </InlineStack>
        </BlockStack>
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
        const res = await requestGeoFixAi({
          ruleKey: "page_title",
          postData: { ...postData, title: seoTitle || postData.title },
          blocks,
        });
        const suggested = String(res?.data?.seoTitle || "").trim();
        if (suggested) {
          setSeoTitle(suggested);
          setAiSuccessNote(
            res.source === "gemini"
              ? `AI suggested storefront-safe SEO title (${suggested.length} chars).`
              : `Auto-shortened SEO title (${suggested.length} chars).`
          );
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
        {aiSuccessNote && <Banner tone="success">{aiSuccessNote}</Banner>}
        <TextField
          label="Meta title (30–52 chars ideal before Shopify store suffix)"
          value={seoTitle}
          onChange={setSeoTitle}
          autoComplete="off"
          helpText={`${len}/52 ideal (${len}/60 max)${
            len > 60
              ? " — too long"
              : len > 52
              ? " — tight once Shopify adds ' - StoreName'"
              : len < 30
              ? " — too short"
              : " — storefront-safe optimal"
          }`}
        />
        <InlineStack gap="200" align="space-between" wrap>
          <InlineStack gap="150">
            <Button
              size="micro"
              onClick={() => {
                const auto = applySeoQuickFix(ruleKey, postData, blocks);
                if (auto?.patchPostData?.seoTitle) {
                  setSeoTitle(auto.patchPostData.seoTitle);
                }
              }}
            >
              Auto-suggest
            </Button>
            <Button
              size="micro"
              icon={MagicIcon}
              loading={aiLoading}
              onClick={handleAiMetaTitle}
            >
              Improve with AI
            </Button>
          </InlineStack>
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
          label="Meta description (70–160 chars)"
          value={metaDescription}
          onChange={setMetaDescription}
          multiline={2}
          autoComplete="off"
          helpText={`${len}/160 chars${len > 160 ? " — too long" : len < 70 ? " — too short" : " — optimal"}`}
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
    const handleAiH1Rewrite = async () => {
      setAiLoading(true);
      setAiError(null);
      setAiSuccessNote(null);
      try {
        const res = await requestGeoFixAi({
          ruleKey: "page_h1",
          postData: { ...postData, title: h1Title || postData.title },
          blocks,
        });
        const suggested = String(res?.data?.h1Title || "").trim();
        if (suggested) {
          setH1Title(suggested);
          if (ruleKey === "title_h1_consistency") {
            setSeoTitle(
              suggested.length <= 50
                ? suggested
                : suggested.slice(0, 48).replace(/\s+\S*$/, "").trim()
            );
          }
          setAiSuccessNote(
            res.source === "gemini"
              ? `AI rewrote H1 headline (${suggested.length}/70 chars). Click Save & Sync.`
              : `Auto-shortened H1 headline (${suggested.length}/70 chars).`
          );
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
        {aiSuccessNote && <Banner tone="success">{aiSuccessNote}</Banner>}
        {ruleKey === "title_h1_consistency" && (
          <TextField
            label="SEO <title> tag"
            value={seoTitle}
            onChange={setSeoTitle}
            autoComplete="off"
          />
        )}
        <TextField
          label="Main H1 / Article Title (30–70 chars)"
          value={h1Title}
          onChange={setH1Title}
          autoComplete="off"
          helpText={`${len}/70 chars${len > 70 ? " — too long, shorten to <= 70" : len < 15 ? " — too short" : " — valid H1 length"}`}
        />
        <InlineStack align="space-between" gap="200" wrap>
          <InlineStack gap="150">
            <Button
              size="micro"
              onClick={() => {
                const auto = applySeoQuickFix(
                  "page_h1",
                  { ...postData, title: h1Title || postData.title },
                  blocks
                );
                if (auto?.patchPostData?.title) {
                  setH1Title(auto.patchPostData.title);
                }
              }}
            >
              Auto-shorten
            </Button>
            <Button
              size="micro"
              icon={MagicIcon}
              loading={aiLoading}
              onClick={handleAiH1Rewrite}
            >
              Improve with AI
            </Button>
            {ruleKey === "title_h1_consistency" && (
              <Button
                size="micro"
                onClick={() => setSeoTitle(h1Title)}
                disabled={!h1Title.trim()}
              >
                Match SEO Title
              </Button>
            )}
          </InlineStack>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!h1Title.trim()}
            onClick={() => {
              const auto = applySeoQuickFix(
                ruleKey,
                { ...postData, seoTitle, title: h1Title.trim() },
                blocks
              );
              submitPatch({
                patchPostData: {
                  title: h1Title.trim(),
                  ...(ruleKey === "title_h1_consistency" && seoTitle.trim()
                    ? { seoTitle: seoTitle.trim() }
                    : {}),
                },
                nextBlocks: auto?.nextBlocks || null,
                message:
                  ruleKey === "title_h1_consistency"
                    ? "Aligned SEO Title and H1 heading & synced."
                    : "Updated H1 title & synced.",
              });
            }}
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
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

  if (
    ruleKey === "page_internal_link" ||
    ruleKey === "internal_link_discovery" ||
    ruleKey === "sxo_cta_product_link" ||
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
