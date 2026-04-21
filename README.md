# VSS Intelligence Platform

Nền tảng Tìm kiếm và Tóm tắt Video thông minh (Video Search and Summarization) được xây dựng dựa trên kiến trúc **NVIDIA AI Blueprints**. Dự án cung cấp một giao diện tương tác nâng cao cho phép người dùng "trò chuyện" với video, tự động trích xuất nội dung, tìm kiếm thông tin và xuất báo cáo thông minh — không yêu cầu hạ tầng GPU cục bộ nhờ **Standalone Cloud Mode**.

---

## 🌟 Tính năng chính

| Tính năng | Mô tả |
|---|---|
| 🤖 **Video QA** | Đặt câu hỏi về video, nhận câu trả lời streaming kèm timestamps chính xác |
| 📝 **Tóm tắt (Summarize)** | Tự động tổng hợp nội dung, trích xuất timeline sự kiện có cấu trúc |
| 📊 **Báo cáo (Report)** | Tạo báo cáo phân tích chuyên nghiệp (Markdown hoặc PDF) |
| 🔍 **Tìm kiếm ngữ nghĩa** | Truy vấn video bằng ngôn ngữ tự nhiên, tìm đúng cảnh quay và mốc thời gian |
| 📤 **Ingest Video** | Upload file MP4 hoặc đăng ký từ URL/RTSP stream |
| ☁️ **Standalone Cloud Mode** | Bypass Docker/GPU nội bộ, gọi thẳng NVIDIA NIM Cloud API |

---

## 🏗️ Kiến trúc Hệ thống

```
[Frontend :3000] → [API Bridge :8080] → [VSS Agent :8000] → [VLM/LLM NIMs]
                                      ↘ [VST :30888]
```

| Layer | Công nghệ |
|---|---|
| **Frontend** | Next.js 15, React 19, TypeScript, TailwindCSS, Radix UI, Framer Motion |
| **API Bridge** | FastAPI (Python), Uvicorn, `sse_starlette` (Streaming SSE) |
| **AI Models** | NVIDIA NIM — `meta/llama-3.1-70b-instruct`, Cosmos VLM, Nemotron |
| **Schema Validation** | Pydantic v2 |
| **Logging** | `structlog` (JSON production / Console dev mode) |

---

## 🚀 Cài đặt nhanh (Quick Start)

