# Blog Genius — Backend Service & Hướng dẫn Chạy AI Model Fine-tuned

> Thư mục này chứa API Server (`Node.js` + `Express` + `Mongoose`) phục vụ hệ thống **Blog Genius — AI SEO & GEO Blog Builder for Shopify**.  
> Tài liệu này hướng dẫn cả nhóm cách **cài đặt chạy Backend sau khi `git pull`** và **quy chuẩn duy nhất để lưu trữ Model Fine-tuned (`QLoRA -> GGUF`) trên Hugging Face Hub rồi mở Link API dùng chung** (không cài Ollama hay tải GB model về máy cá nhân, không commit model lên Git).

---

## 1. Cấu trúc Backend

```text
web/backend/
├── index.js                              # Entry point Express (PORT mặc định: 3001)
├── docker-compose.yml                    # Container MongoDB 7 (cổng 27017)
├── .env.example                          # File mẫu biến môi trường (copy thành .env)
├── modal_ai_server.py                    # Script deploy cả 3 model GGUF lên Modal T4 GPU (URL cố định 24/7)
├── database/db.js                        # Kết nối MongoDB
├── middleware/shopifyAuth.middleware.js  # Xác thực Shopify Session JWT hoặc DEV_SHOP_DOMAIN
├── model/                                # Mongoose Schemas (Blog, Shop, Account, UserProfile)
├── repo/                                 # Data-access layer (blog.repo.js, shop.repo.js)
├── route/
│   ├── ai.route.js                       # /api/ai/* (validate-key, generate-title, generate-outline, generate-article, generate-featured-image)
│   ├── auth.route.js                     # /api/auth/* (register, login)
│   ├── blog.route.js                     # /api/blogs/* (CRUD bài viết)
│   └── shop.route.js                     # /api/shop/* (current, products, blogs, authors)
└── services/                             # titleGeneration, outline, articleGeneration, imageGeneration, blog, shopifyGraphql
```

---

## 2. Cài đặt & Chạy Backend sau khi `git pull`

### Bước 1: Cài đặt thư viện
```powershell
# Cài toàn bộ dependencies (gồm root, web/backend và web/frontend)
yarn install

# Hoặc chỉ cài riêng cho backend:
yarn --cwd web/backend install
```

### Bước 2: Khởi động MongoDB
```powershell
# Cách 1: Chạy MongoDB bằng Docker (khuyên dùng)
docker compose -f web/backend/docker-compose.yml up -d

# Cách 2: Dùng MongoDB cài sẵn trên máy tại cổng 27017
# URI mặc định: mongodb://localhost:27017/blog-genius
```

### Bước 3: Tạo file `.env` *(Chỉ dành cho máy bạn, KHÔNG commit lên Git)*
Copy [.env.example](.env.example) thành `web/backend/.env`:
```powershell
cp web/backend/.env.example web/backend/.env
```
> **Nguyên tắc bảo mật nhóm:** Tuyệt đối **KHÔNG** ghi token cá nhân (`NGROK_TOKEN`, HF Write Token, API Key) hay tên miền ngrok thật của nhóm vào `README.md`, `.env.example` hay mã nguồn trên GitHub. Người phụ trách hạ tầng sẽ **gửi riêng** chuỗi link/key qua tin nhắn nhóm để từng thành viên dán vào file `.env` cục bộ của mình.

Điền tối thiểu các biến sau vào `web/backend/.env`:
* `MONGODB_URI=mongodb://localhost:27017/blog-genius`
* `DEV_SHOP_DOMAIN=quickstart-test-store.myshopify.com` *(Bắt buộc khi test local ngoài Shopify Admin để middleware cho phép truy cập `/api/blogs` và `/api/shop`)*
* `JWT_ACCESS_SECRET=...` *(Chuỗi bí mật ngẫu nhiên cho đăng nhập `/api/auth`)*
* `GEMINI_API_KEY=...` *(Khóa Cloud API dùng cho Outline, Section Chaining, Ảnh và làm Fallback khi Colab Server tắt)*
* **Nếu test đúng model AI Fine-tuned của nhóm** *(xin link & tên model gửi riêng trong nhóm)*:
  * `AI_TITLE_API_URL=https://<ten-mien-ngrok-nhom-gui-rieng>.ngrok-free.dev/v1/chat/completions`
  * `AI_TITLE_MODEL=<ten-repo-hf-do-nhom-cung-cap>` *(ví dụ `hf.co/Thanh150204/blogenius-qwen-vi-title-gguf:Q4_K_M`)*
  * `FINE_TUNED_TIMEOUT_MS=45000`

