import * as cheerio from "cheerio";
import { getFaqItems } from "../../../shared/faq.js";

const escapeHtml = (str = "") =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const stripHtmlTags = (str = "") =>
  String(str ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const sanitizeRichHtml = (raw = "") =>
  String(raw ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");

const toSlugId = (text = "", idx = 0) => {
  const base = stripHtmlTags(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `tpt-h-${base || "section"}-${idx + 1}`;
};

const extractYoutubeId = (url = "") => {
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1).split("/")[0] || "";
    if (u.pathname.includes("/shorts/")) {
      return u.pathname.split("/shorts/")[1]?.split("/")[0] || "";
    }
    if (u.pathname.includes("/embed/")) {
      return u.pathname.split("/embed/")[1]?.split("/")[0] || "";
    }
    return u.searchParams.get("v") || "";
  } catch {
    return "";
  }
};

const extractVimeoId = (url = "") => {
  const m = String(url || "").match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  return m?.[1] || "";
};

const getAspectRatioCss = (val = "") => {
  if (val === "Standard (4:3)") return "4 / 3";
  if (val === "Widescreen (16:9)") return "16 / 9";
  if (val === "Portrait (3:4)") return "3 / 4";
  if (val === "Original") return "auto";
  return "1 / 1";
};

const TOC_STYLES = `<style>
.tpt-toc {
  background-color: #f8fafc;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.03);
  padding: 18px 22px;
  margin: 16px 0 20px;
  box-sizing: border-box;
}
.tpt-toc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 2px 12px 2px;
  margin-bottom: 10px;
  min-height: 28px;
  border-bottom: 1px solid #e5e7eb;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  transition: padding-bottom 0.28s cubic-bezier(0.22, 1, 0.36, 1), margin-bottom 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.22s ease;
}
.tpt-toc-header.is-collapsible {
  cursor: pointer;
  user-select: none;
}
.tpt-toc.is-collapsed .tpt-toc-header {
  padding-bottom: 2px;
  margin-bottom: 0;
  border-bottom-color: transparent;
}
.tpt-toc-chevron {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #374151;
  flex-shrink: 0;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}
.tpt-toc.is-collapsed .tpt-toc-chevron {
  transform: rotate(-180deg);
}
.tpt-toc-collapse {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
}
.tpt-toc.is-collapsed .tpt-toc-collapse {
  grid-template-rows: 0fr;
  opacity: 0;
}
.tpt-toc-collapse-inner {
  overflow: hidden;
  min-height: 0;
}
.tpt-toc-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0 !important;
  padding: 0;
}
.tpt-toc-list.is-numbered,
.tpt-toc-list.is-bulleted,
.tpt-toc-list.is-roman {
  padding-left: 20px;
}
.tpt-toc-list.toc-columns-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 20px;
  row-gap: 4px;
}
.tpt-toc-list.toc-columns-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 18px;
  row-gap: 4px;
}
@media (max-width: 640px) {
  .tpt-toc {
    padding: 14px 16px;
  }
  .tpt-toc-list.toc-columns-2,
  .tpt-toc-list.toc-columns-3 {
    grid-template-columns: 1fr;
  }
}
.tpt-toc-link {
  display: block;
  padding: 5px 8px;
  border-radius: 6px;
  text-decoration: none !important;
  font-size: 14.5px;
  line-height: 1.5;
  font-weight: 400;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.tpt-toc-link:hover {
  background-color: rgba(17, 24, 39, 0.05);
  text-decoration: none !important;
}
@media (prefers-reduced-motion: reduce) {
  .tpt-toc-header,
  .tpt-toc-chevron,
  .tpt-toc-collapse {
    transition: none !important;
  }
}
</style>`;

const TOC_SCRIPT = `<script>
(function(){
  if (window.__tptTocBound) return;
  window.__tptTocBound = true;
  document.addEventListener('click', function(e) {
    var header = e.target && e.target.closest ? e.target.closest('.tpt-toc-header.is-collapsible') : null;
    if (!header) return;
    var nav = header.closest('.tpt-toc');
    if (!nav) return;
    var collapsed = nav.classList.toggle('is-collapsed');
    header.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
  document.addEventListener('keydown', function(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var header = e.target && e.target.closest ? e.target.closest('.tpt-toc-header.is-collapsible') : null;
    if (!header) return;
    e.preventDefault();
    var nav = header.closest('.tpt-toc');
    if (!nav) return;
    var collapsed = nav.classList.toggle('is-collapsed');
    header.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
})();
</script>`;

const compileTableOfContentsHtml = (toc = {}, headings = []) => {
  if (!toc?.enabled || headings.length === 0) return "";

  const tocTitle = toc.title || "Table of Contents";
  const textColor = toc.textColor || "#111827";
  const rawListStyle = toc.listStyle || "none";
  const listStyleType =
    rawListStyle === "numbered" || rawListStyle === "decimal"
      ? "decimal"
      : rawListStyle === "bulleted" || rawListStyle === "disc"
      ? "disc"
      : rawListStyle === "roman"
      ? "upper-roman"
      : "none";
  const listStyleClass =
    listStyleType === "decimal"
      ? "is-numbered"
      : listStyleType === "disc"
      ? "is-bulleted"
      : listStyleType === "upper-roman"
      ? "is-roman"
      : "";
  const layoutClass =
    toc.layout === "3-col"
      ? "toc-columns-3"
      : toc.layout === "2-col"
      ? "toc-columns-2"
      : "";
  const isHierarchical = toc.indentation !== "flat";
  const isCollapsible = Boolean(toc.collapsible);

  const itemsHtml = headings
    .map((h) => {
      const lvl = (h.level || "h2").toLowerCase();
      const indentPx =
        isHierarchical && lvl === "h3" ? 18 : isHierarchical && lvl === "h4" ? 32 : 0;
      return `<li style="margin:0;padding-left:${indentPx}px;list-style-type:${escapeHtml(
        listStyleType
      )};"><a class="tpt-toc-link" href="#${escapeHtml(
        h.anchorId
      )}" style="color:${escapeHtml(textColor)};">${escapeHtml(h.text)}</a></li>`;
    })
    .join("");

  const chevronSvg = `<span class="tpt-toc-chevron" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M5.5 7.5L10 12l4.5-4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

  return `${TOC_STYLES}
<nav class="spb-item type_toc tpt-toc" id="tpt-toc" aria-label="${escapeHtml(tocTitle)}">
  <div class="tpt-toc-header${isCollapsible ? " is-collapsible" : ""}"${
    isCollapsible ? ' role="button" tabindex="0" aria-expanded="true"' : ""
  }>
    <span class="tpt-toc-title" style="color:${escapeHtml(textColor)};">${escapeHtml(
    tocTitle
  )}</span>
    ${isCollapsible ? chevronSvg : ""}
  </div>
  <div class="tpt-toc-collapse">
    <div class="tpt-toc-collapse-inner">
      <ul id="tpt-toc-list" class="tpt-toc-list ${listStyleClass} ${layoutClass}">${itemsHtml}</ul>
    </div>
  </div>
</nav>
${isCollapsible ? TOC_SCRIPT : ""}`;
};

const SOCIAL_SHARE_STYLES = `<style>
.spb-social-row:hover .spb-social-btn:not(:hover) {
  opacity: 0.48;
}
.spb-social-btn {
  position: relative;
  overflow: hidden;
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
  isolation: isolate;
  text-decoration: none !important;
  outline: none !important;
  line-height: 1.2 !important;
  box-sizing: border-box;
  font-family: inherit;
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  transform: translateZ(0);
  transition:
    opacity 0.28s cubic-bezier(0.16, 1, 0.3, 1),
    color 0.24s cubic-bezier(0.16, 1, 0.3, 1),
    border-color 0.26s cubic-bezier(0.16, 1, 0.3, 1);
}
.spb-social-btn:focus-visible {
  box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--brand-color, #111827) !important;
}
.spb-social-btn::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  background-color: var(--brand-color, #111827);
  clip-path: circle(0% at 22px 50%);
  transition: clip-path 0.46s cubic-bezier(0.16, 1, 0.3, 1);
  pointer-events: none;
}
.spb-social-btn:hover::before {
  clip-path: circle(155% at 22px 50%);
}
.spb-social-btn:hover {
  color: #ffffff !important;
  border-color: var(--brand-color, #111827) !important;
}
.spb-social-btn:active::before {
  filter: brightness(0.92);
}
.spb-social-btn__label {
  position: relative;
  z-index: 1;
  transition: color 0.24s cubic-bezier(0.16, 1, 0.3, 1);
}
.spb-social-btn__icon-wrap {
  position: relative;
  z-index: 1;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background-color: #ffffff;
  transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1);
}
.spb-social-btn:hover .spb-social-btn__icon-wrap {
  transform: scale(1.08);
}
.spb-social-btn__icon-wrap svg {
  width: 14px;
  height: 14px;
  display: block;
}
.spb-social-btn.is-circle {
  width: 40px !important;
  height: 40px !important;
  padding: 0 !important;
  border-radius: 9999px !important;
}
.spb-social-btn.is-circle::before {
  clip-path: circle(0% at 50% 50%);
}
.spb-social-btn.is-circle:hover::before {
  clip-path: circle(100% at 50% 50%);
}
.spb-social-btn.is-circle .spb-social-btn__icon-wrap {
  width: 24px;
  height: 24px;
  border-radius: 9999px;
}
.spb-social-btn.is-circle .spb-social-btn__icon-wrap svg {
  width: 16px;
  height: 16px;
}
@media (prefers-reduced-motion: reduce) {
  .spb-social-btn,
  .spb-social-btn::before,
  .spb-social-btn__icon-wrap,
  .spb-social-btn__label {
    transition: none !important;
  }
}
</style>`;

const SOCIAL_SHARE_SVGS = {
  facebook: `<svg viewBox="0 0 24 24" fill="#1877f2" aria-hidden="true"><path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.12 8.44 9.88v-6.99H7.9v-2.89h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.87h2.78l-.44 2.89h-2.34v6.99C18.34 21.12 22 16.99 22 12z"/></svg>`,
  twitter: `<svg viewBox="0 0 24 24" fill="#111827" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24" fill="#e1306c" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 1.366.062 2.633.334 3.608 1.308.975.975 1.246 2.242 1.308 3.608.058 1.266.07 1.646.07 4.85s-.012 3.584-.07 4.85c-.062 1.366-.334 2.633-1.308 3.608-.975.975-2.242 1.246-3.608 1.308-1.266.058-1.646.07-4.85.07s-3.584-.012-4.85-.07c-1.366-.062-2.633-.334-3.608-1.308-.975-.975-1.246-2.242-1.308-3.608C2.175 15.584 2.163 15.204 2.163 12s.012-3.584.07-4.85c.062-1.366.334-2.633 1.308-3.608C4.516 2.567 5.783 2.296 7.15 2.233 8.416 2.175 8.796 2.163 12 2.163zm0-2.163C8.741 0 8.332.014 7.052.072 5.775.13 4.602.333 3.635.99a6.008 6.008 0 0 0-2.645 2.645C.333 4.602.13 5.775.072 7.052.014 8.332 0 8.741 0 12c0 3.259.014 3.668.072 4.948.058 1.277.261 2.45.918 3.417a6.008 6.008 0 0 0 2.645 2.645c.967.657 2.14.86 3.417.918C8.332 23.986 8.741 24 12 24s3.668-.014 4.948-.072c1.277-.058 2.45-.261 3.417-.918a6.008 6.008 0 0 0 2.645-2.645c.657-.967.86-2.14.918-3.417.058-1.28.072-1.689.072-4.948 0-3.259-.014-3.668-.072-4.948-.058-1.277-.261-2.45-.918-3.417a6.008 6.008 0 0 0-2.645-2.645C19.398.333 18.225.13 16.948.072 15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z"/></svg>`,
  pinterest: `<svg viewBox="0 0 24 24" fill="#e60023" aria-hidden="true"><path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.632-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z"/></svg>`,
  linkedin: `<svg viewBox="0 0 24 24" fill="#0a66c2" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>`,
  telegram: `<svg viewBox="0 0 24 24" fill="#229ed9" aria-hidden="true"><path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.161c-.18 1.897-.962 6.502-1.359 8.627-.168.9-.5 1.201-.82 1.23-.697.064-1.226-.461-1.901-.903-1.056-.692-1.653-1.123-2.678-1.799-1.185-.781-.417-1.21.258-1.911.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.139-5.062 3.345-.479.329-.913.489-1.302.481-.428-.009-1.252-.242-1.865-.442-.752-.244-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.831-2.529 6.998-3.015 3.333-1.386 4.025-1.627 4.477-1.635.099-.002.321.023.465.141.121.099.154.232.17.326.015.094.035.308.02.475z"/></svg>`,
  tiktok: `<svg viewBox="0 0 24 24" fill="#111827" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>`,
};

// This script runs in the storefront. Preserve its regex and string escapes verbatim.
const SOCIAL_SHARE_SCRIPT = String.raw`<script>
(function(){
  if (window.__spbSocialBound) return;
  window.__spbSocialBound = true;
  function showToast(msg) {
    var old = document.getElementById('spb-share-toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.id = 'spb-share-toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;box-shadow:0 10px 28px rgba(15,23,42,0.28);z-index:99999;pointer-events:none;transition:opacity 0.25s ease;';
    document.body.appendChild(t);
    setTimeout(function(){ t.style.opacity = '0'; setTimeout(function(){ t.remove(); }, 280); }, 2400);
  }
  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) { /* Try the selection fallback below. */ }
    }
    var ta = document.createElement('textarea');
    try {
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      return document.execCommand('copy');
    } catch (error) {
      return false;
    } finally {
      ta.remove();
    }
  }
  function openPopup(url) {
    var w = 620, h = 540;
    var left = Math.max(0, (window.screen.width - w) / 2);
    var top = Math.max(0, (window.screen.height - h) / 2);
    var popup = window.open(url, '_blank', 'width=' + w + ',height=' + h + ',left=' + left + ',top=' + top + ',menubar=no,toolbar=no,resizable=yes,scrollbars=yes');
    if (popup) popup.opener = null;
    return popup;
  }
  document.addEventListener('click', async function(e) {
    var btn = e.target && e.target.closest ? e.target.closest('.spb-social-btn[data-share-platform]') : null;
    if (!btn || e.defaultPrevented) return;
    var platform = btn.getAttribute('data-share-platform');
    var canonEl = document.querySelector('link[rel="canonical"]');
    var ogUrlEl = document.querySelector('meta[property="og:url"]');
    var rawUrl = (canonEl && canonEl.href) || (ogUrlEl && ogUrlEl.content) || window.location.href || btn.getAttribute('data-share-url') || '';
    var pageUrl = rawUrl.split('#')[0];
    var ogTitleEl = document.querySelector('meta[property="og:title"]');
    var pageTitle = btn.getAttribute('data-share-title') || (ogTitleEl && ogTitleEl.content) || document.title || '';
    var ogDescEl = document.querySelector('meta[property="og:description"]');
    var metaDescEl = document.querySelector('meta[name="description"]');
    var pageDesc = btn.getAttribute('data-share-description') || (ogDescEl && ogDescEl.content) || (metaDescEl && metaDescEl.content) || '';
    var ogImgEl = document.querySelector('meta[property="og:image"]');
    var firstImgEl = document.querySelector('article img, .article-template__content img, .spb-item img, main img');
    var imgCandidates = [
      ogImgEl && ogImgEl.content,
      firstImgEl && firstImgEl.currentSrc,
      firstImgEl && firstImgEl.src,
      btn.getAttribute('data-share-image'),
    ];
    var pageImg = '';
    for (var i = 0; i < imgCandidates.length; i++) {
      var cand = String(imgCandidates[i] || '').trim();
      if (!cand || cand.indexOf('data:') === 0) continue;
      if (cand.indexOf('//') === 0) cand = 'https:' + cand;
      else if (cand.indexOf('/') === 0) cand = window.location.origin + cand;
      if (/^https?:\/\//i.test(cand)) {
        pageImg = cand;
        break;
      }
    }
    var shortDesc = pageDesc ? pageDesc.trim().slice(0, 180) : '';
    var shareText = shortDesc ? (pageTitle + ' — ' + shortDesc) : pageTitle;
    var encUrl = encodeURIComponent(pageUrl);
    var encText = encodeURIComponent(shareText);
    var encDesc = encodeURIComponent(shortDesc || pageTitle);
    var target = null;
    if (platform === 'facebook') {
      target = 'https://www.facebook.com/sharer/sharer.php?u=' + encUrl + (shareText ? '&quote=' + encText : '');
    } else if (platform === 'twitter') {
      target = 'https://x.com/intent/post?url=' + encUrl + '&text=' + encText;
    } else if (platform === 'linkedin') {
      target = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encUrl;
    } else if (platform === 'pinterest') {
      var media = pageImg ? '&media=' + encodeURIComponent(pageImg) : '';
      target = 'https://www.pinterest.com/pin/create/button/?url=' + encUrl + media + '&description=' + encDesc;
    } else if (platform === 'telegram') {
      target = 'https://t.me/share/url?url=' + encUrl + '&text=' + encText;
    }
    if (target) {
      // Keep normal link navigation for modified clicks and blocked popups.
      btn.href = target;
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && openPopup(target)) {
        e.preventDefault();
      }
      return;
    }
    if (platform === 'instagram' || platform === 'tiktok') {
      e.preventDefault();
      var appName = platform === 'instagram' ? 'Instagram' : 'TikTok';
      if (navigator.share) {
        try {
          await navigator.share({ title: pageTitle, text: shortDesc || pageTitle, url: pageUrl });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      var copyPayload = shareText ? (shareText + '\n' + pageUrl) : pageUrl;
      if (await copyText(copyPayload)) {
        showToast('Đã sao chép tiêu đề và liên kết. Dán vào ' + appName + ' để chia sẻ.');
      } else {
        window.prompt('Sao chép liên kết để chia sẻ qua ' + appName, pageUrl);
      }
    }
  });
})();
</script>`;

const compileSocialShareHtml = (
  socialShare = {},
  articleUrl = "",
  title = "",
  description = "",
  imageUrl = ""
) => {
  if (!socialShare?.showShareButtons) return "";
  const platforms = (
    Array.isArray(socialShare.platforms)
      ? socialShare.platforms
      : ["facebook", "twitter", "instagram", "pinterest", "linkedin", "telegram", "tiktok"]
  ).filter((pid) => pid !== "copylink");
  if (platforms.length === 0) return "";

  const encUrl = encodeURIComponent(articleUrl || "");
  const encTitle = encodeURIComponent(title || "");
  const styleMode = socialShare.style || "rounded";
  const isOutline = styleMode === "outline";
  const isCircle = styleMode === "circle";
  const btnRadius =
    styleMode === "square"
      ? "4px"
      : styleMode === "pill" || styleMode === "rounded" || isCircle
      ? "9999px"
      : "8px";
  const btnPadding = isCircle ? "0" : "6px 14px";

  const linkConfigs = {
    facebook: {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
      bg: "#1877f2",
    },
    twitter: {
      label: "X (Twitter)",
      href: `https://x.com/intent/post?url=${encUrl}&text=${encTitle}`,
      bg: "#111827",
    },
    instagram: {
      label: "Instagram",
      bg: "#e1306c",
    },
    linkedin: {
      label: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
      bg: "#0a66c2",
    },
    pinterest: {
      label: "Pinterest",
      href: `https://www.pinterest.com/pin/create/button/?url=${encUrl}&description=${encTitle}${imageUrl ? "&media=" + encodeURIComponent(imageUrl) : ""}`,
      bg: "#e60023",
    },
    telegram: {
      label: "Telegram",
      href: `https://t.me/share/url?url=${encUrl}&text=${encTitle}`,
      bg: "#229ed9",
    },
    tiktok: {
      label: "TikTok",
      bg: "#111827",
    },
  };

  const linksHtml = platforms
    .map((pid) => {
      if (!Object.hasOwn(linkConfigs, pid)) return "";
      const cfg = linkConfigs[pid];
      const tag = cfg.href ? "a" : "button";
      const action = cfg.href
        ? `href="${escapeHtml(cfg.href)}" target="_blank" rel="noopener noreferrer nofollow"`
        : 'type="button"';
      const svgIcon = SOCIAL_SHARE_SVGS[pid] || "";
      const surfaceStyle = isOutline
        ? `background-color:transparent;color:${cfg.bg};border:1.5px solid ${cfg.bg};box-shadow:none;`
        : `background-color:#ffffff;color:#0f172a;border:none;box-shadow:0 1px 4px rgba(15,23,42,0.08),0 0 0 1px rgba(15,23,42,0.05);`;
      return `<${tag} ${action} data-share-platform="${pid}" data-share-url="${escapeHtml(articleUrl || "")}" data-share-title="${escapeHtml(title || "")}" data-share-description="${escapeHtml(description || "")}" data-share-image="${escapeHtml(imageUrl || "")}" aria-label="${cfg.label}" title="${cfg.label}" class="spb-social-btn${isCircle ? " is-circle" : ""}" style="--brand-color:${cfg.bg};padding:${btnPadding};border-radius:${btnRadius};font-size:12.5px;font-weight:600;${surfaceStyle}">
    <span class="spb-social-btn__icon-wrap">${svgIcon}</span>
    ${!isCircle ? `<span class="spb-social-btn__label">${cfg.label}</span>` : ""}
  </${tag}>`;
    })
    .filter(Boolean)
    .join("\n  ");

  if (!linksHtml) return "";

  const alignItems =
    socialShare.alignment === "center"
      ? "center"
      : socialShare.alignment === "right"
      ? "flex-end"
      : "flex-start";
  const justifyContent =
    socialShare.alignment === "center"
      ? "center"
      : socialShare.alignment === "right"
      ? "flex-end"
      : "flex-start";

  return `${SOCIAL_SHARE_STYLES}
<div class="spb-item type_social_share" style="margin:24px 0 8px;padding-top:20px;border-top:1px solid #f1f2f4;display:flex;flex-direction:column;align-items:${alignItems};gap:10px;">
  <div style="font-size:13px;font-weight:700;color:#475569;">Share this article:</div>
  <div class="spb-social-row" style="display:flex;flex-wrap:wrap;justify-content:${justifyContent};gap:8px;width:100%;">
  ${linksHtml}
  </div>
</div>
${SOCIAL_SHARE_SCRIPT}`;
};

const parseNumericPrice = (val = "") => {
  const num = parseFloat(String(val || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(num) ? num : 0;
};

const PRODUCT_CARD_STYLES = `<style>
.tptb-product-card{display:flex;width:100%;max-width:850px;align-items:stretch;margin:22px auto;border:1px solid rgba(0,0,0,.08);border-radius:16px;overflow:hidden;background-color:#fff;box-shadow:0 4px 20px -4px rgba(0,0,0,.08),0 2px 6px -2px rgba(0,0,0,.03);line-height:1.4;box-sizing:border-box}
.tptb-product-card.is-transparent{background-color:transparent;box-shadow:none}
.tptb-product-image{flex:0 0 50%;width:50%;max-width:50%;min-width:0;padding:16px;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;position:relative}
.tptb-product-card .tptb-main-image-wrapper{position:relative;width:100%;aspect-ratio:1/1;border-radius:12px;overflow:hidden;background-color:#f8fafc}
.tptb-product-card .tptb-main-image-wrapper img.tptb-product-main-img{position:absolute;top:0;left:0;width:100% !important;height:100% !important;max-width:none !important;max-height:none !important;object-fit:cover !important;display:block;margin:0 !important;border-radius:12px;background-color:#f8fafc;opacity:0;transition:opacity .25s ease;pointer-events:none}
.tptb-product-card .tptb-main-image-wrapper img.tptb-product-main-img.is-active{opacity:1;pointer-events:auto;z-index:1}
.tptb-sale-badge{position:absolute;top:10px;left:10px;z-index:3;background:#ef4444;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;letter-spacing:.02em}
.tptb-img-nav-btn{position:absolute;top:50%;transform:translateY(-50%);width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.92);border:1px solid rgba(0,0,0,.08);color:#0f172a;font-size:17px;font-weight:700;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 0 2px;box-shadow:0 2px 8px rgba(0,0,0,.12);opacity:0;transition:opacity .2s ease;z-index:2}
.tptb-main-image-wrapper:hover .tptb-img-nav-btn{opacity:1}
.tptb-img-nav-btn.tptb-prev-btn{left:8px}
.tptb-img-nav-btn.tptb-next-btn{right:8px}
.tptb-image-thumbnails{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px;margin-top:10px;width:100%;box-sizing:border-box}
.tptb-thumb-item{width:52px;height:52px;flex-shrink:0;border-radius:10px;overflow:hidden;padding:0;margin:0;cursor:pointer;border:2px solid #e2e8f0;background:#f8fafc;box-sizing:border-box}
.tptb-thumb-item.is-active{border-color:#0f172a;box-shadow:0 2px 8px rgba(15,23,42,.14)}
.tptb-thumb-item img{width:100%;height:100%;object-fit:cover;display:block}
.tptb-product-details{flex:0 0 50%;width:50%;max-width:50%;padding:24px 28px 24px 12px;display:flex;justify-content:center;flex-direction:column;box-sizing:border-box;min-width:0}
.tptb-product-vendor{align-self:flex-start;margin:0 0 8px;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,.05);font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#475569}
.tptb-product-title{font-size:20px;font-weight:700;line-height:1.3;margin:0 0 8px;color:#0f172a}
.tptb-product-title a{color:inherit;text-decoration:none}
.tptb-product-title a:hover{text-decoration:underline}
.tptb-product-price{font-size:24px;font-weight:800;line-height:1.1;letter-spacing:-.01em;margin:0 0 12px;display:flex;align-items:baseline;flex-wrap:wrap;color:#0f172a}
.tptb-compare-price{text-decoration:line-through;margin-left:10px;font-size:15px;font-weight:400;color:#94a3b8}
.tptb-product-description{margin:0 0 10px;font-size:13.5px;line-height:1.5;color:#475569;width:100%}
.tptb-product-description p{margin:0 0 6px}
.tptb-product-description p:last-child{margin-bottom:0}
.tptb-product-controls{padding-top:14px;border-top:1px solid rgba(0,0,0,.06);display:flex;align-items:flex-end;justify-content:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:14px}
.tptb-options-group{display:flex;align-items:flex-end;gap:10px;flex:1 1 160px;min-width:140px}
.tptb-option-selector{display:flex;flex-direction:column;align-items:flex-start;gap:5px;margin:0;width:100%;min-width:0}
.tptb-control-label{display:block;margin:0;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;line-height:1.2;color:#64748b}
.tptb-variant-selector{display:block;width:100%;height:40px;padding:0 34px 0 14px;border:1.5px solid #dcdfe3;border-radius:10px;font-size:13.5px;font-weight:600;background-color:#f8fafc;color:#0f172a;cursor:pointer;min-width:120px;max-width:100%;box-sizing:border-box;-webkit-appearance:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23475569' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center}
.tptb-quantity-selector{display:inline-flex;align-items:center;margin:0;flex-shrink:0;height:40px;border:1.5px solid #dcdfe3;border-radius:10px;overflow:hidden;background-color:#f8fafc;color:#0f172a}
.tptb-quantity-btn{width:34px;height:100%;background:transparent;border:none;font-size:16px;font-weight:500;line-height:1;color:#64748b;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.tptb-quantity-btn:hover{background:#f1f5f9;color:#0f172a}
.tptb-quantity-value{width:36px;text-align:center;font-size:13.5px;font-weight:700;color:#0f172a}
.tptb-product-actions{display:flex;flex-direction:row;width:100%;margin-top:4px}
.tptb-add-to-cart{width:100%;min-height:44px;padding:0 18px;border:none;border-radius:10px;font-size:14.5px;font-weight:600;line-height:1.2;cursor:pointer;display:flex;align-items:center;justify-content:center;text-align:center;box-sizing:border-box;background-color:#111827;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.08);text-decoration:none;transition:opacity .2s ease,transform .15s ease}
.tptb-add-to-cart:hover{opacity:.92;transform:translateY(-1px)}
@media (max-width:680px){.tptb-product-card{flex-direction:column}.tptb-product-image,.tptb-product-details{flex:none;width:100%;max-width:100%}.tptb-product-image{padding:14px 14px 8px}.tptb-product-details{padding:12px 16px 20px}}
</style>`;

const PRODUCT_CARD_SCRIPT = `<script>(function(){if(window.__tptbProductCardBound)return;window.__tptbProductCardBound=true;function setImg(card,idx){var imgs=card.querySelectorAll('.tptb-product-main-img');if(!imgs.length)return;var n=(idx+imgs.length)%imgs.length;imgs.forEach(function(im,i){im.classList.toggle('is-active',i===n);});card.querySelectorAll('.tptb-thumb-item').forEach(function(th,i){th.classList.toggle('is-active',i===n);});card.setAttribute('data-active-img',String(n));}document.addEventListener('click',function(e){var th=e.target.closest&&e.target.closest('.tptb-thumb-item');if(th){var c=th.closest('.tptb-product-card');if(c)setImg(c,Number(th.getAttribute('data-img-idx')||0));return;}var nav=e.target.closest&&e.target.closest('.tptb-img-nav-btn');if(nav){var c2=nav.closest('.tptb-product-card');if(c2){var cur=Number(c2.getAttribute('data-active-img')||0);setImg(c2,nav.classList.contains('tptb-prev-btn')?cur-1:cur+1);}return;}var qb=e.target.closest&&e.target.closest('.tptb-quantity-btn');if(qb){var c3=qb.closest('.tptb-product-card');if(!c3)return;var valEl=c3.querySelector('.tptb-quantity-value');var inp=c3.querySelector('input[name="quantity"]');var q=Number(valEl&&valEl.textContent||1);q=qb.getAttribute('data-dir')==='dec'?Math.max(1,q-1):Math.min(99,q+1);if(valEl)valEl.textContent=String(q);if(inp)inp.value=String(q);}});document.addEventListener('change',function(e){var sel=e.target.closest&&e.target.closest('.tptb-variant-selector');if(!sel)return;var c=sel.closest('.tptb-product-card');if(!c)return;var opt=sel.options[sel.selectedIndex];if(!opt)return;var idInp=c.querySelector('input[name="id"]');if(idInp&&opt.value)idInp.value=opt.value;var p=opt.getAttribute('data-price');var cp=opt.getAttribute('data-compare-price');var priceEl=c.querySelector('.tptb-main-price');var cpEl=c.querySelector('.tptb-compare-price');if(priceEl&&p)priceEl.textContent=p;if(cpEl){if(cp&&cp!==p){cpEl.textContent=cp;cpEl.style.display='';}else{cpEl.style.display='none';}}var imgIdx=opt.getAttribute('data-img-idx');if(imgIdx!==null&&imgIdx!=='')setImg(c,Number(imgIdx));});})();</script>`;

const compileProductCardHtml = (b, cleanHost = "example.myshopify.com") => {
  const handle = String(b.productHandle || "").trim();
  const containerId = `tptb-pc-${String(b.id || "item").replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const productUrl = handle ? `/products/${encodeURIComponent(handle)}` : "#";
  const title = b.title || "Featured Product";
  const badgeText = b.vendor || b.badge || "FEATURED";

  const rawImages = [];
  if (b.imageUrl) rawImages.push(b.imageUrl);
  if (Array.isArray(b.images)) {
    for (const u of b.images) {
      if (u && !rawImages.includes(u)) rawImages.push(u);
    }
  }
  const variants = Array.isArray(b.variants) ? b.variants : [];
  for (const v of variants) {
    if (v?.imageUrl && !rawImages.includes(v.imageUrl)) rawImages.push(v.imageUrl);
  }
  const imgUrl = rawImages[0] || "";

  const firstVariant = variants[0] || null;
  const price = firstVariant?.price || b.price || "";
  const compareAtPrice = firstVariant?.compareAtPrice || b.compareAtPrice || "";
  const rawP = parseNumericPrice(price);
  const rawCp = parseNumericPrice(compareAtPrice);
  const salePercent = rawCp > rawP && rawP > 0 ? Math.round((1 - rawP / rawCp) * 100) : 0;

  const desc = b.descriptionHtml || b.subtitle || "";
  const buttonLabel = b.buttonLabel || "Add to Cart";
  const buttonBg =
    b.buttonBg && b.buttonBg.toLowerCase() !== "#4a4af4"
      ? b.buttonBg
      : "#111827";
  const buttonColor = b.buttonTextColor || "#ffffff";
  const cardBgStyle = b.transparentBg
    ? "background-color:transparent;box-shadow:none;"
    : b.bgColor
    ? `background-color:${escapeHtml(b.bgColor)};`
    : "";

  const firstVariantGid = firstVariant?.id ? String(firstVariant.id) : "";
  const numericVariantId = firstVariantGid.match(/(\d+)$/)?.[1] || "";

  const initPayload = {
    containerId,
    productHandle: handle,
    customProductImage: imgUrl,
    showProductDescription: b.showDescription !== false,
    showVariantSelector: b.showVariantSelector !== false,
    showQuantitySelector: b.showQuantitySelector !== false,
    atcLabel: buttonLabel,
    atcButtonColor: buttonBg,
    atcTextColor: buttonColor,
    bgColor: b.bgColor || "#ffffff",
    product: {
      title,
      vendor: b.vendor || "",
      handle,
      price,
      compareAtPrice,
      featured_image: imgUrl,
      imageUrl: imgUrl,
      images: rawImages,
      variants,
      description: stripHtmlTags(desc),
      descriptionHtml: desc,
    },
  };

  const mainImgsHtml = rawImages
    .map(
      (u, i) =>
        `<img src="${escapeHtml(u)}" alt="${escapeHtml(title)}${
          rawImages.length > 1 ? ` ${i + 1}` : ""
        }" width="600" height="600" class="tptb-product-main-img${
          i === 0 ? " is-active" : ""
        }" loading="lazy" />`
    )
    .join("");

  const imgNavHtml =
    rawImages.length > 1
      ? `<button type="button" class="tptb-img-nav-btn tptb-prev-btn" aria-label="Previous image">&#8249;</button><button type="button" class="tptb-img-nav-btn tptb-next-btn" aria-label="Next image">&#8250;</button>`
      : "";

  const thumbsHtml =
    rawImages.length > 1
      ? `<div class="tptb-image-thumbnails">${rawImages
          .slice(0, 6)
          .map(
            (u, i) =>
              `<button type="button" class="tptb-thumb-item${
                i === 0 ? " is-active" : ""
              }" data-img-idx="${i}" aria-label="View image ${i + 1}"><img src="${escapeHtml(
                u
              )}" alt="${escapeHtml(title)} thumbnail ${i + 1}" width="52" height="52" loading="lazy" /></button>`
          )
          .join("")}</div>`
      : "";

  const showVariant = b.showVariantSelector !== false;
  const showQty = b.showQuantitySelector !== false;
  const variantOptionsHtml =
    variants.length > 0
      ? variants
          .map((v, vi) => {
            const vNumId = String(v?.id || "").match(/(\d+)$/)?.[1] || "";
            const vTitle =
              v?.title === "Default Title" ? "Default" : v?.title || `Option ${vi + 1}`;
            const imgIdx = v?.imageUrl ? rawImages.indexOf(v.imageUrl) : -1;
            return `<option value="${escapeHtml(
              vNumId || vTitle
            )}" data-price="${escapeHtml(v?.price || price)}" data-compare-price="${escapeHtml(
              v?.compareAtPrice || ""
            )}"${imgIdx >= 0 ? ` data-img-idx="${imgIdx}"` : ""}${
              v?.availableForSale === false && vi > 0 ? " disabled" : ""
            }>${escapeHtml(vTitle)}${
              v?.availableForSale === false ? " (Sold out)" : ""
            }</option>`;
          })
          .join("")
      : `<option value="${escapeHtml(numericVariantId)}">Default</option>`;

  const controlsHtml =
    showVariant || showQty
      ? `<div class="tptb-product-controls">${
          showVariant
            ? `<div class="tptb-options-group"><div class="tptb-option-selector"><label class="tptb-control-label" for="${escapeHtml(
                containerId
              )}-variant">Variant</label><select id="${escapeHtml(
                containerId
              )}-variant" class="tptb-variant-selector">${variantOptionsHtml}</select></div></div>`
            : ""
        }${
          showQty
            ? `<div class="tptb-quantity-selector"><button type="button" class="tptb-quantity-btn" data-dir="dec" aria-label="Decrease quantity">&#8722;</button><span class="tptb-quantity-value">1</span><button type="button" class="tptb-quantity-btn" data-dir="inc" aria-label="Increase quantity">+</button></div>`
            : ""
        }</div>`
      : "";

  const actionHtml = numericVariantId
    ? `<form method="post" action="/cart/add" style="width:100%;margin:0;"><input type="hidden" name="id" value="${escapeHtml(
        numericVariantId
      )}" /><input type="hidden" name="quantity" value="1" /><button type="submit" class="tptb-add-to-cart" style="background-color:${escapeHtml(
        buttonBg
      )};color:${escapeHtml(buttonColor)};">${escapeHtml(buttonLabel)}</button></form>`
    : `<a href="${escapeHtml(
        productUrl
      )}" class="tptb-add-to-cart" style="background-color:${escapeHtml(
        buttonBg
      )};color:${escapeHtml(buttonColor)};">${escapeHtml(buttonLabel)}</a>`;

  return `<div class="spb-item type_product_card tptb-product-card-container" id="${escapeHtml(
    containerId
  )}" data-product-handle="${escapeHtml(handle)}">
  <div class="tptb-product-card${
    b.transparentBg ? " is-transparent" : ""
  }" data-active-img="0"${cardBgStyle ? ` style="${cardBgStyle}"` : ""}>
    ${
      rawImages.length > 0
        ? `<div class="tptb-product-image"><div class="tptb-main-image-wrapper">${
            salePercent > 0
              ? `<span class="tptb-sale-badge">-${salePercent}%</span>`
              : ""
          }${mainImgsHtml}${imgNavHtml}</div>${thumbsHtml}</div>`
        : ""
    }
    <div class="tptb-product-details">
      ${
        badgeText
          ? `<p class="tptb-product-vendor">${escapeHtml(badgeText)}</p>`
          : ""
      }
      <h2 class="tptb-product-title"><a href="${escapeHtml(
        productUrl
      )}">${escapeHtml(title)}</a></h2>
      ${
        price
          ? `<div class="tptb-product-price"><span class="tptb-main-price">${escapeHtml(
              price
            )}</span>${
              compareAtPrice && compareAtPrice !== price
                ? `<span class="tptb-compare-price">${escapeHtml(
                    compareAtPrice
                  )}</span>`
                : `<span class="tptb-compare-price" style="display:none;"></span>`
            }</div>`
          : ""
      }
      ${
        b.showDescription !== false && desc
          ? `<div class="tptb-product-description">${sanitizeRichHtml(desc)}</div>`
          : ""
      }
      ${controlsHtml}
      <div class="tptb-product-actions">${actionHtml}</div>
    </div>
  </div>
  <script>try{window.__tptbInitProductCard&&window.__tptbInitProductCard(${JSON.stringify(
    initPayload
  )});}catch(e){}</script>
</div>`;
};

