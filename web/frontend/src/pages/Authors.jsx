import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  InlineStack,
  InlineGrid,
  Text,
  Button,
  ButtonGroup,
  Badge,
  Avatar,
  TextField,
  Checkbox,
  Tag,
  Banner,
  Modal,
  FormLayout,
  IndexTable,
  EmptyState,
  Spinner,
  Collapsible,
  ProgressBar,
  Tooltip,
  Icon,
  Box,
} from "@shopify/polaris";
import {
  PlusIcon,
  RefreshIcon,
  EditIcon,
  DeleteIcon,
  SearchIcon,
  StarFilledIcon,
  StarIcon,
  CodeIcon,
  ClipboardIcon,
  CheckIcon,
  ExternalIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  UploadIcon,
  ImageIcon,
} from "@shopify/polaris-icons";
import { useAppBridge } from "@shopify/app-bridge-react";
import { addImageToLibrary, getImageLibrary } from "../mock/imageLibraryData";
import { useI18n } from "../i18n/I18nContext";
import "./Authors.css";

const GENERIC_AUTHOR_NAMES = new Set([
  "admin",
  "administrator",
  "store default",
  "default (store default)",
  "default",
  "staff",
  "guest",
  "editorial",
  "editorial team",
  "team",
  "author",
]);

const toSlug = (val = "") =>
  String(val)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

