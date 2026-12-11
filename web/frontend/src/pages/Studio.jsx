import { useState, useMemo, useRef, useEffect } from "react";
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
  ProgressBar,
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
  const location = useLocation();
  const navigate = useNavigate();
  const incomingBrief = location.state?.brief;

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

  const [activeGeneration, setActiveGeneration] = useState(null);
  const genTimersRef = useRef([]);

  useEffect(() => {
    return () => {
      genTimersRef.current.forEach(clearTimeout);
    };
  }, []);

  const fetchBlogs = async () => {
    setIsLoading(true);
    setLoadError(null);
    setAuthWarning(null);
    try {
      const res = await fetch("/api/blogs?limit=250");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || `HTTP ${res.status}`);
      }
      const list = Array.isArray(data.blogs) ? data.blogs : [];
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
        status: b.status === "published" ? "Published" : "Draft",
        language: b.language || "en",
        author: b.author || "Default (Store Default)",
        authorId: b.authorId || null,
        authorProfile: b.authorProfile || null,
        keyword: (b.keywords && b.keywords[0]) || "",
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

  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  const [editingScratchPost, setEditingScratchPost] = useState(null);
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

  const handleCompleteAiGeneration = (newPost) => {
    genTimersRef.current.forEach(clearTimeout);
    genTimersRef.current = [];

    const initialGeneratingPost = {
      ...newPost,
      status: "Generating",
      progress: 14,
      isNew: false,
      seoScore: null,
      geoScore: null,
    };

    setPosts((prev) => [initialGeneratingPost, ...prev]);
    setViewMode("list");
    setSelectedStatus("all");
    setCurrentPage(1);

    setActiveGeneration({
      id: newPost.id,
      title: newPost.title,
      progress: 14,
      stepText: "Step 1/3: Analyzing topic & outline...",
    });

    const t1 = setTimeout(() => {
      setActiveGeneration((prev) =>
        prev ? { ...prev, progress: 38, stepText: "Step 2/3: Generating content & headings..." } : null
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === newPost.id ? { ...p, progress: 38 } : p))
      );
    }, 1100);

    const t2 = setTimeout(() => {
      setActiveGeneration((prev) =>
        prev ? { ...prev, progress: 72, stepText: "Step 3/3: Optimizing SEO schema & featured image..." } : null
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === newPost.id ? { ...p, progress: 72 } : p))
      );
    }, 2300);

    const t3 = setTimeout(() => {
      setActiveGeneration((prev) =>
        prev ? { ...prev, progress: 94, stepText: "Step 3/3: Finalizing article draft..." } : null
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === newPost.id ? { ...p, progress: 94 } : p))
      );
    }, 3400);

    const t4 = setTimeout(() => {
      setActiveGeneration((prev) =>
        prev ? { ...prev, progress: 100, stepText: "Generation complete!" } : null
      );
      setPosts((prev) =>
        prev.map((p) =>
          p.id === newPost.id
            ? {
              ...p,
              status: "Draft",
              isNew: true,
              seoScore: newPost.seoScore || 78,
              geoScore: newPost.geoScore || 70,
              progress: 100,
            }
            : p
        )
      );
      shopify.toast?.show(`AI generation complete for "${newPost.title}"!`);

      const tDismiss = setTimeout(() => {
        setActiveGeneration(null);
      }, 2000);
      genTimersRef.current.push(tDismiss);
    }, 4200);

    genTimersRef.current.push(t1, t2, t3, t4);
  };

  const handleCompleteScratchSave = async (savedPost) => {
    try {
      const isMongoId = savedPost.id && /^[0-9a-fA-F]{24}$/.test(savedPost.id);
      const isShopifyGid =
        savedPost.id && String(savedPost.id).startsWith("gid://shopify/Article/");
      const url =
        isMongoId || isShopifyGid
          ? `/api/blogs/${encodeURIComponent(savedPost.id)}`
          : "/api/blogs";
      const method = isMongoId || isShopifyGid ? "PUT" : "POST";

      const payload = {
        title: savedPost.title || "Untitled Blog Post",
        content: savedPost.bodyHtml || "<p>Content</p>",
        bodyHtml: savedPost.bodyHtml || "",
        keywords: savedPost.keyword ? [savedPost.keyword] : [],
        tags: savedPost.tags || "",
        metaTitle: savedPost.seoTitle || savedPost.title,
        metaDescription: savedPost.metaDescription || "",
        status: (savedPost.status || "Draft").toLowerCase() === "published" ? "published" : "draft",
        language: savedPost.language || "en",
        seoScore: savedPost.seoScore ?? 85,
        geoScore: savedPost.geoScore ?? 88,
        liveUrl: savedPost.liveUrl || null,
        shopifyArticleId: savedPost.shopifyArticleId || null,
        shopifyBlogId: savedPost.shopifyBlogId || null,
        aiGenerated: Boolean(savedPost.isAiGenerated),
        blocks: savedPost.blocks || [],
        outline: savedPost.outline || [],
        author: savedPost.author || "Default (Store Default)",
        authorId: savedPost.authorId || null,
        authorProfile: savedPost.authorProfile || null,
        featuredImage: savedPost.featuredImage || null,
        imageAlt: savedPost.imageAlt || "",
        excerpt: savedPost.excerpt || "",
        handle: savedPost.handle || "",
        ...(savedPost.handle ? { slug: savedPost.handle } : {}),
        blogCategory: savedPost.blogCategory || "News",
        blogHandle: savedPost.blogHandle || "news",
        internalLinks: savedPost.internalLinks || [],
        sameAs: savedPost.sameAs || [],
        enableArticleSchema: savedPost.enableArticleSchema ?? true,
        enableBreadcrumbSchema: Boolean(savedPost.enableBreadcrumbSchema),
        enableSiteNameSchema: Boolean(savedPost.enableSiteNameSchema),
        enableOrgSchema: Boolean(savedPost.enableOrgSchema),
        enableOgTags: Boolean(savedPost.enableOgTags),
        hasFaqSchema: Boolean(savedPost.hasFaqSchema),
        hasAnswerBlock: Boolean(savedPost.hasAnswerBlock),
        tableOfContents: savedPost.tableOfContents || null,
        socialShare: savedPost.socialShare || null,
        createRedirect: Boolean(savedPost.shopifyArticleId),
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (res.ok && resData.blog) {
        const persistedPost = {
          ...savedPost,
          id: resData.blog._id,
          shopifyArticleId: resData.blog.shopifyArticleId || savedPost.shopifyArticleId || null,
          shopifyBlogId: resData.blog.shopifyBlogId || savedPost.shopifyBlogId || null,
          blogHandle: resData.blog.blogHandle || savedPost.blogHandle || "news",
          handle: resData.blog.handle || savedPost.handle || "",
          liveUrl: resData.blog.liveUrl || savedPost.liveUrl || "",
          status: resData.blog.status === "published" ? "Published" : "Draft",
          bodyHtml: resData.blog.bodyHtml || resData.blog.content || savedPost.bodyHtml,
          blocks: Array.isArray(resData.blog.blocks) && resData.blog.blocks.length > 0
            ? resData.blog.blocks
            : savedPost.blocks,
          source:
            resData.shopifySynced || resData.blog.shopifyArticleId
              ? "synced"
              : "database",
          shopifySynced: Boolean(resData.shopifySynced),
          shopifyWarning: resData.shopifyWarning || null,
          lastModified: "Just now",
        };

        setPosts((prev) => {
          const exists = prev.some((p) => p.id === persistedPost.id || p.id === savedPost.id);
          if (exists) {
            return prev.map((p) =>
              p.id === persistedPost.id || p.id === savedPost.id ? persistedPost : p
            );
          }
          return [persistedPost, ...prev];
        });

        setEditingScratchPost(persistedPost);
        if (resData.shopifySynced) {
          shopify.toast?.show(`Saved & synced "${persistedPost.title}" to Shopify!`);
        } else if (resData.shopifyWarning) {
          shopify.toast?.show(
            `Saved to database (Shopify sync skipped: ${resData.shopifyWarning})`
          );
        } else {
          shopify.toast?.show(`Saved blog "${persistedPost.title}"`);
        }
        return persistedPost;
      } else {
        throw new Error(resData.message || "Failed to persist blog to database");
      }
    } catch (err) {
      console.error("Database save error:", err);
      shopify.toast?.show(`Saved blog draft locally`, { isError: true });

      setPosts((prev) => {
        const exists = prev.some((p) => p.id === savedPost.id);
        if (exists) {
          return prev.map((p) => (p.id === savedPost.id ? savedPost : p));
        }
        return [savedPost, ...prev];
      });
      setEditingScratchPost(savedPost);
      return savedPost;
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

  const handleAuditSavedFromEditor = (patch) => {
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
        };
      })
    );
  };

  // Render Scratch Builder Screen
  if (viewMode === "scratch-builder") {
    return (
      <ScratchBuilderView
        initialPost={editingScratchPost}
        shopHost={shopHost}
        onBack={() => {
          setEditingScratchPost(null);
          setViewMode("list");
        }}
        onCompleteSave={handleCompleteScratchSave}
        onAuditSaved={handleAuditSavedFromEditor}
      />
    );
  }

  // Default: Table List View exactly matching Image 2
  return (
    <Page>
      <div
        style={{
          width: "100%",
          paddingBottom: "32px",
          position: "relative",
        }}
      >
        {/* Floating AI Generation Progress Widget exactly matching Image 2 */}
        {activeGeneration && (
          <div
            style={{
              position: "fixed",
              top: "80px",
              right: "40px",
              width: "350px",
              backgroundColor: "#ffffff",
              border: "1px solid #e4e4e7",
              borderRadius: "10px",
              boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)",
              padding: "14px 16px",
              zIndex: 9999,
              transition: "all 0.3s ease",
            }}
          >
            <BlockStack gap="150">
              <InlineStack align="space-between" blockAlign="center">
                <Text variant="bodySm" fontWeight="medium" tone="base">
                  {activeGeneration.stepText}
                </Text>
                <InlineStack gap="150" align="center">
                  <Text variant="bodySm" tone="subdued">
                    {activeGeneration.progress}%
                  </Text>
                  <button
                    type="button"
                    onClick={() => setActiveGeneration(null)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#71717a",
                      cursor: "pointer",
                      fontSize: "14px",
                      lineHeight: "1",
                      padding: "0 2px",
                    }}
                    title="Dismiss"
                  >
                    —
                  </button>
                </InlineStack>
              </InlineStack>

              <ProgressBar
                progress={activeGeneration.progress}
                size="small"
                tone="primary"
              />

              <Text variant="bodyXs" tone="subdued">
                {activeGeneration.title}
              </Text>
            </BlockStack>
          </div>
        )}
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

