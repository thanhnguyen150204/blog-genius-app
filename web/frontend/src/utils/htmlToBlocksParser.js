const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "details",
  "div",
  "dl",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "iframe",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "ul",
  "video",
]);

const SKIP_TAGS = new Set([
  "style",
  "script",
  "noscript",
  "link",
  "meta",
  "title",
  "template",
]);

const cleanText = (str = "") =>
  String(str || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const stripUnsafeAttributes = (el) => {
  if (!el || el.nodeType !== 1) return "";
  const clone = el.cloneNode(true);
  clone.querySelectorAll("style, script, noscript").forEach((n) => n.remove());
  return clone.innerHTML
    .replace(/\s+class="[^"]*"/gi, "")
    .replace(/\s+id="[^"]*"/gi, "")
    .replace(/>\s+</g, "><")
    .trim();
};

const extractTapitaProductConfigs = (doc) => {
  const map = new Map();
  doc.querySelectorAll("script").forEach((scriptEl) => {
    const code = scriptEl.textContent || "";
    const regex = /__tptbInitProductCard\s*\(\s*(\{[\s\S]*?\})\s*\)/g;
    let match;
    while ((match = regex.exec(code)) !== null) {
      try {
        const cfg = JSON.parse(match[1]);
        if (cfg?.containerId) {
          map.set(cfg.containerId, cfg);
        }
      } catch {
        // ignore malformed inline config
      }
    }
  });
  return map;
};

const isTocNode = (el) => {
  const cls = (el.getAttribute?.("class") || "").toLowerCase();
  const id = (el.getAttribute?.("id") || "").toLowerCase();
  return (
    cls.includes("tpt-toc") ||
    cls.includes("table-of-contents") ||
    id.includes("tpt-toc")
  );
};

const isAnswerBlockNode = (el) => {
  const cls = (el.getAttribute?.("class") || "").toLowerCase();
  const id = (el.getAttribute?.("id") || "").toLowerCase();
  return (
    cls.includes("tp-answer-block") ||
    cls.includes("tp-summary-block") ||
    cls.includes("geo-answer-block") ||
    cls.includes("answer-block") ||
    cls.includes("key-takeaways") ||
    cls.includes("tldr") ||
    id.includes("tldr")
  );
};

const isFaqNode = (el) => {
  const cls = (el.getAttribute?.("class") || "").toLowerCase();
  const tpType = (el.getAttribute?.("data-tp-type") || "").toLowerCase();
  const tag = (el.nodeName || "").toLowerCase();
  return (
    tag === "details" ||
    tpType === "faq_accordion" ||
    cls.includes("type_faq_accordion") ||
    cls.includes("tptb-faq-accordion") ||
    cls.includes("tptb-faq-item") ||
    cls.includes("smpb-dropdown") ||
    cls.includes("faq-item") ||
    cls.includes("tp-faq")
  );
};

const extractSingleFaqItem = (itemEl) => {
  const tag = (itemEl.nodeName || "").toLowerCase();
  let question = "";
  let questionHtml = "";
  let answer = "";
  let answerHtml = "";

  if (tag === "details") {
    const sum = itemEl.querySelector("summary");
    question = cleanText(sum?.textContent || "");
    questionHtml = stripUnsafeAttributes(sum) || question;
    const clone = itemEl.cloneNode(true);
    clone.querySelector("summary")?.remove();
    answer = cleanText(clone.textContent || "");
    answerHtml = stripUnsafeAttributes(clone) || answer;
  } else {
    const qEl = itemEl.querySelector(
      ".tptb-faq-question-text, .tptb-faq-question, .smpb-dropdown-title-text, .smpb-dropdown-title, h3, h4, h5"
    );
    const aEl = itemEl.querySelector(
      ".tptb-faq-answer-content, .tptb-faq-answer-inner, .tptb-faq-answer, .smpb-dropdown-content, .faq-answer"
    );

    if (qEl) {
      const qClone = qEl.cloneNode(true);
      qClone.querySelectorAll("svg").forEach((s) => s.remove());
      question = cleanText(qClone.textContent || "");
      questionHtml = stripUnsafeAttributes(qClone) || question;
    }

    const answerTarget = aEl || itemEl.querySelector("p");
    if (answerTarget) {
      answer = cleanText(answerTarget.textContent || "");
      answerHtml = stripUnsafeAttributes(answerTarget) || answer;
    }
  }

  return {
    question,
    questionHtml,
    answer,
    answerHtml,
    bgColor: itemEl.style?.backgroundColor || "",
    borderColor: itemEl.style?.borderColor || "",
    questionColor:
      itemEl.querySelector?.(".tptb-faq-question")?.style?.color || "",
    answerColor:
      itemEl.querySelector?.(".tptb-faq-answer-content")?.style?.color || "",
  };
};

const isButtonAnchor = (el) => {
  const tag = (el.nodeName || "").toLowerCase();
  if (tag !== "a" && tag !== "button") return false;
  const cls = (el.getAttribute?.("class") || "").toLowerCase();
  const style = (el.getAttribute?.("style") || "").toLowerCase();
  return (
    cls.includes("tpt-btn") ||
    cls.includes("spb-button") ||
    Boolean(el.querySelector?.(".tpt-btn-text")) ||
    (tag === "a" &&
      style.includes("background") &&
      style.includes("padding"))
  );
};

const hasBlockChildren = (el) => {
  return Array.from(el.children || []).some((child) => {
    const tag = (child.nodeName || "").toLowerCase();
    return BLOCK_TAGS.has(tag) || tag === "img";
  });
};

const isImageOnlyWrapper = (el) => {
  const imgs = el.querySelectorAll?.("img") || [];
  if (imgs.length !== 1) return false;
  const text = cleanText(el.textContent || "");
  return text.length === 0;
};

export function parseHtmlToBlocks(rawHtml = "") {
  if (!rawHtml || typeof rawHtml !== "string" || !rawHtml.trim()) {
    return [];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const productConfigMap = extractTapitaProductConfigs(doc);

  doc
    .querySelectorAll("style, script, noscript, link, meta, title")
    .forEach((n) => n.remove());

  const blocks = [];
  let idxCounter = 1;
  const nextId = () => `b-${idxCounter++}`;

  const pushParagraph = (htmlStr, plainText) => {
    const text = cleanText(plainText);
    if (!text) return;
    blocks.push({
      id: nextId(),
      type: "paragraph",
      html: htmlStr || text,
      text,
    });
  };

  const walkNode = (node) => {
    if (!node) return;

    // Text node
    if (node.nodeType === 3) {
      const txt = cleanText(node.textContent || "");
      if (txt) {
        pushParagraph(txt, txt);
      }
      return;
    }

    if (node.nodeType !== 1) return;

    const tag = (node.nodeName || "").toLowerCase();
    if (SKIP_TAGS.has(tag)) return;
    if (isTocNode(node)) return;

    const cls = (node.getAttribute("class") || "").toLowerCase();
    const id = node.getAttribute("id") || "";

    if (cls.includes("tptb-product-card-container")) {
      const cfg = productConfigMap.get(id);
      const firstProd = cfg?.product || null;
      blocks.push({
        id: nextId(),
        type: "product-card",
        title: firstProd?.title || "",
        vendor: firstProd?.vendor || "",
        subtitle: firstProd?.description || "",
        descriptionHtml: firstProd?.descriptionHtml || firstProd?.description || "",
        price: firstProd?.price || "",
        imageUrl:
          cfg?.customProductImage ||
          firstProd?.featured_image ||
          firstProd?.imageUrl ||
          "",
        images: firstProd?.images || [],
        variants: firstProd?.variants || [],
        productHandle: firstProd?.handle || cfg?.productHandle || "",
        showDescription:
          cfg?.showProductDescription !== undefined
            ? Boolean(cfg.showProductDescription)
            : true,
        showVariantSelector:
          cfg?.showVariantSelector !== undefined
            ? Boolean(cfg.showVariantSelector)
            : true,
        showQuantitySelector:
          cfg?.showQuantitySelector !== undefined
            ? Boolean(cfg.showQuantitySelector)
            : true,
        buttonLabel: cfg?.atcLabel || "Add to Cart",
        buttonBg: cfg?.atcButtonColor || "#111827",
        buttonTextColor: cfg?.atcTextColor || "#FFFFFF",
        cartAction:
          cfg?.cartAction === "drawer"
            ? "Open Cart Drawer"
            : cfg?.cartAction === "checkout"
              ? "Instant Checkout"
              : "Redirect to Cart page",
        bgColor: cfg?.bgColor || "#ffffff",
        transparentBg: !cfg?.bgColor,
      });
      return;
    }

    if (isAnswerBlockNode(node)) {
      const text = cleanText(node.textContent || "").replace(
        /^(summary|direct summary|tl;dr)\s*:\s*/i,
        ""
      );
      if (text) {
        blocks.push({
          id: nextId(),
          type: "answer-block",
          ...(node.getAttribute("data-placement") === "section" ? { placement: "section", showTitle: false } : {}),
          title: "Direct Answer Summary Block",
          text,
        });
      }
      return;
    }

    if (isFaqNode(node)) {
      const headerTitle = cleanText(
        node.querySelector?.(".tptb-faq-header .tptb-faq-title")?.textContent || ""
      );
      if (headerTitle) {
        blocks.push({
          id: nextId(),
          type: "heading",
          level: "h2",
          text: headerTitle,
          html: headerTitle,
        });
      }

      const faqItemNodes = Array.from(
        node.querySelectorAll?.(".tptb-faq-item, .faq-item, details") || []
      );
      const targets =
        faqItemNodes.length > 0
          ? faqItemNodes
          : cls.includes("type_faq_accordion") && !cleanText(node.textContent || "")
          ? []
          : [node];

      const parsedItems = targets
        .map(extractSingleFaqItem)
        .filter((it) => it.question || it.answer);

      if (parsedItems.length > 0) {
        const lastBlock = blocks[blocks.length - 1];
        if (lastBlock && lastBlock.type === "faq-accordion") {
          lastBlock.items = [
            ...(Array.isArray(lastBlock.items) ? lastBlock.items : []),
            ...parsedItems.map((it) => ({
              question: it.question || "Question",
              questionHtml: it.questionHtml || it.question || "",
              answer: it.answer || "",
              answerHtml: it.answerHtml || it.answer || "",
            })),
          ];
        } else {
          const first = parsedItems[0];
          blocks.push({
            id: nextId(),
            type: "faq-accordion",
            question: first.question || "Frequently Asked Question",
            answer: first.answer || "",
            html: first.answerHtml || first.answer || "",
            ...(first.bgColor ? { bgColor: first.bgColor } : {}),
            ...(first.borderColor ? { borderColor: first.borderColor } : {}),
            ...(first.questionColor ? { questionColor: first.questionColor } : {}),
            ...(first.answerColor ? { answerColor: first.answerColor } : {}),
            items: parsedItems.map((it) => ({
              question: it.question || "Question",
              questionHtml: it.questionHtml || it.question || "",
              answer: it.answer || "",
              answerHtml: it.answerHtml || it.answer || "",
            })),
          });
        }
      }
      return;
    }

    if (cls.includes("tptb-fact-card")) {
      const headerEl = node.children?.[0];
      const bodyEl = node.children?.[1];
      const headerTitle = cleanText(headerEl?.textContent || "") || "FACT HIGHLIGHT";
      const bodyText = cleanText(bodyEl?.textContent || "");
      const bodyHtml = stripUnsafeAttributes(bodyEl) || bodyText;
      if (bodyText || headerTitle) {
        blocks.push({
          id: nextId(),
          type: "fact-highlight",
          headerTitle,
          text: bodyText,
          html: bodyHtml,
          ...(headerEl?.style?.backgroundColor ? { headerBg: headerEl.style.backgroundColor } : {}),
          ...(headerEl?.style?.color ? { headerTextColor: headerEl.style.color } : {}),
          ...(node.style?.backgroundColor ? { cardBg: node.style.backgroundColor } : {}),
          ...(bodyEl?.style?.color ? { cardTextColor: bodyEl.style.color } : {}),
        });
        return;
      }
    }

    // 4. Tapita Image Slider / Gallery
    if (cls.includes("splide") || cls.includes("image-gallery")) {
      const imgs = Array.from(node.querySelectorAll("img"))
        .map((img) => ({
          url: img.getAttribute("src") || img.getAttribute("data-src") || "",
          alt: img.getAttribute("alt") || "",
        }))
        .filter((i) => i.url);
      if (imgs.length > 1) {
        blocks.push({
          id: nextId(),
          type: "image-gallery",
          columns: Math.min(4, imgs.length),
          images: imgs,
        });
        return;
      }
      if (imgs.length === 1) {
        blocks.push({
          id: nextId(),
          type: "image",
          url: imgs[0].url,
          alt: imgs[0].alt,
        });
        return;
      }
    }

    if (/^h[1-6]$/.test(tag)) {
      const text = cleanText(node.textContent || "");
      if (!text) return;
      const level = tag === "h5" || tag === "h6" ? "h4" : tag;
      blocks.push({
        id: nextId(),
        type: "heading",
        level,
        text,
        html: stripUnsafeAttributes(node),
      });
      return;
    }

    if (tag === "table") {
      const headCells = Array.from(node.querySelectorAll("thead tr:first-child th, thead tr:first-child td"));
      let bodyRowsEls = Array.from(node.querySelectorAll("tbody tr"));
      let headers = headCells.map((c) => stripUnsafeAttributes(c) || cleanText(c.textContent));

      if (headers.length === 0) {
        const allTrs = Array.from(node.querySelectorAll("tr"));
        if (allTrs.length > 0) {
          const firstCells = Array.from(allTrs[0].querySelectorAll("th, td"));
          headers = firstCells.map((c) => stripUnsafeAttributes(c) || cleanText(c.textContent));
          bodyRowsEls = allTrs.slice(1);
        }
      }

      const dataRows = bodyRowsEls
        .map((tr) =>
          Array.from(tr.querySelectorAll("td, th")).map(
            (td) => stripUnsafeAttributes(td) || cleanText(td.textContent)
          )
        )
        .filter((r) => r.length > 0);

      const colCount = Math.max(
        headers.length,
        dataRows[0]?.length || 0,
        1
      );
      const rowCount = Math.max(dataRows.length, 1);

      blocks.push({
        id: nextId(),
        type: "table",
        colCount,
        rowCount,
        cols: colCount,
        rows: rowCount,
        headers:
          headers.length > 0
            ? headers
            : Array.from({ length: colCount }, (_, i) => `Heading ${i + 1}`),
        data:
          dataRows.length > 0
            ? dataRows
            : [Array.from({ length: colCount }, () => "")],
      });
      return;
    }

    if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.children)
        .filter((c) => (c.nodeName || "").toLowerCase() === "li")
        .map((li) => stripUnsafeAttributes(li) || cleanText(li.textContent))
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({
          id: nextId(),
          type: "list",
          style: tag === "ol" ? "numbered" : "bullet",
          items,
        });
      }
      return;
    }

    if (tag === "blockquote") {
      const text = cleanText(node.textContent || "");
      if (text) {
        blocks.push({
          id: nextId(),
          type: "quote",
          text,
          html: stripUnsafeAttributes(node),
        });
      }
      return;
    }

    if (tag === "iframe" || tag === "video") {
      const src =
        node.getAttribute("src") ||
        node.querySelector("source")?.getAttribute("src") ||
        "";
      if (src) {
        blocks.push({
          id: nextId(),
          type: "video",
          videoUrl: src,
          title: node.getAttribute("title") || "Embedded Video",
        });
      }
      return;
    }

    if (isButtonAnchor(node)) {
      const label = cleanText(node.textContent || "");
      const url = node.getAttribute("href") || "";
      if (label) {
        blocks.push({
          id: nextId(),
          type: "button",
          text: label,
          buttonLabel: label,
          url,
          bgColor: node.style?.backgroundColor || "#008060",
          textColor: node.style?.color || "#FFFFFF",
          align: "center",
        });
      }
      return;
    }

    if (tag === "img") {
      const url = node.getAttribute("src") || node.getAttribute("data-src") || "";
      if (url) {
        blocks.push({
          id: nextId(),
          type: "image",
          url,
          alt: node.getAttribute("alt") || "",
        });
      }
      return;
    }

    if (tag === "figure") {
      const img = node.querySelector("img");
      const url = img?.getAttribute("src") || img?.getAttribute("data-src") || "";
      if (url) {
        blocks.push({
          id: nextId(),
          type: "image",
          url,
          alt: img.getAttribute("alt") || "",
          caption: cleanText(node.querySelector("figcaption")?.textContent || ""),
        });
        return;
      }
    }

    if (isImageOnlyWrapper(node)) {
      const img = node.querySelector("img");
      const url = img?.getAttribute("src") || img?.getAttribute("data-src") || "";
      if (url) {
        blocks.push({
          id: nextId(),
          type: "image",
          url,
          alt: img.getAttribute("alt") || "",
        });
      }
      return;
    }

    if (tag === "p") {
      if (hasBlockChildren(node)) {
        Array.from(node.childNodes).forEach(walkNode);
        return;
      }
      pushParagraph(stripUnsafeAttributes(node), node.textContent || "");
      return;
    }

    if (
      (tag === "div" || tag === "section") &&
      node.children.length === 2 &&
      !cls.includes("spb-item-root")
    ) {
      const [c1, c2] = Array.from(node.children);
      const c1ImgOnly = isImageOnlyWrapper(c1) || c1.nodeName.toLowerCase() === "img";
      const c2ImgOnly = isImageOnlyWrapper(c2) || c2.nodeName.toLowerCase() === "img";
      if (c1ImgOnly !== c2ImgOnly) {
        const imgCol = c1ImgOnly ? c1 : c2;
        const textCol = c1ImgOnly ? c2 : c1;
        const imgEl =
          imgCol.nodeName.toLowerCase() === "img"
            ? imgCol
            : imgCol.querySelector("img");
        const textVal = cleanText(textCol.textContent || "");
        const imgSrc =
          imgEl?.getAttribute("src") || imgEl?.getAttribute("data-src") || "";
        if (imgSrc && textVal && !textCol.querySelector("table, ul, ol")) {
          blocks.push({
            id: nextId(),
            type: "image-text",
            imageUrl: imgSrc,
            imageAlt: imgEl.getAttribute("alt") || "",
            imagePosition: c1ImgOnly ? "left" : "right",
            html: stripUnsafeAttributes(textCol),
            text: textVal,
          });
          return;
        }
      }
    }

    if (hasBlockChildren(node) || node.children.length > 0) {
      const hasAnyBlockChild = Array.from(node.children).some((c) => {
        const cTag = (c.nodeName || "").toLowerCase();
        return (
          BLOCK_TAGS.has(cTag) ||
          cTag === "img" ||
          isButtonAnchor(c) ||
          isAnswerBlockNode(c) ||
          isFaqNode(c)
        );
      });

      if (hasAnyBlockChild) {
        Array.from(node.childNodes).forEach(walkNode);
        return;
      }
    }

    pushParagraph(stripUnsafeAttributes(node), node.textContent || "");
  };

  Array.from(doc.body.childNodes).forEach(walkNode);

  return blocks;
}

