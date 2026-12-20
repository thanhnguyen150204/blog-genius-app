// Static Vietnamese translator for SEO/GEO audit criterion messages.
// Preserves dynamic numbers, author names, bot lists, keywords, and schema types.

const EXACT_VI = {
  // SEO
  "Draft content ready (HTTP check applies after publishing)":
    "Bản nháp sẵn sàng (kiểm tra HTTP áp dụng sau khi xuất bản)",
  "No unnecessary redirects": "Không có chuyển hướng thừa",
  "Single redirect hop detected": "Phát hiện 1 bước chuyển hướng",
  "Redirect loop detected": "Phát hiện vòng lặp chuyển hướng",
  "Page and assets are served securely over HTTPS":
    "Trang và tài nguyên đều được phục vụ an toàn qua HTTPS",
  "Page is not served over HTTPS": "Trang chưa sử dụng giao thức HTTPS",
  "Page is indexable by search engines":
    "Trang cho phép công cụ tìm kiếm lập chỉ mục",
  "Meta robots or X-Robots-Tag blocks indexing (noindex)":
    "Thẻ meta robots hoặc X-Robots-Tag đang chặn lập chỉ mục (noindex)",
  "Meta robots tag contains nofollow": "Thẻ meta robots chứa chỉ thị nofollow",
  "Valid single canonical link tag found":
    "Đã có duy nhất 1 thẻ canonical hợp lệ",
  "Missing canonical tag": "Thiếu thẻ canonical",
  "Canonical tag must be an absolute http(s) URL":
    "Thẻ canonical phải là URL tuyệt đối bắt đầu bằng http(s)",
  "robots.txt exists and allows search crawlers":
    "robots.txt tồn tại và cho phép bot tìm kiếm thu thập",
  "Domain robots.txt check skipped (draft mode)":
    "Bỏ qua kiểm tra robots.txt (chế độ bản nháp)",
  "Missing or unreadable /robots.txt":
    "Thiếu hoặc không đọc được tệp /robots.txt",
  "robots.txt allows AI search crawlers (GPTBot, ClaudeBot, PerplexityBot)":
    "robots.txt cho phép bot tìm kiếm AI (GPTBot, ClaudeBot, PerplexityBot)",
  "Mobile-friendly viewport meta tag configured":
    "Đã cấu hình thẻ meta viewport thân thiện di động",
  "Missing or invalid viewport meta tag":
    "Thiếu hoặc cấu hình sai thẻ meta viewport",
  "Valid favicon detected": "Đã phát hiện favicon hợp lệ",
  "Missing favicon": "Thiếu favicon",
  "No hreflang conflicts detected": "Không phát hiện xung đột thẻ hreflang",
  "Missing meta title": "Thiếu thẻ meta title",
  "Missing meta description": "Thiếu thẻ meta description",
  "Meta description reads like a keyword list (Google skips keyword-only strings)":
    "Meta description giống danh sách từ khóa (Google có thể bỏ qua)",
  "Meta title is unique across saved store articles":
    "Meta title là duy nhất giữa các bài viết trong cửa hàng",
  "No duplicate meta titles detected": "Không phát hiện trùng lặp meta title",
  "Meta description is unique across saved store articles":
    "Meta description là duy nhất giữa các bài viết trong cửa hàng",
  "No duplicate meta descriptions detected":
    "Không phát hiện trùng lặp meta description",
  "Clean, human-readable URL slug suitable for breadcrumbs":
    "URL slug gọn gàng, dễ đọc và phù hợp cho breadcrumb",
  "URL contains random ID/hash strings instead of descriptive words":
    "URL chứa chuỗi ID/hash ngẫu nhiên thay vì từ mô tả",
  "URL contains uppercase letters, underscores, or query parameters":
    "URL chứa chữ in hoa, dấu gạch dưới hoặc tham số truy vấn",
  "Open Graph tags (title, description, image, url) configured":
    "Đã cấu hình đầy đủ thẻ Open Graph (title, description, image, url)",
  "Missing core Open Graph meta tags (og:title, og:description, og:image, og:url)":
    "Thiếu các thẻ Open Graph cốt lõi (og:title, og:description, og:image, og:url)",
  "Missing H1 heading": "Thiếu tiêu đề H1",
  "H1 heading is empty": "Tiêu đề H1 đang để trống",
  "Page <title> and H1 headline are aligned on topic":
    "Thẻ <title> và tiêu đề H1 nhất quán về chủ đề",
  "Missing either <title> or main H1 to align title link signals":
    "Thiếu thẻ <title> hoặc H1 chính để đối chiếu mức độ nhất quán",
  "Page <title> and visible H1 diverge — Google may rewrite your title link":
    "Thẻ <title> và H1 khác nhau — Google có thể tự viết lại tiêu đề hiển thị",
  "Headings follow clean H1 -> H2 -> H3 navigation hierarchy":
    "Các thẻ heading tuân thủ thứ tự phân cấp H1 -> H2 -> H3",
  "No headings found to organize the article":
    "Chưa có thẻ heading để phân chia cấu trúc bài viết",
  "All headings are concise (<= 120 chars)":
    "Tất cả thẻ heading đều ngắn gọn (<= 120 ký tự)",
  "Break content into clear, scannable paragraphs & sections":
    "Hãy chia nội dung thành các đoạn văn và mục con rõ ràng, dễ đọc",
  "No missing image alt attributes": "Không có ảnh nào thiếu thuộc tính alt",
  "Images specify width and height attributes":
    "Các hình ảnh đã khai báo đầy đủ width và height",
  "Link status check skipped in draft mode":
    "Bỏ qua kiểm tra liên kết hỏng (chế độ bản nháp)",
  "No internal links found on page": "Chưa tìm thấy liên kết nội bộ trên trang",
  "All links use descriptive anchor text":
    "Tất cả liên kết đều có văn bản neo (anchor text) mô tả rõ ràng",
  "All anchor tags use valid crawlable href URLs":
    "Tất cả thẻ liên kết đều dùng URL hợp lệ có thể thu thập dữ liệu",
  "Invalid JSON-LD syntax error detected":
    "Phát hiện lỗi cú pháp trong dữ liệu JSON-LD",
  "Missing Article / Page structured data (JSON-LD)":
    "Thiếu dữ liệu có cấu trúc Article / Page (JSON-LD)",
  "Single Article/BlogPosting JSON-LD schema (no duplicates)":
    "Chỉ có duy nhất 1 schema Article/BlogPosting JSON-LD (không trùng lặp)",
  "No duplicate Article schema detected":
    "Không phát hiện trùng lặp Article schema",
  "BreadcrumbList JSON-LD schema present": "Đã có schema BreadcrumbList JSON-LD",
  "Missing Breadcrumb structured data":
    "Thiếu dữ liệu có cấu trúc Breadcrumb (đường dẫn điều hướng)",
  "WebSite structured data present": "Đã có dữ liệu có cấu trúc WebSite",
  "Missing Site name structured data":
    "Thiếu dữ liệu có cấu trúc Site name (tên trang web)",
  "Organization JSON-LD schema present": "Đã có schema Organization JSON-LD",
  "Missing Organization structured data":
    "Thiếu dữ liệu có cấu trúc Organization (tổ chức/thương hiệu)",
  "Blog navigation or article paths detected":
    "Đã phát hiện liên kết điều hướng blog hoặc đường dẫn bài viết",
  "No blog links detected in site navigation":
    "Chưa thấy liên kết tới mục blog trên thanh điều hướng",
  "Privacy and Terms policy links detected":
    "Đã phát hiện liên kết Chính sách bảo mật và Điều khoản sử dụng",
  "Non-standard policy pages (missing Privacy or Terms link in nav/footer)":
    "Chưa đạt chuẩn trang chính sách (thiếu liên kết Privacy hoặc Terms ở nav/footer)",

  // GEO
  "robots.txt allows Googlebot & AI crawlers (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot)":
    "robots.txt cho phép Googlebot và các bot AI (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot)",
  "Page is indexable and eligible for AI/Search snippets (no noai/nosnippet)":
    "Trang cho phép lập chỉ mục và trích dẫn AI/Search (không có noai/nosnippet)",
  "Page access blocked": "Không thể truy cập trang",
  "Page sets noai, nosnippet, max-snippet:0, or noindex blocking AI citations":
    "Trang đang đặt noai, nosnippet, max-snippet:0 hoặc noindex khiến AI không thể trích dẫn",
  "Insufficient readable content in initial HTML (or missing H1)":
    "Nội dung đọc được trong HTML ban đầu chưa đủ (hoặc thiếu thẻ H1)",
  "No internal links connecting this article to store collections or related posts":
    "Chưa có liên kết nội bộ kết nối bài viết với bộ sưu tập hoặc bài viết liên quan",
  "Missing descriptive images (with alt text) or video to support explanations":
    "Thiếu hình ảnh minh họa (có alt text) hoặc video hỗ trợ nội dung",
  "Original structure and concrete detail (low generic AI filler)":
    "Cấu trúc rõ ràng, có chi tiết cụ thể (ít câu chữ chung chung kiểu AI)",
  "Content appears generic/commodity — add specific takeaways, real use-cases, or structured detail":
    "Nội dung còn hơi chung chung — hãy bổ sung ví dụ thực tế, số liệu hoặc góc nhìn riêng",
  "Missing verifiable statistics or authoritative source citations":
    "Thiếu số liệu kiểm chứng được hoặc trích dẫn từ nguồn uy tín",
  "Missing named real author attribution":
    "Thiếu thông tin tác giả thật cho bài viết",
  "Content fresh (updated within last 90 days)":
    "Nội dung mới (được cập nhật trong vòng 90 ngày qua)",
  "Content overdue for refresh (90+ days old or missing dateModified)":
    "Nội dung đã cũ (quá 90 ngày hoặc thiếu dateModified) — nên cập nhật lại",
  "BlogPosting/Article JSON-LD included with metadata":
    "Đã có schema BlogPosting/Article JSON-LD kèm metadata",
  "Missing or incomplete BlogPosting/Article JSON-LD":
    "Thiếu hoặc chưa đầy đủ schema BlogPosting/Article JSON-LD",
  "Organization / Brand schema includes verified sameAs links":
    "Schema Organization/Brand đã có liên kết sameAs xác thực",
  "Missing Organization entity schema with official social/profile sameAs links":
    "Thiếu schema Organization kèm liên kết sameAs tới mạng xã hội/hồ sơ chính thức",
  "Article connects readers to relevant Shopify products, collections, or CTAs":
    "Bài viết đã kết nối người đọc tới sản phẩm, bộ sưu tập hoặc nút CTA phù hợp",
  "No product card, collection link, or CTA button detected (missed SXO conversion path)":
    "Chưa có thẻ sản phẩm, liên kết bộ sưu tập hoặc nút CTA chuyển đổi (SXO)",
  "Structured tables or lists improve human & LLM scannability":
    "Đã có bảng hoặc danh sách có cấu trúc giúp người đọc và AI dễ quét thông tin",
  "Consider adding a structured comparison table or bulleted list":
    "Nên bổ sung bảng so sánh hoặc danh sách gạch đầu dòng có cấu trúc",
  "Concise Summary / Direct Answer block included below featured image":
    "Đã có khối Tóm tắt / Trả lời trực tiếp ngắn gọn dưới ảnh đại diện",
  "Optional: Add a concise 2–3 sentence Summary block near top of post":
    "Tùy chọn: Thêm khối Tóm tắt 2–3 câu ở đầu bài viết",
  "FAQ Accordion & FAQPage JSON-LD included (helpful for readers & Bing/Perplexity)":
    "Đã có mục FAQ Accordion & schema FAQPage JSON-LD (hữu ích cho người đọc & Bing/Perplexity)",
  "Optional: No FAQ section / FAQPage JSON-LD detected":
    "Tùy chọn: Chưa có mục câu hỏi thường gặp (FAQ) / FAQPage JSON-LD",
  "Optional: No question-based subheadings detected":
    "Tùy chọn: Chưa có tiêu đề phụ dạng câu hỏi",
  "Comparison article includes structured tables/lists and fresh date signals":
    "Bài so sánh đã có bảng/danh sách tiêu chí rõ ràng và ngày cập nhật mới",
  "Comparison/review post missing structured comparison table or fresh criteria":
    "Bài so sánh/đánh giá đang thiếu bảng so sánh có cấu trúc hoặc tiêu chí cập nhật",
};

