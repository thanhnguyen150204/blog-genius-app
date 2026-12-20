import { useState, useEffect, useRef } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { useI18n } from "../../i18n/I18nContext";
import { scheduleFields, scheduleInstant } from "../../../../shared/articleSchedule";
import { ScratchTopBar } from "./ScratchBuilder/ScratchTopBar";
import { ScratchLeftRail } from "./ScratchBuilder/ScratchLeftRail";
import { ScratchSidebarPostSettings } from "./ScratchBuilder/ScratchSidebarPostSettings";
import { ScratchSidebarElements } from "./ScratchBuilder/ScratchSidebarElements";
import { ScratchSidebarTableContent } from "./ScratchBuilder/ScratchSidebarTableContent";
import { ScratchSidebarOutline } from "./ScratchBuilder/ScratchSidebarOutline";
import { ScratchSidebarSeo } from "./ScratchBuilder/ScratchSidebarSeo";
import { ScratchSidebarExport } from "./ScratchBuilder/ScratchSidebarExport";
import { ScratchCanvas } from "./ScratchBuilder/ScratchCanvas";
import { ScratchImageLibraryModal } from "./ScratchBuilder/ScratchImageLibraryModal";
import { ElementInspectorSidebar } from "./ScratchBuilder/elements/ElementInspectorSidebar";
import { getEditorFaqSchema } from "../../utils/faq";
import { parseHtmlToBlocks } from "../../utils/htmlToBlocksParser";

const cloneSnapshot = (val) => JSON.parse(JSON.stringify(val));

