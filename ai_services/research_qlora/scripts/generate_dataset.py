"""
Module: generate_dataset.py (v2.1 — Complete 100% UI-Coverage Dataset Generator)
Description: Generates 2,400 clean bilingual (50% EN / 50% VI) ChatML samples covering
             EVERY real-world UI scenario on Shopify BlogGenius (Module 1):
  - Task 1 (KEYWORD_RESEARCH, 1200 samples = 600 EN + 600 VI):
      * 75% single topic / 25% multi-topic (2-3 related topics joined by ", ")
      * 4 context combinations: 35% none | 35% biz+cust | 15% biz only | 15% cust only
      * Balanced 4 intents per response (Transactional, Commercial, Informational, Navigational)
  - Task 2 (CONTENT_BRIEF, 1200 samples = 600 EN + 600 VI, linked directly from Task 1):
      * 45% single keyword WITH true Known intent (must preserve dominant_intent)
      * 40% multi-keyword Bulk Selection (2-5 keywords w/ intents -> pick best primary + include ALL others in secondary)
      * 15% single free keyword WITHOUT Known intent (model infers dominant_intent)
      * 80% with Niche / 20% without Niche (user cleared Topics)
      * 4 context combinations: 35% none | 35% biz+cust | 15% biz only | 15% cust only
"""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
import random
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from kw_rules import (
    INTENT_ENUM,
    SYSTEM_KW,
    VI_DIACRITICS,
    has_vi_diacritics,
    normalize_kw_items,
)

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None

# ==============================================================================
# CONFIGURATION
# ==============================================================================
TARGET_PER_TASK = 1200   # 1200 KW + 1200 CB = 2400 clean bilingual samples
EN_RATIO = 0.50          # 600 EN per task
VI_RATIO = 0.50          # 600 VI per task

FUNNEL_ENUM = ["TOFU", "MOFU", "BOFU"]
CONTENT_TYPE_ENUM = ["Informational", "Buyer's guide", "How-to", "FAQ"]
STYLE_ENUM = ["Informative", "Analytical", "Instructive", "Persuasive", "Conversational"]
TONE_ENUM = ["Authoritative", "Caring", "Friendly", "Informative", "Formal", "Conversational"]


def load_backend_env_defaults() -> None:
    """Load OPENAI_API_KEY / GEMINI_API_KEY from web/backend/.env if unset in env."""
    env_path = Path(__file__).resolve().parents[3] / "web" / "backend" / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        key = k.strip()
        val = v.strip().strip('"').strip("'")
        if key and val and not os.environ.get(key):
            os.environ[key] = val

# ==============================================================================
# STUDENT SYSTEM PROMPTS (Imported from kw_rules.py for KW; CB kept for legacy task)
# ==============================================================================

SYSTEM_CB = """You are an expert SEO & GEO content strategist for Shopify e-commerce blogs.
Given a primary keyword (or a list of selected keywords) and optional context, return ONLY a JSON object (no markdown, no explanation) in this exact schema:
{
  "primary_keyword": "<string>",
  "secondary_keywords": ["<string>", ...],
  "dominant_intent": "Informational | Commercial | Transactional | Navigational",
  "funnel_stage": "TOFU | MOFU | BOFU",
  "recommended_content_type": "Informational | Buyer's guide | How-to | FAQ",
  "recommended_style": "Informative | Analytical | Instructive | Persuasive | Conversational",
  "recommended_tone": "Authoritative | Caring | Friendly | Informative | Formal | Conversational",
  "target_audience": "<string>",
  "key_talking_points": ["<string with E-E-A-T: stat or credential>", ...],
  "geo_blueprint": {
    "answer_block_focus": "<string>",
    "comparison_table_idea": "<string>",
    "faq_questions": ["<question>", "<question>"]
  },
  "suggested_cta": "<string>"
}
Rules:
- If Selected keywords are provided: pick the broadest, highest-value topic as primary_keyword, put ALL remaining selected keywords into secondary_keywords (optionally add 1 more if needed so there are 2-5 items), and synthesize a unified dominant_intent and strategy covering every selected keyword.
- If a single Primary keyword is provided: keep it as primary_keyword, generate 2-4 semantically related secondary_keywords, and if Known intent is provided, dominant_intent must match it.
- key_talking_points: 3-5 items, each containing an E-E-A-T signal (stat, study, certification, or expert benchmark).
- faq_questions: 2-4 conversational AI-search questions.
- Intent-to-Funnel alignment: Informational->TOFU, Commercial->MOFU, Transactional->BOFU, Navigational->MOFU or BOFU.
- All enum fields must use exactly one listed value.
- Language of all text fields must strictly match the Language parameter with accurate spelling and diacritics."""

# ==============================================================================
# TEACHER EXTRA INSTRUCTIONS (Sent ONLY to Gemini API for ultra-clean generation)
# ==============================================================================
TEACHER_KW_EXTRA = """

ADDITIONAL GENERATION INSTRUCTIONS (Teacher Guidance):
- Produce 7-8 clean, non-redundant keyword objects (3-100 characters each) aligned with Google Search Central & Princeton GEO signals.
- Distribution per response MUST include all 4 intents:
  * 2 Transactional keywords (buy/order/price/deal or mua/giá/đặt mua/báo giá/khuyến mãi/chính hãng/ở đâu + specific product, e.g. "mua máy pha cà phê espresso chính hãng", "giá ghế công thái học dưới 5 triệu")
  * 2 Commercial keywords (review/compare/top/best/nên mua/loại nào tốt/so sánh/đánh giá or product + specific user segment, including comparison queries for GEO tables)
  * 2 Informational keywords (include at least 1 conversational GEO question query like "cách chọn...", "nên dùng... hay...", "vì sao...")
  * 1-2 Navigational keywords (MUST combine a real, specific brand name + showroom/cửa hàng/website/trang chủ/đại lý/official store, e.g. "showroom ghế Sihoo Hà Nội", "trang chủ Coolmate Việt Nam"). NEVER label generic phrases or bare "... chính hãng" without website/cửa hàng/showroom/trang chủ as Navigational!
- STRICT QUALITY FILTERS:
  * Zero marketplace/social noise words (shopee, lazada, tiki, sendo, tiktok, facebook, youtube).
  * Zero dangling incomplete stems ("từ khóa", "top sản phẩm", "giá bao nhiêu", "mua ở đâu", "so sánh" without a concrete product subject).
- If Niche contains multiple comma-separated topics or a comparison/audience angle, generate keywords naturally bridging them.
- If Language is Vietnamese: 100% natural Vietnamese search phrasing with complete, accurate diacritics and zero English filler."""

TEACHER_CB_EXTRA = """

ADDITIONAL GENERATION INSTRUCTIONS (Teacher Guidance):
- Strictly enforce Intent -> Funnel -> ContentType mapping:
  * Informational -> TOFU -> "Informational" or "How-to" (style: Informative/Instructive, tone: Friendly/Informative)
  * Commercial -> MOFU -> "Buyer's guide" or "FAQ" (style: Analytical/Persuasive, tone: Authoritative/Informative)
  * Transactional -> BOFU -> "Buyer's guide" (style: Persuasive, tone: Authoritative/Conversational)
  * Navigational -> MOFU or BOFU -> "Informational" or "FAQ" (style: Conversational/Informative, tone: Friendly/Formal)
- When Selected keywords (multiple keywords) are provided:
  * You MUST select ONE exact string from the Selected keywords list as "primary_keyword" (prefer Commercial or broad Informational head term suitable for a Shopify blog post).
  * You MUST include EVERY OTHER exact string from the Selected keywords list inside "secondary_keywords" (do NOT drop or rewrite any selected keyword!).
  * Synthesize key_talking_points, comparison_table_idea, and faq_questions to address ALL selected keywords together.
- Keep all text concise, concrete, and high-value (~220-320 words total across JSON fields).
- If Language is Vietnamese: write ALL text fields (secondary_keywords, target_audience, key_talking_points, geo_blueprint, suggested_cta) in 100% natural Vietnamese with accurate diacritics. Keep enum values in exact English."""

