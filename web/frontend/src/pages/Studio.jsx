import { useState, useMemo, useEffect } from "react";
import { useI18n } from "../i18n/I18nContext";
import { articleKeywords } from "../../../shared/articleKeywords.js";
import { futurePublication } from "../../../shared/articleSchedule.js";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Page,
  BlockStack,
  InlineStack,
  Text,
  Button,
  Card,
  Modal,
  Select,
  Banner,
} from "@shopify/polaris";
import { useAppBridge } from "@shopify/app-bridge-react";
import {
  StudioHeader,
  StudioTableSubNav,
  StudioTable,
  StudioPagination,
  StudioTableSkeleton,
  CreatePostTypeModal,
  AiGeneratorSetupView,
  ScratchBuilderView,
} from "../components/studio";

export default function Studio() {
  const shopify = useAppBridge();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const incomingBrief = location.state?.brief;
  const dashboardPost = location.state?.dashboardPost;

  const [viewMode, setViewMode] = useState(incomingBrief ? "ai-setup" : "list");

  useEffect(() => {
    if (incomingBrief) {
      setViewMode("ai-setup");
    }
  }, [incomingBrief]);

  const [posts, setPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [authWarning, setAuthWarning] = useState(null);
  const [dataSource, setDataSource] = useState("");
  const [shopHost, setShopHost] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const fetchBlogs = async (retryCount = 0) => {
    setIsLoading(true);
    setLoadError(null);
    setAuthWarning(null);
    try {
      const res = await fetch(dashboardPost
        ? `/api/blogs/${encodeURIComponent(dashboardPost.id)}`
        : "/api/blogs?limit=250");
      const rawText = await res.text();
      let data = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }
      if (!data && retryCount < 2) {
        await new Promise((r) => setTimeout(r, 1200));
        return fetchBlogs(retryCount + 1);
      }
      if (!res.ok) {
        throw new Error(data?.message || `HTTP ${res.status} — Server đang khởi động lại, vui lòng thử lại.`);
      }
      if (!data) {
        throw new Error("Server phản hồi rỗng (có thể backend đang khởi động lại). Vui lòng bấm Retry.");
      }
      const list = dashboardPost ? [data.blog] : Array.isArray(data.blogs) ? data.blogs : [];
      const mappedPosts = list.map((b) => ({
        id: b._id || b.id,
        shopifyArticleId: b.shopifyArticleId || null,
        shopifyBlogId: b.shopifyBlogId || null,
        blogCategory: b.blogCategory || "News",
        blogHandle: b.blogHandle || "news",
        handle: b.handle || b.slug || "",
        title: b.title || "Untitled Article",
        seoTitle: b.metaTitle || b.title || "",
        metaDescription: b.metaDescription || "",
        excerpt: b.excerpt || "",
        tags: b.tags || (Array.isArray(b.keywords) ? b.keywords.join(", ") : ""),
        scheduledAt: futurePublication(b),
        status: b.status === "published" ? "Published" : futurePublication(b) ? "Scheduled" : "Draft",
        visibility: b.status === "published" ? "visible" : "hidden",
        language: b.language || "",
        author: b.author || "Default (Store Default)",
        authorId: b.authorId || null,
        authorProfile: b.authorProfile || null,
        keyword: articleKeywords(b.keywords).join(", "),
        lastModified: new Date(b.updatedAt || b.createdAt || Date.now()).toLocaleDateString(),
        bodyHtml: b.bodyHtml || b.content || "",
        blocks: b.blocks || [],
        outline: b.outline || [],
        seoScore: typeof b.seoScore === "number" ? b.seoScore : null,
        geoScore: typeof b.geoScore === "number" ? b.geoScore : null,
        lastAudit: b.lastAudit || null,
        lastAuditedAt: b.lastAuditedAt || null,
        liveUrl: b.liveUrl || "",
        publicUrl: b.publicUrl || "",
        publicPublishedAt: b.publicPublishedAt || null,
        featuredImage: b.featuredImage || null,
        imageAlt: b.imageAlt || "",
        internalLinks: b.internalLinks || [],
        sameAs: b.sameAs || [],
        enableArticleSchema: b.enableArticleSchema ?? true,
        enableBreadcrumbSchema: Boolean(b.enableBreadcrumbSchema),
        enableSiteNameSchema: Boolean(b.enableSiteNameSchema),
        enableOrgSchema: Boolean(b.enableOrgSchema),
        enableOgTags: Boolean(b.enableOgTags),
        hasFaqSchema: Boolean(b.hasFaqSchema),
        hasAnswerBlock: Boolean(b.hasAnswerBlock),
        tableOfContents: b.tableOfContents || null,
        socialShare: b.socialShare || null,
        lastSyncedAt: b.lastSyncedAt || null,
        createdAt: b.createdAt || null,
        updatedAt: b.updatedAt || null,
        isAiGenerated: b.aiGenerated ?? false,
        source: b.source || data.source || "database",
      }));
      if (dashboardPost) {
        const published = dashboardPost.state !== "draft";
        const target = {
          ...mappedPosts[0],
          liveUrl: dashboardPost.liveUrl || "",
          scheduledAt: dashboardPost.scheduledAt || null,
          status: published ? "Published" : dashboardPost.scheduledAt ? "Scheduled" : "Draft",
          visibility: published ? "visible" : "hidden",
        };
        setEditingScratchPost(target);
        setViewMode("scratch-builder");
      }
      setPosts(mappedPosts);
      setDataSource(data.source || "");
      setShopHost(data.primaryHost || "");
      setAuthWarning(data.authWarning || null);
    } catch (err) {
      console.error("Failed to load articles from Shopify GraphQL / MongoDB:", err);
      setLoadError(err.message || "Failed to load articles.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBlogs();
  }, []);

  const [isTypeModalOpen, setIsTypeModalOpen] = useState(location.state?.createPost === true);
  const [editingScratchPost, setEditingScratchPost] = useState(null);
  const [editorInitialTab, setEditorInitialTab] = useState(
    dashboardPost && !dashboardPost.edit && dashboardPost.state !== "draft" ? "seo" : "post"
  );
  const [isBulkAuthorModalOpen, setIsBulkAuthorModalOpen] = useState(false);
  const [bulkAuthorOption, setBulkAuthorOption] = useState("default");
  const [savedAuthors, setSavedAuthors] = useState([]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (selectedStatus !== "all") {
        if (selectedStatus === "published" && post.status.toLowerCase() !== "published") {
          return false;
        }
        if (selectedStatus === "drafts" && post.status.toLowerCase() !== "draft") {
          return false;
        }
        if (selectedStatus === "scheduled" && post.status.toLowerCase() !== "scheduled") {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchTitle = post.title.toLowerCase().includes(query);
        const matchAuthor = (post.author || "").toLowerCase().includes(query);
        const matchKeyword = (post.keyword || "").toLowerCase().includes(query);
        if (!matchTitle && !matchAuthor && !matchKeyword) {
          return false;
        }
      }

      return true;
    });
  }, [posts, selectedStatus, searchQuery]);

  const totalPages = Math.ceil(filteredPosts.length / pageSize) || 1;
  const paginatedPosts = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredPosts.slice(startIndex, startIndex + pageSize);
  }, [filteredPosts, currentPage, pageSize]);

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleToggleSelectAll = () => {
    const visibleIds = paginatedPosts.map((p) => p.id);
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleBulkPublish = () => {
    if (selectedIds.length === 0) return;
    setPosts((prev) =>
      prev.map((p) => (selectedIds.includes(p.id) ? { ...p, status: "Published" } : p))
    );
    shopify.toast?.show(`Published ${selectedIds.length} article(s)`);
    setSelectedIds([]);
  };

  const handleBulkUnpublish = () => {
    if (selectedIds.length === 0) return;
    setPosts((prev) =>
      prev.map((p) => (selectedIds.includes(p.id) ? { ...p, status: "Draft" } : p))
    );
    shopify.toast?.show(`Unpublished ${selectedIds.length} article(s)`);
    setSelectedIds([]);
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    setPosts((prev) => prev.filter((p) => !selectedIds.includes(p.id)));
    shopify.toast?.show(`Deleted ${count} article(s)`);
    setSelectedIds([]);
  };

  const handleOpenBulkAuthor = () => {
    setBulkAuthorOption("default");
    setIsBulkAuthorModalOpen(true);
    fetch("/api/authors")
      .then((r) => (r.ok ? r.json() : { authors: [] }))
      .then((data) => {
        if (Array.isArray(data?.authors)) setSavedAuthors(data.authors);
      })
      .catch(() => {});
  };

  const handleSaveBulkAuthor = () => {
    const matched = bulkAuthorOption.startsWith("profile:")
      ? savedAuthors.find(
          (a) => String(a.id || a._id) === bulkAuthorOption.slice("profile:".length)
        )
      : null;

    const finalAuthor = matched ? matched.name : "Default (Store Default)";
    const finalAuthorId = matched ? matched.id || matched._id : null;
    const finalAuthorProfile = matched
      ? {
          name: matched.name,
          jobTitle: matched.jobTitle || "",
          profileUrl: matched.profileUrl || "",
          sameAs: matched.sameAs || [],
          knowsAbout: matched.knowsAbout || [],
          shortBio: matched.shortBio || "",
          avatarUrl: matched.avatarUrl || "",
          alumniOf: matched.alumniOf || "",
        }
      : null;

    setPosts((prev) =>
      prev.map((p) =>
        selectedIds.includes(p.id)
          ? {
              ...p,
              author: finalAuthor,
              authorId: finalAuthorId,
              authorProfile: finalAuthorProfile,
            }
          : p
      )
    );
    shopify.toast?.show(`Updated author for ${selectedIds.length} article(s)`);
    setIsBulkAuthorModalOpen(false);
    setSelectedIds([]);
  };

  const persistBlogPost = async (postToSave) => {
    const isMongoId = postToSave.id && /^[0-9a-fA-F]{24}$/.test(postToSave.id);
    const isShopifyGid =
      postToSave.id && String(postToSave.id).startsWith("gid://shopify/Article/");
    const url =
      isMongoId || isShopifyGid
        ? `/api/blogs/${encodeURIComponent(postToSave.id)}`
        : "/api/blogs";
    const method = isMongoId || isShopifyGid ? "PUT" : "POST";

    const normalizedStatus =
      (postToSave.status || "Draft").toLowerCase() === "published"
        ? "published"
        : "draft";

    const payload = {
      title: postToSave.title || "Untitled Blog Post",
      content: postToSave.bodyHtml || "<p>Content</p>",
      bodyHtml: postToSave.bodyHtml || "",
      keywords: articleKeywords(postToSave.keyword),
      tags: postToSave.tags || "",
      metaTitle: postToSave.seoTitle || postToSave.title,
      metaDescription: postToSave.metaDescription || "",
      status: normalizedStatus,
      scheduledAt: postToSave.scheduledAt ?? null,
      language: postToSave.language || "en",
      liveUrl: postToSave.liveUrl || null,
      shopifyArticleId: postToSave.shopifyArticleId || null,
      shopifyBlogId: postToSave.shopifyBlogId || null,
      aiGenerated: Boolean(postToSave.isAiGenerated),
      blocks: postToSave.blocks || [],
      outline: postToSave.outline || [],
      author: postToSave.author || "Default (Store Default)",
      authorId: postToSave.authorId || null,
      authorProfile: postToSave.authorProfile || null,
      featuredImage: postToSave.featuredImage || null,
      imageAlt: postToSave.imageAlt || "",
      excerpt: postToSave.excerpt || "",
      handle: postToSave.handle || "",
      ...(postToSave.handle ? { slug: postToSave.handle } : {}),
      blogCategory: postToSave.blogCategory || "News",
      blogHandle: postToSave.blogHandle || "news",
      internalLinks: postToSave.internalLinks || [],
      sameAs: postToSave.sameAs || [],
      enableArticleSchema: postToSave.enableArticleSchema ?? true,
      enableBreadcrumbSchema: Boolean(postToSave.enableBreadcrumbSchema),
      enableSiteNameSchema: Boolean(postToSave.enableSiteNameSchema),
      enableOrgSchema: Boolean(postToSave.enableOrgSchema),
      enableOgTags: Boolean(postToSave.enableOgTags),
      hasFaqSchema: Boolean(postToSave.hasFaqSchema),
      hasAnswerBlock: Boolean(postToSave.hasAnswerBlock),
      tableOfContents: postToSave.tableOfContents || null,
      socialShare: postToSave.socialShare || null,
      createRedirect: Boolean(postToSave.shopifyArticleId),
    };

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const resData = await res.json();
    if (!res.ok || !resData.blog) {
      throw new Error(resData.message || "Failed to persist blog to database");
    }

    const scheduledAt = futurePublication(resData.blog);
    const nextStatus = resData.blog.status === "published" ? "Published" : scheduledAt ? "Scheduled" : "Draft";
    const changingSchedule = Boolean(postToSave.scheduledAt || editingScratchPost?.scheduledAt);
    const scheduleFailed = changingSchedule && (!resData.shopifySynced ||
      (postToSave.scheduledAt ?? null) !== scheduledAt || resData.blog.status !== normalizedStatus);
    return {
      ...postToSave,
      id: resData.blog._id,
      seoTitle: resData.blog.metaTitle || postToSave.seoTitle,
      seoScore: resData.blog.seoScore ?? null,
      geoScore: resData.blog.geoScore ?? null,
      lastAudit: resData.blog.lastAudit ?? null,
      lastAuditedAt: resData.blog.lastAuditedAt ?? null,
      hasFaqSchema: resData.blog.hasFaqSchema ?? postToSave.hasFaqSchema,
      shopifyArticleId:
        resData.blog.shopifyArticleId || postToSave.shopifyArticleId || null,
      shopifyBlogId:
        resData.blog.shopifyBlogId || postToSave.shopifyBlogId || null,
      blogCategory:
        resData.blog.blogCategory || postToSave.blogCategory || "News",
      blogHandle: resData.blog.blogHandle || postToSave.blogHandle || "news",
      handle: resData.blog.handle || postToSave.handle || "",
      liveUrl: nextStatus === "Published" ? resData.blog.liveUrl || postToSave.liveUrl || "" : "",
      publicUrl: resData.blog.publicUrl || "",
      publicPublishedAt: resData.blog.publicPublishedAt || null,
      localOnly: false,
      status: nextStatus,
      scheduledAt,
      scheduleFailed,
      visibility: nextStatus === "Published" ? "visible" : "hidden",
      bodyHtml:
        resData.blog.bodyHtml || resData.blog.content || postToSave.bodyHtml || "",
      blocks:
        Array.isArray(resData.blog.blocks) && resData.blog.blocks.length > 0
          ? resData.blog.blocks
          : postToSave.blocks,
      isAiGenerated: Boolean(resData.blog.aiGenerated ?? postToSave.isAiGenerated),
      source:
        resData.shopifySynced || resData.blog.shopifyArticleId
          ? "synced"
          : "database",
      shopifySynced: Boolean(resData.shopifySynced),
      shopifyWarning: resData.shopifyWarning || null,
      lastModified: "Just now",
    };
  };

  const openGeneratedDraft = (post) => {
    setPosts((prev) => [post, ...prev.filter((p) => p.id !== post.id)]);
    setSelectedStatus("all");
    setCurrentPage(1);
    setEditingScratchPost(post);
    setEditorInitialTab("seo");
    setViewMode("scratch-builder");
  };

  const handleCompleteAiGeneration = async (newPost) => {
    const draftPost = {
      ...newPost,
      status: "Draft",
      visibility: "hidden",
      isAiGenerated: true,
    };

    try {
      const persistedPost = await persistBlogPost(draftPost);
      openGeneratedDraft(persistedPost);

      const hasSource = draftPost.blocks?.some((b) => b.type === "quote" && b.sourceUrl);
      const saved = persistedPost.shopifySynced
        ? t("studio.editor.aiDraftSynced")
        : t("studio.editor.aiDraftSaved");
      const warning = persistedPost.shopifyWarning ? ` (${persistedPost.shopifyWarning})` : "";
      shopify.toast?.show(saved + warning + (hasSource ? "" : " " + t("studio.editor.noVerifiedQuote")));
      return persistedPost;
    } catch (err) {
      console.error("Failed to save generated AI blog:", err);
      const localDraft = { ...draftPost, localOnly: true };
      openGeneratedDraft(localDraft);
      shopify.toast?.show(t("studio.editor.aiDraftLocalOnly"), { isError: true });
      return localDraft;
    }
  };

  const handleCompleteScratchSave = async (savedPost) => {
    try {
      const persistedPost = await persistBlogPost(savedPost);

      setPosts((prev) => {
        const exists = prev.some(
          (p) => p.id === persistedPost.id || p.id === savedPost.id
        );
        if (exists) {
          return prev.map((p) =>
            p.id === persistedPost.id || p.id === savedPost.id ? persistedPost : p
          );
        }
        return [persistedPost, ...prev];
      });

      setEditingScratchPost(persistedPost);
      if (persistedPost.scheduleFailed) {
        shopify.toast?.show(t("studio.editor.scheduleFailed") + (persistedPost.shopifyWarning ? " " + persistedPost.shopifyWarning : ""), { isError: true });
      } else if (persistedPost.scheduledAt) {
        shopify.toast?.show(t("studio.editor.scheduleConfirmed"));
      } else if (editingScratchPost?.scheduledAt && persistedPost.status === "Draft") {
        shopify.toast?.show(t("studio.editor.scheduleCancelled"));
      } else if (persistedPost.shopifySynced) {
        const syncSuffix =
          persistedPost.status === "Published"
            ? "to Shopify!"
            : "to Shopify (Hidden)!";
        shopify.toast?.show(`Saved & synced "${persistedPost.title}" ${syncSuffix}`);
      } else if (persistedPost.shopifyWarning) {
        shopify.toast?.show(
          `Saved to database (Shopify sync skipped: ${persistedPost.shopifyWarning})`
        );
      } else {
        shopify.toast?.show(`Saved blog "${persistedPost.title}"`);
      }
      return persistedPost;
    } catch (err) {
      console.error("Database save error:", err);
      if (savedPost.scheduledAt || editingScratchPost?.scheduledAt) {
        shopify.toast?.show(t("studio.editor.scheduleFailed") + " " + err.message, { isError: true });
        return null;
      }
      shopify.toast?.show(`Saved blog draft locally`, { isError: true });

      const localDraft = { ...savedPost, localOnly: true };
      setPosts((prev) => {
        const exists = prev.some((p) => p.id === savedPost.id);
        if (exists) {
          return prev.map((p) => (p.id === savedPost.id ? localDraft : p));
        }
        return [localDraft, ...prev];
      });
      setEditingScratchPost(localDraft);
      return localDraft;
    }
  };

  const handleEditPost = (post) => {
    setEditingScratchPost(post);
    setViewMode("scratch-builder");
  };

  const handleViewPost = (post) => {
    const isPublished = (post?.status || "").toLowerCase() === "published";
    if (isPublished) {
      const storefrontUrl =
        post.liveUrl ||
        (shopHost && post.handle
          ? `https://${shopHost}/blogs/${post.blogHandle || "news"}/${post.handle}`
          : "");
      if (!storefrontUrl) {
        shopify.toast?.show("Storefront URL is not available for this article yet.", {
          isError: true,
        });
        return;
      }
      window.open(storefrontUrl, "_blank", "noopener,noreferrer");
      return;
    }

    const previewUrl = `${window.location.origin}/preview/article/${encodeURIComponent(post.id)}${
      shopHost ? `?shop=${encodeURIComponent(shopHost)}` : ""
    }`;
    window.open(previewUrl, "_blank", "noopener,noreferrer");
  };

  const handleDuplicatePost = (post) => {
    const duplicated = {
      ...post,
      id: `post-${Date.now()}`,
      title: `${post.title} (Copy)`,
      scheduledAt: null,
      publicUrl: "",
      publicPublishedAt: null,
      status: "Draft",
      lastModified: "Just now",
      isNew: true,
    };
    setPosts((prev) => [duplicated, ...prev]);
    shopify.toast?.show(`Duplicated "${post.title}"`);
  };

  const handleDeletePost = async (post) => {
    setPosts((prev) => prev.filter((p) => p.id !== post.id));
    setSelectedIds((prev) => prev.filter((id) => id !== post.id));
    if (post.id && /^[0-9a-fA-F]{24}$/.test(post.id)) {
      try {
        await fetch(`/api/blogs/${post.id}`, { method: "DELETE" });
      } catch (e) {
        console.error("Failed to delete blog from database:", e);
      }
    }

    shopify.toast?.show(`Deleted blog "${post.title}"`);
  };

  // Render AI Generator Setup Screen
  if (viewMode === "ai-setup") {
    return (
      <Page>
        <AiGeneratorSetupView
          initialBrief={incomingBrief}
          onBack={() => setViewMode("list")}
          onCompleteGeneration={handleCompleteAiGeneration}
        />
      </Page>
    );
  }

  const handlePostPersistedFromEditor = (patch) => {
    if (!patch) return;
    setEditingScratchPost((prev) => (prev ? { ...prev, ...patch } : prev));
    setPosts((prev) =>
      prev.map((p) => {
        const matchesId =
          (patch.prevId && p.id === patch.prevId) ||
          (patch.id && p.id === patch.id) ||
          (patch.shopifyArticleId && p.shopifyArticleId === patch.shopifyArticleId);
        if (!matchesId) return p;
        return {
          ...p,
          ...(patch.id ? { id: patch.id } : {}),
          ...(Array.isArray(patch.blocks) ? { blocks: patch.blocks } : {}),
          ...(typeof patch.hasFaqSchema === "boolean" ? { hasFaqSchema: patch.hasFaqSchema } : {}),
          ...(typeof patch.title === "string" && patch.title ? { title: patch.title } : {}),
          ...(typeof patch.seoTitle === "string" ? { seoTitle: patch.seoTitle } : {}),
          ...(typeof patch.metaDescription === "string"
            ? { metaDescription: patch.metaDescription }
            : {}),
          ...(typeof patch.handle === "string" && patch.handle ? { handle: patch.handle } : {}),
          ...(typeof patch.author === "string" && patch.author ? { author: patch.author } : {}),
          ...(typeof patch.bodyHtml === "string" && patch.bodyHtml
            ? { bodyHtml: patch.bodyHtml }
            : {}),
          ...(typeof patch.seoScore === "number" ? { seoScore: patch.seoScore } : {}),
          ...(typeof patch.geoScore === "number" ? { geoScore: patch.geoScore } : {}),
          ...(patch.lastAudit ? { lastAudit: patch.lastAudit } : {}),
          ...(patch.liveUrl ? { liveUrl: patch.liveUrl } : {}),
          ...(patch.publicUrl
            ? { publicUrl: patch.publicUrl, publicPublishedAt: patch.publicPublishedAt }
            : {}),
        };
      })
    );
  };

  // Render Scratch Builder Screen
  if (viewMode === "scratch-builder") {
    return (
      <ScratchBuilderView
        initialPost={editingScratchPost}
        initialTab={editorInitialTab}
        shopHost={shopHost}
        onBack={() => {
          if (dashboardPost) return navigate(-1);
          setEditingScratchPost(null);
          setEditorInitialTab("post");
          setViewMode("list");
        }}
        onCompleteSave={handleCompleteScratchSave}
        onPostPersisted={handlePostPersistedFromEditor}
      />
    );
  }

  if (dashboardPost && isLoading) {
    return <Page><StudioTableSkeleton /></Page>;
  }

  if (dashboardPost && loadError) {
    return (
      <Page>
        <Banner tone="critical"
          action={{ content: t("dashboard.retry"), onAction: () => fetchBlogs() }}
          secondaryAction={{ content: t("dashboard.back"), onAction: () => navigate(-1) }}>
          {t("dashboard.detailError")}
        </Banner>
      </Page>
    );
  }
  return (
    <Page>
      <div
        style={{
          width: "100%",
          paddingBottom: "32px",
          position: "relative",
        }}
      >
        <BlockStack gap="400">
          <StudioHeader
            onCreateContent={() => setIsTypeModalOpen(true)}
            onRefresh={fetchBlogs}
            isRefreshing={isLoading}
            dataSource={dataSource}
          />

          {loadError && (
            <Banner
              tone="critical"
              action={{ content: "Retry", onAction: fetchBlogs }}
              onDismiss={() => setLoadError(null)}
            >
              <p>Could not load articles: {loadError}</p>
            </Banner>
          )}

          {authWarning && (
            <Banner
              tone="warning"
              title="Showing development sample articles"
              onDismiss={() => setAuthWarning(null)}
            >
              <p>{authWarning}</p>
            </Banner>
          )}

          {isLoading ? (
            <StudioTableSkeleton rows={6} />
          ) : (
            <div>
              <Card padding="0">
                <BlockStack gap="0">
                  <StudioTableSubNav
                    selectedStatus={selectedStatus}
                    onSelectStatus={(status) => {
                      setSelectedStatus(status);
                      setCurrentPage(1);
                    }}
                    searchQuery={searchQuery}
                    onSearchChange={(val) => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    posts={posts}
                  />

                  <StudioTable
                    posts={paginatedPosts}
                    selectedIds={selectedIds}
                    onToggleSelect={handleToggleSelect}
                    onToggleSelectAll={handleToggleSelectAll}
                    onEditPost={handleEditPost}
                    onViewPost={handleViewPost}
                    onDuplicatePost={handleDuplicatePost}
                    onDeletePost={handleDeletePost}
                    onBulkPublish={handleBulkPublish}
                    onBulkUnpublish={handleBulkUnpublish}
                    onBulkEditAuthor={handleOpenBulkAuthor}
                    onBulkDelete={handleBulkDelete}
                  />
                </BlockStack>
              </Card>

              {/* Pagination directly below card */}
              {filteredPosts.length > 0 && (
                <div style={{ marginTop: "8px" }}>
                  <StudioPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={filteredPosts.length}
                    pageSize={pageSize}
                    onPreviousPage={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    onNextPage={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  />
                </div>
              )}
            </div>
          )}
        </BlockStack>

        <CreatePostTypeModal
          open={isTypeModalOpen}
          onClose={() => setIsTypeModalOpen(false)}
          onSelectAiGenerate={() => {
            setIsTypeModalOpen(false);
            setViewMode("ai-setup");
          }}
          onSelectScratch={() => {
            setEditingScratchPost(null);
            setIsTypeModalOpen(false);
            setViewMode("scratch-builder");
          }}
        />

        <Modal
          open={isBulkAuthorModalOpen}
          onClose={() => setIsBulkAuthorModalOpen(false)}
          title={`Edit author for ${selectedIds.length} article(s)`}
          primaryAction={{
            content: "Save",
            onAction: handleSaveBulkAuthor,
          }}
          secondaryActions={[
            {
              content: "Cancel",
              onAction: () => setIsBulkAuthorModalOpen(false),
            },
          ]}
        >
          <Modal.Section>
            <BlockStack gap="300">
              <Select
                label="Author"
                labelAction={{
                  content: "Manage Authors",
                  onAction: () => {
                    setIsBulkAuthorModalOpen(false);
                    navigate("/authors");
                  },
                }}
                options={[
                  { label: "Default (Store Default)", value: "default" },
                  ...savedAuthors.map((a) => ({
                    label: a.jobTitle
                      ? `${a.name} — ${a.jobTitle}`
                      : a.name,
                    value: `profile:${String(a.id || a._id)}`,
                  })),
                ]}
                value={bulkAuthorOption}
                onChange={(val) => setBulkAuthorOption(val)}
              />
              {savedAuthors.length === 0 && (
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="span" variant="bodyXs" tone="subdued">
                    Create verified authors first in the Authors tab.
                  </Text>
                  <Button
                    size="micro"
                    variant="plain"
                    onClick={() => {
                      setIsBulkAuthorModalOpen(false);
                      navigate("/authors");
                    }}
                  >
                    Go to Authors →
                  </Button>
                </InlineStack>
              )}
            </BlockStack>
          </Modal.Section>
        </Modal>
      </div>
    </Page>
  );
}

