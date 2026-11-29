import { useEffect, useRef } from "react";

export const SOCIAL_PLATFORM_CONFIG = {
  linkedin: { name: "LinkedIn", brandColor: "#0A66C2", textColor: "#FFFFFF" },
  instagram: {
    name: "Instagram",
    brandColor: "#E1306C",
    brandGradient:
      "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)",
    textColor: "#FFFFFF",
  },
  facebook: { name: "Facebook", brandColor: "#1877F2", textColor: "#FFFFFF" },
  x: { name: "X", brandColor: "#000000", textColor: "#FFFFFF" },
  twitter: { name: "X", brandColor: "#000000", textColor: "#FFFFFF" },
  youtube: { name: "YouTube", brandColor: "#FF0000", textColor: "#FFFFFF" },
  tiktok: { name: "TikTok", brandColor: "#000000", textColor: "#FFFFFF" },
  pinterest: { name: "Pinterest", brandColor: "#E60023", textColor: "#FFFFFF" },
  discord: { name: "Discord", brandColor: "#5865F2", textColor: "#FFFFFF" },
  threads: { name: "Threads", brandColor: "#000000", textColor: "#FFFFFF" },
  reddit: { name: "Reddit", brandColor: "#FF4500", textColor: "#FFFFFF" },
  whatsapp: { name: "WhatsApp", brandColor: "#25D366", textColor: "#FFFFFF" },
  telegram: { name: "Telegram", brandColor: "#229ED9", textColor: "#FFFFFF" },
  github: { name: "GitHub", brandColor: "#24292e", textColor: "#FFFFFF" },
  website: { name: "Website", brandColor: "#334155", textColor: "#FFFFFF" },
};

export function renderSocialSvgIcon(platform, color = "currentColor", size = 19) {
  const key = (platform || "website").toLowerCase();
  switch (key) {
    case "linkedin":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect x="2" y="9" width="4" height="12" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      );
    case "instagram":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case "facebook":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      );
    case "twitter":
    case "x":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4l11.733 16h4.267l-11.733 -16z" />
          <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
        </svg>
      );
    case "youtube":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
          <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
        </svg>
      );
    case "tiktok":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
        </svg>
      );
    case "pinterest":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="12" x2="12" y2="21" />
          <path d="M8 20l4-9" />
          <circle cx="12" cy="9" r="7" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </svg>
      );
    case "telegram":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
  }
}

export function renderContactChannelIcon(type, color = "#1e293b") {
  const key = (type || "email").toLowerCase();
  if (key === "email") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </svg>
    );
  }
  if (key === "phone") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="7" y="2" width="10" height="20" rx="2" />
        <circle cx="12" cy="18" r="1" />
        <path d="M18 8a6 6 0 0 1 0 8" />
        <path d="M6 8a6 6 0 0 0 0 8" />
      </svg>
    );
  }
  if (key === "headquarters" || key === "address") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7z" />
        <circle cx="12" cy="9" r="2.5" />
        <ellipse cx="12" cy="21" rx="6" ry="1.5" />
      </svg>
    );
  }
  return renderSocialSvgIcon(key === "website" ? "website" : key, color, 34);
}

export function RichEditableText({
  html,
  onChange,
  onFocus,
  onBlur,
  onSlashTrigger,
  placeholder = "Type '/' to add elements",
  style = {},
  className = "",
  tagName = "div",
}) {
  const contentRef = useRef(null);
  const lastSyncedHtmlRef = useRef(null);

  useEffect(() => {
    if (contentRef.current && document.activeElement !== contentRef.current) {
      const normalizedHtml = html || "";
      if (contentRef.current.innerHTML !== normalizedHtml) {
        contentRef.current.innerHTML = normalizedHtml;
      }
      lastSyncedHtmlRef.current = contentRef.current.innerHTML;
    }
  }, [html]);

  const handleInput = (e) => {
    if (contentRef.current && onChange) {
      const rawText = contentRef.current.innerText || "";
      if (rawText.trim() === "" && contentRef.current.innerHTML !== "") {
        contentRef.current.innerHTML = "";
      }
      if (e?.nativeEvent?.data === "/" && rawText.trim() === "/" && onSlashTrigger) {
        onSlashTrigger();
      }
      const nextHtml = contentRef.current.innerHTML;
      if (lastSyncedHtmlRef.current !== null && nextHtml === lastSyncedHtmlRef.current) {
        return;
      }
      lastSyncedHtmlRef.current = nextHtml;
      onChange(nextHtml);
    }
  };

  const Component = tagName;
  const hasBlockHtml = /<(p|div|ul|ol|blockquote|h[1-6]|br)\b/i.test(html || "");

  return (
    <Component
      ref={contentRef}
      contentEditable
      suppressContentEditableWarning
      onInput={handleInput}
      onFocus={(e) => {
        if (contentRef.current && lastSyncedHtmlRef.current === null) {
          lastSyncedHtmlRef.current = contentRef.current.innerHTML;
        }
        if (onFocus) onFocus(e);
      }}
      onBlur={(e) => {
        handleInput();
        if (onBlur) onBlur(e);
      }}
      data-placeholder={placeholder}
      className={`rich-editable-text ${className}`}
      style={{
        width: "100%",
        minHeight: "1.2em",
        outline: "none",
        border: "none",
        backgroundColor: "transparent",
        wordBreak: "break-word",
        overflowWrap: "break-word",
        whiteSpace: hasBlockHtml ? "normal" : "pre-wrap",
        margin: 0,
        padding: 0,
        ...style,
      }}
    />
  );
}