export function ScratchBuilderView({
  onBack,
  onCompleteSave,
  onPostPersisted,
  initialPost = null,
  initialTab = "post",
  shopHost = "",
}) {
  const shopify = useAppBridge();
  const { t } = useI18n();

  useEffect(() => {
    try {
      if (typeof window.shopify?.fullscreen?.enter === "function") {
        window.shopify.fullscreen.enter();
      } else if (typeof shopify?.fullscreen?.enter === "function") {
        shopify.fullscreen.enter();
      } else if (typeof window.shopify?.fullscreen === "function") {
        window.shopify.fullscreen(true);
      } else if (typeof shopify?.fullscreen === "function") {
        shopify.fullscreen(true);
      }
    } catch (e) { }

    return () => {
      try {
        if (typeof window.shopify?.fullscreen?.exit === "function") {
          window.shopify.fullscreen.exit();
        } else if (typeof shopify?.fullscreen?.exit === "function") {
          shopify.fullscreen.exit();
        } else if (typeof window.shopify?.fullscreen === "function") {
          window.shopify.fullscreen(false);
        } else if (typeof shopify?.fullscreen === "function") {
          shopify.fullscreen(false);
        }
      } catch (e) { }
    };
  }, [shopify]);

  const initialStatus = initialPost?.status || "Draft";
  const initialVisibility =
    initialPost?.visibility ||
    (String(initialStatus).toLowerCase() === "published" ? "visible" : "hidden");

  const initialPostData = {
    id: initialPost?.id || `post-${Date.now()}`,
    shopifyArticleId: initialPost?.shopifyArticleId || null,
    shopifyBlogId: initialPost?.shopifyBlogId || null,
    title: initialPost?.title || "This is the blog post title 4",
    status: initialStatus,
    visibility: initialVisibility,
    setVisibilityDate: Boolean(initialPost?.scheduledAt),
    ...(initialPost?.scheduledAt ? scheduleFields(initialPost.scheduledAt) : {}),
    featuredImage: initialPost?.featuredImage || null,
    featuredImagePrompt: initialPost?.featuredImagePrompt || "",
    imageFallbackUrl: initialPost?.imageFallbackUrl || null,
    imageAlt: initialPost?.imageAlt || "",
    imageScope: "All devices",
    imageSize: "original",
    excerpt: initialPost?.excerpt || "",
    author: initialPost?.author || "Default (Store Default)",
    authorId: initialPost?.authorId || null,
    authorProfile: initialPost?.authorProfile || null,
    blogCategory: initialPost?.blogCategory || "News",
    blogHandle: initialPost?.blogHandle || "news",
    keyword: initialPost?.keyword || "",
    tags: initialPost?.tags || "",
    internalLinks: initialPost?.internalLinks || [],
    sameAs: initialPost?.sameAs || [],
    enableArticleSchema: initialPost?.enableArticleSchema ?? true,
    enableBreadcrumbSchema: initialPost?.enableBreadcrumbSchema ?? false,
    enableSiteNameSchema: initialPost?.enableSiteNameSchema ?? false,
    enableOrgSchema: initialPost?.enableOrgSchema ?? false,
    enableOgTags: initialPost?.enableOgTags ?? false,
    hasFaqSchema: initialPost?.hasFaqSchema ?? false,
    hasAnswerBlock: initialPost?.hasAnswerBlock ?? false,
    createdAt: initialPost?.createdAt || null,
    updatedAt: initialPost?.updatedAt || null,
    seoTitle: initialPost?.seoTitle || initialPost?.title || "This is the blog post title 4",
    metaDescription: initialPost?.metaDescription || "Blog information",
    handle: initialPost?.handle || "this-is-the-blog-post-title-4",
    language: initialPost?.language || "",
    isAiGenerated: Boolean(
      initialPost?.isAiGenerated || initialPost?.aiGenerated || initialPost?.mode === "ai"
    ),
    languageDetected: Boolean(
      initialPost?.language ||
        initialPost?.isAiGenerated ||
        initialPost?.aiGenerated ||
        initialPost?.mode === "ai"
    ),
    seoScore: initialPost?.seoScore ?? null,
    geoScore: initialPost?.geoScore ?? null,
    lastAudit: initialPost?.lastAudit || null,
    lastAuditedAt: initialPost?.lastAuditedAt || null,
    liveUrl: initialPost?.liveUrl || "",
    tableOfContents: initialPost?.tableOfContents || {
      enabled: true,
      title: "Table of Contents",
      textColor: "#000000",
      listStyle: "none",
      indentation: "hierarchical",
      layout: "1-col",
      collapsible: false,
      excludedHeadingTypes: [],
    },
    socialShare: initialPost?.socialShare || {
      appEmbedEnabled: false,
      showShareButtons: false,
      platforms: ["facebook", "twitter", "pinterest", "linkedin", "copylink"],
      style: "rounded",
      position: "bottom",
    },
  };

  const parseOutlineToBlocks = (post) => {
    if (Array.isArray(post?.blocks) && post.blocks.length > 0) {
      return post.blocks;
    }

    const postTitle = post?.title || "Strategic Ecommerce & SEO Blueprint";

    const generateRichParagraphs = (headingText, bullets = [], level = "h2") => {
      const cleanTitle = headingText
        .replace(/^\d+[\.\)]\s*/, "")
        .replace(/^(heading \d:\s*|#+\s*)/i, "")
        .trim();
      const validBullets = (bullets || [])
        .map((b) => b.replace(/^[•\-\*]\s*/, "").trim())
        .filter(Boolean);

      const paragraphs = [];

      if (level === "h1") {
        paragraphs.push(
          `In today's fast-evolving digital commerce landscape, understanding the core principles behind ${cleanTitle.toLowerCase()} is essential for sustained brand growth and customer engagement. As consumer expectations shift toward higher transparency and personalized experiences, forward-thinking merchants must adopt modern strategies that deliver measurable, lasting value.`
        );
        paragraphs.push(
          `This comprehensive guide breaks down the strategic frameworks, practical execution steps, and industry best practices you need to succeed. Whether you are scaling an established store or launching a new initiative, the insights below will help you navigate complex decisions with clarity and confidence.`
        );
        return paragraphs;
      }

      // Paragraph 1: Strategic context + bullets
      if (validBullets.length > 0) {
        const bulletsNarrative = validBullets
          .map((b) => (/[.!?]$/.test(b) ? b : `${b}.`))
          .join(" ");
        paragraphs.push(
          `A successful strategy for ${cleanTitle.toLowerCase()} begins with clear operational priorities and rigorous planning. Specifically, ${bulletsNarrative} By systematically addressing each of these key aspects, teams can eliminate workflow friction and build a resilient foundation for long-term scalability.`
        );
      } else {
        paragraphs.push(
          `Effectively implementing ${cleanTitle.toLowerCase()} requires analyzing both current market benchmarks and audience behavioral patterns. High-performing ecommerce teams avoid one-size-fits-all tactics, instead focusing on tailored methodologies that directly align with verified search intent and customer lifecycle needs.`
        );
      }

      // Paragraph 2: Tactical execution and deep-dive insights
      paragraphs.push(
        `From an execution perspective, achieving consistent excellence in this area demands rigorous quality standards and iterative testing. Implementing structured workflows, automated verification checks, and clear cross-functional guidelines helps reduce turnaround times by up to 40% while preserving brand authority across every published touchpoint.`
      );

      // Paragraph 3: Measurable KPIs & actionable takeaway for H2
      if (level === "h2") {
        paragraphs.push(
          `To ensure sustainable success, track key performance indicators such as engagement depth, organic visibility, and conversion lift. Regularly reviewing these metrics allows you to fine-tune your approach in real time, staying ahead of competitive shifts and maximizing overall return on investment.`
        );
      }

      return paragraphs;
    };

    if (typeof post?.outline === "string" && post.outline.trim()) {
      const outlineStr = post.outline.trim();
      if (outlineStr.includes("<")) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(outlineStr, "text/html");
        const elements = Array.from(doc.body.childNodes);
        const parsed = [];
        let bIdx = 1;

        // Group headings with their following li/p children
        let currentHeading = null;
        let currentBullets = [];

        const flushCurrentSection = () => {
          if (currentHeading) {
            parsed.push({
              id: `b-${bIdx++}`,
              type: "heading",
              level: currentHeading.level,
              text: currentHeading.text,
            });
            const paragraphs = generateRichParagraphs(
              currentHeading.text,
              currentBullets,
              currentHeading.level
            );
            paragraphs.forEach((pText) => {
              parsed.push({
                id: `b-${bIdx++}`,
                type: "paragraph",
                text: pText,
              });
            });
          }
          currentHeading = null;
          currentBullets = [];
        };

        elements.forEach((node) => {
          const tag = node.nodeName?.toLowerCase();
          const text = (node.textContent || "").trim();
          if (!text) return;
          if (tag === "h1" || tag === "h2" || tag === "h3") {
            flushCurrentSection();
            currentHeading = { level: tag, text };
          } else if (tag === "ul" || tag === "ol") {
            node.querySelectorAll("li").forEach((li) => {
              const liText = (li.textContent || "").trim();
              if (liText) currentBullets.push(liText);
            });
          } else if (tag === "li" || tag === "p") {
            currentBullets.push(text);
          }
        });
        flushCurrentSection();

        if (parsed.length > 0) return parsed;
      } else {
        const lines = outlineStr.split("\n");
        const parsed = [];
        let bIdx = 1;

        let currentHeading = null;
        let currentBullets = [];

        const flushCurrentSection = () => {
          if (currentHeading) {
            parsed.push({
              id: `b-${bIdx++}`,
              type: "heading",
              level: currentHeading.level,
              text: currentHeading.text,
            });
            const paragraphs = generateRichParagraphs(
              currentHeading.text,
              currentBullets,
              currentHeading.level
            );
            paragraphs.forEach((pText) => {
              parsed.push({
                id: `b-${bIdx++}`,
                type: "paragraph",
                text: pText,
              });
            });
          }
          currentHeading = null;
          currentBullets = [];
        };

        lines.forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          if (trimmed.toLowerCase().startsWith("heading 1:") || trimmed.startsWith("# ")) {
            flushCurrentSection();
            currentHeading = {
              level: "h1",
              text: trimmed.replace(/^(heading 1:\s*|#\s*)/i, "").trim(),
            };
          } else if (trimmed.toLowerCase().startsWith("heading 2:") || trimmed.startsWith("## ")) {
            flushCurrentSection();
            currentHeading = {
              level: "h2",
              text: trimmed.replace(/^(heading 2:\s*|##\s*)/i, "").trim(),
            };
          } else if (trimmed.toLowerCase().startsWith("heading 3:") || trimmed.startsWith("### ")) {
            flushCurrentSection();
            currentHeading = {
              level: "h3",
              text: trimmed.replace(/^(heading 3:\s*|###\s*)/i, "").trim(),
            };
          } else {
            currentBullets.push(trimmed.replace(/^[•\-\*]\s*/, "").trim());
          }
        });
        flushCurrentSection();

        if (parsed.length > 0) return parsed;
      }
    }

    if (Array.isArray(post?.outline) && post.outline.length > 0) {
      const parsed = [];
      let bIdx = 1;
      post.outline.forEach((o) => {
        const headingText = o.title || o.text || "Heading";
        const level = o.level || "h2";
        parsed.push({
          id: `b-${bIdx++}`,
          type: "heading",
          level,
          text: headingText,
        });

        const bullets = o.description ? [o.description] : o.bullets || [];
        const paragraphs = generateRichParagraphs(headingText, bullets, level);
        paragraphs.forEach((pText) => {
          parsed.push({
            id: `b-${bIdx++}`,
            type: "paragraph",
            text: pText,
          });
        });
      });
      return parsed;
    }

    // Parse live Shopify / Tapita HTML body into native ScratchBuilder blocks
    const rawHtmlBody = post?.bodyHtml || post?.content || "";
    if (typeof rawHtmlBody === "string" && rawHtmlBody.trim()) {
      const htmlBlocks = parseHtmlToBlocks(rawHtmlBody);
      if (htmlBlocks.length > 0) {
        return htmlBlocks;
      }
    }

    // Default rich, in-depth article mock with multiple H2s and long comprehensive paragraphs
    return [
      {
        id: "b-1",
        type: "heading",
        level: "h1",
        text: postTitle,
      },
      {
        id: "b-2",
        type: "paragraph",
        text: `In today's hyper-competitive digital marketplace, crafting authoritative and engaging content around ${postTitle.toLowerCase()} is essential for building sustainable organic traffic and brand trust. Rather than relying on surface-level overviews, leading ecommerce brands deploy structured frameworks that provide immediate value to readers while satisfying sophisticated search algorithms.`,
      },
      {
        id: "b-3",
        type: "paragraph",
        text: "This comprehensive guide explores the core methodologies, tactical execution roadmaps, and measurable benchmarks necessary to achieve superior outcomes. By systematically analyzing customer intent and implementing structured content patterns, your store can establish unmatched topical authority.",
      },
      {
        id: "b-4",
        type: "heading",
        level: "h2",
        text: "1. Strategic Overview & Market Dynamics",
      },
      {
        id: "b-5",
        type: "paragraph",
        text: "Understanding the underlying market drivers is the first critical step toward building an impactful content ecosystem. Recent industry data indicates that over 68% of online shopping journeys begin with informational search queries. Capturing this high-intent demand requires publishing in-depth, verified answers that address specific pain points directly.",
      },
      {
        id: "b-6",
        type: "paragraph",
        text: "Furthermore, modern AI-driven search engines prioritize content that demonstrates clear firsthand experience and semantic completeness. Incorporating practical benchmarks, verified data points, and transparent product comparisons ensures your articles rank prominently in generative summaries and traditional SERPs alike.",
      },
      {
        id: "b-7",
        type: "heading",
        level: "h2",
        text: "2. Tactical Implementation & Execution Frameworks",
      },
      {
        id: "b-8",
        type: "paragraph",
        text: "Operationalizing your content strategy requires establishing rigorous editorial standards and automated publishing workflows. Teams that implement structured heading hierarchies, optimized meta schemas, and contextual internal linking report an average 35% increase in reader dwell time and significant reductions in bounce rates.",
      },
      {
        id: "b-9",
        type: "paragraph",
        text: "When drafting technical explanations or step-by-step instructions, focus on clarity and concise phrasing. Breaking complex concepts into digestible sub-sections paired with high-resolution visual demonstrations significantly enhances knowledge retention and user satisfaction across all device viewports.",
      },
      {
        id: "b-10",
        type: "heading",
        level: "h2",
        text: "3. Measuring Performance & Long-Term Optimization",
      },
      {
        id: "b-11",
        type: "paragraph",
        text: "Continuous measurement and iterative optimization are fundamental to sustaining content ROI over time. Establish key performance indicators such as organic click-through rates, scroll depth percentages, and assisted conversion values. Conducting quarterly content audits will highlight emerging topical gaps and allow you to refresh existing assets for maximum relevance.",
      },
      {
        id: "b-12",
        type: "paragraph",
        text: "By maintaining a disciplined, data-informed publishing cadence, your brand can consistently outperform competitors, strengthen customer loyalty, and capture valuable market share across all major discovery channels.",
      },
    ];
  };

  const [postData, setPostData] = useState(() => cloneSnapshot(initialPostData));
  const [blocks, setBlocks] = useState(() => cloneSnapshot(parseOutlineToBlocks(initialPost)));
  const savedStateRef = useRef(null);
  if (!savedStateRef.current) {
    savedStateRef.current = cloneSnapshot({ postData, blocks });
  }
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishingPublic, setIsPublishingPublic] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);

  const [history, setHistory] = useState(() => [cloneSnapshot({ postData, blocks })]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedBlockIndex, setSelectedBlockIndex] = useState(null);
  const [isTocSelected, setIsTocSelected] = useState(false);
  const [viewport, setViewport] = useState("desktop");
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const [isAiImageModalOpen, setIsAiImageModalOpen] = useState(false);
  const [imageModalTarget, setImageModalTarget] = useState(null);

  const openLibraryModalFor = (target = null) => {
    setImageModalTarget(target);
    setIsLibraryModalOpen(true);
  };

  const openAiModalFor = (target = null) => {
    setImageModalTarget(target);
    setIsAiImageModalOpen(true);
  };

  const handleSelectImageFromModal = (url) => {
    if (!url) return;
    if (!imageModalTarget || imageModalTarget === "featured") {
      handlePostDataChange({ featuredImage: url });
      return;
    }
    const { blockIndex, field } = imageModalTarget;
    if (blockIndex === null || blockIndex === undefined || !blocks[blockIndex]) {
      handlePostDataChange({ featuredImage: url });
      return;
    }
    const targetBlock = blocks[blockIndex];
    if (targetBlock.type === "image-gallery") {
      const nextImages = [...(targetBlock.images || []), { url, alt: "Gallery image" }];
      handleUpdateBlock(blockIndex, { ...targetBlock, images: nextImages });
    } else if (targetBlock.type === "image" || field === "url") {
      handleUpdateBlock(blockIndex, { ...targetBlock, url, imageUrl: url });
    } else if (targetBlock.type === "product" || targetBlock.type === "product-card") {
      const nextImages = Array.isArray(targetBlock.images)
        ? [url, ...targetBlock.images.filter((i) => i !== url)]
        : [url];
      handleUpdateBlock(blockIndex, { ...targetBlock, imageUrl: url, images: nextImages });
    } else {
      handleUpdateBlock(blockIndex, { ...targetBlock, [field || "imageUrl"]: url });
    }
  };

  const isSameSnapshot = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const pushHistory = (newPostData, newBlocks) => {
    const snap = cloneSnapshot({ postData: newPostData, blocks: newBlocks });
    const currentSnap = history[historyIndex];
    if (currentSnap && isSameSnapshot(currentSnap, snap)) {
      return;
    }
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      return [...sliced, snap];
    });
    setHistoryIndex((prev) => prev + 1);
    const dirtyFromSaved = !isSameSnapshot(snap, savedStateRef.current);
    setIsDirty(dirtyFromSaved);
    if (dirtyFromSaved) {
      setSaveFeedback(null);
    }
  };

  const handlePostDataChange = (patch) => {
    const normalizedPatch = { ...(patch || {}) };
    if (
      normalizedPatch.visibility !== undefined &&
      normalizedPatch.status === undefined
    ) {
      normalizedPatch.status =
        normalizedPatch.visibility === "hidden" ? "Draft" : "Published";
    } else if (
      normalizedPatch.status !== undefined &&
      normalizedPatch.visibility === undefined
    ) {
      normalizedPatch.visibility =
        String(normalizedPatch.status).toLowerCase() === "published"
          ? "visible"
          : "hidden";
    }
    if (normalizedPatch.visibility === "visible") normalizedPatch.setVisibilityDate = false;
    const hasActualDiff = Object.keys(normalizedPatch).some(
      (k) => JSON.stringify(postData[k]) !== JSON.stringify(normalizedPatch[k])
    );
    if (!hasActualDiff) return;
    const updated = { ...postData, ...normalizedPatch };
    setPostData(updated);
    pushHistory(updated, blocks);
  };

  const handleHydrateBlock = (index, hydratedBlock) => {
    setBlocks((prev) => prev.map((b, i) => (i === index ? hydratedBlock : b)));
    if (savedStateRef.current?.blocks) {
      savedStateRef.current = {
        ...savedStateRef.current,
        blocks: savedStateRef.current.blocks.map((b, i) =>
          i === index ? cloneSnapshot(hydratedBlock) : b
        ),
      };
    }
    setHistory((prev) =>
      prev.map((entry, idx) =>
        idx === 0
          ? {
            ...entry,
            blocks: entry.blocks.map((b, i) =>
              i === index ? cloneSnapshot(hydratedBlock) : b
            ),
          }
          : entry
      )
    );
  };

  useEffect(() => {
    const rawTitle = String(initialPost?.title || "").trim();
    const firstBlocksText = (Array.isArray(initialPost?.blocks) ? initialPost.blocks : [])
      .filter((b) => b && (b.type === "heading" || b.type === "paragraph" || b.type === "quote"))
      .slice(0, 4)
      .map((b) => String(b.text || b.html || "").replace(/<[^>]+>/g, " ").trim())
      .filter(Boolean)
      .join(" ");
    const rawBody = String(initialPost?.bodyHtml || initialPost?.content || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 600);
    const sampleText = firstBlocksText || rawBody;

    const dbLang = String(initialPost?.language || "").trim().toLowerCase();
    const hasViText = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
      `${rawTitle} ${sampleText}`
    );
    const hasValidDbLanguage = Boolean(dbLang) && !(dbLang === "en" && hasViText);
    const isAi = Boolean(
      initialPost?.isAiGenerated || initialPost?.aiGenerated || initialPost?.mode === "ai"
    );
    if (hasValidDbLanguage || isAi) return;

    if (!rawTitle && !sampleText) return;

    let cancelled = false;
    fetch("/api/ai/detect-language", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        blogId: initialPost?.id || null,
        title: rawTitle,
        sampleText,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.language) return;
        const detected = data.language;
        setPostData((prev) => {
          if (prev.languageManuallySet) return prev;
          return { ...prev, language: detected, languageDetected: true };
        });
        if (savedStateRef.current?.postData) {
          savedStateRef.current = {
            ...savedStateRef.current,
            postData: {
              ...savedStateRef.current.postData,
              language: detected,
              languageDetected: true,
            },
          };
        }
        setHistory((prev) =>
          prev.map((entry, idx) =>
            idx === 0 && entry?.postData
              ? {
                  ...entry,
                  postData: {
                    ...entry.postData,
                    language: detected,
                    languageDetected: true,
                  },
                }
              : entry
          )
        );
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [initialPost?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAuditPersisted = (auditPatch) => {
    if (!auditPatch) return;
    const { __markSaved, __savedBlocks, ...cleanPatch } = auditPatch;
    const prevId = postData.id;
    const nextBlocks = Array.isArray(__savedBlocks) ? __savedBlocks : blocks;
    if (Array.isArray(__savedBlocks)) {
      cleanPatch.hasFaqSchema = Boolean(getEditorFaqSchema(nextBlocks));
    }
    const updatedPost = { ...postData, ...cleanPatch };
    setPostData((current) => ({ ...current, ...cleanPatch }));
    if (__markSaved && savedStateRef.current) {
      const cleanSnap = cloneSnapshot({ postData: updatedPost, blocks: nextBlocks });
      savedStateRef.current = cleanSnap;
      setIsDirty(false);
    } else if (savedStateRef.current) {
      savedStateRef.current = {
        ...savedStateRef.current,
        postData: { ...savedStateRef.current.postData, ...cleanPatch },
      };
    }
    if (onPostPersisted) {
      onPostPersisted({
        ...cleanPatch,
        ...(Array.isArray(__savedBlocks) ? { blocks: nextBlocks } : {}),
        prevId,
        shopifyArticleId: updatedPost.shopifyArticleId,
      });
    }
  };

  const handleApplyQuickFix = ({ patchPostData, nextBlocks }) => {
    const nextPost = patchPostData ? { ...postData, ...patchPostData } : postData;
    const updatedBlocks = Array.isArray(nextBlocks) ? nextBlocks : blocks;
    if (patchPostData) setPostData(nextPost);
    if (Array.isArray(nextBlocks)) setBlocks(updatedBlocks);
    pushHistory(nextPost, updatedBlocks);
  };

  const handleDiscard = () => {
    const restored = cloneSnapshot(savedStateRef.current);
    setPostData(restored.postData);
    setBlocks(restored.blocks);
    setHistory([cloneSnapshot(restored)]);
    setHistoryIndex(0);
    setSelectedBlockIndex(null);
    setIsDirty(false);
    setSaveFeedback(null);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const nextIndex = historyIndex - 1;
      const target = history[nextIndex];
      setHistoryIndex(nextIndex);
      setPostData(target.postData);
      setBlocks(target.blocks);
      setIsDirty(!isSameSnapshot(target, savedStateRef.current));
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1;
      const target = history[nextIndex];
      setHistoryIndex(nextIndex);
      setPostData(target.postData);
      setBlocks(target.blocks);
      setIsDirty(!isSameSnapshot(target, savedStateRef.current));
    }
  };

  const handleInsertBlock = (payload, targetIndex = null) => {
    if (payload?.type === "answer-block") {
      const existingSummaryIdx = blocks.findIndex(
        (b) => b.type === "answer-block" && b.placement !== "section"
      );
      if (existingSummaryIdx !== -1) {
        setSelectedBlockIndex(existingSummaryIdx);
        setActiveTab("post");
        return;
      }
      const newSummaryBlock = { ...payload, id: `block-${Date.now()}` };
      const updatedBlocks = [newSummaryBlock, ...blocks];
      const nextPost = { ...postData, hasAnswerBlock: true };
      setPostData(nextPost);
      setBlocks(updatedBlocks);
      pushHistory(nextPost, updatedBlocks);
      setSelectedBlockIndex(0);
      setActiveTab("post");
      return;
    }

    const newBlock = { ...payload, id: `block-${Date.now()}` };
    const insertAt =
      targetIndex !== null
        ? targetIndex + 1
        : selectedBlockIndex !== null
          ? selectedBlockIndex + 1
          : blocks.length;

    const updatedBlocks = [
      ...blocks.slice(0, insertAt),
      newBlock,
      ...blocks.slice(insertAt),
    ];
    setBlocks(updatedBlocks);
    pushHistory(postData, updatedBlocks);
    setSelectedBlockIndex(insertAt);
    setActiveTab("post");
  };

  const handleDuplicateBlock = (index) => {
    if (index < 0 || index >= blocks.length) return;
    const blockToCopy = blocks[index];
    if (blockToCopy?.type === "answer-block") return;
    const duplicatedBlock = {
      ...JSON.parse(JSON.stringify(blockToCopy)),
      id: `block-${Date.now()}`,
    };
    const updatedBlocks = [
      ...blocks.slice(0, index + 1),
      duplicatedBlock,
      ...blocks.slice(index + 1),
    ];
    setBlocks(updatedBlocks);
    pushHistory(postData, updatedBlocks);
    setSelectedBlockIndex(index + 1);
  };

  const handleUpdateBlock = (index, updatedBlock) => {
    if (index < 0 || index >= blocks.length) return;
    if (isSameSnapshot(blocks[index], updatedBlock)) return;
    const updatedBlocks = blocks.map((b, i) => (i === index ? updatedBlock : b));
    setBlocks(updatedBlocks);
    pushHistory(postData, updatedBlocks);
  };

  const handleDeleteBlock = (index) => {
    const removed = blocks[index];
    const updatedBlocks = blocks.filter((_, i) => i !== index);
    const hasRemainingSummary = updatedBlocks.some((b) => b?.type === "answer-block");
    const nextPost =
      removed?.type === "answer-block" && !hasRemainingSummary
        ? { ...postData, hasAnswerBlock: false }
        : postData;
    if (nextPost !== postData) setPostData(nextPost);
    setBlocks(updatedBlocks);
    pushHistory(nextPost, updatedBlocks);
    if (selectedBlockIndex === index) {
      setSelectedBlockIndex(null);
    } else if (selectedBlockIndex > index) {
      setSelectedBlockIndex(selectedBlockIndex - 1);
    }
  };

  const handleMoveUp = (index) => {
    if (index === 0) return;
    const updated = [...blocks];
    const temp = updated[index];
    updated[index] = updated[index - 1];
    updated[index - 1] = temp;
    setBlocks(updated);
    pushHistory(postData, updated);
  };

  const handleMoveDown = (index) => {
    if (index === blocks.length - 1) return;
    const updated = [...blocks];
    const temp = updated[index];
    updated[index] = updated[index + 1];
    updated[index + 1] = temp;
    setBlocks(updated);
    pushHistory(postData, updated);
  };

  const handleReorderBlock = (fromIndex, toIndex) => {
    if (
      fromIndex === null ||
      fromIndex === undefined ||
      toIndex === null ||
      toIndex === undefined ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      fromIndex >= blocks.length ||
      toIndex < 0 ||
      toIndex >= blocks.length
    ) {
      return;
    }
    const updated = [...blocks];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setBlocks(updated);
    pushHistory(postData, updated);
    if (selectedBlockIndex === fromIndex) {
      setSelectedBlockIndex(toIndex);
    } else if (selectedBlockIndex !== null) {
      if (fromIndex < selectedBlockIndex && toIndex >= selectedBlockIndex) {
        setSelectedBlockIndex(selectedBlockIndex - 1);
      } else if (fromIndex > selectedBlockIndex && toIndex <= selectedBlockIndex) {
        setSelectedBlockIndex(selectedBlockIndex + 1);
      }
    }
  };

  const handleToggleStatus = () => {
    const nextStatus = postData.status === "Published" ? "Draft" : "Published";
    handlePostDataChange({
      status: nextStatus,
      visibility: nextStatus === "Published" ? "visible" : "hidden",
    });
  };

  const scheduling = postData.visibility === "hidden" && postData.setVisibilityDate;
  const cancelling = postData.visibility === "hidden" && !scheduling && Boolean(initialPost?.scheduledAt);
  const hiding = postData.visibility === "hidden" && initialPost?.status === "Published";
  const handleSave = async (overridePatch = null) => {
    if (isSaving) return null;
    setIsSaving(true);
    try {
      const isPlainOverride =
        overridePatch &&
        typeof overridePatch === "object" &&
        !overridePatch.nativeEvent &&
        !overridePatch.currentTarget;
      const effectivePostData = {
        ...postData,
        ...(isPlainOverride ? overridePatch : {}),
        hasFaqSchema: Boolean(getEditorFaqSchema(blocks)),
      };
      const wantsSchedule = effectivePostData.visibility === "hidden" && effectivePostData.setVisibilityDate;
      const scheduledAt = wantsSchedule ? scheduleInstant(effectivePostData) : null;
      if (wantsSchedule && !(Date.parse(scheduledAt) > Date.now())) {
        shopify.toast?.show(t("studio.editor.scheduleFuture"), { isError: true });
        return null;
      }
      const compiledHtml = blocks
        .map((b) => {
          if (b.type === "heading") {
            const tag = b.level || "h2";
            return `<${tag}>${b.html || b.text || ""}</${tag}>`;
          }
          if (b.type === "quote") {
            return `<blockquote>${b.html || b.text || ""}</blockquote>`;
          }
          if (b.type === "list") {
            const tag = b.style === "numbered" ? "ol" : "ul";
            return `<${tag}>${(b.items || [])
              .map((it) => `<li>${typeof it === "string" ? it : it.html || it.text || ""}</li>`)
              .join("")}</${tag}>`;
          }
          if (b.type === "table") {
            const headers = (b.headers || []).map((h) => `<th>${h}</th>`).join("");
            const rowsHtml = (b.data || b.rows || [])
              .map((r) => `<tr>${(r || []).map((c) => `<td>${c}</td>`).join("")}</tr>`)
              .join("");
            return `<table><thead><tr>${headers}</tr></thead><tbody>${rowsHtml}</tbody></table>`;
          }
          if (b.type === "image") {
            const src = b.url || b.imageUrl || "";
            return src
              ? `<figure><img src="${src}" alt="${b.alt || b.imageAlt || ""}" />${b.caption ? `<figcaption>${b.caption}</figcaption>` : ""
              }</figure>`
              : "";
          }
          if (b.type === "image-text") {
            const img = b.imageUrl
              ? `<img src="${b.imageUrl}" alt="${b.imageAlt || ""}" />`
              : "";
            return `<div class="tp-image-text">${img}<div>${b.html || b.text || ""}</div></div>`;
          }
          if (b.type === "image-gallery") {
            const imgs = (b.images || [])
              .map((im) => `<img src="${im.url}" alt="${im.alt || ""}" />`)
              .join("");
            return `<div class="tp-image-gallery">${imgs}</div>`;
          }
          if (b.type === "video") {
            return b.videoUrl
              ? `<div class="tp-video" data-video-url="${b.videoUrl}">${b.title || ""}</div>`
              : "";
          }
          if (b.type === "answer-block") {
            const variantStyle = b.variantStyle || "blog-builder";
            const bgColor = b.bgColor || "#f4f6f8";
            const borderColor = b.borderColor || "#e2e8f0";
            const accentColor = b.accentColor || "#2563eb";
            const titleColor = b.titleColor || "#111827";
            const textColor = b.textColor || "#202223";
            const radius = b.borderRadius ?? 6;
            const padV = b.paddingVertical ?? 14;
            const padH = b.paddingHorizontal ?? 18;
            const fontSize = b.fontSize ?? 15;
            const leftAccent = variantStyle === "left-accent" ? `border-left: 4px solid ${accentColor};` : "";
            const titleHtml =
              b.showTitle !== false
                ? `<div style="font-weight: 700; font-size: 13.5px; color: ${titleColor}; margin-bottom: 6px;">${b.title || "Direct Answer Summary"}</div>`
                : "";
            return `<div class="tp-answer-block geo-answer-block" data-placement="${b.placement === "section" ? "section" : "intro"}" style="display: block; background: ${bgColor}; border: 1px solid ${borderColor}; ${leftAccent} padding: ${padV}px ${padH}px; border-radius: ${radius}px; margin: 16px 0; font-size: ${fontSize}px; line-height: 1.6; color: ${textColor};">${titleHtml}<p style="margin: 0; color: ${textColor};">${b.text || ""}</p></div>`;
          }
          if (b.type === "product" || b.type === "product-card") {
            return `<div class="product-card" data-product-handle="${b.productHandle || ""}"><h3>${b.title || "Product"
              }</h3><p>${b.price || ""}</p></div>`;
          }
          if (b.type === "collection" || b.type === "collection-card") {
            return `<div class="collection-card" data-collection-handle="${b.collectionHandle || ""
              }"><h3>${b.title || "Collection"}</h3><p>${b.description || ""}</p></div>`;
          }
          if (b.type === "product-grid") {
            const items = (b.products || [])
              .map((p) => `<div class="product-grid-item"><h4>${p.title}</h4><p>${p.price || ""}</p></div>`)
              .join("");
            return `<div class="product-grid"><h3>${b.title || "Featured Products"}</h3>${items}</div>`;
          }
          if (b.type === "button") {
            return `<p><a href="${b.url || "#"}" class="tp-btn"${b.nofollow ? ' rel="nofollow"' : ""
              }${b.openInNewTab ? ' target="_blank"' : ""}>${b.buttonLabel || b.text || "Shop now"}</a></p>`;
          }
          if (b.type === "custom-html") {
            return b.html || b.code || "";
          }
          if (b.type === "faq" || b.type === "faq-accordion") {
            const faqItems =
              Array.isArray(b.items) && b.items.length > 0
                ? b.items
                : [{ question: b.question || "", answer: b.answer || "" }];
            const faqBaseId = b.id || `faq-${Date.now()}`;
            const faqHtml = faqItems
              .map((it, idx) => {
                const itemUid = `${faqBaseId}_faq_${idx}`;
                const qHtml = it.questionHtml || it.question || "";
                const aRaw = it.answerHtml || it.answer || "";
                const aHtml = /<(p|div|ul|ol|blockquote)\b/i.test(aRaw) ? aRaw : `<p>${aRaw}</p>`;
                return `<div class="tptb-faq-item ${idx === 0 ? "active" : ""}" id="${itemUid}" style="background-color: ${b.bgColor || "#ffffff"}; border: 1px solid ${b.borderColor || "#e5e7eb"}; border-radius: 10px; overflow: hidden;">
  <div class="tptb-faq-question" onclick="window.tptToggleFaq('${itemUid}')" style="display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; cursor: pointer; font-weight: 600; font-size: 16px; color: ${b.questionColor || "#111827"};">
    <span class="tptb-faq-question-text">${qHtml}</span>
    <svg class="tptb-faq-icon" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
  </div>
  <div class="tptb-faq-answer"><div class="tptb-faq-answer-inner"><div class="tptb-faq-answer-content" style="padding: 4px 20px 16px; border-top: 1px solid #f3f4f6; font-size: 15px; line-height: 1.65; color: ${b.answerColor || "#374151"};">${aHtml}</div></div></div>
</div>`;
              })
              .join("\n");
            return `<div class="spb-item type_faq_accordion"><div class="tptb-faq-accordion" id="faq-accordion-${faqBaseId}" style="width: 100%; margin: 12px 0;"><div class="tptb-faq-list" style="display: flex; flex-direction: column; gap: 12px;">${faqHtml}</div></div><style>.tptb-faq-answer{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .3s cubic-bezier(.4,0,.2,1),opacity .25s ease}.tptb-faq-item.active .tptb-faq-answer{grid-template-rows:1fr;opacity:1}.tptb-faq-answer-inner{overflow:hidden}.tptb-faq-item.active .tptb-faq-icon{transform:rotate(180deg)}.tptb-faq-icon{transition:transform .3s ease}</style><script>if(!window.tptToggleFaq){window.tptToggleFaq=function(id){var el=document.getElementById(id);if(el)el.classList.toggle('active');};}</script></div>`;
          }
          if (b.type === "callout") {
            return `<div class="callout-box"><strong>${b.title}</strong><p>${b.text}</p></div>`;
          }
          if (b.type === "fact-highlight") {
            return `<div class="fact-highlight-card"><h4>${b.headerTitle || "FACT HIGHLIGHT"}</h4><p>${b.html || b.text || ""
              }</p></div>`;
          }
          if (b.type === "company-hero") {
            return `<div class="company-hero"><h2>${b.title || ""}</h2><p>${b.tagline || ""
              }</p></div>`;
          }
          if (b.type === "contact-grid") {
            return `<div class="contact-grid"><h3>${b.title || ""}</h3>${(b.channels || [])
              .map((c) => `<div><strong>${c.label}:</strong> ${c.value}</div>`)
              .join("")}</div>`;
          }
          if (b.type === "social-strip") {
            return `<div class="social-strip">${(b.channels || [])
              .map((c) => `<a href="${c.url || "#"}">${c.name || c.platform}</a>`)
              .join(" ")}</div>`;
          }
          return `<p>${b.html || b.text || ""}</p>`;
        })
        .filter(Boolean)
        .join("\n");

      const outlineSections = blocks
        .filter((b) => b.type === "heading")
        .map((b, i) => ({
          id: String(i + 1),
          level: b.level || "h2",
          title: b.title || b.text,
        }));

      const savedPost = {
        ...initialPost,
        ...effectivePostData,
        scheduledAt,
        blocks,
        mode: "scratch",
        isAiGenerated: initialPost?.isAiGenerated ?? false,
        source: effectivePostData?.shopifyArticleId ? "synced" : "database",
        creationMode: "scratch",
        outline: outlineSections.length > 0 ? outlineSections : initialPost?.outline || [],
        bodyHtml: compiledHtml || "<p>This is a sample paragraph</p>",
        lastModified: "Just now",
        isNew: initialPost ? initialPost.isNew : true,
      };

      const persisted = await Promise.resolve(onCompleteSave(savedPost));
      if (!persisted || persisted.localOnly) return null;
      if (persisted.scheduleFailed) {
        // The content may already exist. Retry against the same IDs without losing the requested time.
        setPostData((current) => ({
          ...current, id: persisted.id, shopifyArticleId: persisted.shopifyArticleId,
          shopifyBlogId: persisted.shopifyBlogId, status: persisted.status,
        }));
        setIsDirty(true);
        return null;
      }
      const syncedMeta = persisted
        ? {
            ...(persisted.id ? { id: persisted.id } : {}),
            ...(persisted.shopifyArticleId
              ? { shopifyArticleId: persisted.shopifyArticleId }
              : {}),
            ...(persisted.shopifyBlogId
              ? { shopifyBlogId: persisted.shopifyBlogId }
              : {}),
            ...(persisted.blogHandle ? { blogHandle: persisted.blogHandle } : {}),
            ...(persisted.handle ? { handle: persisted.handle } : {}),
            liveUrl: persisted.liveUrl || "",
            setVisibilityDate: Boolean(persisted.scheduledAt),
            ...(persisted.scheduledAt ? scheduleFields(persisted.scheduledAt) : {}),
            ...(persisted.status
              ? {
                  status: persisted.status,
                  visibility:
                    String(persisted.status).toLowerCase() === "published"
                      ? "visible"
                      : "hidden",
                }
              : {}),
            ...(persisted.bodyHtml ? { bodyHtml: persisted.bodyHtml } : {}),
          }
        : {};

      const nextPostData =
        Object.keys(syncedMeta).length > 0
          ? { ...effectivePostData, ...syncedMeta }
          : effectivePostData;

      setPostData(nextPostData);

      const cleanSnap = cloneSnapshot({ postData: nextPostData, blocks });
      savedStateRef.current = cleanSnap;
      setHistory([cloneSnapshot(cleanSnap)]);
      setHistoryIndex(0);
      setIsDirty(false);
      const feedbackMsg = persisted.scheduledAt ? t("studio.editor.scheduleConfirmed")
        : cancelling ? t("studio.editor.scheduleCancelled") : persisted?.shopifySynced
        ? nextPostData.status === "Published"
          ? "Saved & synced to Shopify"
          : "Saved & synced to Shopify (Hidden)"
        : "Saved successfully";
      setSaveFeedback(feedbackMsg);
      setTimeout(() => {
        setSaveFeedback((prev) => (prev === feedbackMsg ? null : prev));
      }, 3000);
      return persisted || nextPostData;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = () => scheduling || cancelling || hiding
    ? handleSave()
    : handleSave({ status: "Published", visibility: "visible", setVisibilityDate: false });

  const handlePublishPublic = async () => {
    if (isPublishingPublic || isSaving) return;
    setIsPublishingPublic(true);
    try {
      let target = postData;
      const hasMongoId = Boolean(target?.id && /^[0-9a-fA-F]{24}$/.test(target.id));
      if (!hasMongoId || isDirty || initialPost?.localOnly) {
        target = await handleSave();
        if (!target) return;
      }
      const mongoId = target?.id;
      if (!mongoId || !/^[0-9a-fA-F]{24}$/.test(mongoId)) {
        throw new Error("Please save the article to database before publishing to public web.");
      }

      const res = await fetch(`/api/blogs/${mongoId}/publish-public`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.publicUrl || !data.publicPublishedAt) {
        throw new Error(data.message || data.error || "Failed to publish article to public web.");
      }

      onPostPersisted?.({
        id: mongoId,
        publicUrl: data.publicUrl,
        publicPublishedAt: data.publicPublishedAt,
      });
      navigator.clipboard?.writeText?.(data.publicUrl).catch(() => {});
      const msg = t("studio.editor.publicUrlSaved");
      setSaveFeedback(msg);
      setTimeout(() => {
        setSaveFeedback((prev) => (prev === msg ? null : prev));
      }, 6000);
    } catch (err) {
      alert(err.message || "Failed to publish to public web.");
    } finally {
      setIsPublishingPublic(false);
    }
  };

  const handlePreview = async () => {
    const target = isDirty ? (await handleSave()) || postData : postData;
    const isPublished = (target?.status || "").toLowerCase() === "published";
    if (isPublished) {
      const blogHandleSlug = String(
        target?.blogHandle || target?.blogCategory || "news"
      )
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-");
      const storefrontUrl =
        target?.liveUrl ||
        (shopHost && target?.handle
          ? `https://${shopHost}/blogs/${blogHandleSlug}/${target.handle}`
          : "");
      if (storefrontUrl) {
        window.open(storefrontUrl, "_blank", "noopener,noreferrer");
        return;
      }
    }
    const targetId = target?.id || target?.shopifyArticleId;
    if (targetId) {
      window.open(
        `${window.location.origin}/preview/article/${encodeURIComponent(targetId)}${
          shopHost ? `?shop=${encodeURIComponent(shopHost)}` : ""
        }`,
        "_blank",
        "noopener,noreferrer"
      );
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "#ffffff",
        zIndex: 350,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Floating Unsaved Changes / Saved Feedback Contextual Bar */}
      {(isDirty || saveFeedback) && (
        <div
          style={{
            position: "fixed",
            top: "8px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 360,
            backgroundColor: isDirty ? "#000000" : "#15803d",
            color: "#ffffff",
            padding: isDirty ? "4px 6px 4px 16px" : "6px 16px",
            borderRadius: "24px",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            boxShadow: "0 4px 18px rgba(0, 0, 0, 0.35)",
          }}
        >
          <span style={{ fontSize: "13px", fontWeight: "500", color: "#ffffff" }}>
            {isDirty ? t("common.unsavedChanges") : saveFeedback}
          </span>
          {isDirty && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                type="button"
                onClick={handleDiscard}
                disabled={isSaving}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: "600",
                  cursor: "pointer",
                  padding: "4px 10px",
                  borderRadius: "14px",
                }}
              >
                {t("common.discard")}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                style={{
                  backgroundColor: "#ffffff",
                  color: "#000000",
                  border: "none",
                  fontSize: "13px",
                  fontWeight: "700",
                  cursor: isSaving ? "wait" : "pointer",
                  padding: "4px 14px",
                  borderRadius: "14px",
                  opacity: isSaving ? 0.7 : 1,
                }}
              >
                {isSaving ? t("studio.editor.savingPost") : t("common.save")}
              </button>
            </div>
          )}
        </div>
      )}

      <ScratchTopBar
        title={postData.title}
        onTitleChange={(val) => handlePostDataChange({ title: val })}
        status={postData.status}
        onToggleStatus={handleToggleStatus}
        viewport={viewport}
        onViewportChange={setViewport}
        onPreview={handlePreview}
        onSave={() => handleSave()}
        onPublish={handlePublish}
        actionLabel={scheduling ? t(initialPost?.scheduledAt ? "studio.editor.updateSchedule" : "studio.editor.schedule")
          : cancelling ? t("studio.editor.cancelSchedule") : hiding ? t("studio.editor.saveAndSync") : undefined}
        onPublishPublic={handlePublishPublic}
        isSaving={isSaving}
        isPublishingPublic={isPublishingPublic}
        publicUrl={initialPost?.publicUrl || ""}
        onBack={onBack}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <ScratchLeftRail
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab !== "toc" && tab !== "layout") {
              setIsTocSelected(false);
            }
          }}
        />

        {activeTab === "post" && (
          selectedBlockIndex !== null && blocks[selectedBlockIndex] ? (
            <ElementInspectorSidebar
              block={blocks[selectedBlockIndex]}
              postData={postData}
              blocks={blocks}
              onPostDataChange={handlePostDataChange}
              onUpdateBlock={(updated) => handleUpdateBlock(selectedBlockIndex, updated)}
              onBack={() => setSelectedBlockIndex(null)}
              onDeleteBlock={() => handleDeleteBlock(selectedBlockIndex)}
              onDuplicateBlock={() => handleDuplicateBlock(selectedBlockIndex)}
              onOpenLibraryModal={() =>
                openLibraryModalFor({
                  blockIndex: selectedBlockIndex,
                  field: blocks[selectedBlockIndex]?.type === "image" ? "url" : "imageUrl",
                })
              }
              onOpenAiImageModal={() =>
                openAiModalFor({
                  blockIndex: selectedBlockIndex,
                  field: blocks[selectedBlockIndex]?.type === "image" ? "url" : "imageUrl",
                })
              }
            />
          ) : (
            <ScratchSidebarPostSettings
              postData={postData}
              onChange={handlePostDataChange}
              onOpenLibraryModal={() => openLibraryModalFor("featured")}
              onOpenAiImageModal={() => openAiModalFor("featured")}
              isEditMode={Boolean(initialPost)}
            />
          )
        )}

        {activeTab === "elements" && (
          <ScratchSidebarElements
            postData={postData}
            onChange={handlePostDataChange}
            onInsertBlock={handleInsertBlock}
            blocks={blocks}
          />
        )}

        {(activeTab === "toc" || activeTab === "layout") && (
          <ScratchSidebarTableContent
            postData={postData}
            onChange={handlePostDataChange}
            blocks={blocks}
          />
        )}

        {activeTab === "seo" && (
          <ScratchSidebarSeo
            postData={postData}
            blocks={blocks}
            onUpdatePostData={handlePostDataChange}
            onAuditPersisted={handleAuditPersisted}
            onApplyQuickFix={handleApplyQuickFix}
          />
        )}

        {activeTab === "export" && (
          <ScratchSidebarExport
            postData={postData}
            onChange={handlePostDataChange}
            onSave={handleSave}
          />
        )}

        <ScratchCanvas
          postData={postData}
          onPostDataChange={handlePostDataChange}
          blocks={blocks}
          onUpdateBlock={handleUpdateBlock}
          onHydrateBlock={handleHydrateBlock}
          onDeleteBlock={handleDeleteBlock}
          onInsertBlock={handleInsertBlock}
          onDuplicateBlock={handleDuplicateBlock}
          onMoveUp={handleMoveUp}
          onMoveDown={handleMoveDown}
          onReorderBlock={handleReorderBlock}
          onOpenLibraryModal={(target) => openLibraryModalFor(target || "featured")}
          onOpenAiImageModal={(target) => openAiModalFor(target || "featured")}
          viewport={viewport}
          selectedBlockIndex={selectedBlockIndex}
          isTocSelected={isTocSelected}
          onSelectToc={() => {
            setSelectedBlockIndex(null);
            setIsTocSelected(true);
            setActiveTab("toc");
          }}
          onSelectBlock={(idx) => {
            setSelectedBlockIndex(idx);
            setIsTocSelected(false);
            if (idx !== null) {
              setActiveTab("post");
            }
          }}
        />
      </div>

      <ScratchImageLibraryModal
        open={isLibraryModalOpen}
        onClose={() => setIsLibraryModalOpen(false)}
        onSelectImage={handleSelectImageFromModal}
        isAiMode={false}
      />

      <ScratchImageLibraryModal
        open={isAiImageModalOpen}
        onClose={() => setIsAiImageModalOpen(false)}
        onSelectImage={handleSelectImageFromModal}
        isAiMode={true}
        postTitle={postData.title}
        featuredImagePrompt={postData.featuredImagePrompt}
        imageAltText={postData.imageAlt}
        currentImageUrl={postData.featuredImage}
      />
    </div>
  );
}

export default ScratchBuilderView;