# ==============================================================================
# 23 ALIGNED NICHE PROFILES (115+ EN topics & 115+ VI topics, 100% matched context)
# ==============================================================================
NICHE_PROFILES = [
    {
        "id": "ergonomic_office",
        "en_topics": ["Ergonomic Office Chair", "Standing Desk", "Ergonomic Workspace Setup", "Monitor Arm & Desk Accessories", "Lumbar Support Cushion"],
        "vi_topics": ["Ghế công thái học", "Bàn nâng hạ thông minh", "Góc làm việc công thái học", "Giá đỡ màn hình công thái học", "Đệm tựa lưng văn phòng"],
        "en_biz": [
            ("Ergonomic office furniture Shopify store focused on posture health.", "Remote workers, software engineers, and office professionals aged 25-45."),
            ("Modern home-office gear brand with 5-year structural warranty.", "Work-from-home professionals seeking back-pain relief."),
        ],
        "vi_biz": [
            ("Cửa hàng ghế công thái học và bàn nâng hạ chính hãng bảo hành 5 năm.", "Lập trình viên, nhân viên văn phòng 24-40 tuổi ngồi làm việc trên 8 tiếng/ngày."),
            ("Thương hiệu nội thất văn phòng chuẩn Ergonomic tại Việt Nam.", "Người làm việc tại nhà (WFH) quan tâm bảo vệ cột sống và cổ vai gáy."),
        ],
    },
    {
        "id": "mechanical_keyboards",
        "en_topics": ["Mechanical Keyboard", "Wireless Mechanical Keyboard", "Custom Keycaps & Switches", "Ergonomic Split Keyboard", "Low-Profile Mechanical Keyboard"],
        "vi_topics": ["Bàn phím cơ không dây", "Bàn phím không dây", "Bàn phím cơ cho lập trình viên", "Keycap và switch bàn phím cơ", "Chuột công thái học không dây"],
        "en_biz": [
            ("Specialty store for custom mechanical keyboards, switches, and PBT keycaps.", "Programmers, writers, and keyboard enthusiasts valuing typing feel."),
            ("Wireless desk-setup peripherals brand for productivity.", "Tech professionals and Mac/Windows power users."),
        ],
        "vi_biz": [
            ("Shop chuyên bàn phím cơ custom, bàn phím bluetooth và phụ kiện setup.", "Lập trình viên, designer và dân văn phòng yêu thích cảm giác gõ phím."),
            ("Cửa hàng phân phối bàn phím không dây Keychron, Akko, Logitech chính hãng.", "Sinh viên IT và nhân viên văn phòng trẻ 20-35 tuổi."),
        ],
    },
    {
        "id": "wireless_audio",
        "en_topics": ["Noise Cancelling Headphones", "True Wireless Earbuds", "Bluetooth Speaker", "Studio Monitoring Headphones", "Bone Conduction Earphones"],
        "vi_topics": ["Tai nghe chống ồn chủ động", "Tai nghe bluetooth không dây", "Loa bluetooth di động", "Tai nghe chụp tai cho dân văn phòng", "Tai nghe thể thao chống nước"],
        "en_biz": [
            ("Hi-Fi wireless audio and ANC headphones Shopify store.", "Commuters, audiophiles, and remote workers needing deep focus."),
        ],
        "vi_biz": [
            ("Cửa hàng âm thanh chính hãng chuyên tai nghe chống ồn và loa di động.", "Dân văn phòng, sinh viên và người yêu nhạc tại các thành phố lớn."),
        ],
    },
    {
        "id": "gaming_gear",
        "en_topics": ["Wireless Gaming Mouse", "Gaming Headset", "144Hz Gaming Monitor", "Gaming Chair", "RGB Desk Mat & Accessories"],
        "vi_topics": ["Chuột gaming không dây", "Tai nghe chơi game có mic", "Màn hình gaming 144Hz", "Ghế gaming chống đau lưng", "Phụ kiện gaming gear"],
        "en_biz": [
            ("Competitive esports gaming peripherals e-commerce store.", "PC gamers aged 16-32 looking for ultra-low latency hardware."),
        ],
        "vi_biz": [
            ("Shop Gaming Gear chính hãng cho game thủ FPS và MOBA.", "Game thủ PC, streamer và học sinh sinh viên 16-30 tuổi."),
        ],
    },
    {
        "id": "skincare_beauty",
        "en_topics": ["Vegan Skincare", "Mineral Sunscreen for Oily Skin", "Retinol Anti-Aging Serum", "Gentle Hydrating Cleanser", "Niacinamide Serum"],
        "vi_topics": ["Kem chống nắng cho da dầu mụn", "Mỹ phẩm thuần chay", "Serum phục hồi da nhạy cảm", "Sữa rửa mặt dịu nhẹ", "Kem dưỡng ẩm cho da khô"],
        "en_biz": [
            ("Dermatologist-tested vegan skincare brand made with botanical actives.", "Women aged 22-40 with sensitive or acne-prone skin."),
        ],
        "vi_biz": [
            ("Thương hiệu mỹ phẩm thuần chay an toàn lành tính cho làn da Việt.", "Phụ nữ 20-38 tuổi quan tâm chăm sóc da khoa học, không kích ứng."),
        ],
    },
    {
        "id": "mother_baby",
        "en_topics": ["Organic Baby Lotion", "Bamboo Compostable Diapers", "Electric Breast Pump", "Lightweight Baby Stroller", "Organic Cotton Newborn Onesies"],
        "vi_topics": ["Tã bỉm hữu cơ cho bé sơ sinh", "Kem dưỡng ẩm cho trẻ sơ sinh", "Máy hút sữa điện rảnh tay", "Xe đẩy gấp gọn cho bé", "Quần áo cotton hữu cơ cho bé"],
        "en_biz": [
            ("GOTS & OEKO-TEX certified organic baby care Shopify store.", "Expectant and new parents aged 25-38 prioritizing non-toxic baby essentials."),
        ],
        "vi_biz": [
            ("Cửa hàng mẹ và bé chuyên sản phẩm hữu cơ đạt chứng nhận an toàn quốc tế.", "Mẹ bầu và mẹ bỉm sữa 25-36 tuổi kỹ tính trong việc chọn đồ cho trẻ sơ sinh."),
        ],
    },
    {
        "id": "kitchen_appliances",
        "en_topics": ["Air Fryer", "Espresso Coffee Machine", "Cold Press Juicer", "Cast Iron Cookware", "Electric Gooseneck Kettle"],
        "vi_topics": ["Nồi chiên không dầu", "Máy ép chậm hoa quả", "Máy pha cà phê espresso gia đình", "Chảo gang chống dính tự nhiên", "Máy làm sữa hạt đa năng"],
        "en_biz": [
            ("Modern kitchen appliances Shopify store for healthy home cooking.", "Busy families and home cooks aged 28-48."),
        ],
        "vi_biz": [
            ("Cửa hàng gia dụng nhà bếp thông minh chuẩn Châu Âu.", "Gia đình trẻ và người nội trợ yêu thích nấu ăn lành mạnh, tiết kiệm thời gian."),
        ],
    },
    {
        "id": "smart_home_air",
        "en_topics": ["HEPA Air Purifier", "Robot Vacuum & Mop", "Smart LED Desk Lamp", "Dehumidifier for Bedroom", "Smart Home Security Camera"],
        "vi_topics": ["Máy lọc không khí gia đình", "Robot hút bụi lau nhà tự động", "Máy hút ẩm phòng ngủ", "Đèn bàn học chống cận thông minh", "Camera an ninh wifi trong nhà"],
        "en_biz": [
            ("Smart home appliances brand specializing in indoor air quality and automation.", "Urban homeowners and parents living in high-pollution cities."),
        ],
        "vi_biz": [
            ("Hệ thống bán lẻ thiết bị nhà thông minh và máy lọc không khí HEPA.", "Các hộ gia đình chung cư tại Hà Nội và TP.HCM quan tâm sức khỏe hô hấp."),
        ],
    },
    {
        "id": "coffee_tea",
        "en_topics": ["Specialty Arabica Coffee Beans", "Cold Brew Coffee Maker", "Ceremonial Matcha Powder", "Vietnamese Robusta Coffee", "Organic Herbal Tea"],
        "vi_topics": ["Cà phê rang xay nguyên chất", "Cà phê cold brew ủ lạnh", "Bột trà xanh matcha Nhật Bản", "Cà phê đặc sản Arabica Cầu Đất", "Trà thảo mộc giúp ngủ ngon"],
        "en_biz": [
            ("Small-batch specialty coffee roastery shipping freshly roasted beans nationwide.", "Home baristas and specialty coffee lovers aged 24-45."),
        ],
        "vi_biz": [
            ("Xưởng rang cà phê đặc sản Việt Nam rang mới mỗi ngày từ nông trại Đà Lạt.", "Người yêu cà phê pha máy, pha phin và pour-over tại nhà."),
        ],
    },
    {
        "id": "fitness_supplements",
        "en_topics": ["Whey Protein Isolate", "Creatine Monohydrate", "Sustainable Yoga Mat", "Adjustable Dumbbells", "Collagen Peptides Supplement"],
        "vi_topics": ["Whey protein tăng cơ giảm mỡ", "Thảm tập yoga chống trượt", "Thực phẩm bổ sung collagen cho nữ", "Vitamin tổng hợp tăng đề kháng", "Dây kháng lực tập gym tại nhà"],
        "en_biz": [
            ("Clean-label sports nutrition and home workout gear Shopify store.", "Gym-goers, runners, and fitness beginners aged 20-45."),
        ],
        "vi_biz": [
            ("Cửa hàng thực phẩm bổ sung thể hình và dụng cụ tập gym chính hãng.", "Người tập gym, yoga và chạy bộ 20-40 tuổi quan tâm vóc dáng và sức khỏe."),
        ],
    },
    {
        "id": "fashion_local_brand",
        "en_topics": ["Linen Summer Clothing", "Minimalist Streetwear Hoodie", "Sustainable Bamboo T-Shirt", "Tailored Office Trousers", "Waterproof Windbreaker Jacket"],
        "vi_topics": ["Áo thun local brand chất dày", "Quần áo vải linen thoáng mát", "Áo khoác gió chống nước", "Thời trang công sở tối giản", "Áo polo nam cao cấp"],
        "en_biz": [
            ("Direct-to-consumer sustainable fashion brand using OEKO-TEX natural fabrics.", "Style-conscious millennials seeking timeless capsule wardrobe pieces."),
        ],
        "vi_biz": [
            ("Thương hiệu thời trang local brand thiết kế tối giản sản xuất tại Việt Nam.", "Gen Z và Millennials 18-32 tuổi yêu thích phong cách năng động, bền vững."),
        ],
    },
    {
        "id": "bedding_sleep",
        "en_topics": ["Organic Cotton Bedding", "Natural Latex Pillow", "Cooling Bamboo Bed Sheets", "Weighted Blanket for Anxiety", "Memory Foam Mattress Topper"],
        "vi_topics": ["Chăn ga gối tencel mát lạnh", "Gối cao su thiên nhiên chống đau cổ", "Đệm cao su non cho người đau lưng", "Ga giường cotton hữu cơ", "Chăn hè thoáng khí"],
        "en_biz": [
            ("Luxury sleep essentials brand crafting breathable organic bedding.", "Hot sleepers and couples investing in deeper restorative sleep."),
        ],
        "vi_biz": [
            ("Thương hiệu chăn ga gối đệm thiên nhiên tối ưu giấc ngủ sâu.", "Gia đình trẻ và người thường xuyên mất ngủ, đau mỏi vai gáy."),
        ],
    },
    {
        "id": "pet_care",
        "en_topics": ["Grain-Free Cat Food", "Automatic Pet Feeder", "Self-Cleaning Cat Litter Box", "Hypoallergenic Dog Shampoo", "Interactive Dog Chew Toys"],
        "vi_topics": ["Thức ăn hạt cho mèo triệt sản", "Cát vệ sinh cho mèo khử mùi", "Máy cho thú cưng ăn tự động", "Sữa tắm cho chó lông trắng", "Pate dinh dưỡng cho mèo con"],
        "en_biz": [
            ("Holistic pet nutrition and smart pet-care accessories Shopify store.", "Devoted dog and cat owners aged 22-45 in urban apartments."),
        ],
        "vi_biz": [
            ("Pet shop chuyên thức ăn dinh dưỡng và phụ kiện chăm sóc chó mèo nhập khẩu.", "Chủ nuôi thú cưng trẻ tuổi tại các đô thị lớn coi thú cưng như thành viên gia đình."),
        ],
    },
    {
        "id": "eco_living",
        "en_topics": ["Insulated Stainless Water Bottle", "Reusable Beeswax Food Wraps", "Zero-Waste Dishwashing Kit", "Bamboo Toothbrush Set", "Compostable Trash Bags"],
        "vi_topics": ["Bình giữ nhiệt inox 304", "Ống hút tre và đồ dùng thân thiện môi trường", "Nước rửa chén hữu cơ an toàn da tay", "Túi vải canvas tái sử dụng", "Bàn chải đánh răng bằng tre"],
        "en_biz": [
            ("Plastic-free eco-living Shopify store curated for zero-waste households.", "Environmentally conscious millennials and Gen Z shoppers."),
        ],
        "vi_biz": [
            ("Cửa hàng lối sống xanh chuyên đồ gia dụng tái sử dụng và sản phẩm hữu cơ.", "Người tiêu dùng trẻ 22-38 tuổi hướng tới giảm thiểu rác thải nhựa."),
        ],
    },
    {
        "id": "outdoor_travel",
        "en_topics": ["Ultralight Camping Tent", "Waterproof Hiking Backpack", "Carry-On Hardshell Luggage", "Portable Camping Stove", "Trail Running Shoes"],
        "vi_topics": ["Lều cắm trại tự bung chống mưa", "Balo du lịch chống nước", "Vali kéo cabin siêu nhẹ", "Giày leo núi chống trơn trượt", "Bàn ghế gấp gọn đi cắm trại"],
        "en_biz": [
            ("Technical outdoor gear and adventure travel equipment store.", "Weekend campers, backpackers, and frequent travelers aged 22-45."),
        ],
        "vi_biz": [
            ("Cửa hàng đồ cắm trại glamping và phụ kiện du lịch phượt chính hãng.", "Giới trẻ yêu thích trekking, camping cuối tuần và du lịch trải nghiệm."),
        ],
    },
    {
        "id": "home_decor",
        "en_topics": ["Soy Wax Scented Candles", "Minimalist Wall Art Prints", "Ceramic Vase & Tableware", "Indoor Low-Light Plants", "Nordic Floor Lamp"],
        "vi_topics": ["Nến thơm tinh dầu thiên nhiên", "Đồ gốm sứ thủ công trang trí", "Đèn ngủ để bàn phong cách tối giản", "Tranh canvas treo tường phòng khách", "Cây cảnh lọc không khí trong nhà"],
        "en_biz": [
            ("Artisan home decor and natural fragrance Shopify store.", "Apartment dwellers and homeowners decorating modern minimalist spaces."),
        ],
        "vi_biz": [
            ("Tiệm decor nhà cửa và nến thơm thủ công phong cách tối giản Bắc Âu.", "Người trẻ 23-38 tuổi thích trang trí căn hộ và tạo không gian sống thư giãn."),
        ],
    },
    {
        "id": "jewelry_gifts",
        "en_topics": ["925 Sterling Silver Necklace", "Personalized Birthstone Ring", "Minimalist Gold Hoop Earrings", "Handcrafted Leather Wallet", "Luxury Corporate Gift Box"],
        "vi_topics": ["Dây chuyền bạc 925 nữ", "Quà tặng sinh nhật cho bạn gái", "Ví da thật thủ công cho nam", "Vòng tay phong thủy tự nhiên", "Set quà tặng doanh nghiệp cao cấp"],
        "en_biz": [
            ("Fine demi-jewelry and personalized gift boutique with gift-ready packaging.", "Shoppers aged 22-45 buying meaningful anniversary and birthday gifts."),
        ],
        "vi_biz": [
            ("Thương hiệu trang sức bạc thủ công và hộp quà tặng cá nhân hóa.", "Khách hàng tìm kiếm quà tặng tinh tế dịp lễ, sinh nhật và kỷ niệm."),
        ],
    },
    {
        "id": "hair_mens_grooming",
        "en_topics": ["Sulfate-Free Hair Loss Shampoo", "Ionic Hair Dryer", "Natural Beard Oil", "Matte Hair Clay Pomade", "Men's Daily Facial Cleanser"],
        "vi_topics": ["Dầu gội ngăn rụng tóc thảo dược", "Máy sấy tóc ion âm bảo vệ tóc", "Sáp vuốt tóc nam giữ nếp tự nhiên", "Sữa rửa mặt kiểm soát dầu cho nam", "Tinh dầu dưỡng tóc phục hồi hư tổn"],
        "en_biz": [
            ("Botanical hair-care and men's grooming Shopify store.", "Men and women aged 22-45 addressing hair thinning and daily styling."),
        ],
        "vi_biz": [
            ("Cửa hàng chăm sóc tóc thảo dược và mỹ phẩm nam giới chính hãng.", "Khách hàng 22-42 tuổi tìm giải pháp giảm rụng tóc và chăm sóc cá nhân gọn nhẹ."),
        ],
    },
    {
        "id": "kids_toys_stationery",
        "en_topics": ["Wooden Montessori Toys", "STEM Robotics Kit for Kids", "Dot Grid Bullet Journal", "Ergonomic Fountain Pen", "Magnetic Building Tiles"],
        "vi_topics": ["Đồ chơi gỗ Montessori cho bé", "Đồ chơi lắp ráp phát triển tư duy", "Sổ tay kế hoạch planner", "Bút máy luyện chữ đẹp", "Đèn học chống cận cho học sinh"],
        "en_biz": [
            ("Screen-free educational wooden toys and creative stationery store.", "Parents of children aged 2-10 and students who love journaling."),
        ],
        "vi_biz": [
            ("Cửa hàng đồ chơi giáo dục sớm an toàn và văn phòng phẩm sáng tạo.", "Phụ huynh có con nhỏ 2-10 tuổi và học sinh sinh viên thích ghi chép kế hoạch."),
        ],
    },
    {
        "id": "healthy_organic_food",
        "en_topics": ["Organic Granola Low Sugar", "Cold-Pressed Olive Oil", "Keto Nut Butter", "Raw Manuka Honey", "Plant-Based Protein Bars"],
        "vi_topics": ["Ngũ cốc granola ăn kiêng không đường", "Hạt dinh dưỡng mix cho bà bầu", "Mật ong rừng nguyên chất", "Bánh gạo lứt ăn kiêng giảm cân", "Sữa hạt thực vật không đường"],
        "en_biz": [
            ("Clean-eating pantry and organic superfood Shopify store.", "Health-conscious families, keto dieters, and busy office workers."),
        ],
        "vi_biz": [
            ("Cửa hàng thực phẩm Eat Clean và hạt dinh dưỡng không chất bảo quản.", "Người theo chế độ ăn kiêng lành mạnh, dân văn phòng và mẹ bầu."),
        ],
    },
    {
        "id": "photography_mobile",
        "en_topics": ["Mirrorless Camera for Beginners", "MagSafe Wireless Power Bank", "GaN 65W Fast Charger", "Smartphone Gimbal Stabilizer", "USB-C Multiport Hub"],
        "vi_topics": ["Sạc dự phòng không dây MagSafe", "Củ sạc nhanh GaN 65W", "Tay cầm chống rung gimbal điện thoại", "Máy ảnh mirrorless cho người mới", "Hub chuyển đổi USB-C cho MacBook"],
        "en_biz": [
            ("Creator gear and mobile charging accessories Shopify store.", "Content creators, vloggers, and remote tech workers."),
        ],
        "vi_biz": [
            ("Cửa hàng phụ kiện công nghệ, sạc nhanh và thiết bị quay dựng vlog chính hãng.", "Content creator, sinh viên và người dùng laptop/điện thoại cao cấp."),
        ],
    },
    {
        "id": "running_cycling",
        "en_topics": ["Cushioned Marathon Running Shoes", "Electric Commuter Bike", "GPS Sports Smartwatch", "Cycling Helmet with MIPS", "Anti-Blister Running Socks"],
        "vi_topics": ["Giày chạy bộ êm chân cho người mới", "Đồng hồ thông minh theo dõi thể thao", "Xe đạp trợ lực điện đi làm", "Mũ bảo hiểm xe đạp thể thao", "Quần áo chạy bộ thoáng khí"],
        "en_biz": [
            ("Endurance running and urban e-bike gear Shopify store.", "Amateur runners, cyclists, and active urban commuters aged 24-48."),
        ],
        "vi_biz": [
            ("Shop chuyên giày chạy bộ, đồng hồ GPS thể thao và xe đạp trợ lực.", "Cộng đồng chạy bộ marathon và người đạp xe rèn luyện sức khỏe tại Việt Nam."),
        ],
    },
    {
        "id": "vietnamese_handicrafts",
        "en_topics": ["Handmade Rattan Storage Baskets", "Vietnamese Lacquerware Tray", "Bat Trang Ceramic Tea Set", "Handwoven Silk Scarf", "Natural Loofah Body Scrubber"],
        "vi_topics": ["Bộ ấm trà gốm sứ Bát Tràng", "Giỏ mây tre đan thủ công", "Khăn lụa tơ tằm tự nhiên", "Đồ sơn mài mỹ nghệ làm quà tặng", "Đồ thủ công mỹ nghệ Việt Nam"],
        "en_biz": [
            ("Fair-trade Vietnamese artisan homeware and handcrafted decor store.", "Global buyers appreciating sustainable handwoven craftsmanship."),
        ],
        "vi_biz": [
            ("Cửa hàng đồ thủ công mỹ nghệ làng nghề truyền thống Việt Nam.", "Khách hàng yêu thích sản phẩm tự nhiên, tinh xảo để trang trí hoặc biếu tặng."),
        ],
    },
    {
        "id": "thoi_trang_ben_vung",
        "en_topics": ["Organic linen shirt", "Bamboo fiber polo shirt", "Recycled sneaker shoes", "Minimalist capsule wardrobe"],
        "vi_topics": ["Áo sơ mi vải linen tự nhiên", "Áo polo sợi tre kháng khuẩn", "Giày thể thao đế tái chế", "Túi tote vải canvas hữu cơ", "Quần tây công sở co giãn thoáng mát", "Áo khoác gió chống tia UV"],
        "en_biz": [("Sustainable minimalist fashion brand.", "Eco-conscious professionals seeking timeless breathable apparel.")],
        "vi_biz": [
            ("Thương hiệu thời trang bền vững từ sợi tự nhiên Việt Nam.", "Nhân viên văn phòng 24-38 tuổi ưu tiên chất liệu thoáng mát, bền đẹp."),
            ("Cửa hàng thời trang tối giản phong cách công sở hiện đại.", "Khách hàng tìm quần áo mặc đi làm nhẹ nhàng, dễ phối đồ hằng ngày."),
        ],
    },
    {
        "id": "me_va_be",
        "en_topics": ["Organic baby cotton clothes", "Silicone baby feeding set", "Smart baby bottle sterilizer"],
        "vi_topics": ["Máy tiệt trùng bình sữa UV", "Quần áo sơ sinh vải sợi tre", "Bình sữa silicone chống đầy hơi", "Ghế ăn dặm gỗ cho bé", "Xe đẩy gấp gọn đi du lịch", "Địu trợ lực thoáng khí cho trẻ"],
        "en_biz": [("Safe organic baby gear store.", "New parents prioritizing BPA-free certified infant products.")],
        "vi_biz": [
            ("Cửa hàng mẹ và bé chuyên đồ dùng an toàn đạt chuẩn BPA-free.", "Phụ huynh có con nhỏ 0-3 tuổi cần sản phẩm dịu nhẹ, rõ nguồn gốc."),
        ],
    },
    {
        "id": "nha_thong_minh",
        "en_topics": ["Robot vacuum mop", "Smart Wi-Fi door lock", "HEPA bedroom air purifier"],
        "vi_topics": ["Robot hút bụi lau nhà tự giặt giẻ", "Máy lọc không khí phòng ngủ HEPA", "Khóa cửa vân tay thông minh", "Đèn bàn học chống cận cảm biến", "Máy hút ẩm phòng ngủ mùa nồm", "Camera an ninh wifi xoay 360"],
        "en_biz": [("Smart home appliances Shopify store.", "Urban families automating daily home cleaning and air quality.")],
        "vi_biz": [
            ("Cửa hàng gia dụng thông minh cho căn hộ chung cư hiện đại.", "Gia đình trẻ muốn tiết kiệm thời gian dọn dẹp và bảo vệ sức khỏe hô hấp."),
        ],
    },
    {
        "id": "van_phong_tai_nha",
        "en_topics": ["Standing desk dual motor", "Ergonomic mesh chair", "USB-C docking station"],
        "vi_topics": ["Bàn nâng hạ thông minh hai động cơ", "Ghế công thái học lưới thoáng khí", "Giá đỡ màn hình công thái học", "Đèn treo màn hình bảo vệ mắt", "Chuột công thái học không dây", "Đế tản nhiệt laptop hợp kim nhôm"],
        "en_biz": [("Remote work ergonomic setup store.", "Developers and designers spending 8+ hours at desks.")],
        "vi_biz": [
            ("Thương hiệu nội thất và phụ kiện setup góc làm việc công thái học.", "Lập trình viên, designer và người làm việc tại nhà thường bị đau lưng mỏi cổ."),
        ],
    },
    {
        "id": "sac_dep_nam_gioi",
        "en_topics": ["Matte hair clay wax", "Sensitive facial cleanser for men", "Electric foil shaver"],
        "vi_topics": ["Sữa rửa mặt kiềm dầu cho nam", "Sáp vuốt tóc giữ nếp tự nhiên", "Máy cạo râu lưỡi kép chống nước", "Kem chống nắng nâng tông nhẹ cho nam", "Nước hoa nam lưu hương công sở", "Dung dịch vệ sinh nam dịu nhẹ"],
        "en_biz": [("Men's daily grooming essentials brand.", "Busy men wanting fast, non-greasy daily grooming routines.")],
        "vi_biz": [
            ("Thương hiệu chăm sóc cá nhân tối giản dành riêng cho nam giới Việt.", "Nam giới 20-38 tuổi muốn quy trình chăm sóc da và tóc nhanh gọn, không bết rít."),
        ],
    },
    {
        "id": "du_lich_camping",
        "en_topics": ["Ultralight 2-person tent", "Insulated camping mug", "Packable waterproof windbreaker"],
        "vi_topics": ["Lều cắm trại tự bung chống mưa", "Ghế xếp dã ngoại siêu nhẹ", "Bếp ga dã ngoại mini chống gió", "Đèn pin cắm trại tích điện mặt trời", "Bình giữ nhiệt thép không gỉ dã ngoại", "Túi ngủ văn phòng kiêm cắm trại"],
        "en_biz": [("Outdoor camping & trekking gear brand.", "Weekend campers looking for durable lightweight equipment.")],
        "vi_biz": [
            ("Cửa hàng đồ cắm trại dã ngoại gọn nhẹ cho cuối tuần.", "Nhóm bạn trẻ và gia đình thích đi phượt, glamping và picnic ngoại thành."),
        ],
    },
    {
        "id": "tra_va_banh_nghe_thuat",
        "en_topics": ["Ceremonial matcha powder", "Single origin oolong tea", "Low-sugar healthy granola"],
        "vi_topics": ["Bột matcha Nhật Bản nguyên chất", "Trà ô long đặc sản Bảo Lộc", "Hộp quà trà hoa thảo mộc biếu Tết", "Ngũ cốc granola ít đường ăn kiêng", "Bánh biscotti nguyên cám giảm cân", "Trà hoa cúc mật ong giúp ngủ ngon"],
        "en_biz": [("Artisan tea and clean-eating snack shop.", "Health-focused gift buyers and mindful tea drinkers.")],
        "vi_biz": [
            ("Cửa hàng trà đặc sản Việt Nam và bánh ăn kiêng ít đường.", "Người đi làm thích đồ uống thanh lọc cơ thể và mua hộp quà tinh tế."),
        ],
    },
    {
        "id": "cham_soc_rang_mieng",
        "en_topics": ["Sonic electric toothbrush", "Cordless water flosser", "Nano hydroxyapatite toothpaste"],
        "vi_topics": ["Máy tăm nước cầm tay chỉnh nha", "Bàn chải điện sóng âm cho răng nhạy cảm", "Kem đánh răng làm trắng dịu nhẹ", "Nước súc miệng thảo dược không cồn", "Chỉ nha khoa tơ mảnh thân thiện môi trường"],
        "en_biz": [("Modern oral care Shopify brand.", "Orthodontic patients and families upgrading daily dental hygiene.")],
        "vi_biz": [
            ("Thương hiệu chăm sóc răng miệng chuẩn nha khoa tại nhà.", "Người đang niềng răng, răng nhạy cảm và gia đình chú trọng vệ sinh răng miệng."),
        ],
    },
    {
        "id": "thiet_bi_am_thanh",
        "en_topics": ["Active noise cancelling headphones", "Portable bluetooth speaker", "USB condenser podcast mic"],
        "vi_topics": ["Tai nghe chống ồn chủ động ANC", "Loa bluetooth chống nước đi tiệc", "Micro thu âm podcast cổng USB", "Tai nghe in-ear chạy bộ kháng mồ hôi", "Loa soundbar nhỏ gọn cho TV phòng khách"],
        "en_biz": [("Personal audio gear brand.", "Commuters, podcasters, and home listeners wanting clear acoustics.")],
        "vi_biz": [
            ("Cửa hàng thiết bị âm thanh cá nhân chính hãng.", "Người làm sáng tạo nội dung, dân văn phòng và người thích nghe nhạc khi tập luyện."),
        ],
    },
    {
        "id": "do_choi_giao_duc",
        "en_topics": ["Montessori wooden blocks", "STEM robotics kit for kids", "Magnetic building tiles"],
        "vi_topics": ["Bộ lắp ghép nam châm phát triển tư duy", "Đồ chơi gỗ Montessori cho bé 3 tuổi", "Bộ thí nghiệm khoa học STEM cho học sinh", "Bảng vẽ điện tử tự xóa cho trẻ em", "Sách vải tương tác phát triển giác quan"],
        "en_biz": [("STEM & Montessori educational toy store.", "Parents reducing screen time with hands-on learning toys.")],
        "vi_biz": [
            ("Cửa hàng đồ chơi giáo dục STEM và Montessori an toàn cho trẻ.", "Phụ huynh muốn con giảm xem màn hình và rèn luyện tư duy sáng tạo."),
        ],
    },
    {
        "id": "phu_kien_o_to_xe_may",
        "en_topics": ["Dual dash cam 4K", "Portable tire inflator", "Cordless handheld car vacuum"],
        "vi_topics": ["Camera hành trình ô tô 4K trước sau", "Bơm lốp ô tô mini tự ngắt", "Máy hút bụi cầm tay không dây cho xe hơi", "Cảm biến áp suất lốp van trong", "Nước hoa kẹp cửa gió ô tô hương gỗ", "Giá đỡ điện thoại hít nam châm trên xe"],
        "en_biz": [("Car accessories & travel safety shop.", "Daily drivers equipping family cars for road trips.")],
        "vi_biz": [
            ("Cửa hàng phụ kiện chăm sóc và an toàn xe hơi gia đình.", "Chủ xe ô tô cá nhân muốn tự trang bị tiện ích gọn gàng, bền bỉ."),
        ],
    },
    {
        "id": "cham_soc_toc_chuyen_sau",
        "en_topics": ["Sulfate-free anti-hairloss shampoo", "Argan oil hair repair serum", "Ionic fast-dry hair dryer"],
        "vi_topics": ["Dầu gội bưởi giảm rụng kích thích mọc tóc", "Tinh dầu dưỡng tóc phục hồi hư tổn", "Máy sấy tóc ion âm bảo vệ tóc nhuộm", "Mặt nạ ủ tóc keratin cho tóc uốn", "Tẩy tế bào chết da đầu muối biển", "Lược gỡ rối chống gãy rụng khi tóc ướt"],
        "en_biz": [("Botanical scalp & hair repair brand.", "Customers repairing color-treated, thinning, or dry hair.")],
        "vi_biz": [
            ("Thương hiệu chăm sóc tóc thảo mộc không sulfate phục hồi hư tổn.", "Khách hàng hay rụng tóc sau sinh, tóc tẩy nhuộm khô xơ cần dưỡng chuyên sâu."),
        ],
    },
]