### Yêu cầu
- Python 3.9+, Node.js 18+
- [NVIDIA API Key](https://build.nvidia.com/) (bắt buộc cho Standalone Mode)

### 1. Cấu hình `.env`
```env
NVIDIA_API_KEY=nvapi-your-key-here
STANDALONE_MODE=True
```

### 2. Chạy Backend
```bash
cd api-bridge
pip install -e .
python main.py
# → http://localhost:8080
# → http://localhost:8080/docs  (Swagger UI)
```

### 3. Chạy Frontend
```bash
cd frontend
npm install
npm run dev
# → http://localhost:3000
```

---

## 📡 API Reference

Base URL: `http://localhost:8080`

---

### 🔴 Health

#### `GET /health`
Kiểm tra trạng thái hoạt động của API Bridge và các services phụ thuộc.

**Response `200 OK`:**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "services": [
    { "name": "vss-agent-cloud", "status": "healthy", "latency_ms": 1.0 }
  ],
  "timestamp": "2026-04-21T07:00:00Z"
}
```

#### `GET /`
Thông tin root endpoint và links tới Docs.

---

### 📹 Videos — Quản lý danh sách video

#### `GET /api/videos`
Lấy danh sách tất cả video đã được ingest.

**Response `200 OK`:**
```json
{
  "videos": [
    {
      "sensor_id": "mock-sensor-abc123",
      "name": "match_highlights.mp4",
      "status": "ready",
      "duration_seconds": 120,
      "file_size_bytes": 104857600,
      "thumbnail_url": "http://localhost:8080/static/thumbnails/...",
      "stream_url": "http://localhost:8080/static/videos/match_highlights.mp4"
    }
  ],
  "total": 1
}
```

#### `GET /api/videos/{video_id}`
Lấy thông tin chi tiết của một video theo `sensor_id`.

**Path params:** `video_id` — sensor ID trả về sau khi ingest.

**Response `200 OK`:** Object `VideoInfo` (cấu trúc như trên).
**Response `404`:** Video không tồn tại.

#### `DELETE /api/videos/{video_id}`
Xóa video và tất cả dữ liệu liên quan.

**Response `200 OK`:**
```json
{ "message": "Video abc123 deleted successfully" }
```

---

### 📤 Ingest — Upload và đăng ký video

#### `POST /api/ingest`
Upload file video (multipart form-data) và bắt đầu pipeline xử lý nền.

**Request:** `multipart/form-data`
| Field | Type | Bắt buộc | Mô tả |
|---|---|---|---|
| `file` | `File` | ✅ | File video (MP4,...) |
| `name` | `string` | ✅ | Tên hiển thị của video |
| `description` | `string` | ❌ | Mô tả thêm |

**Response `200 OK`:**
```json
{ "job_id": "f8a460ef-...", "message": "Upload started" }
```
> Dùng `job_id` này để theo dõi tiến trình qua SSE endpoint bên dưới.

**Pipeline xử lý nền (Background Task):**
1. Upload file lên storage cục bộ (`static/videos/`)
2. Đăng ký `sensor_id` mô phỏng
3. Cập nhật progress từ 10% → 100%
4. Thêm video vào danh sách global `MOCK_VIDEOS`

---

#### `POST /api/ingest/url`
Ingest video từ URL bên ngoài (HTTP/RTSP stream) mà không cần upload file.

**Query params:**
| Param | Type | Bắt buộc | Mô tả |
|---|---|---|---|
| `source_url` | `string` | ✅ | URL của video (HTTP/RTSP) |
| `name` | `string` | ✅ | Tên hiển thị |
| `description` | `string` | ❌ | Mô tả thêm |

**Response `200 OK`:**
```json
{ "job_id": "...", "message": "URL ingest started" }
```

---

#### `GET /api/ingest/{job_id}/status` *(SSE Stream)*
Stream real-time tiến trình của ingest job. Frontend lắng nghe event này để cập nhật progress bar.

**SSE Events:**

| Event | Data |
|---|---|
| `status` | `IngestJobStatus` object (JSON) |
| `done` | `{ "job_id": "..." }` |
| `error` | `{ "error": "..." }` |

**`IngestJobStatus` schema:**
```json
{
  "job_id": "f8a460ef-...",
  "sensor_id": "mock-sensor-f8a460ef-...",
  "status": "completed",
  "progress_percent": 100.0,
  "message": "Video ingested in Standalone Mode.",
  "created_at": "...",
  "completed_at": "...",
  "error": null
}
```

**`status` enum values:** `pending` → `uploading` → `processing` → `completed` / `failed`

**Timeout:** 5 phút (300 polls × 1 giây/poll).

---

#### `GET /api/ingest/{job_id}`
Lấy trạng thái job một lần (không streaming, dùng polling thủ công).

---

### 💬 Chat — Trò chuyện với video (SSE Stream)

#### `POST /api/chat`
Gửi câu hỏi/lệnh cho AI về nội dung video và nhận phản hồi dạng streaming.

**Request body (JSON):**
```json
{
  "video_id": "mock-sensor-abc123",
  "message": "Ai ghi bàn thắng trong trận đấu này?",
  "conversation_id": "optional-uuid-to-resume-session",
  "history": [],
  "action": "summarize",
  "action_params": { "query": "bàn thắng đẹp nhất" }
}
```

| Field | Type | Mô tả |
|---|---|---|
| `video_id` | `string` | **Bắt buộc.** sensor_id của video |
| `message` | `string` | **Bắt buộc.** Câu hỏi hoặc nội dung nhắn |
| `conversation_id` | `string?` | UUID để tiếp tục hội thoại cũ. Tự tạo mới nếu bỏ trống. |
| `action` | `string?` | Quick action: `summarize` \| `generate_report` \| `search` |
| `action_params` | `object?` | Params bổ sung cho action (VD: `{"query": "..."}`) |

**SSE Events trả về:**

| Event | Data | Mô tả |
|---|---|---|
| `start` | `{ "conversation_id": "..." }` | Khai báo session ID |
| `delta` | `{ "text": "..." }` | Từng mảnh text AI sinh ra |
| `metadata` | `{ "timestamps": [...] }` | Danh sách timestamps trích xuất từ response |
| `done` | `{ "conversation_id": "..." }` | Kết thúc stream |
| `error` | `{ "error": "..." }` | Lỗi |

**`timestamps` metadata schema:**
```json
[
  {
    "seconds": 80,
    "display": "01:20",
    "context": "[01:20] A goal is scored by the home team, crowd cheers."
  }
]
```
> Frontend dùng `seconds` để tua video player đến đúng thời điểm.

**Lịch sử hội thoại:** Hệ thống lưu **in-memory** tối đa 20 messages cuối cho mỗi `conversation_id`.

---

#### `GET /api/chat/history/{conversation_id}`
Lấy toàn bộ lịch sử hội thoại của một session.

**Response `200 OK`:**
```json
{
  "conversation_id": "...",
  "messages": [
    { "role": "user", "content": "...", "timestamp": "..." },
    { "role": "assistant", "content": "...", "timestamp": "..." }
  ],
  "total": 2
}
```

---

#### `DELETE /api/chat/history/{conversation_id}`
Xóa lịch sử hội thoại (bắt đầu cuộc trò chuyện mới).

---

### 📝 Summarize — Tóm tắt video

#### `POST /api/summarize/{video_id}`
Phân tích toàn bộ video và trả về bản tóm tắt có cấu trúc.

> Kết quả được **cache in-memory**. Lần gọi sau với cùng `video_id` sẽ trả về ngay lập tức.

**Response `200 OK` — `SummaryResponse`:**
```json
{
  "video_id": "mock-sensor-abc123",
  "executive_summary": "Đoạn video ghi lại các khoảnh khắc nổi bật...",
  "timeline_events": [
    {
      "timestamp_seconds": 80.0,
      "timestamp_display": "01:20",
      "title": "A goal is scored by the home team",
      "description": "A goal is scored by the home team, crowd cheers.",
      "severity": "info",
      "thumbnail_url": null,
      "clip_url": null
    }
  ],
  "full_text": "...(toàn bộ raw markdown từ AI)...",
  "generated_at": "..."
}
```

**`severity` tự động phân loại từ keywords:**
- `info` — mặc định
- `warning` — phát hiện: `alert`, `warning`, `caution`, `cảnh báo`
- `critical` — phát hiện: `emergency`, `critical`, `error`, `nguy hiểm`

---

#### `DELETE /api/summarize/{video_id}/cache`
Xóa cache tóm tắt để force AI phân tích lại từ đầu.

---

### 📊 Report — Tạo báo cáo phân tích

#### `POST /api/report`
Tạo báo cáo phân tích chuyên nghiệp từ nội dung video.

**Request body (JSON):**
```json
{
  "video_id": "mock-sensor-abc123",
  "title": "Báo cáo Trận PSG vs OL",
  "format": "markdown",
  "include_snapshots": true,
  "custom_sections": ["Phân tích chiến thuật", "Điểm nhấn của từng cầu thủ"]
}
```

| Field | Type | Mô tả |
|---|---|---|
| `video_id` | `string` | **Bắt buộc** |
| `title` | `string?` | Tiêu đề báo cáo |
| `format` | `"markdown"` \| `"pdf"` | Định dạng output (mặc định: `markdown`) |
| `include_snapshots` | `bool` | Có đính kèm ảnh không (mặc định: `true`) |
| `custom_sections` | `string[]?` | Danh sách mục bổ sung tùy chỉnh |

**Response `200 OK` — `ReportResponse`:**
```json
{
  "report_id": "uuid-...",
  "video_id": "mock-sensor-...",
  "format": "markdown",
  "content": "# Báo cáo...\n\n## Tổng quan...",
  "download_url": null,
  "generated_at": "..."
}
```
> Nếu `format=pdf`, trường `download_url` sẽ trỏ đến `/static/reports/{report_id}.pdf` (yêu cầu `weasyprint` cài đặt sẵn; fallback sang Markdown nếu không có).

---

#### `GET /api/report/{report_id}`
Lấy lại báo cáo đã tạo theo ID.

#### `GET /api/report/{report_id}/download`
Download báo cáo dưới dạng file `.md` (Markdown attachment).

---

### 🔍 Search — Tìm kiếm ngữ nghĩa

#### `POST /api/search`
Tìm kiếm các khoảnh khắc cụ thể trong video bằng ngôn ngữ tự nhiên.

**Request body (JSON):**
```json
{
  "query": "cầu thủ ghi bàn thắng",
  "video_ids": ["mock-sensor-abc123"],
  "max_results": 10,
  "min_similarity": 0.7
}
```

| Field | Type | Mô tả |
|---|---|---|
| `query` | `string` | **Bắt buộc.** Truy vấn ngôn ngữ tự nhiên |
| `video_ids` | `string[]?` | Giới hạn tìm kiếm trong các video cụ thể. `null` = tìm tất cả |
| `max_results` | `int` | Số kết quả tối đa (1–50, mặc định: 10) |
| `min_similarity` | `float` | Ngưỡng độ tương đồng tối thiểu (0.0–1.0, mặc định: 0.7) |

**Response `200 OK` — `SearchResponse`:**
```json
{
  "results": [
    {
      "video_id": "mock-sensor-...",
      "video_name": "PSG vs OL",
      "timestamp_seconds": 80.0,
      "timestamp_display": "01:20",
      "description": "A goal is scored by the home team, crowd cheers.",
      "similarity_score": 0.92,
      "thumbnail_url": null,
      "clip_url": null
    }
  ],
  "total": 1,
  "query": "cầu thủ ghi bàn thắng"
}
```

---

## ⚙️ Biến môi trường

| Biến | Bắt buộc | Mặc định | Mô tả |
|---|---|---|---|
| `NVIDIA_API_KEY` | ✅ | `` | API Key từ [build.nvidia.com](https://build.nvidia.com) |
| `STANDALONE_MODE` | ❌ | `True` | `True` = bypass VSS/VST Docker, dùng NVIDIA Cloud |
| `VSS_AGENT_BASE_URL` | ❌ | `http://localhost:8000` | URL của VSS Agent (chế độ Docker) |
| `VST_BASE_URL` | ❌ | `http://localhost:30888` | URL của VST service (chế độ Docker) |
| `CORS_ORIGINS` | ❌ | `http://localhost:3000,...` | Danh sách origins cho phép (phân cách bằng dấu phẩy) |
| `API_BRIDGE_PORT` | ❌ | `8080` | Port chạy API Bridge |
| `DEBUG` | ❌ | `False` | Bật log dạng Console thay vì JSON |