const translateLocationSuffix = (suffix = "") => {
  if (!suffix) return "";
  const both = suffix.match(/\((\d+) in article, (\d+) in theme\)/);
  if (both) return ` (${both[1]} trong bài viết, ${both[2]} trong theme)`;
  if (suffix.includes("(in Shopify theme)")) return " (trong theme Shopify)";
  if (suffix.includes("(in article)")) return " (trong bài viết)";
  return suffix;
};

const REGEX_RULES = [
  [/^Page returned HTTP (\d+) error$/, (_, code) => `Trang trả về lỗi HTTP ${code}`],
  [/^Page returned HTTP (\d+)$/, (_, code) => `Trang phản hồi HTTP ${code} bình thường`],
  [/^Too many redirects \((\d+) hops\)$/, (_, n) => `Quá nhiều bước chuyển hướng (${n} bước)`],
  [/^Mixed content found \((\d+) HTTP assets\)$/, (_, n) => `Phát hiện nội dung hỗn hợp (${n} tài nguyên HTTP không bảo mật)`],
  [/^Multiple canonical tags \((\d+)\)$/, (_, n) => `Có nhiều thẻ canonical (${n} thẻ)`],
  [/^robots\.txt blocks search crawlers \((.+)\)$/, (_, bots) => `robots.txt đang chặn bot tìm kiếm (${bots})`],
  [/^robots\.txt blocks AI crawlers \((.*)\)$/, (_, bots) => `robots.txt đang chặn bot AI (${bots || "một số bot"})`],
  [/^Wrong favicon size \((.+?) < 48x48px\)$/, (_, size) => `Kích thước favicon chưa đạt (${size} < 48x48px)`],
  [/^Valid hreflang tags \((\d+)\)$/, (_, n) => `Đã có ${n} thẻ hreflang hợp lệ`],
  [/^Invalid hreflang tags \((\d+)\)$/, (_, n) => `Có ${n} thẻ hreflang không hợp lệ`],

  // Meta title
  [/^Optimal meta title \((.+?), keyword near front\)$/, (_, d) => `Meta title tối ưu (${d.replace(/chars/g, "ký tự").replace(/store suffix/g, "hậu tố cửa hàng")}, từ khóa gần đầu)`],
  [/^Optimal meta title length \((.+?)\)$/, (_, d) => `Độ dài meta title tối ưu (${d.replace(/chars/g, "ký tự").replace(/store suffix/g, "hậu tố cửa hàng")})`],
  [/^Multiple meta titles \((\d+)\)$/, (_, n) => `Có nhiều thẻ meta title (${n} thẻ)`],
  [/^Too short meta title \((\d+) chars, min 30\)$/, (_, n) => `Meta title quá ngắn (${n} ký tự, tối thiểu 30)`],
  [/^Too long meta title \((\d+) chars, ~(\d+)px, max 70\)$/, (_, n, px) => `Meta title quá dài (${n} ký tự, ~${px}px, tối đa 70)`],
  [/^Focus keyword "(.+)" missing from meta title$/, (_, kw) => `Từ khóa chính "${kw}" chưa có trong meta title`],

  // Meta description
  [/^Descriptive summary meta description \((\d+) chars\)$/, (_, n) => `Meta description mô tả rõ ràng (${n} ký tự)`],
  [/^Multiple meta descriptions \((\d+)\)$/, (_, n) => `Có nhiều thẻ meta description (${n} thẻ)`],
  [/^Too short meta description \((\d+) chars, aim for concise summary\)$/, (_, n) => `Meta description quá ngắn (${n} ký tự, nên viết tóm tắt đầy đủ hơn)`],
  [/^Long meta description \((\d+) chars — likely truncated on mobile\/desktop SERPs\)$/, (_, n) => `Meta description khá dài (${n} ký tự — có thể bị cắt trên kết quả tìm kiếm)`],

  // Duplicates & URL
  [/^Duplicate meta title matches (\d+) other article\(s\)$/, (_, n) => `Meta title bị trùng với ${n} bài viết khác`],
  [/^Duplicate meta description matches (\d+) other article\(s\)$/, (_, n) => `Meta description bị trùng với ${n} bài viết khác`],
  [/^URL path is too long \((\d+) chars\)$/, (_, n) => `Đường dẫn URL quá dài (${n} ký tự)`],

  // H1 & headings
  [/^Valid single H1 heading \((\d+) chars\)$/, (_, n) => `Có duy nhất 1 tiêu đề H1 hợp lệ (${n} ký tự)`],
  [/^Multiple H1 headings found \((\d+)\)$/, (_, n) => `Phát hiện nhiều thẻ H1 (${n} thẻ)`],
  [/^H1 heading is too long \((\d+) chars, recommended <= 70\)$/, (_, n) => `Tiêu đề H1 quá dài (${n} ký tự, khuyến nghị <= 70)`],
  [/^Heading levels skip order \((\d+) skipped levels\)$/, (_, n) => `Thứ tự heading bị nhảy cấp (${n} vị trí)`],
  [/^(\d+) heading\(s\) exceed 120 characters$/, (_, n) => `Có ${n} thẻ heading vượt quá 120 ký tự`],

  // Words & paragraphs & keywords
  [/^Readable main content present \((\d+) words\)$/, (_, n) => `Nội dung chính đầy đủ, dễ đọc (${n} từ)`],
  [/^Very thin or stub article \((\d+) words\)$/, (_, n) => `Bài viết quá ngắn hoặc thiếu nội dung (${n} từ)`],
  [/^Well-organized into (\d+) digestible paragraphs$/, (_, n) => `Nội dung được chia gọn gàng thành ${n} đoạn văn dễ đọc`],
  [/^(\d+) long wall-of-text paragraph\(s\) \(> 180 words\)$/, (_, n) => `Có ${n} đoạn văn quá dài (> 180 từ), nên tách nhỏ`],
  [/^Topic "(.+)" reflected naturally without stuffing \(([\d.]+)%\)$/, (_, kw, d) => `Chủ đề "${kw}" phân bổ tự nhiên, không nhồi nhét (${d}%)`],
  [/^Keyword stuffing risk \(([\d.]+)% > 3\.5% violates Google spam policies\)$/, (_, d) => `Nguy cơ nhồi nhét từ khóa (${d}% > 3.5%)`],
  [/^Topic "(.+)" missing from title, H1, and main body$/, (_, kw) => `Chưa thấy chủ đề "${kw}" trong title, H1 và nội dung chính`],

  // Images
  [/^All (\d+) images have alt text$/, (_, n) => `Tất cả ${n} hình ảnh đều có thuộc tính alt`],
  [/^(\d+) image\(s\) missing alt text(.*)$/, (_, n, loc) => `Có ${n} hình ảnh thiếu thuộc tính alt${translateLocationSuffix(loc)}`],
  [/^(\d+) image\(s\) missing explicit width\/height attributes(.*)$/, (_, n, loc) => `Có ${n} hình ảnh thiếu thuộc tính width/height${translateLocationSuffix(loc)}`],

  // Links
  [/^Checked (\d+) links — no broken links found$/, (_, n) => `Đã kiểm tra ${n} liên kết — không có liên kết hỏng`],
  [/^(\d+) broken link\(s\) detected \(4xx\/5xx\)$/, (_, n) => `Phát hiện ${n} liên kết bị hỏng (mã 4xx/5xx)`],
  [/^(\d+) dofollow internal link\(s\) found \((\d+) to products\/collections\)$/, (_, n, c) => `Tìm thấy ${n} liên kết nội bộ dofollow (${c} tới sản phẩm/bộ sưu tập)`],
  [/^(\d+) dofollow internal link\(s\) found$/, (_, n) => `Tìm thấy ${n} liên kết nội bộ dofollow`],
  [/^(\d+) internal link\(s\) marked nofollow$/, (_, n) => `Có ${n} liên kết nội bộ đang gắn rel="nofollow"`],
  [/^(\d+) internal link\(s\) contain \?utm_ parameters$/, (_, n) => `Có ${n} liên kết nội bộ chứa tham số ?utm_`],
  [/^(\d+) external link\(s\) within healthy range$/, (_, n) => `Có ${n} liên kết ngoài trong ngưỡng hợp lý`],
  [/^Too many external links \((\d+) >= 100\)$/, (_, n) => `Quá nhiều liên kết ngoài (${n} >= 100)`],
  [/^(\d+) link\(s\) use generic or empty anchor text$/, (_, n) => `Có ${n} liên kết dùng anchor text chung chung hoặc để trống`],
  [/^(\d+) uncrawlable link\(s\) found \(href="#" or javascript:\)$/, (_, n) => `Tìm thấy ${n} liên kết không thể thu thập dữ liệu (href="#" hoặc javascript:)`],

  // Schema
  [/^Valid JSON-LD structured data found \((.+)\)$/, (_, t) => `Đã có dữ liệu có cấu trúc JSON-LD hợp lệ (${t})`],
  [/^Duplicate Article schemas found \((\d+): Shopify Theme Article \+ BlogGenius BlogPosting\)$/, (_, n) => `Phát hiện trùng lặp Article schema (${n}: Article từ Shopify Theme + BlogPosting từ BlogGenius)`],
  [/^Multiple Article\/BlogPosting JSON-LD schemas detected \((\d+)\)$/, (_, n) => `Phát hiện nhiều schema Article/BlogPosting JSON-LD (${n} schema)`],

  // GEO dynamic
  [/^Content and H1 readable in initial HTML \((\d+) words\)$/, (_, n) => `Nội dung và thẻ H1 đọc được ngay trong HTML ban đầu (${n} từ)`],
  [/^(\d+) crawlable internal link\(s\) connecting site context$/, (_, n) => `Có ${n} liên kết nội bộ hợp lệ giúp kết nối ngữ cảnh website`],
  [/^Supporting visual media present \((\d+) image\(s\) with alt, (\d+) video\(s\)\)$/, (_, img, vid) => `Đã có media minh họa (${img} ảnh có alt, ${vid} video)`],
  [/^Detected (\d+) generic AI-filler clichés — strengthen unique human perspective$/, (_, n) => `Phát hiện ${n} cụm từ sáo rỗng kiểu AI — nên bổ sung góc nhìn thực tế riêng`],
  [/^Verifiable facts \((\d+)\) and outbound citations \((\d+)\) detected$/, (_, f, c) => `Đã phát hiện số liệu kiểm chứng (${f}) và trích dẫn nguồn ngoài (${c})`],
  [/^Real named author credited \((.+)\)$/, (_, name) => `Đã ghi nhận tác giả thật (${name})`],
  [/^Generic author name "(.+)" weakens E-E-A-T clarity$/, (_, name) => `Tên tác giả chung chung "${name}" làm giảm độ tin cậy E-E-A-T`],
  [/^(\d+) question-style H2\/H3 heading\(s\) found$/, (_, n) => `Tìm thấy ${n} tiêu đề phụ H2/H3 dạng câu hỏi`],

  // CWV
  [/^Performance (\d+)\/100 \((.+)\)$/, (_, score, rest) => `Hiệu năng ${score}/100 (${rest})`],
  [/^Low CWV \/ Performance \((.+)\)$/, (_, rest) => `Chỉ số CWV / Hiệu năng thấp (${rest})`],
];

export function getBlockedScanMessage({ blockReason, httpStatus }, t) {
  if (blockReason === "Storefront is password-protected") {
    return t("researchPage.errPassword");
  }
  if (blockReason === "Blocked by anti-bot / CAPTCHA challenge") {
    return t("researchPage.errChallenge");
  }
  switch (httpStatus) {
    case 401:
      return t("researchPage.errUnauthorized");
    case 403:
      return t("researchPage.errForbidden");
    case 429:
      return t("researchPage.errRateLimited");
    default:
      return t("researchPage.errBlocked");
  }
}

export function translateAuditMessage(message = "", locale = "en") {
  if (!message || locale !== "vi") return message;
  const trimmed = String(message).trim();
  if (EXACT_VI[trimmed]) return EXACT_VI[trimmed];

  for (const [pattern, formatter] of REGEX_RULES) {
    const match = trimmed.match(pattern);
    if (match) {
      return formatter(...match);
    }
  }
  return message;
}