PROFILE_BY_ID = {p["id"]: p for p in NICHE_PROFILES}

VI_AUDIENCE_MODIFIERS = [
    "cho người mới bắt đầu",
    "cho dân văn phòng",
    "cho sinh viên giá tốt",
    "cho gia đình có trẻ nhỏ",
    "tại nhà tiết kiệm",
    "chính hãng bảo hành dài",
]

EN_AUDIENCE_MODIFIERS = [
    "for beginners",
    "for small apartments",
    "for daily office use",
    "for sensitive users",
]

# ==============================================================================
# HELPER FUNCTIONS & UI CONTEXT SAMPLERS
# ==============================================================================
def has_vietnamese_diacritics(text: str) -> bool:
    return has_vi_diacritics(text)


def sample_four_way_context(profile: dict, lang: str) -> tuple[str, str, str]:
    """
    Samples all 4 real UI combinations for (Business description, Target customer):
      - 35% none       (both empty)
      - 35% both       (both filled, 100% niche-aligned)
      - 15% biz_only   (only Business description filled)
      - 15% cust_only  (only Target customer filled)
    """
    biz_pool = profile["vi_biz"] if lang == "vi" else profile["en_biz"]
    full_biz, full_cust = random.choice(biz_pool)

    r = random.random()
    if r < 0.35:
        return "", "", "none"
    elif r < 0.70:
        return full_biz, full_cust, "both"
    elif r < 0.85:
        return full_biz, "", "biz_only"
    else:
        return "", full_cust, "cust_only"


