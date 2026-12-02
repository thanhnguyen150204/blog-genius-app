(function () {
  if (window.__blogGeniusReaderInit) return;
  window.__blogGeniusReaderInit = true;

  var ARTICLE_SCHEMA_TYPES = {
    article: true,
    blogposting: true,
    newsarticle: true,
  };

  function collectSchemaTypes(node, out) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) collectSchemaTypes(node[i], out);
      return;
    }
    var rawType = node["@type"];
    if (rawType) {
      var list = Array.isArray(rawType) ? rawType : [rawType];
      for (var j = 0; j < list.length; j++) {
        var norm = String(list[j] || "").trim().toLowerCase();
        if (!norm) continue;
        out[ARTICLE_SCHEMA_TYPES[norm] ? "article" : norm] = true;
      }
    }
    if (Array.isArray(node["@graph"])) {
      collectSchemaTypes(node["@graph"], out);
    }
  }

  function nodeHasMatchingType(node, blogGeniusTypes) {
    if (!node || typeof node !== "object") return false;
    var types = {};
    collectSchemaTypes(node, types);
    for (var key in types) {
      if (Object.prototype.hasOwnProperty.call(types, key) && blogGeniusTypes[key]) {
        return true;
      }
    }
    return false;
  }

  function dedupeThemeSchemas() {
    var scripts = document.querySelectorAll('script[type="application/ld+json"]');
    if (!scripts || scripts.length < 2) return;

    var blogGeniusTypes = {};
    var hasBlogGenius = false;

    for (var i = 0; i < scripts.length; i++) {
      var el = scripts[i];
      if (el.getAttribute("author") !== "blog-genus") continue;
      try {
        var parsed = JSON.parse(el.textContent || "");
        hasBlogGenius = true;
        collectSchemaTypes(parsed, blogGeniusTypes);
      } catch (e) {
        // Ignore
      }
    }

    if (!hasBlogGenius) return;

    for (var j = 0; j < scripts.length; j++) {
      var themeEl = scripts[j];
      if (themeEl.getAttribute("author") === "blog-genus") continue;
      try {
        var themeParsed = JSON.parse(themeEl.textContent || "");
        if (
          themeParsed &&
          !Array.isArray(themeParsed) &&
          Array.isArray(themeParsed["@graph"])
        ) {
          var filteredGraph = themeParsed["@graph"].filter(function (gNode) {
            return !nodeHasMatchingType(gNode, blogGeniusTypes);
          });
          if (filteredGraph.length === 0) {
            themeEl.parentNode && themeEl.parentNode.removeChild(themeEl);
          } else if (filteredGraph.length !== themeParsed["@graph"].length) {
            themeParsed["@graph"] = filteredGraph;
            themeEl.textContent = JSON.stringify(themeParsed);
          }
          continue;
        }

        if (nodeHasMatchingType(themeParsed, blogGeniusTypes)) {
          themeEl.parentNode && themeEl.parentNode.removeChild(themeEl);
        }
      } catch (e) {
        // Ignore
      }
    }
  }

  dedupeThemeSchemas();

  var root = document.getElementById("blog-genius-embed-root");
  var enableUx = !root || root.getAttribute("data-enable-ux") !== "false";
  var enableProgress = root && root.getAttribute("data-enable-progress") === "true";

  if (!window.tptToggleFaq) {
    window.tptToggleFaq = function (id) {
      var item = document.getElementById(id);
      if (item) item.classList.toggle("active");
    };
  }

  if (enableUx) {
    document.addEventListener("click", function (evt) {
      var faqQuestion = evt.target && evt.target.closest
        ? evt.target.closest(".tptb-faq-question")
        : null;
      if (faqQuestion && !faqQuestion.getAttribute("onclick")) {
        var faqItem = faqQuestion.closest(".tptb-faq-item");
        if (faqItem) faqItem.classList.toggle("active");
        return;
      }

      var tocBtn = evt.target && evt.target.closest
        ? evt.target.closest("#tpt-toc .tpt-toc-header button")
        : null;
      if (tocBtn && !tocBtn.getAttribute("onclick")) {
        var list = document.getElementById("tpt-toc-list");
        if (list) {
          var isHidden = list.style.display === "none";
          list.style.display = isHidden ? "" : "none";
          tocBtn.textContent = isHidden ? "Hide" : "Show";
        }
        return;
      }

      var tocLink = evt.target && evt.target.closest
        ? evt.target.closest("#tpt-toc a[href^='#']")
        : null;
      if (tocLink) {
        var targetId = tocLink.getAttribute("href").slice(1);
        var heading = targetId ? document.getElementById(targetId) : null;
        if (heading) {
          evt.preventDefault();
          heading.scrollIntoView({ behavior: "smooth", block: "start" });
          if (history && history.replaceState) {
            history.replaceState(null, "", "#" + targetId);
          }
        }
        return;
      }

      var copyBtn = evt.target && evt.target.closest
        ? evt.target.closest(".type_social_share button, [data-bg-copy-url]")
        : null;
      if (copyBtn && !copyBtn.getAttribute("onclick")) {
        var urlToCopy = copyBtn.getAttribute("data-bg-copy-url") || window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(urlToCopy).then(function () {
            var prev = copyBtn.textContent;
            copyBtn.textContent = "Copied!";
            setTimeout(function () {
              copyBtn.textContent = prev || "Copy Link";
            }, 1800);
          });
        }
      }
    });
  }

  function mountEmbedSocialShare() {
    var shareBar = document.getElementById("bg-embed-social-share");
    if (!shareBar) return;
    if (document.querySelector(".type_social_share")) {
      shareBar.style.display = "none";
      return;
    }
    var targetContainer =
      document.querySelector(".article-template__content") ||
      document.querySelector("article .rte") ||
      document.querySelector("article") ||
      document.querySelector("main");
    if (targetContainer && shareBar.parentNode !== targetContainer) {
      targetContainer.appendChild(shareBar);
    }
    shareBar.style.display = "flex";
  }

  function initReadingProgress() {
    if (!enableProgress) return;
    var bar = document.getElementById("bg-reading-progress-bar");
    if (!bar) return;

    var articleEl =
      document.querySelector(".article-template__content") ||
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.body;

    function updateProgress() {
      if (!articleEl) return;
      var rect = articleEl.getBoundingClientRect();
      var total = Math.max(1, articleEl.offsetHeight - window.innerHeight * 0.65);
      var scrolled = Math.min(total, Math.max(0, -rect.top));
      var pct = Math.min(100, Math.max(0, (scrolled / total) * 100));
      bar.style.width = pct.toFixed(1) + "%";
    }

    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress, { passive: true });
    updateProgress();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      dedupeThemeSchemas();
      mountEmbedSocialShare();
      initReadingProgress();
    });
  } else {
    dedupeThemeSchemas();
    mountEmbedSocialShare();
    initReadingProgress();
  }
})();
