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

const compileTableOfContentsHtml = (toc = {}, headings = []) => {
  if (!toc?.enabled || headings.length === 0) return "";

  const tocTitle = toc.title || "Table of Contents";
  const textColor = toc.textColor || "#111827";
  const listStyle =
    toc.listStyle === "disc" || toc.listStyle === "decimal" ? toc.listStyle : "none";
  const is2Col = toc.layout === "2-col";
  const isHierarchical = toc.indentation !== "flat";
  const isCollapsible = Boolean(toc.collapsible);

  const itemsHtml = headings
    .map((h) => {
      const lvl = (h.level || "h2").toLowerCase();
      const indentPx =
        isHierarchical && lvl === "h3" ? 18 : isHierarchical && lvl === "h4" ? 32 : 0;
      const weight = lvl === "h2" ? 600 : 400;
      return `<li style="margin:6px 0;padding-left:${indentPx}px;list-style-type:${escapeHtml(
        listStyle
      )};font-weight:${weight};"><a href="#${escapeHtml(
        h.anchorId
      )}" style="color:${escapeHtml(textColor)};text-decoration:none;">${escapeHtml(
        h.text
      )}</a></li>`;
    })
    .join("");

  const listStyles = is2Col
    ? `display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:4px 20px;margin:0;padding:${
        listStyle === "none" ? "0" : "0 0 0 18px"
      };`
    : `margin:0;padding:${listStyle === "none" ? "0" : "0 0 0 18px"};`;

  return `<nav class="spb-item type_toc tpt-toc" id="tpt-toc" aria-label="Table of Contents" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px 20px;margin:18px 0;">
  <div class="tpt-toc-header" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;">
    <span class="tpt-toc-title" style="font-size:16px;font-weight:700;color:${escapeHtml(
      textColor
    )};">${escapeHtml(tocTitle)}</span>
    ${
      isCollapsible
        ? `<button type="button" onclick="var l=document.getElementById('tpt-toc-list');if(l){var h=l.style.display==='none';l.style.display=h?'':'none';this.textContent=h?'Hide':'Show';}" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;padding:2px 10px;font-size:12px;cursor:pointer;color:#334155;">Hide</button>`
        : ""
    }
  </div>
  <ul id="tpt-toc-list" style="${listStyles}">${itemsHtml}</ul>
</nav>`;
};

const compileSocialShareHtml = (socialShare = {}, articleUrl = "", title = "") => {
  if (!socialShare?.showShareButtons || !socialShare?.appEmbedEnabled) return "";
  const platforms = Array.isArray(socialShare.platforms)
    ? socialShare.platforms
    : ["facebook", "twitter", "linkedin", "pinterest"];
  if (platforms.length === 0) return "";

  const encUrl = encodeURIComponent(articleUrl || "");
  const encTitle = encodeURIComponent(title || "");
  const btnRadius =
    socialShare.style === "square"
      ? "4px"
      : socialShare.style === "pill"
      ? "9999px"
      : "8px";

  const linkConfigs = {
    facebook: {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
      bg: "#1877f2",
    },
    twitter: {
      label: "X",
      href: `https://twitter.com/intent/tweet?url=${encUrl}&text=${encTitle}`,
      bg: "#111827",
    },
    linkedin: {
      label: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
      bg: "#0a66c2",
    },
    pinterest: {
      label: "Pinterest",
      href: `https://pinterest.com/pin/create/button/?url=${encUrl}&description=${encTitle}`,
      bg: "#e60023",
    },
  };

  const linksHtml = platforms
    .map((pid) => {
      if (pid === "copylink") {
        return `<button type="button" onclick="if(navigator.clipboard){navigator.clipboard.writeText(window.location.href);this.textContent='Copied!';}" style="display:inline-flex;align-items:center;padding:7px 13px;border-radius:${btnRadius};background:#475569;color:#ffffff;border:none;font-size:13px;font-weight:600;cursor:pointer;">Copy Link</button>`;
      }
      const cfg = linkConfigs[pid];
      if (!cfg) return "";
      return `<a href="${cfg.href}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;padding:7px 13px;border-radius:${btnRadius};background:${cfg.bg};color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;">${cfg.label}</a>`;
    })
    .filter(Boolean)
    .join("");

  if (!linksHtml) return "";

  return `<div class="spb-item type_social_share" style="margin:24px 0 8px;padding-top:16px;border-top:1px solid #e5e7eb;display:flex;align-items:center;flex-wrap:wrap;gap:10px;">
  <span style="font-size:13.5px;font-weight:600;color:#374151;margin-right:4px;">Share:</span>
  ${linksHtml}
</div>`;
};