### Bước 4: Khởi chạy Server
```powershell
# Chạy riêng Backend (port 3001):
cd web/backend
yarn dev

# Hoặc chạy toàn bộ ứng dụng qua Shopify CLI từ thư mục gốc:
yarn dev
```
Khi thành công, terminal sẽ hiển thị: `Server running on port 3001` và `MongoDB Connected: ...`.

---

## 3. Quy trình Model AI Fine-tuned theo từng vai trò trong nhóm

> **Quy tắc Git:** Tuyệt đối **KHÔNG** commit file trọng số model (`.gguf`, `.safetensors`, `local-models/`), file `.env`, `NGROK_TOKEN`, hoặc tên miền API thật lên GitHub.  
> **Ai làm phần nào xem đúng phần đó:**
> * **Bạn CHỈ CẦN CHẠY / DÙNG CHỨC NĂNG AI trên web:** Chỉ cần làm **Mục 2** (điền `.env` bằng link gửi riêng) + xem **Phần C** — **KHÔNG** phải train, **KHÔNG** phải up Hugging Face, **KHÔNG** phải cài Ollama hay tải model về máy (`0 MB`).
> * **Bạn VỪA TRAIN XONG MODEL mới (chưa up lên Hugging Face Hub):** Làm **Phần A** để đóng gói `.gguf` $\to$ đẩy lên Hugging Face Hub $\to$ gửi tên Repo cho người giữ Colab thêm vào server.
> * **Người ĐỨNG RA BẬT COLAB SERVER cho nhóm lúc test/demo:** Làm **Phần B** (1 lần tạo domain tĩnh ngrok + bấm Run file `.ipynb` mỗi buổi test).

### Phần A — Dành cho người ĐANG CÓ MODEL tự train (chưa up lên Hugging Face Hub)

#### Bước A1 — Gộp LoRA Adapter vào Base Model gốc
Tạo 1 ô Code trên Google Colab và chạy:
```python
# 1. Gỡ torchao cũ có sẵn trên Colab (tránh lỗi torchao < 0.16.0 với peft mới) & cài gói cần thiết TRƯỚC khi import
!pip uninstall -y -q torchao
!pip install -q peft sentencepiece huggingface_hub
!test -d /content/llama.cpp || git clone --depth 1 https://github.com/ggml-org/llama.cpp /content/llama.cpp

import json, os, subprocess, torch
from google.colab import drive
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel

if not os.path.exists("/content/drive/MyDrive"):
    drive.mount("/content/drive")

# Đổi tên thư mục model của bạn trên Google Drive (tự tìm dù nằm trong thư mục cha)
MODEL_FOLDER_NAME = "blogenius_qwen_vi_qlora_v2"
if "MODEL_PATH" in globals() and os.path.exists(str(MODEL_PATH)):
    ADAPTER_DIR = str(MODEL_PATH)
else:
    found = subprocess.check_output(
        ["find", "/content/drive/MyDrive", "-maxdepth", "4", "-type", "d", "-name", MODEL_FOLDER_NAME],
        text=True,
    ).strip().splitlines()
    if not found:
        raise FileNotFoundError(f"Không tìm thấy thư mục {MODEL_FOLDER_NAME} trong 4 cấp đầu của MyDrive!")
    ADAPTER_DIR = found[0]

print("Đã tìm thấy Adapter tại:", ADAPTER_DIR)
MERGED_DIR = "/content/merged_model"

with open(os.path.join(ADAPTER_DIR, "adapter_config.json"), "r", encoding="utf-8") as f:
    base_model_id = json.load(f)["base_model_name_or_path"]

print("Base model:", base_model_id)
base_model = AutoModelForCausalLM.from_pretrained(
    base_model_id, torch_dtype=torch.float16, device_map="auto", trust_remote_code=True
)
tokenizer = AutoTokenizer.from_pretrained(ADAPTER_DIR, trust_remote_code=True)

model = PeftModel.from_pretrained(base_model, ADAPTER_DIR)
merged_model = model.merge_and_unload()
merged_model.save_pretrained(MERGED_DIR, safe_serialization=True)
tokenizer.save_pretrained(MERGED_DIR)
print("Merge xong tại:", MERGED_DIR)
```

