# Hướng dẫn Deploy VSS Intelligence Platform

## Tổng quan kiến trúc

```
[Frontend :3000] → [API Bridge :8080] → [VSS Agent :8000] → [VLM/LLM NIMs]
                                      ↘ [VST :30888] ────────────────────────
```

---

## Bước 1: Chuẩn bị NVIDIA API Key

```bash
# Lấy API key từ https://build.nvidia.com/
# Hoặc từ NGC: https://org.ngc.nvidia.com/setup/api-keys

export NVIDIA_API_KEY="nvapi-xxxxxxxxxxxx"
export NGC_CLI_API_KEY="xxxxxxxxxxxx"
```

---

## Bước 2: Clone và cấu hình VSS Core

```bash
# Clone NVIDIA VSS Blueprint
git clone https://github.com/NVIDIA-AI-Blueprints/video-search-and-summarization.git vss-core
cd vss-core

# Copy env file
cp deployments/developer-workflow/dev-profile-base/.env .env.core

# Chỉnh sửa .env.core
# Điền: HOST_IP, NVIDIA_API_KEY, NGC_CLI_API_KEY
nano .env.core
```

---

## Bước 3: Khởi động VSS Core (Docker Compose)

### Option A: Brev Launchable (Cloud — Dễ nhất)
```bash
# Chạy notebook deploy_vss_launchable.ipynb trên Brev
# Docs: https://docs.nvidia.com/vss/3.1.0/cloud-brev.html
```

### Option B: Docker Compose (Local/Bare metal)
```bash
# Yêu cầu: Ubuntu 22.04+, NVIDIA Driver 580+, Docker 27+
# GPU: Khuyến nghị 2x RTX 6000 hoặc A100 80GB

# Tải NIM containers
cd vss-core
source .env.core
export HOST_IP=$(hostname -I | awk '{print $1}')

# Chạy dev-profile-base (VLM + LLM + VST + Agent)
docker compose --env-file .env.core \
  -f deployments/developer-workflow/dev-profile-base/compose.yml \
  up -d

# Kiểm tra services
docker compose ps
curl http://localhost:8000/health  # VSS Agent
curl http://localhost:30888/health # VST
```

---

## Bước 4: Cấu hình và chạy Custom Stack

```bash
# Clone project custom này
cd ..
git clone <your-repo> vss-custom
cd vss-custom

# Copy và chỉnh sửa .env
cp .env.example .env
nano .env

# Điền:
# HOST_IP=<IP của máy chạy VSS core>
# VSS_AGENT_BASE_URL=http://<HOST_IP>:8000
# VST_BASE_URL=http://<HOST_IP>:30888
# NVIDIA_API_KEY=nvapi-xxx
```

---

## Bước 5: Chạy API Bridge (Development)

```bash
cd api-bridge

# Install dependencies
pip install -e .
# Hoặc dùng uv:
# uv venv && uv sync

# Chạy
python main.py

# Kiểm tra
curl http://localhost:8080/health
curl http://localhost:8080/docs  # Swagger UI
```

---

## Bước 6: Chạy Frontend (Development)

```bash
cd frontend

# Install dependencies
npm install

# Chạy dev server
npm run dev

# Mở trình duyệt: http://localhost:3000
```

---

## Bước 7: Production Deploy (Docker)

```bash
# Từ thư mục gốc vss-custom/

# Build và chạy tất cả services
docker compose -f docker-compose.override.yml up -d --build

# Logs
docker compose logs -f vss-api-bridge
docker compose logs -f vss-frontend
```

---

## Troubleshooting

### VSS Agent không phản hồi
```bash
# Kiểm tra agent logs
docker logs vss-agent

# Thử curl trực tiếp
curl -X POST http://localhost:8000/generate \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"hello"}]}'
```

### Frontend không kết nối được API Bridge
```bash
# Kiểm tra CORS và URL
# Trong .env của frontend: NEXT_PUBLIC_API_BASE_URL=http://localhost:8080

# Test API Bridge
curl http://localhost:8080/api/videos
```

### Video không ingest được
```bash
# Kiểm tra VST storage
curl http://localhost:30888/api/sensors

# Kiểm tra disk space
df -h
```

---

## Environment Variables Reference

| Variable | Bắt buộc | Mô tả |
|----------|----------|-------|
| `NVIDIA_API_KEY` | Có | Key từ build.nvidia.com |
| `NGC_CLI_API_KEY` | Có (local NIM) | Key từ NGC |
| `HOST_IP` | Có | IP của máy chủ |
| `VSS_AGENT_BASE_URL` | Có | URL VSS Agent |
| `VST_BASE_URL` | Có | URL VST |
| `CORS_ORIGINS` | Không | Danh sách origin cho CORS |
| `NEXT_PUBLIC_API_BASE_URL` | Không | URL API cho frontend |

---

## Profiles VSS Agent

| Profile | Tính năng | GPU yêu cầu |
|---------|-----------|-------------|
| `dev-profile-base` | VQA + Report | 2x A100 40GB |
| `dev-profile-search` | Search + RAG | 2x A100 40GB |
| `dev-profile-lvs` | Long Video Summary | 4x A100 40GB |
| `dev-profile-alerts` | Alert Detection | 2x A100 40GB |

---

## API Endpoints

| Endpoint | Method | Mô tả |
|----------|--------|-------|
| `/api/videos` | GET | Danh sách videos |
| `/api/ingest` | POST | Upload video |
| `/api/ingest/{job_id}/status` | GET | SSE progress |
| `/api/chat` | POST | SSE chat stream |
| `/api/summarize/{video_id}` | POST | Tóm tắt video |
| `/api/report` | POST | Tạo báo cáo |
| `/api/search` | POST | Tìm kiếm video |
| `/health` | GET | Health check |
| `/docs` | GET | Swagger UI |