const compileProductCardHtml = (b, cleanHost = "example.myshopify.com") => {
  const handle = String(b.productHandle || "").trim();
  const containerId = `tptb-pc-${String(b.id || "item").replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const productUrl = handle ? `/products/${encodeURIComponent(handle)}` : "#";
  const title = b.title || "Featured Product";
  const vendor = b.vendor || "";
  const imgUrl =
    b.imageUrl || (Array.isArray(b.images) && b.images[0]) || "";
  const price = b.price || "";
  const compareAtPrice = b.compareAtPrice || "";
  const desc = b.descriptionHtml || b.subtitle || "";
  const buttonLabel = b.buttonLabel || "View Product";
  const buttonBg = b.buttonBg || "#111827";
  const buttonColor = b.buttonTextColor || "#ffffff";
  const bgColor = b.transparentBg ? "transparent" : b.bgColor || "#ffffff";
  const firstVariantGid = Array.isArray(b.variants) && b.variants[0]?.id ? String(b.variants[0].id) : "";
  const numericVariantId = firstVariantGid.match(/(\d+)$/)?.[1] || "";

  const initPayload = {
    containerId,
    productHandle: handle,
    customProductImage: imgUrl,
    showProductDescription: b.showDescription !== false,
    showVariantSelector: b.showVariantSelector !== false,
    showQuantitySelector: b.showQuantitySelector !== false,
    atcLabel: b.buttonLabel || "Add to Cart",
    atcButtonColor: buttonBg,
    atcTextColor: buttonColor,
    bgColor: b.bgColor || "#ffffff",
    product: {
      title,
      vendor,
      handle,
      price,
      compareAtPrice,
      featured_image: imgUrl,
      imageUrl: imgUrl,
      images: Array.isArray(b.images) ? b.images : imgUrl ? [imgUrl] : [],
      variants: Array.isArray(b.variants) ? b.variants : [],
      description: stripHtmlTags(desc),
      descriptionHtml: desc,
    },
  };

  const atcActionHtml = numericVariantId
    ? `<form method="post" action="/cart/add" style="display:inline-flex;align-items:center;gap:8px;margin:0;">
        <input type="hidden" name="id" value="${escapeHtml(numericVariantId)}" />
        <button type="submit" style="background:${escapeHtml(buttonBg)};color:${escapeHtml(
        buttonColor
      )};border:none;border-radius:8px;padding:10px 18px;font-size:14px;font-weight:600;cursor:pointer;">${escapeHtml(
        b.buttonLabel || "Add to Cart"
      )}</button>
      </form>`
    : "";

  const viewProductLinkHtml = `<a href="${escapeHtml(
    productUrl
  )}" style="display:inline-flex;align-items:center;justify-content:center;padding:10px 18px;border-radius:8px;background:${
    numericVariantId ? "#f8fafc" : escapeHtml(buttonBg)
  };color:${
    numericVariantId ? "#111827" : escapeHtml(buttonColor)
  };border:${
    numericVariantId ? "1px solid #cbd5e1" : "none"
  };font-size:14px;font-weight:600;text-decoration:none;">${escapeHtml(
    numericVariantId ? "View Product" : buttonLabel
  )}</a>`;

  return `<div class="spb-item type_product_card tptb-product-card-container" id="${escapeHtml(
    containerId
  )}" data-product-handle="${escapeHtml(
    handle
  )}" style="margin:22px 0;padding:18px;border:1px solid #e5e7eb;border-radius:12px;background:${escapeHtml(
    bgColor
  )};display:flex;flex-wrap:wrap;gap:20px;align-items:center;">
  ${
    imgUrl
      ? `<a href="${escapeHtml(
          productUrl
        )}" style="flex:0 0 180px;max-width:100%;display:block;overflow:hidden;border-radius:10px;border:1px solid #f1f5f9;">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(
          title
        )}" width="360" height="360" style="width:100%;height:auto;display:block;object-fit:cover;" loading="lazy" />
        </a>`
      : ""
  }
  <div style="flex:1 1 240px;min-width:0;">
    ${
      vendor
        ? `<div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:4px;">${escapeHtml(
            vendor
          )}</div>`
        : ""
    }
    <h3 style="margin:0 0 8px 0;font-size:19px;font-weight:700;line-height:1.3;">
      <a href="${escapeHtml(
        productUrl
      )}" style="color:#111827;text-decoration:none;">${escapeHtml(title)}</a>
    </h3>
    ${
      price
        ? `<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:10px;">
            <span style="font-size:17px;font-weight:700;color:#111827;">${escapeHtml(
              price
            )}</span>
            ${
              compareAtPrice && compareAtPrice !== price
                ? `<span style="font-size:14px;color:#94a3b8;text-decoration:line-through;">${escapeHtml(
                    compareAtPrice
                  )}</span>`
                : ""
            }
          </div>`
        : ""
    }
    ${
      b.showDescription !== false && desc
        ? `<div style="font-size:14px;line-height:1.55;color:#475569;margin-bottom:14px;">${sanitizeRichHtml(
            desc
          )}</div>`
        : ""
    }
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
      ${atcActionHtml}
      ${viewProductLinkHtml}
    </div>
  </div>
  <script>try{window.__tptbInitProductCard&&window.__tptbInitProductCard(${JSON.stringify(
    initPayload
  )});}catch(e){}</script>