export const compileBlocksForStorefront = ({
  postData = {},
  blocks = [],
  cleanHost = "example.myshopify.com",
  syntheticUrl = "",
} = {}) => {
  const tocConfig = postData.tableOfContents || {};
  const excludedHeadingTypes = new Set(
    (tocConfig.excludedHeadingTypes || []).map((t) => String(t).toLowerCase())
  );

  const faqItems = [];
  const tocHeadings = [];
  const introChunks = [];
  const bodyChunks = [];
  let hasProductCard = false;

  for (let idx = 0; idx < blocks.length; idx++) {
    const b = blocks[idx];
    if (!b || typeof b !== "object") continue;

    switch (b.type) {
      case "heading": {
        const lvl = /^h[1-6]$/i.test(b.level) ? b.level.toLowerCase() : "h2";
        const plainText = stripHtmlTags(b.text || b.html || "");
        const innerHtml = sanitizeRichHtml(b.html || escapeHtml(b.text || ""));
        const shouldIncludeInToc =
          plainText &&
          lvl !== "h1" &&
          !excludedHeadingTypes.has(lvl);
        const anchorId = shouldIncludeInToc
          ? toSlugId(plainText, tocHeadings.length)
          : "";
        if (shouldIncludeInToc) {
          tocHeadings.push({
            level: lvl,
            text: plainText,
            anchorId,
          });
        }
        const styleParts = [];
        if (b.align) styleParts.push(`text-align:${escapeHtml(b.align)}`);
        if (b.color) styleParts.push(`color:${escapeHtml(b.color)}`);
        const styleAttr = styleParts.length
          ? ` style="${styleParts.join(";")};"`
          : "";
        const idAttr = anchorId ? ` id="${escapeHtml(anchorId)}"` : "";
        bodyChunks.push(`<${lvl}${idAttr}${styleAttr}>${innerHtml}</${lvl}>`);
        break;
      }

      case "paragraph": {
        const inner = sanitizeRichHtml(b.html || escapeHtml(b.text || ""));
        if (stripHtmlTags(inner)) {
          const styleAttr = b.align
            ? ` style="text-align:${escapeHtml(b.align)};"`
            : "";
          const chunks = b.placement === "intro" && !bodyChunks.length ? introChunks : bodyChunks;
          chunks.push(`<p${styleAttr}>${inner}</p>`);
        }
        break;
      }

      case "quote": {
        const inner = sanitizeRichHtml(b.html || escapeHtml(b.text || ""));
        const borderColor = escapeHtml(b.borderColor || b.accentColor || "#18181b");
        const quoteColor = escapeHtml(b.textColor || "#1f2937");
        const citeHtml = b.author
          ? `<footer style="display:block !important;margin:8px 0 0 0 !important;padding:0 !important;font-size:13px !important;font-weight:600 !important;font-style:normal !important;color:#64748b !important;line-height:1.4 !important;">— <cite style="font-style:normal !important;">${escapeHtml(
              b.author
            )}</cite></footer>`
          : "";
        bodyChunks.push(
          `<blockquote class="spb-item type_quote" style="display:block !important;border:none !important;border-left:3px solid ${borderColor} !important;padding:6px 0 6px 18px !important;margin:18px 0 !important;background:transparent !important;color:${quoteColor} !important;font-style:italic !important;font-size:15.5px !important;line-height:1.6 !important;"><p style="display:block !important;margin:0 !important;color:${quoteColor} !important;font-style:italic !important;">${inner}</p>${citeHtml}</blockquote>`
        );
        break;
      }

      case "table": {
        const headers = Array.isArray(b.headers) ? b.headers : [];
        const rows = Array.isArray(b.data)
          ? b.data
          : Array.isArray(b.rows)
          ? b.rows
          : [];
        const borderCss =
          b.borderStyle === "None"
            ? "none"
            : b.borderStyle === "Dashed"
            ? "1px dashed #d1d5db"
            : "1px solid #e5e7eb";
        const cellPad = `${Number.isFinite(Number(b.cellPadding)) ? Number(b.cellPadding) : 10}px`;
        const headerBg = b.headerTransparent ? "transparent" : b.headerBg || "#f9fafb";
        const headerColor = b.headerText || "#111827";
        const bodyBg = b.bodyTransparent ? "transparent" : b.bodyBg || "#ffffff";
        const bodyColor = b.bodyText || "#374151";

        const thead = headers.length
          ? `<thead><tr style="background:${escapeHtml(headerBg)};color:${escapeHtml(
              headerColor
            )};">${headers
              .map(
                (h) =>
                  `<th style="padding:${cellPad};text-align:left;font-weight:600;border:${borderCss};">${sanitizeRichHtml(
                    h
                  )}</th>`
              )
              .join("")}</tr></thead>`
          : "";
        const tbody = rows.length
          ? `<tbody>${rows
              .map(
                (r) =>
                  `<tr style="background:${escapeHtml(bodyBg)};color:${escapeHtml(
                    bodyColor
                  )};">${(Array.isArray(r) ? r : [])
                    .map(
                      (c) =>
                        `<td style="padding:${cellPad};border:${borderCss};">${sanitizeRichHtml(
                          c
                        )}</td>`
                    )
                    .join("")}</tr>`
              )
              .join("")}</tbody>`
          : "";
        bodyChunks.push(
          `<div class="spb-item type_table" style="overflow-x:auto;margin:18px 0;"><table style="width:100%;border-collapse:collapse;border:${borderCss};font-size:15px;line-height:1.6;">${thead}${tbody}</table></div>`
        );
        break;
      }

      case "list": {
        const tag = b.style === "numbered" ? "ol" : "ul";
        const items = Array.isArray(b.items) ? b.items : [];
        if (items.length > 0) {
          bodyChunks.push(
            `<${tag} style="margin:14px 0;padding-left:22px;line-height:1.7;">${items
              .map((it) => {
                const val =
                  typeof it === "string"
                    ? sanitizeRichHtml(it)
                    : sanitizeRichHtml(it?.html || escapeHtml(it?.text || ""));
                return `<li style="margin:5px 0;">${val}</li>`;
              })
              .join("")}</${tag}>`
          );
        }
        break;
      }

      case "image": {
        const imgSrc = b.url || b.imageUrl || b.src || "";
        if (!imgSrc) break;
        const sizeWidth =
          b.sameSize === "Small" || b.sameSize === "Small (25%)"
            ? "25%"
            : b.sameSize === "Medium" || b.sameSize === "Medium (50%)"
            ? "50%"
            : b.sameSize === "Large" || b.sameSize === "Large (75%)"
            ? "75%"
            : b.width
            ? String(b.width)
            : "100%";
        const alignCss =
          b.align === "left"
            ? "flex-start"
            : b.align === "right"
            ? "flex-end"
            : "center";
        const numericWidth = /^\d+$/.test(sizeWidth)
          ? Number(sizeWidth)
          : Number(b.width) || 800;
        const numericHeight = Number(b.height) || 600;
        const widthAttr = ` width="${escapeHtml(String(numericWidth))}"`;
        const heightAttr = ` height="${escapeHtml(String(numericHeight))}"`;
        const captionHtml = b.caption
          ? `<figcaption style="font-size:13px;color:#64748b;margin-top:6px;text-align:center;">${escapeHtml(
              b.caption
            )}</figcaption>`
          : "";
        bodyChunks.push(
          `<figure class="spb-item type_image" style="margin:18px 0;display:flex;flex-direction:column;align-items:${alignCss};"><img src="${escapeHtml(
            imgSrc
          )}" alt="${escapeHtml(
            b.alt || b.imageAlt || ""
          )}"${widthAttr}${heightAttr} style="width:${escapeHtml(
            sizeWidth.endsWith("%") ? sizeWidth : "100%"
          )};max-width:100%;height:auto;border-radius:8px;object-fit:${escapeHtml(
            (b.objectFit || "cover").toLowerCase()
          )};display:block;" loading="lazy" />${captionHtml}</figure>`
        );
        break;
      }

      case "image-text": {
        const imgTextW = Number(b.width) || 600;
        const imgTextH = Number(b.height) || 450;
        const imgHtml = b.imageUrl
          ? `<div style="flex:1 1 260px;min-width:220px;"><img src="${escapeHtml(
              b.imageUrl
            )}" alt="${escapeHtml(
              b.imageAlt || b.title || ""
            )}" width="${escapeHtml(String(imgTextW))}" height="${escapeHtml(
              String(imgTextH)
            )}" style="width:100%;height:auto;border-radius:8px;display:block;object-fit:cover;" loading="lazy" /></div>`
          : "";
        const textHtml = `<div style="flex:1 1 280px;min-width:240px;">${
          b.title ? `<h3 style="margin:0 0 10px 0;">${escapeHtml(b.title)}</h3>` : ""
        }${
          b.html || b.text
            ? `<div>${sanitizeRichHtml(b.html || escapeHtml(b.text))}</div>`
            : ""
        }</div>`;
        const flexDir = b.imagePosition === "right" ? "row-reverse" : "row";
        bodyChunks.push(
          `<div class="spb-item type_text_with_image" style="display:flex;flex-wrap:wrap;flex-direction:${flexDir};gap:24px;align-items:center;margin:20px 0;">${imgHtml}${textHtml}</div>`
        );
        break;
      }

      case "image-gallery": {
        const imgs = (b.images || []).filter((img) => img?.url);
        if (imgs.length === 0) break;
        const cols = Math.min(4, Math.max(1, Number(b.columns) || Math.min(3, imgs.length)));
        const aspect = getAspectRatioCss(b.aspectRatio);
        const figuresHtml = imgs
          .map((img, gi) => {
            const cap =
              b.showCaption && (img.title || img.alt)
                ? `<figcaption style="font-size:12.5px;color:#64748b;margin-top:6px;">${escapeHtml(
                    img.title || img.alt
                  )}</figcaption>`
                : "";
            return `<figure style="margin:0;"><img src="${escapeHtml(
              img.url
            )}" alt="${escapeHtml(
              img.alt || `Gallery image ${gi + 1}`
            )}" width="600" height="450" style="width:100%;aspect-ratio:${aspect};object-fit:${
              aspect === "auto" ? "contain" : "cover"
            };border-radius:8px;display:block;" loading="lazy" />${cap}</figure>`;
          })
          .join("");
        bodyChunks.push(
          `<div class="spb-item type_gallery image-gallery" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(${
            cols >= 3 ? "180px" : "240px"
          },1fr));gap:14px;margin:20px 0;">${figuresHtml}</div>`
        );
        break;
      }

      case "video": {
        const rawUrl = String(b.videoUrl || "").trim();
        if (!rawUrl) break;
        const ytId = extractYoutubeId(rawUrl);
        const vimeoId = extractVimeoId(rawUrl);
        if (ytId) {
          bodyChunks.push(
            `<div class="spb-item type_video" style="position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden;margin:20px 0;background:#000;"><iframe src="https://www.youtube.com/embed/${escapeHtml(
              ytId
            )}" title="${escapeHtml(
              b.title || "YouTube Video"
            )}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="width:100%;height:100%;border:0;display:block;"></iframe></div>`
          );
        } else if (vimeoId) {
          bodyChunks.push(
            `<div class="spb-item type_video" style="position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden;margin:20px 0;background:#000;"><iframe src="https://player.vimeo.com/video/${escapeHtml(
              vimeoId
            )}" title="${escapeHtml(
              b.title || "Vimeo Video"
            )}" allowfullscreen style="width:100%;height:100%;border:0;display:block;"></iframe></div>`
          );
        } else {
          bodyChunks.push(
            `<div class="spb-item type_video" style="margin:20px 0;border-radius:10px;overflow:hidden;background:#000;"><video src="${escapeHtml(
              rawUrl
            )}" controls style="width:100%;display:block;"></video></div>`
          );
        }
        break;
      }

      case "answer-block": {
        const bgColor = b.bgColor || "#f4f6f8";
        const borderColor = b.borderColor || "#e2e8f0";
        const accentColor = b.accentColor || "#2563eb";
        const titleColor = b.titleColor || "#111827";
        const textColor = b.textColor || "#202223";
        const radius = Number.isFinite(Number(b.borderRadius)) ? Number(b.borderRadius) : 6;
        const padV = Number.isFinite(Number(b.paddingVertical)) ? Number(b.paddingVertical) : 14;
        const padH = Number.isFinite(Number(b.paddingHorizontal)) ? Number(b.paddingHorizontal) : 18;
        const fontSize = Number.isFinite(Number(b.fontSize)) ? Number(b.fontSize) : 15;
        const leftAccent =
          b.variantStyle === "left-accent"
            ? `border-left:4px solid ${escapeHtml(accentColor)};`
            : "";
        const headingHtml =
          b.showTitle !== false
            ? `<div style="font-weight:700;font-size:13.5px;color:${escapeHtml(
                titleColor
              )};margin-bottom:6px;">${escapeHtml(
                b.title || "Direct Answer Summary"
              )}</div>`
            : "";
        const isSectionAnswer = b.placement === "section";
        (isSectionAnswer ? bodyChunks : introChunks).push(
          `<div class="tp-answer-block geo-answer-block" data-placement="${isSectionAnswer ? "section" : "intro"}" style="display:block;background:${escapeHtml(
            bgColor
          )};border:1px solid ${escapeHtml(
            borderColor
          )};${leftAccent}padding:${padV}px ${padH}px;border-radius:${radius}px;margin:16px 0;font-size:${fontSize}px;line-height:1.6;color:${escapeHtml(
            textColor
          )};">${headingHtml}<p style="margin:0;color:${escapeHtml(
            textColor
          )};">${escapeHtml(b.text || "")}</p></div>`
        );
        break;
      }

      case "faq":
      case "faq-accordion": {
        const validItems = getFaqItems(b, (html) =>
          cheerio.load(sanitizeRichHtml(html), null, false).root().text()
        );
        if (!validItems.length) break;
        for (const { question, answer } of validItems) {
          faqItems.push({ question, answer });
        }

        const faqBaseId = String(b.id || `faq-${idx}`).replace(/[^a-zA-Z0-9_-]/g, "");
        const faqHtml = validItems
          .map((it, fIdx) => {
            const itemUid = `${faqBaseId}_faq_${fIdx}`;
            const qHtml = sanitizeRichHtml(it.questionHtml || escapeHtml(it.question));
            const aHtml = sanitizeRichHtml(it.answerHtml || escapeHtml(it.answer));
            const answerBlockHtml = /<(p|div|ul|ol|blockquote)\b/i.test(aHtml)
              ? aHtml
              : `<p style="margin:0;">${aHtml}</p>`;
            return `<div class="tptb-faq-item ${fIdx === 0 ? "active" : ""}" id="${escapeHtml(
              itemUid
            )}" style="background-color:${escapeHtml(
              b.bgColor || "#ffffff"
            )};border:1px solid ${escapeHtml(
              b.borderColor || "#e5e7eb"
            )};border-radius:10px;overflow:hidden;">
  <div class="tptb-faq-question" onclick="window.tptToggleFaq&&window.tptToggleFaq('${escapeHtml(
    itemUid
  )}')" style="display:flex;justify-content:space-between;align-items:center;padding:15px 18px;cursor:pointer;font-weight:600;font-size:16px;color:${escapeHtml(
              b.questionColor || "#111827"
            )};">
    <h3 class="tptb-faq-question-text" style="margin:0;font-size:16px;font-weight:600;color:inherit;">${
      qHtml
    }</h3>
    <svg class="tptb-faq-icon" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
  </div>
  <div class="tptb-faq-answer"><div class="tptb-faq-answer-inner"><div class="tptb-faq-answer-content" style="padding:10px 18px 16px;border-top:1px solid #f3f4f6;font-size:15px;line-height:1.65;color:${escapeHtml(
    b.answerColor || "#374151"
  )};">${answerBlockHtml}</div></div></div>
</div>`;
          })
          .join("\n");

        bodyChunks.push(
          `<div class="spb-item type_faq_accordion" data-tp-type="faq_accordion" style="margin:20px 0;"><div class="tptb-faq-accordion" id="faq-accordion-${escapeHtml(
            faqBaseId
          )}" style="width:100%;"><div class="tptb-faq-list" style="display:flex;flex-direction:column;gap:10px;">${faqHtml}</div></div><style>.tptb-faq-answer{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .28s ease,opacity .22s ease}.tptb-faq-item.active .tptb-faq-answer{grid-template-rows:1fr;opacity:1}.tptb-faq-answer-inner{overflow:hidden}.tptb-faq-item.active .tptb-faq-icon{transform:rotate(180deg)}.tptb-faq-icon{transition:transform .25s ease;flex-shrink:0}</style><script>if(!window.tptToggleFaq){window.tptToggleFaq=function(id){var el=document.getElementById(id);if(el)el.classList.toggle('active');};}</script></div>`
        );
        break;
      }

      case "button": {
        const label = b.buttonLabel || b.text || "Learn more";
        const url = b.url || "#";
        const styleType = b.buttonStyle || "Fill";
        const bg =
          styleType === "Outline" || styleType === "Text Only"
            ? "transparent"
            : b.bgColor || "#008060";
        const textCol =
          styleType === "Outline" || styleType === "Text Only"
            ? b.borderColor || b.bgColor || "#008060"
            : b.textColor || "#FFFFFF";
        const borderCss =
          styleType === "Text Only"
            ? "none"
            : `${Math.max(1, Number(b.borderWidth ?? 1))}px solid ${
                b.borderColor || b.bgColor || "#008060"
              }`;
        const padV = Number.isFinite(Number(b.paddingVertical)) ? Number(b.paddingVertical) : 10;
        const padH = Number.isFinite(Number(b.paddingHorizontal)) ? Number(b.paddingHorizontal) : 22;
        const radius = Number.isFinite(Number(b.borderRadius)) ? Number(b.borderRadius) : 6;
        const justify =
          b.align === "left" ? "flex-start" : b.align === "right" ? "flex-end" : "center";
        const relParts = [];
        if (b.nofollow) relParts.push("nofollow");
        if (b.openInNewTab) relParts.push("noopener", "noreferrer");
        const relAttr = relParts.length ? ` rel="${relParts.join(" ")}"` : "";
        const targetAttr = b.openInNewTab ? ' target="_blank"' : "";

        bodyChunks.push(
          `<div class="spb-item type_button" style="display:flex;justify-content:${justify};margin:16px 0;"><a href="${escapeHtml(
            url
          )}" class="tpt-btn spb-button"${relAttr}${targetAttr} style="display:inline-flex;align-items:center;justify-content:center;padding:${padV}px ${padH}px;border-radius:${radius}px;background:${escapeHtml(
            bg
          )};color:${escapeHtml(textCol)};border:${escapeHtml(
            borderCss
          )};font-weight:600;font-size:14px;text-decoration:none;${
            b.widthMode === "Full Width" ? "width:100%;" : ""
          }"><span class="tpt-btn-text">${escapeHtml(label)}</span></a></div>`
        );
        break;
      }

      case "callout":
        bodyChunks.push(
          `<div class="callout-box" style="border-left:4px solid #0ea5e9;background:#f0f9ff;padding:14px 18px;border-radius:8px;margin:18px 0;">${
            b.title
              ? `<strong style="display:block;margin-bottom:6px;color:#0f172a;">${escapeHtml(
                  b.title
                )}</strong>`
              : ""
          }<p style="margin:0;color:#334155;">${escapeHtml(b.text || "")}</p></div>`
        );
        break;

      case "fact-highlight":
        bodyChunks.push(
          `<div class="spb-item type_fact_card tptb-fact-card" style="border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;background:${escapeHtml(
            b.cardBg || "#FFFFFF"
          )};margin:18px 0;"><div style="background:${escapeHtml(
            b.headerBg || "#008060"
          )};color:${escapeHtml(
            b.headerTextColor || "#FFFFFF"
          )};padding:10px 16px;font-weight:700;font-size:13.5px;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(
            b.headerTitle || "FACT HIGHLIGHT"
          )}</div><div style="padding:16px 18px;font-size:14.5px;line-height:1.65;color:${escapeHtml(
            b.cardTextColor || "#202223"
          )};">${sanitizeRichHtml(b.html || escapeHtml(b.text || ""))}</div></div>`
        );
        break;

      case "company-hero": {
        const factsHtml = Array.isArray(b.facts)
          ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">${b.facts
              .filter((f) => f?.label || f?.value)
              .map(
                (f) =>
                  `<div style="padding:5px 10px;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;font-size:12.5px;"><strong style="color:${escapeHtml(
                    b.labelColor || "#0F172A"
                  )};">${escapeHtml(f.label || "")}:</strong> <span style="color:${escapeHtml(
                    b.valueColor || "#64748B"
                  )};">${escapeHtml(f.value || "")}</span></div>`
              )
              .join("")}</div>`
          : "";
        const imgCol = b.imageUrl
          ? `<div style="flex:1 1 240px;"><img src="${escapeHtml(
              b.imageUrl
            )}" alt="${escapeHtml(
              b.title || "Company Profile"
            )}" width="600" height="450" style="width:100%;max-height:320px;border-radius:12px;object-fit:cover;display:block;" loading="lazy" /></div>`
          : "";
        bodyChunks.push(
          `<div class="spb-item type_company_hero company-hero" style="padding:26px 24px;border-radius:14px;border:1px solid ${escapeHtml(
            b.borderColor || "#E2E8F0"
          )};background:${escapeHtml(
            b.cardBg || "#F8FAFC"
          )};display:flex;flex-wrap:wrap;gap:24px;align-items:center;margin:20px 0;"><div style="flex:1.3 1 280px;">${
            b.badge
              ? `<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${escapeHtml(
                  b.badgeColor || "#64748B"
                )};margin-bottom:6px;">${escapeHtml(b.badge)}</div>`
              : ""
          }<h2 style="margin:0;font-size:28px;font-weight:800;color:${escapeHtml(
            b.titleColor || "#0F172A"
          )};">${sanitizeRichHtml(b.html || escapeHtml(b.title || ""))}</h2>${
            b.tagline
              ? `<p style="margin:10px 0 0;color:${escapeHtml(
                  b.taglineColor || "#475569"
                )};line-height:1.6;">${escapeHtml(b.tagline)}</p>`
              : ""
          }${factsHtml}</div>${imgCol}</div>`
        );
        break;
      }

      case "contact-grid":
        bodyChunks.push(
          `<div class="spb-item type_company_contact_grid contact-grid" style="border:1px solid #e2e8f0;border-radius:10px;padding:24px;background:${escapeHtml(
            b.cardBg || "#FFFFFF"
          )};text-align:center;margin:20px 0;"><h3 style="margin:0 0 8px;font-size:24px;font-weight:800;color:${escapeHtml(
            b.textColor || "#0F172A"
          )};">${escapeHtml(b.title || "GET IN TOUCH")}</h3>${
            b.subtitle
              ? `<p style="font-size:14px;color:#64748b;margin:0 auto 20px;max-width:560px;">${escapeHtml(
                  b.subtitle
                )}</p>`
              : ""
          }<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;margin-top:16px;">${(
            b.channels || []
          )
            .map(
              (c) =>
                `<div style="padding:10px;"><div style="font-size:11.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#475569;margin-bottom:4px;">${escapeHtml(
                  c.label || c.type || ""
                )}</div><div style="font-size:14px;font-weight:500;color:${escapeHtml(
                  b.textColor || "#0F172A"
                )};word-break:break-word;">${escapeHtml(
                  c.value || ""
                )}</div></div>`
            )
            .join("")}</div></div>`
        );
        break;

      case "social-strip": {
        const align =
          b.align === "Left" ? "flex-start" : b.align === "Right" ? "flex-end" : "center";
        const linksHtml = (b.channels || [])
          .filter((c) => c?.url)
          .map(
            (c) =>
              `<a href="${escapeHtml(
                c.url
              )}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;padding:6px 12px;border-radius:9999px;background:#ffffff;border:1px solid #e2e8f0;color:#1e293b;text-decoration:none;font-size:13px;font-weight:600;">${escapeHtml(
                c.name || c.platform || c.url
              )}</a>`
          )
          .join("");
        if (linksHtml) {
          bodyChunks.push(
            `<div class="spb-item type_company_social_channels social-strip" style="display:flex;justify-content:${align};margin:16px 0;"><div style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 18px;border-radius:9999px;background:${escapeHtml(
              b.capsuleBg || "#F8FAFC"
            )};border:1px solid ${escapeHtml(b.borderColor || "#E2E8F0")};">${
              b.showLabel !== false
                ? `<span style="font-size:13.5px;font-weight:600;color:${escapeHtml(
                    b.labelColor || "#334155"
                  )};">${escapeHtml(b.label || "Follow us:")}</span>`
                : ""
            }${linksHtml}</div></div>`
          );
        }
        break;
      }

      case "product":
      case "product-card":
        hasProductCard = true;
        bodyChunks.push(compileProductCardHtml(b, cleanHost));
        break;

      case "collection":
      case "collection-card": {
        const colHandle = String(b.collectionHandle || "").trim();
        const colUrl = colHandle ? `/collections/${encodeURIComponent(colHandle)}` : "#";
        const imgHtml = b.imageUrl
          ? `<div style="flex:1 1 240px;"><img src="${escapeHtml(
              b.imageUrl
            )}" alt="${escapeHtml(
              b.title || "Collection"
            )}" width="600" height="450" style="width:100%;height:auto;border-radius:8px;object-fit:cover;display:block;" loading="lazy" /></div>`
          : "";
        bodyChunks.push(
          `<div class="spb-item type_collection_card collection-card" data-collection-handle="${escapeHtml(
            colHandle
          )}" style="display:flex;flex-wrap:wrap;gap:22px;align-items:center;padding:20px;border:1px solid #e2e8f0;border-radius:12px;background:${escapeHtml(
            b.transparentBg ? "transparent" : "#ffffff"
          )};margin:20px 0;">${imgHtml}<div style="flex:1 1 240px;"><h3 style="margin:0 0 8px;font-size:21px;font-weight:700;color:${escapeHtml(
            b.titleColor || "#111827"
          )};">${escapeHtml(b.title || "Featured Collection")}</h3>${
            b.showDescription !== false && b.description
              ? `<p style="margin:0 0 14px;color:${escapeHtml(
                  b.descColor || "#475569"
                )};line-height:1.6;">${escapeHtml(b.description)}</p>`
              : ""
          }<a href="${escapeHtml(
            colUrl
          )}" style="display:inline-flex;align-items:center;padding:10px 18px;border-radius:6px;background:${escapeHtml(
            b.buttonBg || "#000000"
          )};color:${escapeHtml(
            b.buttonTextColor || "#FFFFFF"
          )};text-decoration:none;font-weight:600;font-size:14px;">${escapeHtml(
            b.ctaText || "Shop Collection"
          )}</a></div></div>`
        );
        break;
      }

      case "product-grid": {
        const items = (b.products || []).slice(0, b.limit || 4);
        if (items.length === 0) break;
        const gridCards = items
          .map((p) => {
            const pHandle = p?.handle || p?.tag || "";
            const pUrl = pHandle ? `/products/${encodeURIComponent(pHandle)}` : "#";
            return `<a href="${escapeHtml(
              pUrl
            )}" style="display:flex;flex-direction:column;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#ffffff;text-decoration:none;color:inherit;">
              ${
                p?.imageUrl
                  ? `<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(
                      p?.title || ""
                    )}" width="400" height="400" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;" loading="lazy" />`
                  : ""
              }
              <div style="padding:12px;text-align:${escapeHtml(
                b.contentAlign || "center"
              )};">
                <div style="font-weight:600;font-size:14px;color:#0f172a;margin-bottom:4px;">${escapeHtml(
                  p?.title || ""
                )}</div>
                ${
                  b.showPrice !== false && p?.price
                    ? `<div style="font-weight:700;font-size:14px;color:#111827;">${escapeHtml(
                        p.price
                      )}</div>`
                    : ""
                }
              </div>
            </a>`;
          })
          .join("");
        bodyChunks.push(
          `<div class="spb-item type_product_grid product-grid" style="margin:22px 0;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><h3 style="margin:0;font-size:20px;font-weight:700;color:${escapeHtml(
            b.titleColor || "#0f172a"
          )};">${escapeHtml(b.title || "Featured Products")}</h3>${
            b.titleLink
              ? `<a href="${escapeHtml(
                  b.titleLink
                )}" style="font-size:13.5px;font-weight:600;color:#2563eb;text-decoration:none;">View all →</a>`
              : ""
          }</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:14px;">${gridCards}</div></div>`
        );
        break;
      }

      case "custom-html":
        if (b.html || b.code) bodyChunks.push(b.html || b.code);
        break;

      default:
        if (b.html || b.text) {
          bodyChunks.push(`<p>${sanitizeRichHtml(b.html || escapeHtml(b.text))}</p>`);
        }
        break;
    }
  }

  for (const link of postData.internalLinks || []) {
    if (typeof link === "string" && link.trim()) {
      bodyChunks.push(`<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`);
    } else if (link?.url) {
      bodyChunks.push(
        `<p><a href="${escapeHtml(link.url)}">${escapeHtml(
          link.title || link.anchor || link.url
        )}</a></p>`
      );
    }
  }

  const tocHtml = compileTableOfContentsHtml(tocConfig, tocHeadings);
  const shareHtml = compileSocialShareHtml(
    postData.socialShare,
    syntheticUrl,
    postData.title || "",
    postData.metaDescription || postData.excerpt || "",
    postData.featuredImage || ""
  );
  const sharePos = postData.socialShare?.position || "bottom";

  const combinedParts = [
    ...(hasProductCard ? [PRODUCT_CARD_STYLES] : []),
    ...introChunks,
    ...(tocHtml ? [tocHtml] : []),
    ...(shareHtml && (sharePos === "top" || sharePos === "both") ? [shareHtml] : []),
    ...bodyChunks,
    ...(shareHtml && sharePos !== "top" ? [shareHtml] : []),
    ...(hasProductCard ? [PRODUCT_CARD_SCRIPT] : []),
  ];

  return {
    compiledBodyHtml: combinedParts.filter(Boolean).join("\n"),
    faqItems,
    tocHeadings,
  };
};