#### Bước A2 — Xuất file `.gguf` siêu nhẹ (`Q4_K_M`, ~1 GB cho bản 1.5B)
Tạo 1 ô Code mới bên dưới Bước A1 rồi dán đoạn lệnh (dùng `!` + `&&` để hiện log chạy trực tiếp và tắt CUDA lúc build tool nén chỉ mất ~1–2 phút):
```python
!rm -rf /content/llama.cpp/build && \
cmake -B /content/llama.cpp/build /content/llama.cpp -DGGML_CUDA=OFF -DLLAMA_CURL=OFF && \
cmake --build /content/llama.cpp/build --target llama-quantize -j $(nproc) && \
PYTHONPATH=/content/llama.cpp/gguf-py python /content/llama.cpp/convert_hf_to_gguf.py /content/merged_model --outfile /content/model-f16.gguf --outtype f16 && \
/content/llama.cpp/build/bin/llama-quantize /content/model-f16.gguf /content/blogenius-qwen-vi-q4_k_m.gguf Q4_K_M && \
ls -lh /content/blogenius-qwen-vi-q4_k_m.gguf
```
> *Mẹo cực nhanh (~15 giây cho model 1.5B):* Nếu không muốn đợi `cmake` build tool nén, chỉ cần chạy đúng 1 dòng chuyển thẳng sang `q8_0` (~1.65 GB, vẫn nhẹ với GPU 4GB VRAM) rồi đổi tên file upload ở Bước A3:
> ```python
> !PYTHONPATH=/content/llama.cpp/gguf-py python /content/llama.cpp/convert_hf_to_gguf.py /content/merged_model --outfile /content/blogenius-qwen-vi-q8_0.gguf --outtype q8_0 && ls -lh /content/blogenius-qwen-vi-q8_0.gguf
> ```