def sample_niche_for_kw(lang: str):
    """
    Samples Niche/Topics matching Keywords.jsx with 4 diversity modes:
      - 45% single topic
      - 25% multi-topic (2-3 related topics joined by ', ')
      - 15% intersection (topic + audience/use-case qualifier)
      - 15% comparison (pairing 2 topics in the same niche for buyer comparison)
    Plus 4-way aligned context (none / both / biz_only / cust_only).
    """
    profile = random.choice(NICHE_PROFILES)
    topics_pool = profile["vi_topics"] if lang == "vi" else profile["en_topics"]
    roll = random.random()

    if roll < 0.25 and len(topics_pool) >= 2:
        k = random.choice([2, 2, 3])
        chosen = random.sample(topics_pool, min(k, len(topics_pool)))
        topic_str = ", ".join(chosen)
        topic_mode = "multi"
    elif roll < 0.40:
        base_topic = random.choice(topics_pool)
        mods = VI_AUDIENCE_MODIFIERS if lang == "vi" else EN_AUDIENCE_MODIFIERS
        topic_str = f"{base_topic} {random.choice(mods)}"
        topic_mode = "intersection"
    elif roll < 0.55 and len(topics_pool) >= 2:
        pair = random.sample(topics_pool, 2)
        if lang == "vi":
            topic_str = f"So sánh {pair[0]} và {pair[1]}"
        else:
            topic_str = f"Compare {pair[0]} vs {pair[1]}"
        topic_mode = "comparison"
    else:
        topic_str = random.choice(topics_pool)
        topic_mode = "single"

    biz_desc, target_cust, ctx_mode = sample_four_way_context(profile, lang)
    return profile["id"], topic_str, topic_mode, biz_desc, target_cust, ctx_mode


