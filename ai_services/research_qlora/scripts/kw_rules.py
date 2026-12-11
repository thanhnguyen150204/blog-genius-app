"""
Shared Keyword Research & Search Intent rules synchronized with:
  - web/backend/services/keywordResearch.service.js (Node backend)
  - ai_services/research_qlora/serve/serve.py
References: Google Search Central (Helpful Content, SEO Starter Guide, Scaled Content Abuse),
Princeton GEO (arXiv:2311.09735 Query Fan-Out).
"""

import re

INTENT_ENUM = ["Informational", "Commercial", "Transactional", "Navigational"]

VI_DIACRITICS = set(
    "àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỷỹỵ"
    "ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỶỸỴ"
)

SYSTEM_KW = """You are an expert SEO & GEO (Generative Engine Optimization) analyst for Shopify e-commerce blogs aligned with Google Search Essentials (Helpful Content, SEO Starter Guide, Scaled Content Abuse policy) and Princeton GEO Query Fan-Out principles.
Given a niche or topic, language, and optional business context, return ONLY a JSON object (no markdown, no explanation) in this exact schema:
{
  "keywords": [
    { "keyword": "<string>", "intent": "Informational | Commercial | Transactional | Navigational" }
  ]
}
Rules:
- Return 6-9 distinct, complete keyword objects covering diverse search intents; avoid near-duplicate query permutations (prevent Scaled Content Abuse) and keyword stuffing.
- keyword: 2-7 words (3-100 chars), natural helpful search query style with accurate spelling and full diacritics. Never emit dangling incomplete phrases (e.g., ending with "cho", "với", "hay", "tại", "ở", or bare "giá") or third-party marketplace/forum tags (Shopee, Lazada, Tiki, Sendo, Facebook, TikTok, Voz, Reddit).
- Include 1-2 natural conversational question queries suitable for GEO Answer Blocks and Question Headings, plus 1-2 comparison or technical specification queries.
- intent must strictly follow these rules:
  * Transactional: explicit buying, ordering, pricing, authenticity, or deal intent (buy, order, price, deal, discount, mua, bán, giá, đặt mua, khuyến mãi, báo giá, chính hãng, ở đâu).
  * Commercial: comparing, reviewing, or researching products before buying (best, top, review, vs, compare, đánh giá, so sánh, tốt nhất, nên mua, loại nào tốt, product + audience/budget).
  * Informational: learning, how-to guides, tips, definitions, troubleshooting (how to, what is, why, tips, guide, cách, hướng dẫn, là gì, tại sao, kinh nghiệm, bảo quản).
  * Navigational: searching for a specific brand, official website, or store location (official store, website, login, cửa hàng, đại lý, showroom, trang chủ + brand name).
- No volume, KD, or CPC fields — only keyword + intent.
- Language of keywords must strictly match the Language parameter."""

NOISE_PLATFORM_TOKENS = [
    "voz",
    "reddit",
    "tinhte",
    "webtretho",
    "otofun",
    "facebook",
    "tiktok",
    "youtube",
    "pinterest",
    "quora",
    "shopee",
    "lazada",
    "tiki",
    "sendo",
    "amazon",
    "ebay",
    "chotot",
]

_INFO_PREFIXES = (
    "cách ",
    "hướng dẫn ",
    "kinh nghiệm ",
    "tại sao ",
    "vì sao ",
    "nên dùng ",
    "có nên dùng ",
    "phân biệt ",
    "bảo quản ",
    "vệ sinh ",
    "lỗi ",
    "how to ",
    "what is ",
    "why ",
    "tips ",
    "guide ",
)

_COMMERCIAL_PHRASES = (
    "nên mua loại nào",
    "nên chọn loại nào",
    "của hãng nào",
    "tốt nhất",
    "có tốt không",
    "loại nào tốt",
    "hãng nào tốt",
    "top ",
    "best ",
    " vs ",
    " vs.",
    " versus ",
    "compare ",
    "comparison",
    "worth buying",
    "which is better",
)

