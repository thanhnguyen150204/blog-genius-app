const ROBOTS_AI_SNIPPET = `{%- comment -%} Allow AI Search Crawlers (GEO) {%- endcomment -%}
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /`;

const DEFAULT_ROBOTS_SNIPPET = `{% for group in robots.default_groups %}
  {{- group.user_agent -}}
  {% for rule in group.rules %}
    {{- rule -}}
  {% endfor %}
  {%- if group.sitemap != blank -%}
    {{ group.sitemap }}
  {%- endif -%}
{% endfor %}`;

const AI_META_SNIPPET = `{% unless template.name == 'search' or template.name == '404' %}
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
{% endunless %}`;

const INDEX_META_SNIPPET = `<meta name="robots" content="index, follow" />`;
const VIEWPORT_SNIPPET = `<meta name="viewport" content="width=device-width,initial-scale=1">`;

export const MANUAL_FIX_GUIDES = {
  aiCrawlers: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → templates/robots.txt.liquid",
      steps: [
        "Open templates/robots.txt.liquid (create template 'robots.txt' if missing).",
        "Append the AI crawler Allow rules below and click Save.",
        "Re-scan SEO & GEO to verify GPTBot, ClaudeBot & PerplexityBot are allowed.",
      ],
      snippet: ROBOTS_AI_SNIPPET,
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → templates/robots.txt.liquid",
      steps: [
        "Mở tệp templates/robots.txt.liquid (tạo mới template 'robots.txt' nếu chưa có).",
        "Dán đoạn quy tắc cho phép bot AI bên dưới vào cuối tệp rồi bấm Save.",
        "Quay lại bấm Quét lại SEO & GEO để kiểm tra lại.",
      ],
      snippet: ROBOTS_AI_SNIPPET,
    },
  },
  robots_txt: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → templates/robots.txt.liquid",
      steps: [
        "Make sure there is no `Disallow: /` or `Disallow: /blogs/` under Googlebot or `*`.",
        "Verify `Sitemap` is included in robots.txt.liquid.",
        "Disable Storefront Password in Online Store → Preferences before expecting public crawling.",
      ],
      snippet: DEFAULT_ROBOTS_SNIPPET,
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → templates/robots.txt.liquid",
      steps: [
        "Đảm bảo không có dòng `Disallow: /` hoặc `Disallow: /blogs/` dưới `User-agent: *` hoặc `Googlebot`.",
        "Kiểm tra tệp robots.txt.liquid có giữ nguyên dòng xuất `Sitemap` mặc định của Shopify.",
        "Tắt mật khẩu cửa hàng tại Online Store → Preferences trước khi yêu cầu Google thu thập dữ liệu.",
      ],
      snippet: DEFAULT_ROBOTS_SNIPPET,
    },
  },
  ai_meta_directives: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid",
      steps: [
        "Search layout/theme.liquid for `noindex`, `noai`, `noimageai`, `nosnippet`, or `max-snippet:0`.",
        "Remove any restrictive `<meta name=\"robots\">` applied to blog articles.",
        "Ensure this post is Published (Visible) in Post Settings.",
      ],
      snippet: AI_META_SNIPPET,
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid",
      steps: [
        "Tìm trong layout/theme.liquid các từ khóa `noindex`, `noai`, `noimageai`, `nosnippet`, hoặc `max-snippet:0`.",
        "Gỡ bỏ thẻ `<meta name=\"robots\">` đang chặn trang bài viết `/blogs/`.",
        "Đảm bảo bài viết đang ở trạng thái Visible (Đã xuất bản).",
      ],
      snippet: AI_META_SNIPPET,
    },
  },
  page_meta_robot: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid",
      steps: [
        "Search layout/theme.liquid or snippets/meta-tags.liquid for `noindex` or `nofollow`.",
        "Remove conditions applying those directives to `article` templates.",
        "Verify the article visibility is set to Visible in Shopify Admin.",
      ],
      snippet: INDEX_META_SNIPPET,
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid",
      steps: [
        "Tìm trong layout/theme.liquid hoặc snippets/meta-tags.liquid các từ khóa `noindex` hoặc `nofollow`.",
        "Xóa bỏ điều kiện chặn lập chỉ mục áp dụng cho template `article`.",
        "Kiểm tra bài viết đã bật chế độ hiển thị (Visible) trong Shopify Admin.",
      ],
      snippet: INDEX_META_SNIPPET,
    },
  },
  http_status: {
    en: {
      adminPath: "Shopify Admin → Content → Blog posts (or Online Store → Preferences)",
      steps: [
        "Confirm this article is published (Visible) and its URL handle matches the live link.",
        "If the store is password-protected, unlock Online Store → Preferences or save the password in Settings.",
        "Re-save the post and click Re-scan SEO & GEO.",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Content → Blog posts (hoặc Online Store → Preferences)",
      steps: [
        "Kiểm tra bài viết đã được xuất bản (Visible) và đường dẫn URL handle khớp với link thực tế.",
        "Nếu cửa hàng đang bật mật khẩu, hãy mở khóa tại Online Store → Preferences hoặc nhập mật khẩu ở phần Cài đặt app.",
        "Lưu lại bài viết rồi bấm Quét lại SEO & GEO.",
      ],
    },
  },
  page_redirect: {
    en: {
      adminPath: "Shopify Admin → Content → Menus → View URL redirects",
      steps: [
        "Update internal links in articles and menus to point directly to the final destination URL.",
        "Point old handles directly to the final URL in a single 301 hop (A → C) instead of chaining (A → B → C).",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Content → Menus → View URL redirects",
      steps: [
        "Cập nhật các liên kết nội bộ trong bài viết và menu trỏ thẳng tới URL đích cuối cùng.",
        "Cấu hình chuyển hướng 301 trực tiếp 1 bước (A → C), tránh tạo chuỗi nhiều bước (A → B → C).",
      ],
    },
  },
  page_viewport: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid",
      steps: [
        "Open layout/theme.liquid and locate the `<head>` section.",
        "Add the viewport meta tag below right after `<meta charset=\"utf-8\">` and save.",
      ],
      snippet: VIEWPORT_SNIPPET,
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes → Edit code → layout/theme.liquid",
      steps: [
        "Mở tệp layout/theme.liquid và tìm thẻ `<head>`.",
        "Thêm thẻ meta viewport bên dưới ngay sau `<meta charset=\"utf-8\">` rồi bấm Save.",
      ],
      snippet: VIEWPORT_SNIPPET,
    },
  },
  favicon: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes → Customize → Theme settings → Logo / Favicon",
      steps: [
        "Upload a square PNG/ICO/SVG favicon at least 48x48px (recommended 96x96px or 192x192px).",
        "Click Save in Theme Customizer, then Re-scan SEO & GEO.",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes → Customize → Theme settings → Logo / Favicon",
      steps: [
        "Tải lên ảnh favicon hình vuông (PNG/ICO/SVG) kích thước tối thiểu 48x48px (khuyến nghị 96x96px hoặc 192x192px).",
        "Bấm Save trong giao diện tùy chỉnh theme, sau đó quay lại bấm Quét lại SEO & GEO.",
      ],
    },
  },
  hreflang: {
    en: {
      adminPath: "Shopify Admin → Settings → Markets (or layout/theme.liquid)",
      steps: [
        "Check `<link rel=\"alternate\" hreflang=\"...\">` tags use valid ISO codes (e.g. `en`, `vi-VN`, `x-default`).",
        "Ensure every hreflang URL is absolute (`https://...`) and includes a self-referencing tag.",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Settings → Markets (hoặc layout/theme.liquid)",
      steps: [
        "Kiểm tra các thẻ `<link rel=\"alternate\" hreflang=\"...\">` dùng mã ISO hợp lệ (ví dụ: `en`, `vi-VN`, `x-default`).",
        "Đảm bảo mọi URL trong thẻ hreflang là URL tuyệt đối (`https://...`) và có thẻ tự tham chiếu.",
      ],
    },
  },
  page_link_status: {
    en: {
      adminPath: "Article Editor & Shopify Admin → Content → Menus → URL redirects",
      steps: [
        "Check the broken URL(s) listed in the evidence section above (HTTP 4xx/5xx).",
        "Edit or remove dead links inside your article blocks, or create a 301 redirect in Shopify Admin for moved URLs.",
      ],
    },
    vi: {
      adminPath: "Trình biên tập bài viết & Shopify Admin → Content → Menus → URL redirects",
      steps: [
        "Xem danh sách các URL bị hỏng (mã lỗi 4xx/5xx) được liệt kê ngay phía trên.",
        "Chỉnh sửa hoặc xóa liên kết hỏng trong nội dung bài viết, hoặc tạo chuyển hướng 301 trong Shopify Admin nếu trang đã đổi đường dẫn.",
      ],
    },
  },
  page_external_link: {
    en: {
      adminPath: "Article Editor Canvas & Theme Footer",
      steps: [
        "Review external links in the article and theme footer widgets.",
        "Remove redundant outbound links so the total stays cleanly below 100 per page.",
      ],
    },
    vi: {
      adminPath: "Trình biên tập bài viết & Footer của Theme",
      steps: [
        "Rà soát lại các liên kết ngoài trong bài viết và các widget ở footer theme.",
        "Loại bỏ bớt liên kết ngoài không cần thiết để giữ tổng số dưới 100 liên kết/trang.",
      ],
    },
  },
  missing_blog_article: {
    en: {
      adminPath: "Shopify Admin → Online Store → Navigation (Main menu / Footer menu)",
      steps: [
        "Open Main menu or Footer menu in Shopify Admin → Navigation.",
        "Add a menu item named 'Blog' linking to `/blogs/news` (or your active blog handle) and save.",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Navigation (Main menu / Footer menu)",
      steps: [
        "Mở Main menu hoặc Footer menu tại Shopify Admin → Navigation.",
        "Thêm mục menu tên 'Blog' trỏ tới `/blogs/news` (hoặc chuyên mục blog của bạn) rồi bấm Save.",
      ],
    },
  },
  non_standard_policy_pages: {
    en: {
      adminPath: "Shopify Admin → Settings → Policies + Online Store → Navigation → Footer menu",
      steps: [
        "Go to Settings → Policies and publish both Privacy policy and Terms of service.",
        "Link both policy pages in your Footer menu under Online Store → Navigation.",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Settings → Policies + Online Store → Navigation → Footer menu",
      steps: [
        "Vào Settings → Policies để tạo và lưu cả hai trang Privacy policy (Chính sách bảo mật) và Terms of service (Điều khoản sử dụng).",
        "Gắn liên kết cả hai trang này vào Footer menu tại Online Store → Navigation.",
      ],
    },
  },
  core_web_vitals: {
    en: {
      adminPath: "Shopify Admin → Online Store → Themes (App embeds & media)",
      steps: [
        "Disable unused third-party App Embeds that load heavy JS on blog pages.",
        "Compress oversized images and reserve explicit width/height attributes to avoid CLS.",
      ],
    },
    vi: {
      adminPath: "Shopify Admin → Online Store → Themes (App embeds & media)",
      steps: [
        "Tắt các App Embed bên thứ ba không cần thiết đang tải JS nặng trên trang blog.",
        "Nén các hình ảnh dung lượng lớn và khai báo rõ width/height để tránh nhảy bố cục (CLS).",
      ],
    },
  },
};

export function getManualFixGuide(ruleKey, locale = "en") {
  const entry = MANUAL_FIX_GUIDES[ruleKey];
  if (!entry) return null;
  return locale === "vi" ? entry.vi || entry.en : entry.en || entry.vi;
}
