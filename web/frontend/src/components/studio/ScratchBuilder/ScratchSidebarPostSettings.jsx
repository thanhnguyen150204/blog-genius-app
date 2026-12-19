import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Avatar,
  Badge,
  BlockStack,
  InlineStack,
  Text,
  Button,
  ButtonGroup,
  RadioButton,
  Checkbox,
  Collapsible,
  DatePicker,
  Icon,
  Select,
  TextField,
  Box,
  Divider,
  Modal,
  ProgressBar,
  Tooltip,
} from "@shopify/polaris";
import {
  UploadIcon,
  ImageIcon,
  MagicIcon,
  DeleteIcon,
  LanguageIcon,
  DesktopIcon,
  TabletIcon,
  MobileIcon,
  CalendarIcon,
  ClockIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "@shopify/polaris-icons";
import { addImageToLibrary } from "../../../mock/imageLibraryData";
import { useI18n } from "../../../i18n/I18nContext";
import "./scratchSidebar.scss";

const FULL_MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const TIME_OPTIONS = [
  "12:00 AM", "12:30 AM", "01:00 AM", "01:30 AM", "02:00 AM", "02:30 AM",
  "03:00 AM", "03:30 AM", "04:00 AM", "04:30 AM", "05:00 AM", "05:30 AM",
  "06:00 AM", "06:30 AM", "07:00 AM", "07:30 AM", "08:00 AM", "08:30 AM",
  "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
  "12:00 PM", "12:30 PM", "01:00 PM", "01:30 PM", "02:00 PM", "02:30 PM",
  "03:00 PM", "03:30 PM", "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM",
  "06:00 PM", "06:30 PM", "07:00 PM", "07:30 PM", "08:00 PM", "08:30 PM",
  "09:00 PM", "09:30 PM", "10:00 PM", "10:30 PM", "11:00 PM", "11:30 PM"
];

function formatDateDisplay(year, month, day) {
  const m = FULL_MONTH_NAMES[month] || "October";
  return `${m} ${day}, ${year}`;
}

function parseDateString(str) {
  if (!str) return new Date(2026, 9, 8);
  try {
    const parts = str.replace(/,/g, "").trim().split(/\s+/);
    if (parts.length === 3) {
      const maybeMonth = FULL_MONTH_NAMES.findIndex(
        (m) => m.toLowerCase().startsWith(parts[0].toLowerCase())
      );
      if (maybeMonth >= 0) {
        const day = parseInt(parts[1], 10) || 1;
        const year = parseInt(parts[2], 10) || 2026;
        return new Date(year, maybeMonth, day);
      }
      const maybeMonth2 = FULL_MONTH_NAMES.findIndex(
        (m) => m.toLowerCase().startsWith(parts[1].toLowerCase())
      );
      if (maybeMonth2 >= 0) {
        const day = parseInt(parts[0], 10) || 1;
        const year = parseInt(parts[2], 10) || 2026;
        return new Date(year, maybeMonth2, day);
      }
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d;
  } catch (e) {}
  return new Date(2026, 9, 8);
}

function getVisibilitySubtitle(dateStr, timeStr, timezoneStr) {
  const d = parseDateString(dateStr || "October 8, 2026");
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const year = d.getFullYear();

  const rawTime = (timeStr || "12:00 PM").trim();
  let timeWithSec = rawTime;
  const parts = rawTime.split(" ");
  if (parts.length === 2) {
    const timeDigits = parts[0];
    const period = parts[1];
    const digitsParts = timeDigits.split(":");
    if (digitsParts.length === 2) {
      timeWithSec = `${digitsParts[0]}:${digitsParts[1]}:00 ${period}`;
    }
  }

  const tz = timezoneStr || "GMT+7";
  return `Will become visible on ${month}/${day}/${year} at ${timeWithSec} ${tz}`;
}

export function ScratchSidebarPostSettings({
  postData,
  onChange,
  onOpenLibraryModal,
  onOpenAiImageModal,
  isEditMode = false,
}) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [configDevice, setConfigDevice] = useState("desktop");
  const [isEditUrlModalOpen, setIsEditUrlModalOpen] = useState(false);
  const [isOptimizingSeoTitle, setIsOptimizingSeoTitle] = useState(false);
  const [isGeneratingMetaDesc, setIsGeneratingMetaDesc] = useState(false);
  const [isGeneratingExcerpt, setIsGeneratingExcerpt] = useState(false);
  const [isGeneratingTags, setIsGeneratingTags] = useState(false);
  const [seoTitleCandidates, setSeoTitleCandidates] = useState([]);
  const [editUrlBlog, setEditUrlBlog] = useState(postData.blogCategory || "News");
  const [editUrlHandle, setEditUrlHandle] = useState("");

  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState(false);
  const [isTimePopoverOpen, setIsTimePopoverOpen] = useState(false);

  const selectedDateObj = useMemo(() => {
    return parseDateString(postData.visibilityDate || "October 8, 2026");
  }, [postData.visibilityDate]);

  const [{ dateViewMonth, dateViewYear }, setDateView] = useState({
    dateViewMonth: selectedDateObj.getMonth(),
    dateViewYear: selectedDateObj.getFullYear(),
  });

  const datePopoverRef = useRef(null);
  const timePopoverRef = useRef(null);
  const authorPopoverRef = useRef(null);
  const [isAuthorPopoverOpen, setIsAuthorPopoverOpen] = useState(false);

  useEffect(() => {
    setDateView({
      dateViewMonth: selectedDateObj.getMonth(),
      dateViewYear: selectedDateObj.getFullYear(),
    });
  }, [selectedDateObj]);

  const handleDateSelect = ({ start }) => {
    if (start) {
      const formatted = formatDateDisplay(start.getFullYear(), start.getMonth(), start.getDate());
      onChange({ visibilityDate: formatted });
      setIsDatePopoverOpen(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        datePopoverRef.current &&
        !datePopoverRef.current.contains(event.target)
      ) {
        setIsDatePopoverOpen(false);
      }
      if (
        timePopoverRef.current &&
        !timePopoverRef.current.contains(event.target)
      ) {
        setIsTimePopoverOpen(false);
      }
      if (
        authorPopoverRef.current &&
        !authorPopoverRef.current.contains(event.target)
      ) {
        setIsAuthorPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);
  const [savedAuthors, setSavedAuthors] = useState([]);
  const [savingLegacyAuthor, setSavingLegacyAuthor] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/authors")
      .then((r) => (r.ok ? r.json() : { authors: [] }))
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.authors) ? data.authors : [];
        setSavedAuthors(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const matchedSavedAuthor = useMemo(() => {
    if (postData.authorId) {
      const byId = savedAuthors.find(
        (a) => String(a.id || a._id) === String(postData.authorId)
      );
      if (byId) return byId;
    }
    const cleanName = String(postData.author || "").trim().toLowerCase();
    if (cleanName && cleanName !== "default (store default)") {
      return (
        savedAuthors.find(
          (a) => String(a.name || "").trim().toLowerCase() === cleanName
        ) || null
      );
    }
    return null;
  }, [savedAuthors, postData.authorId, postData.author]);

  const legacyAuthorName = useMemo(() => {
    const clean = String(postData.author || "").trim();
    if (!clean || clean === "Default (Store Default)" || matchedSavedAuthor) {
      return "";
    }
    return clean;
  }, [postData.author, matchedSavedAuthor]);

  const fileInputRef = useRef(null);

  const languageOptions = [
    { label: "English (Primary)", value: "en" },
    { label: "Vietnamese (Tiếng Việt)", value: "vi" },
    { label: "French (Français)", value: "fr" },
    { label: "German (Deutsch)", value: "de" },
    { label: "Spanish (Español)", value: "es" },
  ];

  const buildAuthorProfileSnapshot = (found) => ({
    name: found.name,
    jobTitle: found.jobTitle || "",
    profileUrl: found.profileUrl || "",
    sameAs: found.sameAs || [],
    knowsAbout: found.knowsAbout || [],
    shortBio: found.shortBio || "",
    avatarUrl: found.avatarUrl || "",
    alumniOf: found.alumniOf || "",
  });

  const handleSaveLegacyToAuthors = async () => {
    if (!legacyAuthorName) return;
    setSavingLegacyAuthor(true);
    try {
      const res = await fetch("/api/authors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: legacyAuthorName }),
      });
      const data = await res.json();
      if (res.ok && data?.author) {
        const created = data.author;
        setSavedAuthors((prev) => [created, ...prev]);
        onChange({
          author: created.name,
          authorId: created.id || created._id,
          authorProfile: buildAuthorProfileSnapshot(created),
        });
      }
    } finally {
      setSavingLegacyAuthor(false);
    }
  };

  const [blogOptions, setBlogOptions] = useState([
    { label: "Please select", value: "" },
    { label: "News", value: "News" },
  ]);

  useEffect(() => {
    const fetchStoreBlogs = async () => {
      try {
        const res = await fetch("/api/shop/blogs");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.blogs) && data.blogs.length > 0) {
            setBlogOptions([
              { label: "Please select", value: "" },
              ...data.blogs.map((b) => ({ label: b.title, value: b.title })),
            ]);
          }
        }
      } catch (err) {
        console.error("Failed to load shop blogs via GraphQL:", err);
      }
    };
    fetchStoreBlogs();
  }, []);

  const imageSizeOptions = [
    { label: "Original size", value: "original" },
    { label: "Inline (16px)", value: "16px" },
    { label: "Icon (32px)", value: "32px" },
    { label: "Thumbnail (50px)", value: "50px" },
    { label: "Small logo (100px)", value: "100px" },
    { label: "Logo (160px)", value: "160px" },
    { label: "Product thumbnail (240px)", value: "240px" },
    { label: "Product image (480px)", value: "480px" },
    { label: "Banner image (600px)", value: "600px" },
    { label: "Wallpaper (1024px)", value: "1024px" },
    { label: "Wallpaper (2048px)", value: "2048px" },
    { label: "Full width (100%)", value: "100%" },
    { label: "Custom...", value: "custom" },
  ];

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target.result;
        onChange({ featuredImage: dataUrl });
        addImageToLibrary({
          url: dataUrl,
          filename: file.name,
          title: file.name,
        });
      };
      reader.readAsDataURL(file);
    }
    if (e.target) {
      e.target.value = "";
    }
  };

  const handleOpenEditUrlModal = () => {
    setEditUrlBlog(postData.blogCategory || "News");
    setEditUrlHandle(currentHandle);
    setIsEditUrlModalOpen(true);
  };

  const handleSaveEditUrl = () => {
    const cleanHandle = (editUrlHandle || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    onChange({
      blogCategory: editUrlBlog,
      handle: cleanHandle,
    });
    setIsEditUrlModalOpen(false);
  };

  const handleSaveImageUrl = () => {
    if (imageUrlInput.trim()) {
      const url = imageUrlInput.trim();
      const filename = url.split("/").pop()?.split("?")[0] || `image-${Date.now()}.png`;
      onChange({ featuredImage: url });
      addImageToLibrary({
        url,
        filename,
        title: filename,
      });
      setImageUrlInput("");
    }
  };

  const handleAutoFillAlt = () => {
    const autoAlt = postData.title
      ? `Featured image illustrating ${postData.title}`
      : "Shopify Ecommerce Article Featured Graphic";
    onChange({ imageAlt: autoAlt });
  };

  const resolveEffectiveLanguage = async () => {
    let activeLang = postData.language || "";
    const sampleText = String(postData.bodyHtml || postData.content || postData.excerpt || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 600);
    const hasViText = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
      `${postData.title || postData.seoTitle || ""} ${sampleText}`
    );
    const needsDetect =
      !postData.languageManuallySet &&
      (!activeLang || (!postData.isAiGenerated && !postData.languageDetected) || (activeLang === "en" && hasViText));

    if (needsDetect && (postData.title || postData.seoTitle || sampleText)) {
      try {
        const langRes = await fetch("/api/ai/detect-language", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blogId: postData.id,
            title: postData.title || postData.seoTitle || "",
            sampleText,
          }),
        });
        const langData = await langRes.json();
        if (langRes.ok && langData?.language) {
          activeLang = langData.language;
          onChange({ language: activeLang, languageDetected: true });
        }
      } catch {
        // Fallback below
      }
    }
    if ((!activeLang || activeLang === "en") && hasViText && !postData.languageManuallySet) {
      activeLang = "vi";
    }
    return activeLang || "en";
  };

  const callPostFieldAi = async (ruleKey) => {
    const activeLang = await resolveEffectiveLanguage();

    const response = await fetch("/api/ai/geo-fix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ruleKey,
        title: postData.title || postData.seoTitle || "",
        keyword: String(postData.keyword || "").split(",")[0].trim(),
        language: activeLang,
        content: postData.bodyHtml || postData.content || postData.excerpt || "",
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.message || payload.error || "AI generation failed.");
    }
    return payload.data || {};
  };

  const handleGenerateExcerpt = async () => {
    setIsGeneratingExcerpt(true);
    try {
      const data = await callPostFieldAi("excerpt");
      if (data.excerpt) {
        onChange({ excerpt: data.excerpt });
      }
    } catch (err) {
      alert(err.message || "Failed to generate excerpt with AI.");
    } finally {
      setIsGeneratingExcerpt(false);
    }
  };

  const handleGenerateTags = async () => {
    setIsGeneratingTags(true);
    try {
      const data = await callPostFieldAi("tags");
      if (Array.isArray(data.tags) && data.tags.length > 0) {
        onChange({ tags: data.tags.join(", ") });
      } else if (typeof data.tags === "string" && data.tags.trim()) {
        onChange({ tags: data.tags.trim() });
      }
    } catch (err) {
      alert(err.message || "Failed to generate tags with AI.");
    } finally {
      setIsGeneratingTags(false);
    }
  };

  const handleSuggestLinks = () => {
    const sampleLinks = [
      { title: "10 Proven Shopify SEO Tactics for 2026", url: "/blogs/news/shopify-seo-tactics" },
      { title: "How to Optimize for Google AI Overviews", url: "/blogs/news/google-ai-overviews" },
    ];
    onChange({ internalLinks: sampleLinks });
  };

  const handleAutoFillSeoTitle = () => {
    onChange({ seoTitle: postData.title || "Shopify Ecommerce Guide" });
  };

  const handleOptimizeSeoTitleWithAi = async () => {
    const primaryKw = String(postData.keyword || "").split(",")[0].trim() || postData.title || "";
    const targetTitle = postData.seoTitle || postData.title || "";
    if (!primaryKw && !targetTitle) return;

    setIsOptimizingSeoTitle(true);
    try {
      const activeLang = await resolveEffectiveLanguage();
      const response = await fetch("/api/ai/generate-title", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyword: primaryKw || targetTitle,
          language: activeLang,
          mode: "optimize-seo",
          currentTitle: targetTitle,
          contentSummary: postData.excerpt || "",
          count: 5,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to optimize SEO title.");
      }

      if (data.recommendedTitle) {
        onChange({ seoTitle: data.recommendedTitle });
      }
      setSeoTitleCandidates(Array.isArray(data.candidates) ? data.candidates.slice(0, 5) : []);
    } catch (err) {
      alert(err.message || "Failed to optimize SEO title.");
    } finally {
      setIsOptimizingSeoTitle(false);
    }
  };

  const handleGenerateMetaDesc = async () => {
    setIsGeneratingMetaDesc(true);
    try {
      const data = await callPostFieldAi("page_description");
      if (data.metaDescription) {
        onChange({ metaDescription: String(data.metaDescription).slice(0, 320) });
      }
    } catch (err) {
      alert(err.message || "Failed to generate meta description with AI.");
    } finally {
      setIsGeneratingMetaDesc(false);
    }
  };

  const currentHandle =
    postData.handle ||
    (postData.title || "this-is-the-blog-post-title-2")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const [showMetadataSection, setShowMetadataSection] = useState(false);
  const [showInternalLinksSection, setShowInternalLinksSection] = useState(false);
  const [showSearchPreview, setShowSearchPreview] = useState(false);

  const seoTitleValue = postData.seoTitle !== undefined ? postData.seoTitle : (postData.title || "");
  const metaDescValue = postData.metaDescription !== undefined ? postData.metaDescription : "";

  const getLengthStatus = (len, minGood, maxGood) => {
    if (len === 0)
      return { state: "empty", hint: t("studio.editor.recommended", { min: minGood, max: maxGood }) };
    if (len < minGood)
      return { state: "warn", hint: t("studio.editor.tooShort", { min: minGood, max: maxGood }) };
    if (len <= maxGood) return { state: "good", hint: t("studio.editor.optimalLength") };
    return { state: "over", hint: t("studio.editor.overBy", { count: len - maxGood }) };
  };

  const titleStatus = getLengthStatus(seoTitleValue.length, 30, 70);
  const descStatus = getLengthStatus(metaDescValue.length, 70, 160);

  const renderLengthMeter = (len, max, status) => {
    const pct = Math.min(100, Math.round((len / max) * 100));
    const progressTone = status.state === "good" ? "success" : "critical";
    return (
      <div className="sb-seo-meter">
        <div className="sb-seo-meter__bar">
          <ProgressBar progress={pct} size="small" tone={progressTone} />
        </div>
        <div className="sb-seo-meter__meta">
          <span className={`sb-seo-meter__hint is-${status.state}`}>{status.hint}</span>
          <span className={`sb-seo-meter__count is-${status.state}`}>{`${len} / ${max}`}</span>
        </div>
      </div>
    );
  };

  const trimPreviewString = (str, maxLength = 70) => {
    if (!str || str.length <= maxLength) return str || "";
    let trimmed = str.slice(0, maxLength);
    const lastSpace = trimmed.lastIndexOf(" ");
    if (lastSpace > 0) trimmed = trimmed.slice(0, lastSpace);
    return `${trimmed}...`;
  };

  const parsedTags = useMemo(
    () =>
      String(postData.tags || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [postData.tags]
  );

  const metadataSummaryParts = [];
  if (postData.keyword?.trim()) metadataSummaryParts.push(`"${postData.keyword.trim()}"`);
  if (parsedTags.length > 0) {
    metadataSummaryParts.push(`${parsedTags.length} ${parsedTags.length === 1 ? "tag" : "tags"}`);
  }
  if (postData.excerpt?.trim()) metadataSummaryParts.push("Excerpt ready");
  const metadataSubtitle =
    metadataSummaryParts.length > 0
      ? metadataSummaryParts.join(" · ")
      : "Focus keyword, tags & excerpt";

  const internalLinksCount = Array.isArray(postData.internalLinks)
    ? postData.internalLinks.length
    : 0;

  return (
    <div className="sb-sidebar-shell">
      <div className="sb-sidebar-scroll">
        {/* Sticky Top Floating Language Card */}
        <div className="sb-translation-slot">
          <div className="sb-translation-bar">
            <div className="sb-translation-bar__select">
              <Select
                label="Language"
                labelHidden
                options={languageOptions}
                value={postData.language || "en"}
                onChange={(val) => onChange({ language: val, languageManuallySet: true })}
              />
            </div>

            <Tooltip content="Translate content" preferredPosition="below">
              <Button
                icon={LanguageIcon}
                variant="tertiary"
                accessibilityLabel="Translate language"
              />
            </Tooltip>
          </div>
        </div>

        <div className="sb-cards">
          {/* Card 1: Publishing & Organization (matches Blog Builder ArticleEdit Card 1) */}
          <div className="sb-card">
            <div className="sb-card__header-row">
              <Text variant="headingSm" as="h6">
                {t("studio.editor.publishingTitle")}
              </Text>
              <Badge tone={postData.visibility === "hidden" ? "info" : "success"}>
                {postData.visibility === "hidden"
                  ? t("studio.editor.readyToPublish")
                  : t("studio.editor.visible")}
              </Badge>
            </div>

            <BlockStack gap="150">
              <Text variant="bodySm" fontWeight="medium" tone="subdued">
                {t("studio.editor.visibility")}
              </Text>

              <BlockStack gap="150">
                <RadioButton
                  label={t("studio.editor.visible")}
                  checked={postData.visibility !== "hidden"}
                  id="visibility-visible"
                  name="visibility"
                  onChange={() => onChange({ visibility: "visible" })}
                />
                <RadioButton
                  label={t("studio.editor.hidden")}
                  helpText={
                    postData.visibility === "hidden" && Boolean(postData.setVisibilityDate)
                      ? getVisibilitySubtitle(
                          postData.visibilityDate,
                          postData.visibilityTime,
                          postData.visibilityTimezone
                        )
                      : undefined
                  }
                  checked={postData.visibility === "hidden"}
                  id="visibility-hidden"
                  name="visibility"
                  onChange={() =>
                    onChange({
                      visibility: "hidden",
                      setVisibilityDate: postData.setVisibilityDate ?? false,
                      visibilityDate: postData.visibilityDate || "October 8, 2026",
                      visibilityTime: postData.visibilityTime || "12:00 PM",
                      visibilityTimezone: postData.visibilityTimezone || "GMT+7",
                    })
                  }
                />
              </BlockStack>

              {postData.visibility === "hidden" && (
                <div style={{ paddingLeft: "24px", marginTop: "4px" }}>
                  <BlockStack gap="200">
                    <Checkbox
                      label="Set visibility date"
                      checked={Boolean(postData.setVisibilityDate)}
                      onChange={(newVal) => onChange({ setVisibilityDate: newVal })}
                    />

                    <BlockStack gap="200">
                      <div
                        ref={datePopoverRef}
                        style={{ position: "relative", width: "100%" }}
                      >
                        <button
                          type="button"
                          id="visibility-date-picker-button"
                          onClick={() => {
                            setIsDatePopoverOpen((prev) => !prev);
                            setIsTimePopoverOpen(false);
                          }}
                          style={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-start",
                            gap: "8px",
                            minHeight: "36px",
                            height: "36px",
                            padding: "6px 12px",
                            backgroundColor: "#ffffff",
                            border: isDatePopoverOpen
                              ? "2px solid #005bd3"
                              : "1px solid #8c9196",
                            borderRadius: "8px",
                            cursor: "pointer",
                            textAlign: "left",
                            boxShadow: isDatePopoverOpen
                              ? "0 0 0 1px #005bd3"
                              : "none",
                            boxSizing: "border-box",
                            transition: "border-color 0.15s ease, box-shadow 0.15s ease",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              color: "#5c5f62",
                              flexShrink: 0,
                            }}
                          >
                            <Icon source={CalendarIcon} tone="subdued" />
                          </div>
                          <span
                            style={{
                              fontSize: "14px",
                              color: "#202223",
                              fontWeight: 400,
                              flex: 1,
                            }}
                          >
                            {postData.visibilityDate || "October 8, 2026"}
                          </span>
                        </button>

                        {isDatePopoverOpen && (
                          <div
                            style={{
                              position: "absolute",
                              top: "calc(100% + 4px)",
                              left: 0,
                              zIndex: 9999,
                              backgroundColor: "#ffffff",
                              borderRadius: "12px",
                              boxShadow:
                                "0 0 0 1px rgba(0, 0, 0, 0.08), 0 4px 20px rgba(0, 0, 0, 0.15)",
                              padding: "12px",
                              minWidth: "290px",
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <DatePicker
                              month={dateViewMonth}
                              year={dateViewYear}
                              onChange={handleDateSelect}
                              onMonthChange={(m, y) =>
                                setDateView({ dateViewMonth: m, dateViewYear: y })
                              }
                              selected={{
                                start: selectedDateObj,
                                end: selectedDateObj,
                              }}
                            />
                          </div>
                        )}
                      </div>

                      <div
                        ref={timePopoverRef}
                        style={{ position: "relative", width: "100%" }}
                      >
                        <button
                          type="button"
                          id="visibility-time-picker-button"
                          onClick={() => {
                            setIsTimePopoverOpen((prev) => !prev);
                            setIsDatePopoverOpen(false);
                          }}
                          style={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            minHeight: "36px",
                            height: "36px",
                            padding: "6px 12px",
                            backgroundColor: "#ffffff",
                            border: isTimePopoverOpen
                              ? "2px solid #005bd3"
                              : "1px solid #8c9196",
                            borderRadius: "8px",
                            cursor: "pointer",
                            textAlign: "left",
                            boxShadow: isTimePopoverOpen
                              ? "0 0 0 1px #005bd3"
                              : "none",
                            boxSizing: "border-box",
                            transition: "border-color 0.15s ease, box-shadow 0.15s ease",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                color: "#5c5f62",
                                flexShrink: 0,
                              }}
                            >
                              <Icon source={ClockIcon} tone="subdued" />
                            </div>
                            <span
                              style={{
                                fontSize: "14px",
                                color: "#202223",
                                fontWeight: 400,
                              }}
                            >
                              {postData.visibilityTime || "12:00 PM"}
                            </span>
                          </div>
                          <span
                            style={{
                              color: "#6d7175",
                              fontSize: "13px",
                              fontWeight: 400,
                            }}
                          >
                            {postData.visibilityTimezone || "GMT+7"}
                          </span>
                        </button>

                        {isTimePopoverOpen && (
                          <div
                            style={{
                              position: "absolute",
                              top: "calc(100% + 4px)",
                              left: 0,
                              right: 0,
                              zIndex: 9999,
                              backgroundColor: "#ffffff",
                              borderRadius: "8px",
                              boxShadow:
                                "0 0 0 1px rgba(0, 0, 0, 0.08), 0 4px 20px rgba(0, 0, 0, 0.15)",
                              maxHeight: "220px",
                              overflowY: "auto",
                              padding: "4px 0",
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {TIME_OPTIONS.map((timeStr) => {
                              const isSelected =
                                (postData.visibilityTime || "12:00 PM") === timeStr;
                              return (
                                <div
                                  key={timeStr}
                                  onClick={() => {
                                    onChange({ visibilityTime: timeStr });
                                    setIsTimePopoverOpen(false);
                                  }}
                                  style={{
                                    padding: "8px 16px",
                                    fontSize: "13.5px",
                                    textAlign: "left",
                                    color: isSelected ? "#005bd3" : "#202223",
                                    fontWeight: isSelected ? 600 : 400,
                                    backgroundColor: isSelected
                                      ? "#f0f7ff"
                                      : "transparent",
                                    cursor: "pointer",
                                    transition: "background-color 0.1s ease",
                                  }}
                                  onMouseEnter={(e) => {
                                    if (!isSelected)
                                      e.currentTarget.style.backgroundColor =
                                        "#f6f6f7";
                                  }}
                                  onMouseLeave={(e) => {
                                    if (!isSelected)
                                      e.currentTarget.style.backgroundColor =
                                        "transparent";
                                  }}
                                >
                                  {timeStr}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </BlockStack>
                  </BlockStack>
                </div>
              )}
            </BlockStack>

            <div className="sb-card__divider-top">
              <BlockStack gap="300">
                <BlockStack gap="150">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text as="span" variant="bodyMd">
                      Author
                    </Text>
                    <Button
                      variant="plain"
                      size="slim"
                      onClick={() => navigate("/authors")}
                    >
                      Manage
                    </Button>
                  </InlineStack>

                  <div ref={authorPopoverRef} style={{ position: "relative" }}>
                    <button
                      type="button"
                      onClick={() => setIsAuthorPopoverOpen((v) => !v)}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "7px 10px",
                        backgroundColor: "#ffffff",
                        border: isAuthorPopoverOpen
                          ? "1.5px solid #005bd3"
                          : "1px solid #8a8f94",
                        borderRadius: "8px",
                        cursor: "pointer",
                        textAlign: "left",
                        boxSizing: "border-box",
                        minHeight: "42px",
                        transition: "border-color 0.12s ease",
                      }}
                    >
                      {matchedSavedAuthor ? (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            minWidth: 0,
                            flex: 1,
                          }}
                        >
                          <Avatar
                            customer
                            size="sm"
                            name={matchedSavedAuthor.name}
                            source={
                              /^https?:\/\/|^data:image\//i.test(
                                matchedSavedAuthor.avatarUrl || ""
                              )
                                ? matchedSavedAuthor.avatarUrl
                                : undefined
                            }
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontSize: "13px",
                                fontWeight: 600,
                                color: "#202223",
                                lineHeight: "1.3",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {matchedSavedAuthor.name}
                            </div>
                            {matchedSavedAuthor.jobTitle && (
                              <div
                                style={{
                                  fontSize: "11.5px",
                                  color: "#6d7175",
                                  lineHeight: "1.25",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {matchedSavedAuthor.jobTitle}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : legacyAuthorName ? (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            minWidth: 0,
                            flex: 1,
                          }}
                        >
                          <Avatar customer size="sm" name={legacyAuthorName} />
                          <span
                            style={{
                              fontSize: "13px",
                              fontWeight: 500,
                              color: "#202223",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {legacyAuthorName}
                          </span>
                          <Badge tone="attention" size="small">
                            {t("studio.editor.unlinked")}
                          </Badge>
                        </div>
                      ) : (
                        <span
                          style={{
                            fontSize: "13px",
                            color: "#202223",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          Default (Store Default)
                        </span>
                      )}

                      <span
                        style={{
                          display: "inline-flex",
                          color: "#5c5f62",
                          flexShrink: 0,
                        }}
                      >
                        <Icon
                          source={
                            isAuthorPopoverOpen ? ChevronUpIcon : ChevronDownIcon
                          }
                        />
                      </span>
                    </button>

                    {isAuthorPopoverOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          position: "absolute",
                          top: "calc(100% + 4px)",
                          left: 0,
                          right: 0,
                          zIndex: 9999,
                          backgroundColor: "#ffffff",
                          borderRadius: "8px",
                          boxShadow:
                            "0 0 0 1px rgba(0, 0, 0, 0.08), 0 4px 18px rgba(0, 0, 0, 0.14)",
                          maxHeight: "240px",
                          overflowY: "auto",
                          padding: "4px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChange({
                              author: "Default (Store Default)",
                              authorId: null,
                              authorProfile: null,
                            });
                            setIsAuthorPopoverOpen(false);
                          }}
                          style={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "8px 10px",
                            border: "none",
                            borderRadius: "6px",
                            backgroundColor:
                              !matchedSavedAuthor && !legacyAuthorName
                                ? "#f0f7ff"
                                : "transparent",
                            color:
                              !matchedSavedAuthor && !legacyAuthorName
                                ? "#005bd3"
                                : "#202223",
                            fontSize: "13px",
                            fontWeight:
                              !matchedSavedAuthor && !legacyAuthorName ? 600 : 400,
                            cursor: "pointer",
                            textAlign: "left",
                          }}
                        >
                          <span>Default (Store Default)</span>
                        </button>

                        {savedAuthors.map((a) => {
                          const id = String(a.id || a._id);
                          const isSelected =
                            matchedSavedAuthor &&
                            String(
                              matchedSavedAuthor.id || matchedSavedAuthor._id
                            ) === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                onChange({
                                  author: a.name,
                                  authorId: id,
                                  authorProfile: buildAuthorProfileSnapshot(a),
                                });
                                setIsAuthorPopoverOpen(false);
                              }}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "8px",
                                padding: "7px 10px",
                                border: "none",
                                borderRadius: "6px",
                                backgroundColor: isSelected
                                  ? "#f0f7ff"
                                  : "transparent",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) => {
                                if (!isSelected)
                                  e.currentTarget.style.backgroundColor =
                                    "#f6f6f7";
                              }}
                              onMouseLeave={(e) => {
                                if (!isSelected)
                                  e.currentTarget.style.backgroundColor =
                                    "transparent";
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  minWidth: 0,
                                  flex: 1,
                                }}
                              >
                                <Avatar
                                  customer
                                  size="xs"
                                  name={a.name}
                                  source={
                                    /^https?:\/\/|^data:image\//i.test(
                                      a.avatarUrl || ""
                                    )
                                      ? a.avatarUrl
                                      : undefined
                                  }
                                />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div
                                    style={{
                                      fontSize: "13px",
                                      fontWeight: isSelected ? 600 : 500,
                                      color: isSelected ? "#005bd3" : "#202223",
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                    }}
                                  >
                                    {a.name}
                                  </div>
                                  {a.jobTitle && (
                                    <div
                                      style={{
                                        fontSize: "11.5px",
                                        color: "#6d7175",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {a.jobTitle}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {a.isDefault && (
                                <Badge tone="info" size="small">
                                  Default
                                </Badge>
                              )}
                            </button>
                          );
                        })}

                        {savedAuthors.length === 0 && (
                          <div
                            style={{
                              padding: "8px 10px",
                              borderTop: "1px solid #f1f2f4",
                              marginTop: "2px",
                            }}
                          >
                            <Button
                              size="micro"
                              variant="plain"
                              onClick={() => {
                                setIsAuthorPopoverOpen(false);
                                navigate("/authors");
                              }}
                            >
                              + Create author in Authors tab
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {legacyAuthorName && (
                    <InlineStack align="space-between" blockAlign="center" gap="200">
                      <Text as="span" variant="bodyXs" tone="subdued">
                        {t("studio.editor.notInAuthors")}
                      </Text>
                      <Button
                        size="micro"
                        variant="plain"
                        loading={savingLegacyAuthor}
                        onClick={handleSaveLegacyToAuthors}
                      >
                        {t("studio.editor.saveToAuthors")}
                      </Button>
                    </InlineStack>
                  )}
                </BlockStack>

                <Select
                  label={t("studio.editor.blog")}
                  requiredIndicator
                  options={blogOptions}
                  value={
                    postData.blogCategory !== undefined
                      ? postData.blogCategory
                      : "News"
                  }
                  onChange={(val) => onChange({ blogCategory: val })}
                />
              </BlockStack>
            </div>
          </div>

          <div className="sb-card sb-seo-card">
            <div className="sb-card__header-row sb-seo-card__header">
              <Text variant="headingSm" as="h6">
                {t("studio.editor.seoListing")}
              </Text>
              <Button
                variant="plain"
                size="slim"
                icon={showSearchPreview ? ChevronUpIcon : ChevronDownIcon}
                onClick={() => setShowSearchPreview((v) => !v)}
              >
                {showSearchPreview ? t("studio.editor.hidePreview") : t("common.preview")}
              </Button>
            </div>

            <Collapsible
              open={showSearchPreview}
              transition={{ duration: "200ms", timingFunction: "ease-in-out" }}
              expandOnPrint
            >
              <div className="sb-seo-preview">
                <div className="sb-seo-preview__title">
                  {trimPreviewString(seoTitleValue || "Blog post SEO title", 70)}
                </div>
                <div className="sb-seo-preview__url">
                  {`/blogs/${(postData.blogCategory || "news").toLowerCase()}/${currentHandle}`}
                </div>
                <div className="sb-seo-preview__description">
                  {trimPreviewString(
                    metaDescValue || "Add a meta description to preview how your article appears in Google Search.",
                    160
                  )}
                </div>
              </div>
            </Collapsible>

            <div className="sb-seo-field">
              <div className="sb-seo-field__header">
                <span className="sb-seo-field__label">
                  SEO title
                  <span className="sb-seo-field__required" aria-hidden="true">*</span>
                </span>
                <InlineStack gap="200">
                  <Button variant="plain" size="slim" onClick={handleAutoFillSeoTitle}>
                    {t("studio.editor.autoFill")}
                  </Button>
                  <Button
                    variant="plain"
                    size="slim"
                    icon={MagicIcon}
                    loading={isOptimizingSeoTitle}
                    disabled={isOptimizingSeoTitle || (!postData.keyword && !postData.title && !postData.seoTitle)}
                    onClick={handleOptimizeSeoTitleWithAi}
                  >
                    {t("studio.editor.improveWithAi")}
                  </Button>
                </InlineStack>
              </div>
              <TextField
                label="SEO title"
                labelHidden
                multiline={2}
                value={seoTitleValue}
                onChange={(val) => onChange({ seoTitle: val.replace(/\r?\n/g, " ") })}
                placeholder="Enter a clear, search-friendly title..."
                autoComplete="off"
              />
              {renderLengthMeter(seoTitleValue.length, 70, titleStatus)}
              {seoTitleValue.length > 70 && (
                <Text variant="bodyXs" tone="caution">
                  Keep SEO title &lt;= 70 chars so it displays cleanly on Google SERP.
                </Text>
              )}
              {seoTitleCandidates.length > 1 && (
                <BlockStack gap="100">
                  <Text variant="bodyXs" tone="subdued">
                    Top {seoTitleCandidates.length} SEO suggestions:
                  </Text>
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    {seoTitleCandidates.map((cand, idx) => {
                      const isSelected = cand.title === seoTitleValue;
                      return (
                        <button
                          key={cand.title}
                          type="button"
                          onClick={() => onChange({ seoTitle: cand.title })}
                          style={{
                            padding: "5px 8px",
                            borderRadius: "6px",
                            border: isSelected ? "1px solid #005bd3" : "1px solid #e4e4e7",
                            backgroundColor: isSelected ? "#eff6ff" : "#fafafa",
                            color: isSelected ? "#005bd3" : "#3f3f46",
                            fontSize: "11px",
                            cursor: "pointer",
                            textAlign: "left",
                            lineHeight: 1.35,
                          }}
                        >
                          #{idx + 1} {cand.title} ({cand.seoScore} SEO • {cand.length}c)
                        </button>
                      );
                    })}
                  </div>
                </BlockStack>
              )}
            </div>

            <div className="sb-seo-field">
              <div className="sb-seo-field__header">
                <span className="sb-seo-field__label">
                  Meta description
                  <span className="sb-seo-field__required" aria-hidden="true">*</span>
                </span>
                <Button
                  variant="plain"
                  size="slim"
                  icon={MagicIcon}
                  loading={isGeneratingMetaDesc}
                  disabled={isGeneratingMetaDesc}
                  onClick={handleGenerateMetaDesc}
                >
                  {t("studio.editor.generateWithAi")}
                </Button>
              </div>
              <TextField
                label={t("studio.editor.metaDescription")}
                labelHidden
                multiline={3}
                value={metaDescValue}
                onChange={(val) => onChange({ metaDescription: val.slice(0, 320) })}
                placeholder="Summarize this post for search engines..."
                autoComplete="off"
              />
              {renderLengthMeter(metaDescValue.length, 160, descStatus)}
            </div>

            <div className="sb-seo-field">
              <div className="sb-seo-field__header">
                <span className="sb-seo-field__label">
                  {t("studio.editor.urlAndHandle")}
                  <span className="sb-seo-field__required" aria-hidden="true">*</span>
                </span>
                <Button variant="plain" size="slim" onClick={handleOpenEditUrlModal}>
                  {t("common.edit")}
                </Button>
              </div>
              <div
                className="sb-url-handle-box is-clickable"
                role="button"
                tabIndex={0}
                onClick={handleOpenEditUrlModal}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleOpenEditUrlModal();
                  }
                }}
              >
                <span className="sb-url-handle-prefix">
                  {`/${(postData.blogCategory || "news").toLowerCase()}/`}
                </span>
                {currentHandle ? (
                  <span className="sb-url-handle-slug">{currentHandle}</span>
                ) : (
                  <span className="sb-url-handle-placeholder">No URL handle set</span>
                )}
              </div>
            </div>
          </div>

          {/* Card 3: Featured Image */}
          <div className="sb-card">
            <div className="sb-card__header-row">
              <Text variant="headingSm" as="h6">
                {t("studio.editor.featuredImage")}
              </Text>
              <Button
                variant="plain"
                icon={MagicIcon}
                onClick={onOpenAiImageModal}
              >
                {t("studio.editor.generateWithAi")}
              </Button>
            </div>

            <div
              style={{
                border: "1px dashed #d4d4d8",
                borderRadius: "8px",
                padding: "14px",
                backgroundColor: "#fafafa",
                textAlign: "center",
              }}
            >
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleFileUpload}
              />

              {postData.featuredImage ? (
                <BlockStack gap="200">
                  <img
                    src={postData.featuredImage}
                    alt={postData.imageAlt || "Featured preview"}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (postData.imageFallbackUrl && e.target.src !== postData.imageFallbackUrl) {
                        e.target.src = postData.imageFallbackUrl;
                        return;
                      }
                      e.target.onerror = null;
                    }}
                    style={{
                      width: "100%",
                      height: "auto",
                      maxHeight: "220px",
                      objectFit: "contain",
                      display: "block",
                      backgroundColor: "#f9fafb",
                      borderRadius: "6px",
                      border: "1px solid #e4e4e7",
                    }}
                  />
                  <InlineStack gap="200" align="center">
                    <Button size="slim" icon={UploadIcon} onClick={() => fileInputRef.current?.click()}>
                      Replace
                    </Button>
                    <Button
                      size="slim"
                      icon={DeleteIcon}
                      tone="critical"
                      variant="plain"
                      onClick={() => onChange({ featuredImage: null })}
                    >
                      Remove
                    </Button>
                  </InlineStack>
                </BlockStack>
              ) : (
                <InlineStack gap="200" align="center">
                  <Button size="slim" icon={UploadIcon} onClick={() => fileInputRef.current?.click()}>
                    {t("studio.editor.uploadFile")}
                  </Button>
                  <Button size="slim" icon={ImageIcon} onClick={onOpenLibraryModal}>
                    {t("studio.editor.selectFromLibrary")}
                  </Button>
                </InlineStack>
              )}
            </div>

            <TextField
              label={t("studio.editor.insertImageUrl")}
              value={imageUrlInput}
              onChange={setImageUrlInput}
              placeholder="https://..."
              autoComplete="off"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveImageUrl();
                }
              }}
              connectedRight={
                <Button onClick={handleSaveImageUrl} disabled={!imageUrlInput.trim()}>
                  {t("studio.editor.save")}
                </Button>
              }
            />

            <BlockStack gap="100">
              <InlineStack align="space-between">
                <Text variant="bodySm" tone="subdued">
                  {t("studio.editor.imageAlt")}
                </Text>
                <Button variant="plain" onClick={handleAutoFillAlt}>
                  {t("studio.editor.autoFill")}
                </Button>
              </InlineStack>
              <TextField
                label={t("studio.editor.imageAlt")}
                labelHidden
                value={postData.imageAlt || ""}
                onChange={(val) => onChange({ imageAlt: val.slice(0, 250) })}
                placeholder={t("studio.editor.imageAltPlaceholder")}
                autoComplete="off"
              />
              <Text variant="bodyXs" tone="subdued">
                {(postData.imageAlt || "").length}/250
              </Text>
            </BlockStack>

            <BlockStack gap="200">
              <InlineStack align="space-between" blockAlign="center">
                <Text variant="bodySm" tone="subdued">
                  {t("studio.editor.imageSizeScope")}
                </Text>
                <ButtonGroup variant="segmented">
                  <Button
                    size="slim"
                    pressed={(postData.imageScope || "All devices") === "All devices"}
                    onClick={() => onChange({ imageScope: "All devices" })}
                  >
                    {t("studio.editor.allDevices")}
                  </Button>
                  <Button
                    size="slim"
                    pressed={(postData.imageScope || "All devices") === "Per device"}
                    onClick={() => onChange({ imageScope: "Per device" })}
                  >
                    {t("studio.editor.perDevice")}
                  </Button>
                </ButtonGroup>
              </InlineStack>

              {postData.imageScope === "Per device" ? (
                <BlockStack gap="200">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="bodySm" tone="subdued">
                      {t("studio.editor.selectDeviceToConfig")}
                    </Text>
                    <ButtonGroup variant="segmented">
                      <Button
                        size="slim"
                        icon={DesktopIcon}
                        pressed={configDevice === "desktop"}
                        onClick={() => setConfigDevice("desktop")}
                        accessibilityLabel="Desktop config"
                      />
                      <Button
                        size="slim"
                        icon={TabletIcon}
                        pressed={configDevice === "tablet"}
                        onClick={() => setConfigDevice("tablet")}
                        accessibilityLabel="Tablet config"
                      />
                      <Button
                        size="slim"
                        icon={MobileIcon}
                        pressed={configDevice === "mobile"}
                        onClick={() => setConfigDevice("mobile")}
                        accessibilityLabel="Mobile config"
                      />
                    </ButtonGroup>
                  </InlineStack>

                  <Select
                    label={`${configDevice.charAt(0).toUpperCase() + configDevice.slice(1)} image size`}
                    options={imageSizeOptions}
                    value={
                      postData.deviceImageSizes?.[configDevice] ||
                      (configDevice === "mobile" ? "100%" : "original")
                    }
                    onChange={(val) => {
                      const currentSizes = postData.deviceImageSizes || {
                        desktop: "original",
                        tablet: "original",
                        mobile: "100%",
                      };
                      onChange({
                        deviceImageSizes: {
                          ...currentSizes,
                          [configDevice]: val,
                        },
                      });
                    }}
                  />
                </BlockStack>
              ) : (
                <BlockStack gap="150">
                  <Select
                    label={t("studio.editor.desktopImageSize")}
                    options={imageSizeOptions}
                    value={postData.imageSize || "original"}
                    onChange={(val) => onChange({ imageSize: val })}
                  />
                  {postData.imageSize === "custom" && (
                    <TextField
                      label="Custom size (e.g. 750px or 80%)"
                      value={postData.customImageSize || ""}
                      onChange={(val) => onChange({ customImageSize: val })}
                      placeholder="750px"
                      autoComplete="off"
                    />
                  )}
                </BlockStack>
              )}
            </BlockStack>
          </div>

          <div className="sb-collapsible-card">
            <button
              type="button"
              className="sb-collapsible-card__trigger"
              aria-expanded={showMetadataSection}
              onClick={() => setShowMetadataSection((v) => !v)}
            >
              <div className="sb-collapsible-card__title-wrap">
                <Text variant="headingSm" as="h6">
                  {t("studio.editor.keywordsTagsExcerpt")}
                </Text>
                <Text variant="bodyXs" tone="subdued" as="span" truncate>
                  {metadataSubtitle}
                </Text>
              </div>
              <Icon source={showMetadataSection ? ChevronUpIcon : ChevronDownIcon} />
            </button>
            <Collapsible
              open={showMetadataSection}
              transition={{ duration: "200ms", timingFunction: "ease-in-out" }}
              expandOnPrint
            >
              <div className="sb-collapsible-card__body">
                <BlockStack gap="300">
                  <TextField
                    label={t("studio.editor.focusKeywords")}
                    value={postData.keyword || ""}
                    onChange={(val) => onChange({ keyword: val })}
                    placeholder={t("studio.editor.focusKeywords")}
                    autoComplete="off"
                  />

                  <BlockStack gap="100">
                    <InlineStack align="space-between">
                      <Text variant="bodySm" tone="subdued">
                        {t("studio.editor.tags")}
                      </Text>
                      <Button
                        variant="plain"
                        icon={MagicIcon}
                        loading={isGeneratingTags}
                        disabled={isGeneratingTags}
                        onClick={handleGenerateTags}
                      >
                        {t("studio.editor.generateWithAi")}
                      </Button>
                    </InlineStack>
                    <TextField
                      label={t("studio.editor.tags")}
                      labelHidden
                      value={postData.tags || ""}
                      onChange={(val) => onChange({ tags: val })}
                      placeholder="ecommerce, shopify, geo-seo..."
                      autoComplete="off"
                    />
                  </BlockStack>

                  <Divider />

                  <BlockStack gap="150">
                    <InlineStack align="space-between">
                      <Text variant="bodySm" fontWeight="medium">
                        {t("studio.editor.excerpt")}
                      </Text>
                      <Button
                        variant="plain"
                        icon={MagicIcon}
                        loading={isGeneratingExcerpt}
                        disabled={isGeneratingExcerpt}
                        onClick={handleGenerateExcerpt}
                      >
                        {t("studio.editor.generateWithAi")}
                      </Button>
                    </InlineStack>
                    <TextField
                      label={t("studio.editor.excerpt")}
                      labelHidden
                      multiline={3}
                      value={postData.excerpt || ""}
                      onChange={(val) => onChange({ excerpt: val })}
                      placeholder={t("studio.editor.excerptPlaceholder")}
                      autoComplete="off"
                    />
                  </BlockStack>
                </BlockStack>
              </div>
            </Collapsible>
          </div>

          <div className="sb-collapsible-card">
            <button
              type="button"
              className="sb-collapsible-card__trigger"
              aria-expanded={showInternalLinksSection}
              onClick={() => setShowInternalLinksSection((v) => !v)}
            >
              <div className="sb-collapsible-card__title-wrap">
                <Text variant="headingSm" as="h6">
                  {t("studio.editor.internalLinks")}
                </Text>
                <Text variant="bodyXs" tone="subdued" as="span">
                  {internalLinksCount > 0
                    ? t("studio.editor.internalLinksCount", { count: internalLinksCount })
                    : t("studio.editor.internalLinksEmptySub")}
                </Text>
              </div>
              <Icon source={showInternalLinksSection ? ChevronUpIcon : ChevronDownIcon} />
            </button>
            <Collapsible
              open={showInternalLinksSection}
              transition={{ duration: "200ms", timingFunction: "ease-in-out" }}
              expandOnPrint
            >
              <div className="sb-collapsible-card__body">
                <BlockStack gap="200">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="bodySm" tone="subdued">
                      {t("studio.editor.suggestedStoreArticles")}
                    </Text>
                    <Button variant="plain" onClick={handleSuggestLinks}>
                      {t("studio.editor.suggestLinks")}
                    </Button>
                  </InlineStack>
                  {postData.internalLinks && postData.internalLinks.length > 0 ? (
                    <BlockStack gap="150">
                      {postData.internalLinks.map((link, idx) => (
                        <Box
                          key={idx}
                          padding="200"
                          background="bg-surface-secondary"
                          borderRadius="200"
                          borderWidth="025"
                          borderColor="border"
                        >
                          <Text variant="bodySm" tone="interactive">
                            {link.title}
                          </Text>
                        </Box>
                      ))}
                    </BlockStack>
                  ) : (
                    <Text variant="bodyXs" tone="subdued">
                      {t("studio.editor.internalLinksEmpty")}
                    </Text>
                  )}
                </BlockStack>
              </div>
            </Collapsible>
          </div>
        </div>
      </div>

      <Modal
        open={isEditUrlModalOpen}
        onClose={() => setIsEditUrlModalOpen(false)}
        title="Edit URL handle"
        primaryAction={{
          content: "Save",
          onAction: handleSaveEditUrl,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setIsEditUrlModalOpen(false),
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Select
              label="Blog"
              requiredIndicator
              options={blogOptions}
              value={editUrlBlog}
              onChange={setEditUrlBlog}
            />
            <TextField
              label="URL handle"
              requiredIndicator
              prefix={`/${(editUrlBlog || "news").toLowerCase()}/`}
              value={editUrlHandle}
              onChange={setEditUrlHandle}
              helpText="The URL handle is used to create the web address for your blog post"
              autoComplete="off"
            />
          </BlockStack>
        </Modal.Section>
      </Modal>
    </div>
  );
}

export default ScratchSidebarPostSettings;