</div>`;
};

/**
 * Compiles Studio blocks + postData into rich Shopify Storefront HTML,
 * keeping round-trip compatibility with htmlToBlocksParser.js and generating
 * structured metadata lists (faqItems, headings) for JSON-LD and ToC.
 */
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
  const answerChunks = [];
  const bodyChunks = [];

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
          bodyChunks.push(`<p${styleAttr}>${inner}</p>`);
        }
        break;
      }

      case "quote": {
        const inner = sanitizeRichHtml(b.html || escapeHtml(b.text || ""));
        const citeHtml = b.author
          ? `<footer style="margin-top:8px;font-size:13px;font-weight:600;color:#64748b;">— <cite>${escapeHtml(
              b.author
            )}</cite></footer>`
          : "";
        bodyChunks.push(
          `<blockquote style="border-left:3px solid #cbd5e1;padding:10px 16px;margin:18px 0;color:#475569;font-style:italic;"><p style="margin:0;">${inner}</p>${citeHtml}</blockquote>`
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
        answerChunks.push(
          `<div class="tp-answer-block geo-answer-block" style="display:block;background:${escapeHtml(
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
        const rawItems =
          Array.isArray(b.items) && b.items.length > 0
            ? b.items
            : [{ question: b.question || "", answer: b.answer || "" }];
        const validItems = rawItems
          .map((it) => ({
            qPlain: stripHtmlTags(it?.questionHtml || it?.question || ""),
            aPlain: stripHtmlTags(it?.answerHtml || it?.answer || ""),
            qHtml: sanitizeRichHtml(
              it?.questionHtml || escapeHtml(it?.question || "")
            ),
            aHtml: sanitizeRichHtml(
              it?.answerHtml || escapeHtml(it?.answer || "")
            ),
          }))
          .filter((it) => it.qPlain && it.aPlain);

        if (validItems.length === 0) break;

        for (const it of validItems) {
          faqItems.push({ question: it.qPlain, answer: it.aPlain });
        }

        const faqBaseId = String(b.id || `faq-${idx}`).replace(/[^a-zA-Z0-9_-]/g, "");
        const faqHtml = validItems
          .map((it, fIdx) => {
            const itemUid = `${faqBaseId}_faq_${fIdx}`;
            const answerBlockHtml = /<(p|div|ul|ol|blockquote)\b/i.test(it.aHtml)
              ? it.aHtml
              : `<p style="margin:0;">${it.aHtml}</p>`;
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
      it.qHtml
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
    postData.title || ""
  );
  const sharePos = postData.socialShare?.position || "bottom";

  const combinedParts = [
    ...answerChunks,
    ...(tocHtml ? [tocHtml] : []),
    ...(shareHtml && (sharePos === "top" || sharePos === "both") ? [shareHtml] : []),
    ...bodyChunks,
    ...(shareHtml && sharePos !== "top" ? [shareHtml] : []),
  ];

  return {
    compiledBodyHtml: combinedParts.filter(Boolean).join("\n"),
    faqItems,
    tocHeadings,
  };
};