def build_user_kw(topic: str, lang: str, business_desc: str = "", target_customer: str = "") -> str:
    lang_full = "Vietnamese" if lang == "vi" else "English (US)"
    parts = [f"Niche: {topic}", f"Language: {lang_full}"]
    if business_desc:
        parts.append(f"Business description: {business_desc}")
    if target_customer:
        parts.append(f"Target customer: {target_customer}")
    parts.append("Generate a keyword list for this niche.")
    return "\n".join(parts)


def build_user_cb_single(
    keyword: str,
    lang: str,
    topic: str = "",
    known_intent: str = "",
    business_desc: str = "",
    target_customer: str = "",
) -> str:
    lang_full = "Vietnamese" if lang == "vi" else "English (US)"
    parts = [f"Primary keyword: {keyword}"]
    if topic:
        parts.append(f"Niche: {topic}")
    parts.append(f"Language: {lang_full}")
    if known_intent:
        parts.append(f"Known intent: {known_intent}")
    if business_desc:
        parts.append(f"Business description: {business_desc}")
    if target_customer:
        parts.append(f"Target customer: {target_customer}")
    parts.append("Generate a content brief.")
    return "\n".join(parts)


def build_user_cb_multi(
    selected_items: list[dict],
    lang: str,
    topic: str = "",
    business_desc: str = "",
    target_customer: str = "",
) -> str:
    lang_full = "Vietnamese" if lang == "vi" else "English (US)"
    lines = ["Selected keywords:"]
    for item in selected_items:
        kw = item["keyword"]
        intent = item.get("intent", "")
        if intent:
            lines.append(f"- {kw} ({intent})")
        else:
            lines.append(f"- {kw}")
    if topic:
        lines.append(f"Niche: {topic}")
    lines.append(f"Language: {lang_full}")
    if business_desc:
        lines.append(f"Business description: {business_desc}")
    if target_customer:
        lines.append(f"Target customer: {target_customer}")
    lines.append("Generate a unified content brief covering all selected keywords.")
    return "\n".join(lines)