---

## 📁 Cấu trúc thư mục

```
demo_du_an/
├── .env                        # Biến môi trường (API Key,...)
├── .env.example                # Mẫu cấu hình
├── README.md                   # Tài liệu này
├── DEPLOY.md                   # Hướng dẫn deploy chi tiết (Docker, Production)
├── docker-compose.override.yml # Docker Compose cho API Bridge + Frontend
│
├── api-bridge/                 # Backend FastAPI
│   ├── main.py                 # Entry point, app config, routers
│   ├── pyproject.toml          # Python dependencies
│   ├── models/
│   │   └── schemas.py          # Pydantic schemas (request/response)
│   ├── routers/
│   │   ├── videos.py           # GET/DELETE /api/videos
│   │   ├── ingest.py           # POST /api/ingest, SSE status stream
│   │   ├── chat.py             # POST /api/chat (SSE), history CRUD
│   │   ├── summarize.py        # POST /api/summarize, cache management
│   │   ├── report.py           # POST /api/report, download
│   │   └── search.py           # POST /api/search
│   ├── services/
│   │   ├── vss_agent_client.py # HTTP client gọi VSS Agent
│   │   └── vst_client.py       # HTTP client gọi VST
│   ├── prompts/
│   │   └── system_prompt.py    # System prompts cho LLM
│   └── static/                 # Thư mục file tĩnh
│       ├── videos/             # Video files đã upload
│       ├── thumbnails/         # Thumbnails
│       └── reports/            # File báo cáo PDF/MD
│
└── frontend/                   # Next.js 15 UI
    ├── src/
    └── ...
```

---

## 📚 Tài liệu liên quan

- [Hướng dẫn Deploy chi tiết](./DEPLOY.md) — Docker, Production, Troubleshooting
- [NVIDIA VSS Blueprint Docs](https://docs.nvidia.com/vss/)
- [NVIDIA NIM API](https://build.nvidia.com/)
- [Swagger UI](http://localhost:8080/docs) — Interactive API explorer (khi chạy local)
