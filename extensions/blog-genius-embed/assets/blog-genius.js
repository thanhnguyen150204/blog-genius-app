(function () {
  if (window.__blogGeniusReaderInit) return;
  window.__blogGeniusReaderInit = true;

  var root = document.getElementById("blog-genius-embed-root");
  var enableUx = !root || root.getAttribute("data-enable-ux") !== "false";
  var enableProgress = root && root.getAttribute("data-enable-progress") === "true";

  // 1. Safe global FAQ toggle handler (and fallback when inline onclick is stripped)
  if (!window.tptToggleFaq) {
    window.tptToggleFaq = function (id) {
      var item = document.getElementById(id);
      if (item) item.classList.toggle("active");
    };
  }

  if (enableUx) {
    document.addEventListener("click", function (evt) {
      // FAQ accordion click delegation (only if element has no active inline onclick)
      var faqQuestion = evt.target && evt.target.closest
        ? evt.target.closest(".tptb-faq-question")
        : null;
      if (faqQuestion && !faqQuestion.getAttribute("onclick")) {
        var faqItem = faqQuestion.closest(".tptb-faq-item");
        if (faqItem) faqItem.classList.toggle("active");
        return;
      }

      // ToC Hide/Show toggle delegation (when inline onclick is stripped)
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

      // Smooth anchor navigation inside #tpt-toc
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

      // Copy link button (both inline compiled and embed fallback bar)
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

  // 2. Social share embed placement (only shows if inline .type_social_share does NOT already exist)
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

  // 3. Reading progress bar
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
      mountEmbedSocialShare();
      initReadingProgress();
    });
  } else {
    mountEmbedSocialShare();
    initReadingProgress();
  }
})();