const isHttpUrl = (val = "") => {
  try {
    const parsed = new URL(String(val).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const isImageSrc = (val = "") =>
  isHttpUrl(val) || /^data:image\//i.test(String(val).trim());

const resizeAvatarFileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.onload = (ev) => {
      const rawDataUrl = ev.target?.result;
      if (typeof rawDataUrl !== "string") {
        reject(new Error("Invalid image data"));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || maxSide) * scale));
        const height = Math.max(1, Math.round((img.height || maxSide) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });

const detectPlatformLabel = (url = "") => {
  const lower = url.toLowerCase();
  if (lower.includes("linkedin.com")) return "LinkedIn";
  if (lower.includes("x.com") || lower.includes("twitter.com")) return "X";
  if (lower.includes("github.com")) return "GitHub";
  if (lower.includes("youtube.com")) return "YouTube";
  if (lower.includes("instagram.com")) return "Instagram";
  if (lower.includes("scholar.google")) return "Scholar";
  if (lower.includes("wikipedia.org")) return "Wikipedia";
  if (lower.includes("facebook.com")) return "Facebook";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
};

const evaluateAuthorClientSide = (form) => {
  const name = String(form.name || "").trim();
  const hasRealName = Boolean(name) && !GENERIC_AUTHOR_NAMES.has(name.toLowerCase());
  const hasTitleInName =
    /\b(dr\.?|phd|prof\.?|mr\.?|ms\.?|mrs\.?|ceo|founder|editor)\b/i.test(name) ||
    /[|,–—]/.test(name) ||
    /^by\s+/i.test(name);
  const hasJobTitle = Boolean(String(form.jobTitle || "").trim());
  const hasUrl = isHttpUrl(form.profileUrl || "");
  const validSameAs = (form.sameAs || []).filter((u) => isHttpUrl(u));
  const hasBio = String(form.shortBio || "").trim().length >= 30;
  const hasTopics = (form.knowsAbout || []).length > 0;
  const hasAvatar = isImageSrc(form.avatarUrl || "");

  let score = 0;
  if (hasRealName) score += 25;
  if (hasJobTitle) score += 15;
  if (hasUrl) score += 25;
  if (validSameAs.length > 0) score += 20;
  if (hasBio) score += 10;
  if (hasTopics || hasAvatar) score += 5;
  if (hasTitleInName) score = Math.max(0, score - 15);

  const missingTips = [];
  if (!hasRealName) missingTips.push("Full name");
  if (!hasJobTitle) missingTips.push("Role");
  if (!hasUrl) missingTips.push("Author URL");
  if (validSameAs.length === 0) missingTips.push("sameAs link");

  return {
    score: Math.min(100, score),
    tier: score >= 80 ? "optimal" : score >= 50 ? "partial" : "incomplete",
    hasRealName,
    hasTitleInName,
    hasJobTitle,
    hasUrl,
    validSameAs,
    hasBio,
    missingTips,
  };
};

const buildPreviewJsonLd = (form, shopDomain = "") => {
  const name = String(form.name || "").trim() || "Author Name";
  const cleanHost = String(shopDomain || "")
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .trim();
  const validSameAs = (form.sameAs || []).filter((u) => isHttpUrl(u));

  const person = {
    "@type": "Person",
    name,
    ...(String(form.jobTitle || "").trim()
      ? { jobTitle: String(form.jobTitle).trim() }
      : {}),
    ...(isHttpUrl(form.profileUrl || "")
      ? { url: String(form.profileUrl).trim() }
      : {}),
    ...(isHttpUrl(form.avatarUrl || "")
      ? { image: String(form.avatarUrl).trim() }
      : {}),
    ...(String(form.shortBio || "").trim()
      ? { description: String(form.shortBio).trim() }
      : {}),
    ...((form.knowsAbout || []).length > 0
      ? { knowsAbout: form.knowsAbout }
      : {}),
    ...(String(form.alumniOf || "").trim()
      ? {
          alumniOf: {
            "@type": "EducationalOrganization",
            name: String(form.alumniOf).trim(),
          },
        }
      : {}),
    ...(validSameAs.length > 0 ? { sameAs: validSameAs } : {}),
  };

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: "Sample Article Headline",
    author: person,
    ...(cleanHost
      ? {
          publisher: {
            "@type": "Organization",
            name: cleanHost.replace(/\.myshopify\.com$/i, "") || cleanHost,
            url: `https://${cleanHost}`,
          },
        }
      : {}),
  };
};

const EMPTY_FORM = {
  id: null,
  name: "",
  slug: "",
  jobTitle: "",
  profileUrl: "",
  shortBio: "",
  avatarUrl: "",
  alumniOf: "",
  sameAs: [],
  knowsAbout: [],
  isDefault: false,
};

export default function Authors() {
  const shopify = useAppBridge();
  const { t, isVi } = useI18n();
  const [authors, setAuthors] = useState([]);
  const [shopDomain, setShopDomain] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [readinessFilter, setReadinessFilter] = useState("all");

  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [previewMode, setPreviewMode] = useState("card"); // "card" | "jsonld"
  const [newSameAsUrl, setNewSameAsUrl] = useState("");
  const [sameAsInputError, setSameAsInputError] = useState(null);
  const [newTopic, setNewTopic] = useState("");
  const [copiedJsonLd, setCopiedJsonLd] = useState(false);
  const [avatarUrlInputOpen, setAvatarUrlInputOpen] = useState(false);
  const [avatarLibraryOpen, setAvatarLibraryOpen] = useState(false);
  const [libraryImages, setLibraryImages] = useState([]);
  const avatarFileInputRef = useRef(null);

  const [inspectAuthor, setInspectAuthor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAuthors = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/authors");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.message ||
            t("authorsPage.loadFailed", "Failed to load authors ({status})").replace("{status}", res.status)
        );
      }
      setAuthors(Array.isArray(data.authors) ? data.authors : []);
      if (data.shopDomain) setShopDomain(data.shopDomain);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthors();
  }, [fetchAuthors]);

  const handleSyncFromStore = async () => {
    setSyncing(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/authors/sync-from-store", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || t("authorsPage.syncFailed", "Could not sync authors"));
      }
      setAuthors(Array.isArray(data.authors) ? data.authors : []);
      shopify.toast?.show(
        data.createdCount > 0
          ? t("authorsPage.syncImported", "Imported {count} author(s) from store articles").replace("{count}", data.createdCount)
          : t("authorsPage.syncUpToDate", "All store authors are already up to date")
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      isDefault: authors.length === 0,
    });
    setShowMoreFields(false);
    setAvatarUrlInputOpen(false);
    setAvatarLibraryOpen(false);
    setPreviewMode("card");
    setFormError(null);
    setNewSameAsUrl("");
    setSameAsInputError(null);
    setNewTopic("");
    setCopiedJsonLd(false);
    setEditorOpen(true);
  };

  const openEditModal = (author) => {
    const hasOptional =
      Boolean(author.avatarUrl) ||
      Boolean(author.alumniOf) ||
      (Array.isArray(author.knowsAbout) && author.knowsAbout.length > 0);
    setForm({
      id: author.id || author._id,
      name: author.name || "",
      slug: author.slug || toSlug(author.name || ""),
      jobTitle: author.jobTitle || "",
      profileUrl: author.profileUrl || "",
      shortBio: author.shortBio || "",
      avatarUrl: author.avatarUrl || "",
      alumniOf: author.alumniOf || "",
      sameAs: Array.isArray(author.sameAs) ? [...author.sameAs] : [],
      knowsAbout: Array.isArray(author.knowsAbout) ? [...author.knowsAbout] : [],
      isDefault: Boolean(author.isDefault),
    });
    setShowMoreFields(hasOptional);
    setAvatarUrlInputOpen(false);
    setAvatarLibraryOpen(false);
    setPreviewMode("card");
    setFormError(null);
    setNewSameAsUrl("");
    setSameAsInputError(null);
    setNewTopic("");
    setCopiedJsonLd(false);
    setEditorOpen(true);
  };

  const handleAvatarFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFormError(t("authorsPage.errSelectImage", "Please select an image file (JPG, PNG, WebP)."));
      return;
    }
    try {
      const compressedDataUrl = await resizeAvatarFileToDataUrl(file);
      setForm((prev) => ({ ...prev, avatarUrl: compressedDataUrl }));
      addImageToLibrary({
        url: compressedDataUrl,
        filename: file.name,
        title: form.name ? `Author: ${form.name}` : file.name,
      });
    } catch (err) {
      setFormError(err.message || t("authorsPage.errProcessImage", "Could not process selected image."));
    }
  };

  const handleSuggestProfileUrl = () => {
    const cleanHost = String(shopDomain || "yourstore.myshopify.com")
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .trim();
    const slugPart = toSlug(form.name || "author") || "author";
    setForm((prev) => ({
      ...prev,
      slug: slugPart,
      profileUrl: `https://${cleanHost}/pages/author-${slugPart}`,
    }));
  };

  const handleAddSameAs = () => {
    const trimmed = newSameAsUrl.trim();
    if (!trimmed) return;
    if (!isHttpUrl(trimmed)) {
      setSameAsInputError(t("authorsPage.errHttpsRequired", "Must start with https://"));
      return;
    }
    if (form.sameAs.some((u) => u.toLowerCase() === trimmed.toLowerCase())) {
      setSameAsInputError(t("authorsPage.errAlreadyAdded", "Already added"));
      return;
    }
    setSameAsInputError(null);
    setForm((prev) => ({
      ...prev,
      sameAs: [...prev.sameAs, trimmed],
    }));
    setNewSameAsUrl("");
  };

  const handleAddTopic = () => {
    const clean = newTopic.trim();
    if (!clean) return;
    if (!form.knowsAbout.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setForm((prev) => ({
        ...prev,
        knowsAbout: [...prev.knowsAbout, clean],
      }));
    }
    setNewTopic("");
  };

  const handleSaveAuthor = async () => {
    const cleanName = form.name.trim();
    if (!cleanName) {
      setFormError(t("authorsPage.errNameRequired", "Author name is required."));
      return;
    }
    if (GENERIC_AUTHOR_NAMES.has(cleanName.toLowerCase())) {
      setFormError(t("authorsPage.errGenericName", "\"{name}\" is generic. Use a real person's name.").replace("{name}", cleanName));
      return;
    }
    if (form.profileUrl.trim() && !isHttpUrl(form.profileUrl.trim())) {
      setFormError(t("authorsPage.errInvalidProfileUrl", "Author URL must start with https:// or http://"));
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: cleanName,
        slug: (form.slug || toSlug(cleanName)).trim(),
        jobTitle: form.jobTitle.trim(),
        profileUrl: form.profileUrl.trim(),
        shortBio: form.shortBio.trim(),
        avatarUrl: form.avatarUrl.trim(),
        alumniOf: form.alumniOf.trim(),
        sameAs: form.sameAs,
        knowsAbout: form.knowsAbout,
        isDefault: Boolean(form.isDefault),
      };

      const isEdit = Boolean(form.id);
      const res = await fetch(
        isEdit ? `/api/authors/${form.id}` : "/api/authors",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || t("authorsPage.errSaveFailed", "Failed to save author"));
      }

      setEditorOpen(false);
      await fetchAuthors();
      shopify.toast?.show(
        isEdit
          ? t("authorsPage.toastUpdated", "Updated \"{name}\"").replace("{name}", cleanName)
          : t("authorsPage.toastAdded", "Added \"{name}\"").replace("{name}", cleanName)
      );
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (author) => {
    try {
      const res = await fetch(
        `/api/authors/${author.id || author._id}/set-default`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || t("authorsPage.errSetDefaultFailed", "Failed to update default"));
      await fetchAuthors();
      shopify.toast?.show(t("authorsPage.toastSetDefault", "\"{name}\" set as default").replace("{name}", author.name));
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/authors/${deleteTarget.id || deleteTarget._id}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || t("authorsPage.errDeleteFailed", "Failed to delete author"));
      setDeleteTarget(null);
      await fetchAuthors();
      shopify.toast?.show(t("authorsPage.toastRemoved", "Removed \"{name}\"").replace("{name}", deleteTarget.name));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyJsonLd = (obj) => {
    try {
      navigator.clipboard?.writeText(JSON.stringify(obj, null, 2));
      setCopiedJsonLd(true);
      shopify.toast?.show(t("authorsPage.jsonLdCopied", "JSON-LD copied"));
      setTimeout(() => setCopiedJsonLd(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const stats = useMemo(() => {
    const total = authors.length;
    const optimal = authors.filter((a) => (a.eeat?.score || 0) >= 80).length;
    const totalSameAs = authors.reduce(
      (sum, a) => sum + (Array.isArray(a.sameAs) ? a.sameAs.length : 0),
      0
    );
    const defaultAuthor = authors.find((a) => a.isDefault) || null;
    return { total, optimal, totalSameAs, defaultAuthor };
  }, [authors]);

  const filteredAuthors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return authors.filter((a) => {
      if (readinessFilter === "optimal" && (a.eeat?.score || 0) < 80) return false;
      if (readinessFilter === "needs-setup" && (a.eeat?.score || 0) >= 80) return false;
      if (!q) return true;
      return [a.name, a.jobTitle, a.profileUrl, ...(a.knowsAbout || []), ...(a.sameAs || [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [authors, searchQuery, readinessFilter]);

  const liveEval = useMemo(() => evaluateAuthorClientSide(form), [form]);
  const livePreviewSchema = useMemo(
    () => buildPreviewJsonLd(form, shopDomain),
    [form, shopDomain]
  );

  const initialsFor = (name = "") =>
    String(name)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "AU";

  return (
    <div className="bg-authors-page">
      <Page
        title={t("authorsPage.title", "Authors")}
        subtitle={t("authorsPage.subtitle", "Manage verified Person profiles for Google Article schema & E-E-A-T.")}
        primaryAction={{
          content: t("authorsPage.addAuthor", "Add Author"),
          icon: PlusIcon,
          onAction: openCreateModal,
        }}
        secondaryActions={[
          {
            content: syncing
              ? t("authorsPage.syncing", "Syncing...")
              : t("authorsPage.syncFromStore", "Sync from Store"),
            icon: RefreshIcon,
            loading: syncing,
            onAction: handleSyncFromStore,
          },
        ]}
      >
        <Layout>
          {errorMsg && (
            <Layout.Section>
              <Banner tone="critical" onDismiss={() => setErrorMsg(null)}>
                <p>{errorMsg}</p>
              </Banner>
            </Layout.Section>
          )}

          {/* Compact KPI Strip */}
          <Layout.Section>
            <InlineGrid columns={{ xs: 2, lg: 4 }} gap="300">
              <Card padding="400">
                <div className="bg-authors-kpi-card">
                  <Text as="span" variant="bodySm" tone="subdued">
                    {t("authorsPage.totalAuthors", "Total Authors")}
                  </Text>
                  <div className="bg-authors-kpi-value">{stats.total}</div>
                </div>
              </Card>

              <Card padding="400">
                <div className="bg-authors-kpi-card">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text as="span" variant="bodySm" tone="subdued">
                      {t("authorsPage.eeatOptimal", "E-E-A-T Optimal")}
                    </Text>
                    <Badge
                      tone={
                        stats.total > 0 && stats.optimal === stats.total
                          ? "success"
                          : "info"
                      }
                    >
                      {stats.total > 0
                        ? `${Math.round((stats.optimal / stats.total) * 100)}%`
                        : "0%"}
                    </Badge>
                  </InlineStack>
                  <div className="bg-authors-kpi-value">
                    {stats.optimal} / {stats.total}
                  </div>
                </div>
              </Card>

              <Card padding="400">
                <div className="bg-authors-kpi-card">
                  <Text as="span" variant="bodySm" tone="subdued">
                    {t("authorsPage.socialLinks", "Social Links (sameAs)")}
                  </Text>
                  <div className="bg-authors-kpi-value">{stats.totalSameAs}</div>
                </div>
              </Card>

              <Card padding="400">
                <div className="bg-authors-kpi-card">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text as="span" variant="bodySm" tone="subdued">
                      {t("authorsPage.defaultAuthor", "Default Author")}
                    </Text>
                    {stats.defaultAuthor && (
                      <Badge tone="success">{t("authorsPage.active", "Active")}</Badge>
                    )}
                  </InlineStack>
                  <Text as="p" variant="headingMd" fontWeight="bold" truncate>
                    {stats.defaultAuthor?.name || t("authorsPage.notSet", "Not set")}
                  </Text>
                </div>
              </Card>
            </InlineGrid>
          </Layout.Section>

          <Layout.Section>
            <Card padding="0">
              <Box padding="400" borderBlockEndWidth="025" borderColor="border">
                <InlineStack align="space-between" blockAlign="center" gap="300" wrap>
                  <div style={{ minWidth: "240px", flex: "1 1 260px", maxWidth: "380px" }}>
                    <TextField
                      label={t("authorsPage.searchLabel", "Search authors")}
                      labelHidden
                      placeholder={t("authorsPage.searchPlaceholder", "Search authors...")}
                      value={searchQuery}
                      onChange={setSearchQuery}
                      prefix={<Icon source={SearchIcon} tone="subdued" />}
                      clearButton
                      onClearButtonClick={() => setSearchQuery("")}
                      autoComplete="off"
                    />
                  </div>
                  <ButtonGroup variant="segmented">
                    <Button
                      pressed={readinessFilter === "all"}
                      onClick={() => setReadinessFilter("all")}
                    >
                      {t("authorsPage.filterAll", "All ({count})").replace("{count}", authors.length)}
                    </Button>
                    <Button
                      pressed={readinessFilter === "optimal"}
                      onClick={() => setReadinessFilter("optimal")}
                    >
                      {t("authorsPage.filterOptimal", "Optimal ({count})").replace("{count}", stats.optimal)}
                    </Button>
                    <Button
                      pressed={readinessFilter === "needs-setup"}
                      onClick={() => setReadinessFilter("needs-setup")}
                    >
                      {t("authorsPage.filterNeedsSetup", "Needs Setup ({count})").replace(
                        "{count}",
                        Math.max(0, authors.length - stats.optimal)
                      )}
                    </Button>
                  </ButtonGroup>
                </InlineStack>
              </Box>

              {loading ? (
                <Box padding="800">
                  <InlineStack align="center" gap="200">
                    <Spinner size="small" />
                    <Text as="span" tone="subdued">
                      {t("authorsPage.loadingAuthors", "Loading authors...")}
                    </Text>
                  </InlineStack>
                </Box>
              ) : authors.length === 0 ? (
                <Box padding="600">
                  <EmptyState
                    heading={t("authorsPage.emptyHeading", "Add your first author profile")}
                    action={{
                      content: t("authorsPage.addAuthor", "Add Author"),
                      icon: PlusIcon,
                      onAction: openCreateModal,
                    }}
                    secondaryAction={{
                      content: t("authorsPage.syncFromStore", "Sync from Store"),
                      onAction: handleSyncFromStore,
                      loading: syncing,
                    }}
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>
                      {t("authorsPage.emptyDescBefore", "Create real author profiles once and reuse them across Studio articles for rich Google ")}
                      <code>Person</code>
                      {t("authorsPage.emptyDescAfter", " schema.")}
                    </p>
                  </EmptyState>
                </Box>
              ) : filteredAuthors.length === 0 ? (
                <Box padding="600">
                  <BlockStack gap="200" inlineAlign="center">
                    <Text as="p" variant="bodyMd">
                      {t("authorsPage.noMatches", "No matching authors.")}
                    </Text>
                    <Button
                      onClick={() => {
                        setSearchQuery("");
                        setReadinessFilter("all");
                      }}
                    >
                      {t("authorsPage.clearFilters", "Clear filters")}
                    </Button>
                  </BlockStack>
                </Box>
              ) : (
                <IndexTable
                  resourceName={{
                    singular: t("authorsPage.resourceSingular", "author"),
                    plural: t("authorsPage.resourcePlural", "authors"),
                  }}
                  itemCount={filteredAuthors.length}
                  selectable={false}
                  headings={[
                    { title: t("authorsPage.colAuthor", "Author") },
                    { title: t("authorsPage.colProfileUrl", "Profile URL") },
                    { title: t("authorsPage.colLinksTopics", "Links & Topics") },
                    { title: t("authorsPage.colSchema", "Schema") },
                    { title: t("authorsPage.colPosts", "Posts"), alignment: "end" },
                    { title: t("authorsPage.colActions", "Actions"), alignment: "end" },
                  ]}
                >
                  {filteredAuthors.map((author, index) => {
                    const id = author.id || author._id;
                    const eeat = author.eeat || { score: 0, tier: "incomplete", warnings: [] };
                    const eeatTone =
                      eeat.tier === "optimal"
                        ? "success"
                        : eeat.tier === "partial"
                        ? "attention"
                        : "critical";
                    const sameAsList = Array.isArray(author.sameAs) ? author.sameAs : [];
                    const topicsList = Array.isArray(author.knowsAbout)
                      ? author.knowsAbout
                      : [];

                    return (
                      <IndexTable.Row id={id} key={id} position={index}>
                        <IndexTable.Cell>
                          <InlineStack gap="300" blockAlign="center" wrap={false}>
                            <Avatar
                              customer
                              size="md"
                              name={author.name}
                              initials={initialsFor(author.name)}
                              source={isImageSrc(author.avatarUrl) ? author.avatarUrl : undefined}
                            />
                            <BlockStack gap="050">
                              <InlineStack gap="150" blockAlign="center">
                                <Text as="span" variant="bodyMd" fontWeight="semibold">
                                  {author.name}
                                </Text>
                                {author.isDefault && (
                                  <Badge tone="info" size="small">
                                    {t("authorsPage.defaultBadge", "Default")}
                                  </Badge>
                                )}
                              </InlineStack>
                              <Text as="span" variant="bodyXs" tone="subdued">
                                {author.jobTitle || t("authorsPage.noRoleSet", "No role set")}
                              </Text>
                            </BlockStack>
                          </InlineStack>
                        </IndexTable.Cell>

                        <IndexTable.Cell>
                          {author.profileUrl ? (
                            <a
                              href={author.profileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-authors-table-cell-link"
                              title={author.profileUrl}
                            >
                              <span>{author.profileUrl.replace(/^https?:\/\//i, "")}</span>
                              <Icon source={ExternalIcon} tone="interactive" />
                            </a>
                          ) : (
                            <Text as="span" variant="bodyXs" tone="subdued">
                              —
                            </Text>
                          )}
                        </IndexTable.Cell>

                        <IndexTable.Cell>
                          <InlineStack gap="100" wrap>
                            {sameAsList.slice(0, 2).map((u) => (
                              <Badge key={u} tone="read-only">
                                {detectPlatformLabel(u)}
                              </Badge>
                            ))}
                            {sameAsList.length > 2 && (
                              <Badge tone="new">+{sameAsList.length - 2}</Badge>
                            )}
                            {topicsList.slice(0, 1).map((t) => (
                              <Tag key={t}>{t}</Tag>
                            ))}
                            {sameAsList.length === 0 && topicsList.length === 0 && (
                              <Text as="span" variant="bodyXs" tone="subdued">
                                —
                              </Text>
                            )}
                          </InlineStack>
                        </IndexTable.Cell>

                        <IndexTable.Cell>
                          <Tooltip
                            content={
                              eeat.warnings?.length
                                ? eeat.warnings[0]
                                : t("authorsPage.readyForSchema", "Ready for Google Article Person schema")
                            }
                          >
                            <Badge tone={eeatTone}>
                              {eeat.tier === "optimal"
                                ? t("authorsPage.optimalPct", "Optimal · {score}%").replace("{score}", eeat.score)
                                : `${eeat.score}%`}
                            </Badge>
                          </Tooltip>
                        </IndexTable.Cell>

                        <IndexTable.Cell>
                          <Text as="span" variant="bodyMd" alignment="end" numeric>
                            {author.articleCount ?? 0}
                          </Text>
                        </IndexTable.Cell>

                        <IndexTable.Cell>
                          <InlineStack align="end" gap="100" wrap={false}>
                            <Tooltip content={t("authorsPage.viewJsonLd", "View JSON-LD")}>
                              <Button
                                size="slim"
                                icon={CodeIcon}
                                accessibilityLabel={t("authorsPage.viewJsonLd", "View JSON-LD")}
                                onClick={() => setInspectAuthor(author)}
                              />
                            </Tooltip>
                            <Tooltip
                              content={
                                author.isDefault
                                  ? t("authorsPage.defaultAuthorTooltip", "Default author")
                                  : t("authorsPage.setAsDefaultTooltip", "Set as default")
                              }
                            >
                              <Button
                                size="slim"
                                icon={author.isDefault ? StarFilledIcon : StarIcon}
                                disabled={Boolean(author.isDefault)}
                                accessibilityLabel={t("authorsPage.defaultAuthorAria", "Default author toggle")}
                                onClick={() => handleSetDefault(author)}
                              />
                            </Tooltip>
                            <Button
                              size="slim"
                              icon={EditIcon}
                              onClick={() => openEditModal(author)}
                            >
                              {t("common.edit", "Edit")}
                            </Button>
                            <Tooltip content={t("common.delete", "Delete")}>
                              <Button
                                size="slim"
                                tone="critical"
                                icon={DeleteIcon}
                                accessibilityLabel={t("authorsPage.deleteAuthorAria", "Delete author")}
                                onClick={() => setDeleteTarget(author)}
                              />
                            </Tooltip>
                          </InlineStack>
                        </IndexTable.Cell>
                      </IndexTable.Row>
                    );
                  })}
                </IndexTable>
              )}
            </Card>
          </Layout.Section>
        </Layout>
      </Page>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={
          form.id
            ? t("authorsPage.editModalTitle", "Edit · {name}").replace("{name}", form.name)
            : t("authorsPage.newAuthorTitle", "New Author")
        }
        size="large"
        primaryAction={{
          content: form.id
            ? t("authorsPage.saveChanges", "Save Changes")
            : t("authorsPage.createAuthor", "Create Author"),
          onAction: handleSaveAuthor,
          loading: saving,
          disabled: !form.name.trim(),
        }}
        secondaryActions={[
          {
            content: t("common.cancel", "Cancel"),
            onAction: () => setEditorOpen(false),
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            {formError && (
              <Banner tone="critical" onDismiss={() => setFormError(null)}>
                <p>{formError}</p>
              </Banner>
            )}

            <InlineGrid columns={{ xs: 1, lg: "7fr 5fr" }} gap="400" alignItems="start">
              <FormLayout>
                <TextField
                  label={t("authorsPage.fullName", "Full Name")}
                  requiredIndicator
                  value={form.name}
                  onChange={(v) => setForm((p) => ({ ...p, name: v, slug: toSlug(v) }))}
                  placeholder={t("authorsPage.fullNamePlaceholder", "Sarah Jenkins")}
                  autoComplete="name"
                />

                {liveEval.hasTitleInName && (
                  <Banner tone="warning">
                    <p>
                      {isVi ? (
                        <>
                          Hãy giữ <strong>Họ và tên</strong> gọn sạch — điền chức danh (TS., CEO) vào mục{" "}
                          <strong>Chức danh</strong> (theo chuẩn Google Article).
                        </>
                      ) : (
                        <>
                          Keep <strong>Full Name</strong> clean — put titles (Dr., CEO) in{" "}
                          <strong>Job Title</strong> instead (Google Article spec).
                        </>
                      )}
                    </p>
                  </Banner>
                )}

                <FormLayout.Group>
                  <TextField
                    label={t("authorsPage.jobTitle", "Job Title")}
                    value={form.jobTitle}
                    onChange={(v) => setForm((p) => ({ ...p, jobTitle: v }))}
                    placeholder={t("authorsPage.jobTitlePlaceholder", "Senior Product Researcher")}
                    autoComplete="organization-title"
                  />
                  <TextField
                    label={t("authorsPage.authorPageUrl", "Author Page URL")}
                    value={form.profileUrl}
                    onChange={(v) => setForm((p) => ({ ...p, profileUrl: v }))}
                    placeholder="https://.../pages/author-name"
                    autoComplete="url"
                    labelAction={{
                      content: t("authorsPage.autoFill", "Auto-fill"),
                      onAction: handleSuggestProfileUrl,
                    }}
                  />
                </FormLayout.Group>

                <BlockStack gap="150">
                  <InlineStack gap="200" blockAlign="end">
                    <div style={{ flex: 1 }}>
                      <TextField
                        label={t("authorsPage.sameAsLabel", "Social / Profile Links (sameAs)")}
                        value={newSameAsUrl}
                        onChange={(v) => {
                          setNewSameAsUrl(v);
                          if (sameAsInputError) setSameAsInputError(null);
                        }}
                        error={sameAsInputError}
                        placeholder="https://linkedin.com/in/..."
                        autoComplete="off"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddSameAs();
                          }
                        }}
                      />
                    </div>
                    <Button icon={PlusIcon} onClick={handleAddSameAs}>
                      {t("authorsPage.add", "Add")}
                    </Button>
                  </InlineStack>

                  {form.sameAs.length > 0 && (
                    <BlockStack gap="100">
                      {form.sameAs.map((url) => (
                        <div key={url} className="bg-authors-sameas-item">
                          <InlineStack gap="200" blockAlign="center">
                            <Badge tone="info">{detectPlatformLabel(url)}</Badge>
                            <Text as="span" variant="bodyXs" truncate>
                              {url}
                            </Text>
                          </InlineStack>
                          <Button
                            size="micro"
                            variant="plain"
                            tone="critical"
                            icon={DeleteIcon}
                            accessibilityLabel={`Remove ${url}`}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                sameAs: p.sameAs.filter((u) => u !== url),
                              }))
                            }
                          />
                        </div>
                      ))}
                    </BlockStack>
                  )}
                </BlockStack>

                <TextField
                  label={t("authorsPage.shortBio", "Short Bio")}
                  value={form.shortBio}
                  onChange={(v) => setForm((p) => ({ ...p, shortBio: v }))}
                  multiline={2}
                  placeholder={t("authorsPage.shortBioPlaceholder", "1–2 sentences highlighting hands-on expertise...")}
                  autoComplete="off"
                />

                <div>
                  <button
                    type="button"
                    className="bg-authors-advanced-toggle"
                    onClick={() => setShowMoreFields((v) => !v)}
                  >
                    <span>{t("authorsPage.optionalDetails", "Optional details (Avatar, Expertise topics, Education)")}</span>
                    <Icon source={showMoreFields ? ChevronUpIcon : ChevronDownIcon} />
                  </button>

                  <Collapsible
                    open={showMoreFields}
                    transition={{ duration: "150ms", timingFunction: "ease-in-out" }}
                  >
                    <Box paddingBlockStart="300">
                      <FormLayout>
                        <BlockStack gap="200">
                          <Text as="span" variant="bodyMd" fontWeight="medium">
                            {t("authorsPage.authorPhoto", "Author Photo")}
                          </Text>
                          <input
                            ref={avatarFileInputRef}
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={handleAvatarFileUpload}
                          />
                          <InlineStack gap="300" blockAlign="center" wrap>
                            <Avatar
                              customer
                              size="lg"
                              name={form.name || "Author"}
                              initials={initialsFor(form.name)}
                              source={isImageSrc(form.avatarUrl) ? form.avatarUrl : undefined}
                            />
                            <InlineStack gap="200" wrap>
                              <Button
                                size="slim"
                                icon={UploadIcon}
                                onClick={() => avatarFileInputRef.current?.click()}
                              >
                                {t("authorsPage.upload", "Upload")}
                              </Button>
                              <Button
                                size="slim"
                                icon={ImageIcon}
                                pressed={avatarLibraryOpen}
                                onClick={() => {
                                  if (!avatarLibraryOpen) {
                                    setLibraryImages(getImageLibrary());
                                  }
                                  setAvatarLibraryOpen((v) => !v);
                                  setAvatarUrlInputOpen(false);
                                }}
                              >
                                {t("authorsPage.library", "Library")}
                              </Button>
                              <Button
                                size="slim"
                                variant="plain"
                                onClick={() => {
                                  setAvatarUrlInputOpen((v) => !v);
                                  setAvatarLibraryOpen(false);
                                }}
                              >
                                {avatarUrlInputOpen
                                  ? t("authorsPage.hideUrl", "Hide URL")
                                  : t("authorsPage.pasteUrl", "Paste URL")}
                              </Button>
                              {form.avatarUrl && (
                                <Button
                                  size="slim"
                                  variant="plain"
                                  tone="critical"
                                  onClick={() => setForm((p) => ({ ...p, avatarUrl: "" }))}
                                >
                                  {t("authorsPage.remove", "Remove")}
                                </Button>
                              )}
                            </InlineStack>
                          </InlineStack>

                          {avatarLibraryOpen && (
                            <div className="bg-authors-library-grid">
                              {libraryImages.length === 0 ? (
                                <Text as="span" variant="bodyXs" tone="subdued">
                                  {t("authorsPage.noLibraryImages", "No library images yet.")}
                                </Text>
                              ) : (
                                libraryImages.map((img) => {
                                  const selected = form.avatarUrl === img.url;
                                  return (
                                    <button
                                      key={img.id || img.url}
                                      type="button"
                                      title={img.title || img.filename || "Select image"}
                                      className={`bg-authors-library-thumb${selected ? " is-selected" : ""}`}
                                      onClick={() => {
                                        setForm((p) => ({ ...p, avatarUrl: img.url }));
                                        setAvatarLibraryOpen(false);
                                      }}
                                    >
                                      <img
                                        src={img.url}
                                        alt={img.title || img.filename || "Library asset"}
                                      />
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}

                          {avatarUrlInputOpen && (
                            <TextField
                              label="Avatar Image URL"
                              labelHidden
                              value={
                                /^data:image\//i.test(form.avatarUrl)
                                  ? ""
                                  : form.avatarUrl
                              }
                              onChange={(v) => setForm((p) => ({ ...p, avatarUrl: v }))}
                              placeholder="https://..."
                              autoComplete="url"
                            />
                          )}
                        </BlockStack>

                        <TextField
                          label={t("authorsPage.educationLabel", "Education / Institution (alumniOf)")}
                          value={form.alumniOf}
                          onChange={(v) => setForm((p) => ({ ...p, alumniOf: v }))}
                          placeholder={t("authorsPage.educationPlaceholder", "e.g. University of Melbourne")}
                          autoComplete="off"
                        />

                        <BlockStack gap="150">
                          <InlineStack gap="200" blockAlign="end">
                            <div style={{ flex: 1 }}>
                              <TextField
                                label={t("authorsPage.expertiseLabel", "Expertise Topics (knowsAbout)")}
                                value={newTopic}
                                onChange={setNewTopic}
                                placeholder={t("authorsPage.expertisePlaceholder", "e.g. Skincare, SEO")}
                                autoComplete="off"
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddTopic();
                                  }
                                }}
                              />
                            </div>
                            <Button onClick={handleAddTopic}>{t("authorsPage.add", "Add")}</Button>
                          </InlineStack>
                          {form.knowsAbout.length > 0 && (
                            <InlineStack gap="150" wrap>
                              {form.knowsAbout.map((topic) => (
                                <Tag
                                  key={topic}
                                  onRemove={() =>
                                    setForm((p) => ({
                                      ...p,
                                      knowsAbout: p.knowsAbout.filter((t) => t !== topic),
                                    }))
                                  }
                                >
                                  {topic}
                                </Tag>
                              ))}
                            </InlineStack>
                          )}
                        </BlockStack>
                      </FormLayout>
                    </Box>
                  </Collapsible>
                </div>

                <Checkbox
                  label={t("authorsPage.setAsDefaultCheckbox", "Set as default author for new posts")}
                  checked={form.isDefault}
                  onChange={(checked) => setForm((p) => ({ ...p, isDefault: checked }))}
                />
              </FormLayout>

              <Card padding="400">
                <BlockStack gap="300">
                  <InlineStack align="space-between" blockAlign="center">
                    <ButtonGroup variant="segmented">
                      <Button
                        size="slim"
                        pressed={previewMode === "card"}
                        onClick={() => setPreviewMode("card")}
                      >
                        {t("authorsPage.byline", "Byline")}
                      </Button>
                      <Button
                        size="slim"
                        pressed={previewMode === "jsonld"}
                        onClick={() => setPreviewMode("jsonld")}
                      >
                        JSON-LD
                      </Button>
                    </ButtonGroup>

                    <Badge
                      tone={
                        liveEval.tier === "optimal"
                          ? "success"
                          : liveEval.tier === "partial"
                          ? "attention"
                          : "critical"
                      }
                    >
                      {liveEval.score}%
                    </Badge>
                  </InlineStack>

                  {previewMode === "card" ? (
                    <BlockStack gap="300">
                      <div className="bg-authors-byline-preview">
                        <BlockStack gap="200">
                          <div className="bg-authors-byline-header">
                            <Avatar
                              customer
                              size="md"
                              name={form.name || "Author"}
                              initials={initialsFor(form.name)}
                              source={isImageSrc(form.avatarUrl) ? form.avatarUrl : undefined}
                            />
                            <BlockStack gap="050">
                              <Text as="p" variant="bodyMd" fontWeight="semibold">
                                {form.name.trim() || t("authorsPage.authorNameFallback", "Author Name")}
                              </Text>
                              <Text as="p" variant="bodyXs" tone="subdued">
                                {form.jobTitle.trim() || t("authorsPage.jobTitleFallback", "Job Title")}
                                {form.alumniOf.trim() ? ` · ${form.alumniOf.trim()}` : ""}
                              </Text>
                            </BlockStack>
                          </div>
                          {form.shortBio.trim() && (
                            <Text as="p" variant="bodyXs">
                              {form.shortBio.trim()}
                            </Text>
                          )}
                          {(form.sameAs.length > 0 || form.knowsAbout.length > 0) && (
                            <InlineStack gap="100" wrap>
                              {form.sameAs.map((u) => (
                                <span key={u} className="bg-authors-sameas-pill">
                                  {detectPlatformLabel(u)}
                                </span>
                              ))}
                              {form.knowsAbout.slice(0, 3).map((t) => (
                                <Badge key={t} tone="read-only">
                                  {t}
                                </Badge>
                              ))}
                            </InlineStack>
                          )}
                        </BlockStack>
                      </div>

                      <BlockStack gap="150">
                        <InlineStack align="space-between">
                          <Text as="span" variant="bodyXs" fontWeight="medium">
                            {t("authorsPage.schemaCompleteness", "Schema completeness")}
                          </Text>
                          <Text as="span" variant="bodyXs" tone="subdued">
                            {liveEval.missingTips.length === 0
                              ? t("authorsPage.googleArticleReady", "Google Article ready")
                              : t("authorsPage.addMissingPrefix", "Add: {tips}").replace(
                                  "{tips}",
                                  liveEval.missingTips
                                    .map((tip) =>
                                      tip === "Full name"
                                        ? t("authorsPage.tipFullName", "Full name")
                                        : tip === "Role"
                                        ? t("authorsPage.tipRole", "Role")
                                        : tip === "Author URL"
                                        ? t("authorsPage.tipAuthorUrl", "Author URL")
                                        : tip === "sameAs link"
                                        ? t("authorsPage.tipSameAs", "sameAs link")
                                        : tip
                                    )
                                    .join(", ")
                                )}
                          </Text>
                        </InlineStack>
                        <ProgressBar
                          progress={liveEval.score}
                          size="small"
                          tone={liveEval.tier === "optimal" ? "success" : "primary"}
                        />
                      </BlockStack>
                    </BlockStack>
                  ) : (
                    <BlockStack gap="200">
                      <InlineStack align="end">
                        <Button
                          size="micro"
                          icon={copiedJsonLd ? CheckIcon : ClipboardIcon}
                          onClick={() => handleCopyJsonLd(livePreviewSchema)}
                        >
                          {copiedJsonLd ? t("authorsPage.copied", "Copied") : t("authorsPage.copy", "Copy")}
                        </Button>
                      </InlineStack>
                      <pre className="bg-authors-jsonld-box">
                        {JSON.stringify(livePreviewSchema, null, 2)}
                      </pre>
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>
            </InlineGrid>
          </BlockStack>
        </Modal.Section>
      </Modal>

      <Modal
        open={Boolean(inspectAuthor)}
        onClose={() => setInspectAuthor(null)}
        title={`Person JSON-LD · ${inspectAuthor?.name || ""}`}
        primaryAction={{
          content: copiedJsonLd ? t("authorsPage.copiedBang", "Copied!") : t("authorsPage.copy", "Copy"),
          icon: copiedJsonLd ? CheckIcon : ClipboardIcon,
          onAction: () =>
            handleCopyJsonLd({
              "@context": "https://schema.org",
              "@type": "BlogPosting",
              headline: "Sample Article",
              author: inspectAuthor?.personJsonLd || {
                "@type": "Person",
                name: inspectAuthor?.name || "",
              },
            }),
        }}
        secondaryActions={[
          { content: t("common.close", "Close"), onAction: () => setInspectAuthor(null) },
        ]}
      >
        <Modal.Section>
          <pre className="bg-authors-jsonld-box">
            {JSON.stringify(
              {
                "@context": "https://schema.org",
                "@type": "BlogPosting",
                headline: "Sample Article",
                author: inspectAuthor?.personJsonLd || {
                  "@type": "Person",
                  name: inspectAuthor?.name || "",
                },
              },
              null,
              2
            )}
          </pre>
        </Modal.Section>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t("authorsPage.deleteModalTitle", "Delete \"{name}\"?").replace(
          "{name}",
          deleteTarget?.name || ""
        )}
        primaryAction={{
          content: t("common.delete", "Delete"),
          destructive: true,
          loading: deleting,
          onAction: handleConfirmDelete,
        }}
        secondaryActions={[
          {
            content: t("common.cancel", "Cancel"),
            onAction: () => setDeleteTarget(null),
          },
        ]}
      >
        <Modal.Section>
          <Text as="p" variant="bodyMd">
            {t(
              "authorsPage.deleteModalBody",
              "Remove this author profile from your library? Existing published articles keep their saved author name."
            )}
          </Text>
        </Modal.Section>
      </Modal>
    </div>
  );
}