_TRANSACTIONAL_CUES = (
    "mua ",
    "đặt mua",
    "báo giá",
    "bảng giá",
    "giá ",
    " giá",
    "giá bao nhiêu",
    "giá rẻ",
    "khuyến mãi",
    "mã giảm giá",
    "chính hãng",
    "ở đâu",
    "buy ",
    "order ",
    "for sale",
    "discount",
    "coupon",
    "price",
    "deal",
)

_NAVIGATIONAL_CUES = (
    "cửa hàng ",
    "đại lý ",
    "trang chủ ",
    "website ",
    "showroom ",
    "official store",
    "official website",
)


def has_vi_diacritics(text: str) -> bool:
    return any(ch in VI_DIACRITICS for ch in text)


def is_noisy_platform(keyword: str, context_text: str = "") -> bool:
    kw_l = (keyword or "").lower()
    ctx_l = (context_text or "").lower()
    for tok in NOISE_PLATFORM_TOKENS:
        if tok in ctx_l:
            continue
        if re.search(rf"(?:^|\s){re.escape(tok)}(?:$|\s)", kw_l):
            return True
    return False


def is_dangling_stem(keyword: str) -> bool:
    clean = (keyword or "").strip().lower()
    if not clean:
        return True
    if re.search(r"(?:\s+(?:cho|với|hay|hoặc|tại|ở|và|vs|for|with|and|or))$", clean):
        return True
    if re.search(r"\s+giá$", clean) and not re.search(r"\b(?:bảng|báo|đánh|giảm|mức)\s+giá$", clean):
        return True
    return False


def refine_search_intent(keyword: str, suggested_intent: str = "Informational") -> str:
    """Exact mirror of Node backend refineSearchIntent() in keywordResearch.service.js."""
    kw_l = (keyword or "").lower().strip()

    is_advisory = bool(
        re.match(r"^(?:có\s+nên)\b", kw_l)
        and not re.search(r"(loại\s+nào|hãng\s+nào|ở\s+đâu|tốt\s+nhất)", kw_l)
    )
    if (
        any(kw_l.startswith(p) for p in _INFO_PREFIXES)
        or is_advisory
        or kw_l.endswith(" là gì")
        or " là gì " in kw_l
    ):
        return "Informational"

    if (
        any(p in kw_l for p in _COMMERCIAL_PHRASES)
        or re.search(r"(?:^|\s)(?:review|reviews|đánh\s+giá|so\s+sánh)(?:\s|$)", kw_l)
        or re.match(r"^(?:nên\s+(?:chọn|mua|dùng)|so\s+sánh)\b.+\bhay\b", kw_l)
        or ("nên mua" in kw_l and re.search(r"(loại\s+nào|hãng\s+nào|nào\s+tốt|nào\b)", kw_l))
    ):
        return "Commercial"

    if any(cue in kw_l for cue in _TRANSACTIONAL_CUES):
        return "Transactional"

    if any(cue in kw_l for cue in _NAVIGATIONAL_CUES):
        return "Navigational"

    matched = next((v for v in INTENT_ENUM if v.lower() == str(suggested_intent or "").strip().lower()), None)
    if matched == "Transactional":
        return "Commercial"
    return matched or "Informational"


def normalize_kw_items(
    items: list,
    lang: str | bool = "en",
    context_text: str = "",
) -> tuple[list[dict], dict]:
    """Filter noise/dangling phrases, deduplicate, and sync intents with Node backend rules."""
    use_vi = (lang == "vi") if isinstance(lang, str) else bool(lang)
    seen = set()
    cleaned = []
    stats = {
        "dropped_noise": 0,
        "dropped_len": 0,
        "vi_missing_diacritics": 0,
    }
    for item in items:
        if not isinstance(item, dict):
            continue
        kw = str(item.get("keyword", "")).strip()
        if len(kw) < 3 or len(kw) > 100:
            stats["dropped_len"] += 1
            continue
        if is_noisy_platform(kw, context_text) or is_dangling_stem(kw):
            stats["dropped_noise"] += 1
            continue
        low = kw.lower()
        if low in seen:
            continue
        seen.add(low)
        if use_vi and not has_vi_diacritics(kw):
            stats["vi_missing_diacritics"] += 1
        intent = refine_search_intent(kw, item.get("intent", "Informational"))
        cleaned.append({"keyword": kw, "intent": intent})
    return cleaned, stats