#### Bước A3 — Upload file `.gguf` lên Hugging Face Hub
1. Đăng ký tài khoản miễn phí tại [huggingface.co/join](https://huggingface.co/join), sau đó vào [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) bấm **Create new token**:
   * Tại mục **Token type**, chọn thẳng tab **`Write`** *(hoặc nếu để mặc định `Fine-grained` thì phải bấm chọn nút preset **`↑ Write`** ở hàng **Presets** bên dưới)* $\to$ điền tên token bất kỳ $\to$ nút **Create token** sẽ sáng lên $\to$ bấm tạo và **Copy ngay** chuỗi `hf_...` (chỉ hiển thị 1 lần duy nhất; không commit token này lên Git).
2. Chạy ô Code thứ 3 trên Colab (code tự lấy đúng username từ token vừa `login` — nhớ thay `hf_YOUR_WRITE_TOKEN` và không commit token lên Git):
```python
import os
from huggingface_hub import HfApi, login

login(token="hf_YOUR_WRITE_TOKEN")

api = HfApi()
hf_username = api.whoami()["name"]
HF_REPO_ID = f"{hf_username}/blogenius-qwen-vi-title-gguf"
api.create_repo(repo_id=HF_REPO_ID, repo_type="model", private=False, exist_ok=True)

api.upload_file(
    path_or_fileobj="/content/blogenius-qwen-vi-q4_k_m.gguf",
    path_in_repo="blogenius-qwen-vi-q4_k_m.gguf",
    repo_id=HF_REPO_ID,
)

if "ADAPTER_DIR" in globals():
    readme_file = f"{ADAPTER_DIR}/README.md"
    if os.path.exists(readme_file):
        api.upload_file(
            path_or_fileobj=readme_file,
            path_in_repo="README.md",
            repo_id=HF_REPO_ID,
        )
print("Đã upload thành công tại: https://huggingface.co/" + HF_REPO_ID)
```
> **Sau khi upload xong:** Model GGUF đã được lưu trữ vĩnh viễn trên Hugging Face Hub (tắt tab Colab train cũ thoải mái). Hãy gửi chuỗi tên Repo (**`hf.co/<hf-username>/<repo-name>:Q4_K_M`**) kèm format prompt lúc train cho **người giữ Colab AI Server (Phần B)** để nạp vào `TEAM_MODELS`. Không đẩy Write Token Hugging Face hay trọng số `.gguf` lên GitHub.

---

### Phần B — Dành cho người đứng ra BẬT COLAB AI SERVER dùng chung cho nhóm (Không cần thẻ Visa)

> **Lưu ý bảo mật:** Tên miền ngrok thật và `NGROK_TOKEN` của người bật server **được giữ riêng trong Google Drive cá nhân (`.ipynb`) và chỉ gửi link API qua tin nhắn riêng cho thành viên trong nhóm** — không ghi giá trị thật lên `README.md` hay `.env.example` trên Git.

1. **Lấy Authtoken & Static Domain miễn phí (Làm 1 lần tại [dashboard.ngrok.com](https://dashboard.ngrok.com/), không cần thẻ):**
   * Đăng nhập GitHub/Google $\to$ vào **Your Authtoken** copy Token.
   * Vào **Cloud Edge $\to$ Domains** copy **Static Dev Domain** miễn phí (`*.ngrok-free.dev`) rồi gửi link `<domain>/v1/chat/completions` riêng cho các thành viên điền `.env`.
2. **Tạo 1 file `.ipynb` riêng trên Google Drive (`Runtime` $\to$ `T4 GPU`), dán ô Code sau** *(đã tích hợp bước làm ấm model lên GPU VRAM ngay khi bật, tránh trễ 25s ở request đầu tiên)*:
   ```python
   !pip install -q pyngrok
   !command -v zstd >/dev/null || (apt-get update -qq && apt-get install -y -qq zstd)
   !command -v ollama >/dev/null || curl -fsSL https://ollama.com/install.sh | sh

   import json, os, subprocess, time, urllib.request
   from pyngrok import ngrok

   # Điền giá trị riêng trên máy bạn (KHÔNG đẩy file .ipynb chứa token này lên Git)
   NGROK_TOKEN = "DAN_AUTHTOKEN_NGROK_RIENG"
   NGROK_STATIC_DOMAIN = "ten-mien-ngrok-rieng.ngrok-free.dev"

   TEAM_MODELS = [
       "hf.co/Thanh150204/blogenius-qwen-vi-title-gguf:Q4_K_M",
       # "hf.co/<user1>/<keyword-repo-gguf>:Q4_K_M",
       # "hf.co/<user3>/<autofix-repo-gguf>:Q4_K_M",
   ]

   env = os.environ.copy()
   env["OLLAMA_HOST"] = "127.0.0.1:11434"
   env["OLLAMA_ORIGINS"] = "*"
   env["OLLAMA_MAX_LOADED_MODELS"] = "3"
   env["OLLAMA_KEEP_ALIVE"] = "30m"

   subprocess.Popen(["ollama", "serve"], env=env, stdout=open("/tmp/ollama.log", "w"), stderr=subprocess.STDOUT)
   for _ in range(30):
       try:
           urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=2)
           break
       except Exception:
           time.sleep(1)

   for model_id in TEAM_MODELS:
       print(f"Đang nạp lên Colab GPU: {model_id} ...")
       subprocess.run(["ollama", "pull", model_id], check=True)
       # Nạp sẵn vào VRAM ngay lúc khởi động (~1s cho request đầu tiên từ Backend)
       req = urllib.request.Request(
           "http://127.0.0.1:11434/v1/chat/completions",
           data=json.dumps({"model": model_id, "messages": [{"role": "user", "content": "hi"}], "max_tokens": 1}).encode(),
           headers={"Content-Type": "application/json"},
       )
       urllib.request.urlopen(req, timeout=60).read()

   ngrok.set_auth_token(NGROK_TOKEN)
   ngrok.kill()

   # Rewrite Host header thành localhost:11434 để tránh lỗi 403 của Ollama
   traffic_policy = {
       "on_http_request": [
           {"actions": [{"type": "add-headers", "config": {"headers": {"host": "localhost:11434"}}}]}
       ]
   }

   tunnel = ngrok.connect(
       addr="11434",
       url=f"https://{NGROK_STATIC_DOMAIN}",
       traffic_policy=traffic_policy,
   )
   print("Link API cố định đã sẵn sàng:", f"{tunnel.public_url}/v1/chat/completions")

   while True:
       time.sleep(60)
   ```

---

### Phần C — Dành cho người CHỈ CẦN SỬ DỤNG / CHẠY DỰ ÁN (0 MB model về máy)

Bạn **không cần tạo tài khoản Hugging Face, không cần cài Ollama, không cần mở Colab**:
1. Chạy `git pull`, `yarn install` và bật MongoDB theo **Mục 2**.
2. Copy `web/backend/.env.example` thành `web/backend/.env`.
3. **Liên hệ thành viên giữ server để nhận riêng Link API + Key** rồi dán 1 lần vào `web/backend/.env`:
   ```env
   # Xin giá trị thật gửi riêng trong nhóm (tuyệt đối không commit .env lên Git)
   AI_TITLE_API_URL=https://<ten-mien-do-nhom-gui-rieng>.ngrok-free.dev/v1/chat/completions
   AI_TITLE_MODEL=hf.co/Thanh150204/blogenius-qwen-vi-title-gguf:Q4_K_M
   FINE_TUNED_TIMEOUT_MS=45000
   ```
4. Chạy `yarn dev`:
   * Nếu Colab Server đang bật: chức năng **Generate title** (`AiGeneratorSetupView`) và **Improve with AI** (`ScratchSidebarPostSettings`) sẽ gọi trực tiếp vào model fine-tuned của nhóm (`source: "finetuned-qwen-qlora"`).
   * Nếu Colab Server chưa bật: Backend **tự động chuyển sang Cloud Fallback** (`GEMINI_API_KEY` / `DEEPSEEK_API_KEY` / `QWEN_API_KEY` / `OPENAI_API_KEY`) để bạn vẫn phát triển giao diện bình thường không bị lỗi.

*(Tùy chọn nâng cao nếu có thẻ tín dụng hợp lệ với Stripe: dùng [modal_ai_server.py](file:///d:/blog-genius/web/backend/modal_ai_server.py) theo lệnh `python -m modal deploy web/backend/modal_ai_server.py`).*

---

## 4. Danh sách API hiện có trong Backend & Hiện trạng tích hợp

| Nhóm API | Route đã hoạt động trong mã nguồn | Ghi chú |
| :--- | :--- | :--- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login` | Đăng nhập độc lập (`bcryptjs` + JWT) |
| **Blogs** | `GET /api/blogs`, `GET /api/blogs/:id`, `POST /api/blogs`, `PUT /api/blogs/:id`, `DELETE /api/blogs/:id` | Yêu cầu `verifyShopifySession` (`Bearer` hoặc `DEV_SHOP_DOMAIN`) |
| **Shopify Shop** | `GET /api/shop/current`, `GET /api/shop/products`, `GET /api/shop/blogs`, `GET /api/shop/authors` | GraphQL Admin API `2024-10` (có Mock Fallback khi dev) |
| **AI Services** | `POST /api/ai/validate-key`, `POST /api/ai/generate-title`, `POST /api/ai/generate-outline`, `POST /api/ai/generate-article`, `POST /api/ai/generate-featured-image` | **Đã tích hợp đủ:** `generate-title` ưu tiên gọi Model Fine-tuned (`titleGeneration.service.js`) + tự Fallback Cloud LLM (`Gemini` / `DeepSeek` / `Qwen` / `OpenAI`) + nối UI *Generate title* & *Improve with AI* |
| **AI Keyword / Auto-Fix** *(Mở rộng)* | Đợi thành viên 1 & 3 đẩy GGUF lên Hugging Face | Thêm repo vào `TEAM_MODELS` trên Colab (dùng chung 1 link API cố định) |