# ==============================================================================
# REAL-TIME QUALITY GATE
# ==============================================================================
def check_kw_quality(obj: dict, lang: str) -> tuple[bool, str]:
    if not isinstance(obj, dict):
        return False, "not a dict"
    kws = obj.get("keywords")
    if not isinstance(kws, list):
        return False, f"expected list, got {type(kws)}"

    cleaned, stats = normalize_kw_items(kws, lang)
    if not (5 <= len(cleaned) <= 10):
        return False, f"expected 5-10 clean keywords, got {len(cleaned)} (dropped_noise={stats['dropped_noise']}, dropped_len={stats['dropped_len']})"

    intents_seen = {item["intent"] for item in cleaned}
    if lang == "vi" and stats["vi_missing_diacritics"] > 1:
        return False, f"too many VI keywords missing diacritics ({stats['vi_missing_diacritics']})"
    if len(intents_seen) < 3:
        return False, f"low intent diversity: {intents_seen}"

    obj["keywords"] = cleaned
    return True, "ok"


def check_cb_quality(
    obj: dict,
    lang: str,
    mode: str,
    known_intent: str = "",
    selected_kws: list[str] = None,
) -> tuple[bool, str]:
    if not isinstance(obj, dict):
        return False, "not a dict"

    for f in ["primary_keyword", "target_audience", "suggested_cta"]:
        if not isinstance(obj.get(f), str) or not obj[f].strip():
            return False, f"missing {f}"

    di = obj.get("dominant_intent")
    fs = obj.get("funnel_stage")
    if di not in INTENT_ENUM:
        return False, f"invalid dominant_intent: {di}"
    if known_intent and di != known_intent:
        return False, f"dominant_intent ({di}) != known_intent ({known_intent})"
    if fs not in FUNNEL_ENUM:
        return False, f"invalid funnel_stage: {fs}"
    if obj.get("recommended_content_type") not in CONTENT_TYPE_ENUM:
        return False, f"invalid content_type: {obj.get('recommended_content_type')}"
    if obj.get("recommended_style") not in STYLE_ENUM:
        return False, f"invalid style: {obj.get('recommended_style')}"
    if obj.get("recommended_tone") not in TONE_ENUM:
        return False, f"invalid tone: {obj.get('recommended_tone')}"

    # Intent <-> Funnel strict alignment
    if di == "Informational" and fs != "TOFU":
        return False, f"Informational must be TOFU, got {fs}"
    if di == "Commercial" and fs != "MOFU":
        return False, f"Commercial must be MOFU, got {fs}"
    if di == "Transactional" and fs != "BOFU":
        return False, f"Transactional must be BOFU, got {fs}"
    if di == "Navigational" and fs not in {"MOFU", "BOFU"}:
        return False, f"Navigational must be MOFU/BOFU, got {fs}"

    sec = obj.get("secondary_keywords", [])
    pts = obj.get("key_talking_points", [])
    geo = obj.get("geo_blueprint", {})
    if not isinstance(sec, list) or len(sec) < 1:
        return False, "secondary_keywords empty"
    if mode != "multi_bulk" and len(sec) < 2:
        return False, "single-mode secondary_keywords < 2"
    if not isinstance(pts, list) or len(pts) < 3:
        return False, "key_talking_points < 3"
    if not isinstance(geo, dict):
        return False, "geo_blueprint not dict"
    if not geo.get("answer_block_focus") or not geo.get("comparison_table_idea"):
        return False, "geo_blueprint fields missing"
    faqs = geo.get("faq_questions", [])
    if not isinstance(faqs, list) or len(faqs) < 2:
        return False, "faq_questions < 2"

    # Multi-keyword Bulk Selection integrity check:
    # primary_keyword must be in selected_kws, and ALL selected_kws must appear in {primary} U secondary
    if mode == "multi_bulk" and selected_kws:
        sel_norm = {k.strip().lower() for k in selected_kws}
        pk_norm = obj["primary_keyword"].strip().lower()
        sec_norm = {str(s).strip().lower() for s in sec}
        if pk_norm not in sel_norm:
            return False, f"multi_bulk primary_keyword '{pk_norm}' not in selected list"
        covered = {pk_norm} | sec_norm
        missing = sel_norm - covered
        if missing:
            return False, f"multi_bulk dropped selected keywords: {missing}"

    if lang == "vi":
        check_blob = " ".join([
            obj["target_audience"],
            obj["suggested_cta"],
            geo["answer_block_focus"],
            " ".join(str(x) for x in pts[:2]),
        ])
        if not has_vietnamese_diacritics(check_blob):
            return False, "VI content brief missing Vietnamese diacritics"

    return True, "ok"


# ==============================================================================
# GEMINI MULTI-KEY ROUND-ROBIN MANAGER (WITH AUTO MODEL FALLBACK)
# ==============================================================================
class GeminiKeyManager:
    def __init__(self, keys: list[str], teacher_system: str, model_name: str = "gemini-3.1-flash-lite"):
        self.keys = [k.strip() for k in keys if k.strip()]
        self.active_indices = list(range(len(self.keys)))
        self.rr_cursor = 0
        self.teacher_system = teacher_system
        self.candidate_models = [model_name]
        for fallback in ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]:
            if fallback not in self.candidate_models:
                self.candidate_models.append(fallback)
        self.model_idx = 0
        self.model_name = self.candidate_models[self.model_idx]
        self._clients = {}
        self._use_new_sdk = True
        self._init_clients()

    def _init_clients(self):
        try:
            from google import genai
            from google.genai import types
            for idx, key in enumerate(self.keys):
                self._clients[idx] = genai.Client(
                    api_key=key,
                    http_options=types.HttpOptions(timeout=30000),
                )
            self._use_new_sdk = True
            print(f"[INFO] Initialized {len(self.keys)} Gemini key(s) via google-genai SDK (Model: {self.model_name}, timeout=30s)", flush=True)
        except ImportError:
            import google.generativeai as genai_legacy
            self._use_new_sdk = False
            self._legacy_genai = genai_legacy
            print(f"[INFO] Initialized {len(self.keys)} Gemini key(s) via legacy SDK", flush=True)

    def _next_active_idx(self) -> int:
        if not self.active_indices:
            raise RuntimeError("All provided Gemini API keys reached daily quota limit.")
        idx = self.active_indices[self.rr_cursor % len(self.active_indices)]
        self.rr_cursor = (self.rr_cursor + 1) % len(self.active_indices)
        return idx

    def generate_content(self, user_msg: str, max_retries: int = 5) -> str:
        for attempt in range(max_retries):
            key_idx = self._next_active_idx()
            try:
                if self._use_new_sdk:
                    from google.genai import types
                    resp = self._clients[key_idx].models.generate_content(
                        model=self.model_name,
                        contents=user_msg,
                        config=types.GenerateContentConfig(
                            system_instruction=self.teacher_system,
                            response_mime_type="application/json",
                            temperature=0.75,
                        ),
                    )
                    return resp.text
                else:
                    self._legacy_genai.configure(api_key=self.keys[key_idx], transport="rest")
                    model = self._legacy_genai.GenerativeModel(
                        model_name="models/gemini-1.5-flash",
                        system_instruction=self.teacher_system,
                        generation_config={"response_mime_type": "application/json", "temperature": 0.75},
                    )
                    resp = model.generate_content(user_msg, request_options={"timeout": 30})
                    return resp.text
            except Exception as e:
                err_str = str(e).lower()
                is_daily_quota = ("quota" in err_str and ("per day" in err_str or "daily" in err_str)) or "exhausted" in err_str
                if is_daily_quota and "per minute" not in err_str:
                    print(f"\n[WARN] Gemini Key #{key_idx + 1} exhausted daily quota on {self.model_name}. Removing from active pool.", flush=True)
                    if key_idx in self.active_indices:
                        self.active_indices.remove(key_idx)
                    if self.active_indices:
                        continue

                    # Fallback to next model before aborting
                    if self.model_idx + 1 < len(self.candidate_models):
                        self.model_idx += 1
                        self.model_name = self.candidate_models[self.model_idx]
                        self.active_indices = list(range(len(self.keys)))
                        self.rr_cursor = 0
                        print(f"\n[INFO] Switching to fallback model: {self.model_name} (all {len(self.keys)} key(s) reset to active)", flush=True)
                        continue

                    raise RuntimeError(f"All Gemini API keys reached daily limit across all candidate models: {e}")

                if attempt == max_retries - 1:
                    raise e
                wait_time = 12 if ("429" in err_str or "rate" in err_str or "resource" in err_str) else (attempt + 1) * 3
                print(f"[WARN] Key #{key_idx + 1} temporary error: {str(e)[:120]}. Retry {attempt + 1}/{max_retries} in {wait_time}s...", flush=True)
                time.sleep(wait_time)


def _openai_chat_http(system: str, user: str) -> str:
    """Fallback OpenAI REST call using stdlib urllib when openai pip package is absent."""
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise ValueError("OPENAI_API_KEY environment variable is not set.")
    payload = json.dumps({
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.75,
        "max_tokens": 900,
        "response_format": {"type": "json_object"},
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    return body["choices"][0]["message"]["content"]


def call_openai_with_retry(client, system: str, user: str, max_retries: int = 4) -> str:
    for attempt in range(max_retries):
        try:
            if client is not None:
                resp = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                    temperature=0.75,
                    max_tokens=900,
                    response_format={"type": "json_object"},
                )
                return resp.choices[0].message.content
            return _openai_chat_http(system, user)
        except Exception as e:
            if attempt == max_retries - 1:
                raise e
            time.sleep((attempt + 1) * 3)


def _infer_lang_from_messages(rec: dict) -> str:
    meta = rec.get("_meta", {})
    if meta.get("lang") in ("en", "vi"):
        return meta["lang"]
    for msg in rec.get("messages", []):
        if msg.get("role") == "user":
            txt = msg.get("content", "")
            if "Language: Vietnamese" in txt:
                return "vi"
            if "Language: English" in txt:
                return "en"
    return ""


def load_existing_stats(file_path: Path):
    if not file_path.exists():
        return 0, 0, 0, set()
    en_count, vi_count, total = 0, 0, 0
    seen_keys = set()
    with file_path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
                meta = rec.get("_meta", {})
                lang = _infer_lang_from_messages(rec)
                if lang == "en":
                    en_count += 1
                elif lang == "vi":
                    vi_count += 1
                sk = meta.get("dedup_sig", "")
                if sk:
                    seen_keys.add(sk)
                total += 1
            except Exception:
                pass
    return total, en_count, vi_count, seen_keys


def load_task1_pools(kw_raw_path: Path):
    """
    Loads two rich pools from Task 1 raw output:
      1. single_pool[lang]: unique (keyword, intent, topic, niche_id) items balanced across 4 intents
      2. cluster_pool[lang]: full keyword lists per Task-1 row (for realistic 2-5 keyword Bulk Selection)
    """
    single_pool = {"en": [], "vi": []}
    cluster_pool = {"en": [], "vi": []}
    if not kw_raw_path.exists():
        return single_pool, cluster_pool

    seen_single = {"en": set(), "vi": set()}
    with kw_raw_path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
                meta = rec.get("_meta", {})
                lang = meta.get("lang", "")
                if lang not in single_pool:
                    continue
                topic = meta.get("topic", "")
                niche_id = meta.get("niche_id", NICHE_PROFILES[0]["id"])
                ast = json.loads(rec["messages"][2]["content"])
                kws = [
                    {"keyword": str(it["keyword"]).strip(), "intent": it["intent"]}
                    for it in ast.get("keywords", [])
                    if isinstance(it, dict) and it.get("keyword") and it.get("intent") in INTENT_ENUM
                ]
                if len(kws) >= 3:
                    cluster_pool[lang].append({
                        "keywords": kws,
                        "topic": topic,
                        "niche_id": niche_id,
                    })
                for it in kws:
                    k_norm = it["keyword"].lower()
                    if k_norm not in seen_single[lang]:
                        seen_single[lang].add(k_norm)
                        single_pool[lang].append({
                            "keyword": it["keyword"],
                            "intent": it["intent"],
                            "topic": topic,
                            "niche_id": niche_id,
                        })
            except Exception:
                continue

    for lang in ["en", "vi"]:
        random.shuffle(cluster_pool[lang])
        by_intent = {i: [] for i in INTENT_ENUM}
        for entry in single_pool[lang]:
            by_intent[entry["intent"]].append(entry)
        for lst in by_intent.values():
            random.shuffle(lst)
        interleaved = []
        pattern = ["Commercial", "Informational", "Transactional", "Commercial", "Informational", "Transactional", "Navigational"]
        while any(by_intent.values()):
            added = False
            for intent in pattern:
                if by_intent[intent]:
                    interleaved.append(by_intent[intent].pop())
                    added = True
            if not added:
                break
        single_pool[lang] = interleaved

    print(
        f"[INFO] Loaded Task-1 pools -> Single KWs: EN={len(single_pool['en'])}, VI={len(single_pool['vi'])} | "
        f"Bulk clusters: EN={len(cluster_pool['en'])}, VI={len(cluster_pool['vi'])}",
        flush=True,
    )
    return single_pool, cluster_pool


def build_cb_mode_schedule(count: int) -> list[str]:
    """
    Exact deterministic schedule per language:
      - 45% single_known (1 row from table WITH Known intent)
      - 40% multi_bulk   (2-5 rows selected on Bulk Bar)
      - 15% single_free  (1 free keyword WITHOUT Known intent)
    """
    n_known = int(round(count * 0.45))
    n_multi = int(round(count * 0.40))
    n_free = count - n_known - n_multi
    schedule = ["single_known"] * n_known + ["multi_bulk"] * n_multi + ["single_free"] * n_free
    random.seed(42 + count)
    random.shuffle(schedule)
    return schedule


def _generate_one_kw_record(lang: str, seq_idx: int, student_system: str, teacher_system: str, provider: str, client, gemini_mgr) -> dict | None:
    """Generates and validates a single KEYWORD_RESEARCH ChatML record (thread-safe)."""
    niche_id, topic, topic_mode, biz_desc, target_cust, ctx_mode = sample_niche_for_kw(lang)
    user_msg = build_user_kw(topic, lang, biz_desc, target_cust)
    for _ in range(2):
        try:
            if provider == "openai":
                assistant_raw = call_openai_with_retry(client, teacher_system, user_msg)
            else:
                assistant_raw = gemini_mgr.generate_content(user_msg)

            parsed = json.loads(assistant_raw)
            ok, reason = check_kw_quality(parsed, lang)
            if not ok:
                print(f"[FILTER] Rejected (kw: {reason}), retrying...", flush=True)
                time.sleep(0.5)
                continue

            return {
                "messages": [
                    {"role": "system", "content": student_system},
                    {"role": "user", "content": user_msg},
                    {"role": "assistant", "content": json.dumps(parsed, ensure_ascii=False)},
                ],
                "_meta": {
                    "task": "KEYWORD_RESEARCH",
                    "lang": lang,
                    "niche_id": niche_id,
                    "topic": topic,
                    "topic_mode": topic_mode,
                    "ctx_mode": ctx_mode,
                    "has_niche": True,
                    "cb_mode": "kw",
                    "dedup_sig": f"kw:{lang}:{seq_idx}",
                },
            }
        except RuntimeError:
            raise
        except Exception as e:
            print(f"[WARN] Sample error: {str(e)[:120]}", flush=True)
            time.sleep(1.0)
    return None


def generate(task: str, out_path: Path, provider: str = "gemini", target_per_task: int = TARGET_PER_TASK, kw_raw_path: Path = None, gemini_model: str = "gemini-3.1-flash-lite", lang_filter: str = "both", workers: int = 1) -> bool:
    student_system = SYSTEM_KW if task == "KEYWORD_RESEARCH" else SYSTEM_CB
    teacher_system = student_system + (TEACHER_KW_EXTRA if task == "KEYWORD_RESEARCH" else TEACHER_CB_EXTRA)

    client = None
    gemini_mgr = None
    num_keys = 1

    if provider == "openai":
        if not os.environ.get("OPENAI_API_KEY"):
            raise ValueError("OPENAI_API_KEY environment variable is not set.")
        if OpenAI is not None:
            client = OpenAI(api_key=os.environ["OPENAI_API_KEY"])
        else:
            print("[INFO] openai package not installed; using stdlib urllib HTTP client.", flush=True)
    else:
        raw_keys = os.environ.get("GEMINI_API_KEYS") or os.environ.get("GEMINI_API_KEY")
        if not raw_keys:
            raise ValueError("GEMINI_API_KEY or GEMINI_API_KEYS environment variable is not set.")
        key_list = [k.strip() for k in raw_keys.split(",") if k.strip()]
        num_keys = len(key_list)
        gemini_mgr = GeminiKeyManager(key_list, teacher_system, model_name=gemini_model)

    out_path.parent.mkdir(parents=True, exist_ok=True)

    existing_total, existing_en, existing_vi, seen_sigs = load_existing_stats(out_path)
    if existing_total > 0:
        print(f"[INFO] Found existing data in {out_path.name}: {existing_total} samples (EN: {existing_en}, VI: {existing_vi}). Resuming...", flush=True)

    if lang_filter == "vi":
        target_en, target_vi = 0, target_per_task
        plan = [("vi", target_vi, existing_vi)]
    elif lang_filter == "en":
        target_en, target_vi = target_per_task, 0
        plan = [("en", target_en, existing_en)]
    else:
        target_en = int(target_per_task * EN_RATIO)
        target_vi = target_per_task - target_en
        plan = [
            ("en", target_en, existing_en),
            ("vi", target_vi, existing_vi),
        ]

    single_pool, cluster_pool = {"en": [], "vi": []}, {"en": [], "vi": []}
    if task == "CONTENT_BRIEF":
        src_kw = kw_raw_path or (out_path.parent / "keyword_research_raw.jsonl")
        single_pool, cluster_pool = load_task1_pools(src_kw)
        for lang in ["en", "vi"]:
            single_pool[lang] = [e for e in single_pool[lang] if f"single:{e['keyword'].lower()}" not in seen_sigs]

    sleep_between = max(1.2, 3.2 / num_keys) if provider == "gemini" else 0.15
    total_written = existing_total

    with out_path.open("a", encoding="utf-8") as f_out:
        for lang, count, already_done in plan:
            remaining = count - already_done
            lang_label = "English (US)" if lang == "en" else "Vietnamese"

            if remaining <= 0:
                print(f"[INFO] Task {task} [{lang}]: Already completed ({already_done}/{count}). Skipping.", flush=True)
                continue

            print(f"\n[INFO] Task {task}: generating {remaining} samples for {lang_label} (progress: {already_done}/{count}, workers={workers})...", flush=True)

            if task == "KEYWORD_RESEARCH" and workers > 1 and provider == "openai":
                i = already_done
                next_seq = already_done
                write_lock = threading.Lock()
                consecutive_failures = 0

                while i < count:
                    batch_n = min(count - i, max(workers, 12))
                    with ThreadPoolExecutor(max_workers=workers) as pool:
                        futures = [
                            pool.submit(
                                _generate_one_kw_record,
                                lang,
                                next_seq + k,
                                student_system,
                                teacher_system,
                                provider,
                                client,
                                gemini_mgr,
                            )
                            for k in range(batch_n)
                        ]
                        next_seq += batch_n
                        for fut in as_completed(futures):
                            rec = fut.result()
                            if rec is None:
                                consecutive_failures += 1
                                if consecutive_failures >= 15:
                                    print("[ERROR] Too many consecutive failures. Stopping cleanly.", flush=True)
                                    return False
                                continue
                            with write_lock:
                                if i >= count:
                                    continue
                                f_out.write(json.dumps(rec, ensure_ascii=False) + "\n")
                                f_out.flush()
                                total_written += 1
                                i += 1
                                consecutive_failures = 0
                                if i % 10 == 0 or i == count:
                                    print(f"[INFO] Task {task} [{lang}]: {i}/{count} samples (Total saved: {total_written})", flush=True)
                continue

            cb_schedule = build_cb_mode_schedule(count) if task == "CONTENT_BRIEF" else []
            s_idx = 0
            c_idx = 0
            i = already_done
            consecutive_failures = 0

            while i < count:
                if task == "KEYWORD_RESEARCH":
                    niche_id, topic, topic_mode, biz_desc, target_cust, ctx_mode = sample_niche_for_kw(lang)
                    user_msg = build_user_kw(topic, lang, biz_desc, target_cust)
                    cb_mode = "kw"
                    known_intent = ""
                    selected_kws_list = None
                    dedup_sig = f"kw:{lang}:{i}"
                    has_niche = True
                else:
                    cb_mode = cb_schedule[i]
                    has_niche = random.random() >= 0.20  # 80% with Niche, 20% without Niche

                    if cb_mode == "multi_bulk" and cluster_pool[lang]:
                        cluster = cluster_pool[lang][c_idx % len(cluster_pool[lang])]
                        c_idx += 1
                        k_pick = random.choice([2, 3, 3, 4, 5])
                        picked = random.sample(cluster["keywords"], min(k_pick, len(cluster["keywords"])))
                        selected_kws_list = [p["keyword"] for p in picked]
                        niche_id = cluster["niche_id"]
                        topic = cluster["topic"] if has_niche else ""
                        profile = PROFILE_BY_ID.get(niche_id, random.choice(NICHE_PROFILES))
                        biz_desc, target_cust, ctx_mode = sample_four_way_context(profile, lang)
                        user_msg = build_user_cb_multi(picked, lang, topic, biz_desc, target_cust)
                        known_intent = ""
                        topic_mode = "multi_bulk"
                        dedup_sig = "multi:" + "|".join(sorted(k.lower() for k in selected_kws_list))
                    else:
                        if s_idx < len(single_pool[lang]):
                            entry = single_pool[lang][s_idx]
                            s_idx += 1
                            kw = entry["keyword"]
                            true_intent = entry["intent"]
                            niche_id = entry["niche_id"]
                            topic = entry["topic"] if has_niche else ""
                            profile = PROFILE_BY_ID.get(niche_id, random.choice(NICHE_PROFILES))
                        else:
                            profile = random.choice(NICHE_PROFILES)
                            niche_id = profile["id"]
                            raw_t = random.choice(profile["vi_topics"] if lang == "vi" else profile["en_topics"])
                            kw = raw_t
                            true_intent = "Commercial"
                            topic = raw_t if has_niche else ""

                        biz_desc, target_cust, ctx_mode = sample_four_way_context(profile, lang)
                        known_intent = true_intent if cb_mode == "single_known" else ""
                        selected_kws_list = None
                        user_msg = build_user_cb_single(kw, lang, topic, known_intent, biz_desc, target_cust)
                        topic_mode = cb_mode
                        dedup_sig = f"single:{kw.lower()}"

                # Generate with real-time quality gate (up to 2 attempts per sample)
                saved = False
                for _ in range(2):
                    try:
                        if provider == "openai":
                            assistant_raw = call_openai_with_retry(client, teacher_system, user_msg)
                        else:
                            assistant_raw = gemini_mgr.generate_content(user_msg)

                        parsed = json.loads(assistant_raw)

                        if task == "KEYWORD_RESEARCH":
                            ok, reason = check_kw_quality(parsed, lang)
                        else:
                            ok, reason = check_cb_quality(parsed, lang, cb_mode, known_intent, selected_kws_list)

                        if not ok:
                            print(f"[FILTER] Rejected ({cb_mode}: {reason}), retrying...", flush=True)
                            time.sleep(1.0)
                            continue

                        clean_assistant = json.dumps(parsed, ensure_ascii=False)

                        record = {
                            "messages": [
                                {"role": "system", "content": student_system},
                                {"role": "user", "content": user_msg},
                                {"role": "assistant", "content": clean_assistant},
                            ],
                            "_meta": {
                                "task": task,
                                "lang": lang,
                                "niche_id": niche_id,
                                "topic": topic,
                                "topic_mode": topic_mode,
                                "ctx_mode": ctx_mode,
                                "has_niche": has_niche,
                                "cb_mode": cb_mode,
                                "dedup_sig": dedup_sig,
                            },
                        }

                        f_out.write(json.dumps(record, ensure_ascii=False) + "\n")
                        f_out.flush()
                        total_written += 1
                        i += 1
                        saved = True
                        consecutive_failures = 0

                        if i % 10 == 0 or i == count:
                            print(f"[INFO] Task {task} [{lang}]: {i}/{count} samples (Total saved: {total_written})", flush=True)

                        time.sleep(sleep_between)
                        break

                    except RuntimeError as quota_err:
                        print(f"\n[ERROR] {quota_err}", flush=True)
                        print(f"[INFO] Progress safely saved ({total_written} samples). Resume later with fresh keys.", flush=True)
                        return False
                    except Exception as e:
                        print(f"[WARN] Sample error: {str(e)[:120]}", flush=True)
                        time.sleep(2.0)

                if not saved:
                    consecutive_failures += 1
                    if consecutive_failures >= 10:
                        print("[ERROR] Too many consecutive failures. Stopping cleanly.", flush=True)
                        return False

    print(f"\n[SUCCESS] Task {task} complete! Total {total_written} clean samples saved in {out_path}", flush=True)
    return True


if __name__ == "__main__":
    load_backend_env_defaults()
    parser = argparse.ArgumentParser(description="Generate full UI-coverage v2.1 dataset for QLoRA fine-tuning")
    parser.add_argument("--task", choices=["KEYWORD_RESEARCH", "CONTENT_BRIEF", "ALL"], default="ALL")
    parser.add_argument("--lang", choices=["both", "en", "vi"], default="both", help="Language slice to generate (default: both)")
    parser.add_argument("--out", default="../data/raw/", help="Output directory or file path")
    parser.add_argument("--provider", choices=["openai", "gemini"], default="gemini")
    parser.add_argument("--target", type=int, default=TARGET_PER_TASK, help="Samples per task (default: 1200 -> 2400 total)")
    parser.add_argument("--gemini-model", default="gemini-3.1-flash-lite", help="Gemini model name (default: gemini-3.1-flash-lite)")
    parser.add_argument("--workers", type=int, default=1, help="Concurrent worker threads for OpenAI KW generation (default: 1)")
    args = parser.parse_args()

    out = Path(args.out)

    if args.task == "ALL":
        kw_file = out / "keyword_research_raw.jsonl"
        cb_file = out / "content_brief_raw.jsonl"
        success_kw = generate("KEYWORD_RESEARCH", kw_file, args.provider, args.target, gemini_model=args.gemini_model, lang_filter=args.lang, workers=args.workers)
        if not success_kw:
            print("\n[STOP] KEYWORD_RESEARCH paused before completing. Re-run with fresh API keys to auto-resume.")
            sys.exit(1)
        success_cb = generate("CONTENT_BRIEF", cb_file, args.provider, args.target, kw_raw_path=kw_file, gemini_model=args.gemini_model, lang_filter=args.lang, workers=args.workers)
        if not success_cb:
            print("\n[STOP] CONTENT_BRIEF paused before completing. Re-run with fresh API keys to auto-resume.")
            sys.exit(1)
    elif args.task == "KEYWORD_RESEARCH":
        default_name = "keyword_research_vi_raw.jsonl" if args.lang == "vi" else "keyword_research_raw.jsonl"
        file = out if out.suffix == ".jsonl" else out / default_name
        generate("KEYWORD_RESEARCH", file, args.provider, args.target, gemini_model=args.gemini_model, lang_filter=args.lang, workers=args.workers)
    else:
        file = out if out.suffix == ".jsonl" else out / "content_brief_raw.jsonl"
        kw_src = file.parent / "keyword_research_raw.jsonl"
        generate("CONTENT_BRIEF", file, args.provider, args.target, kw_raw_path=kw_src, gemini_model=args.gemini_model, lang_filter=args.lang, workers=args.workers)
