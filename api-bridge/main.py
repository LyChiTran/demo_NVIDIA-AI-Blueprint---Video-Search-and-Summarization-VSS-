"""
FastAPI Application Entry Point — VSS API Bridge

Khởi tạo app, đăng ký routers, cấu hình CORS,
và quản lý lifecycle của HTTP clients.
"""
from __future__ import annotations

import os
import structlog
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic_settings import BaseSettings, SettingsConfigDict

# ─── Settings ────────────────────────────────────────────────────────────────

class Settings(BaseSettings):
    """
    Cấu hình từ biến môi trường.
    Mặc định đọc từ .env file trong thư mục hiện tại.
    """
    model_config = SettingsConfigDict(
        env_file="../.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Standalone Cloud Mode (Bypass local Docker)
    standalone_mode: bool = True
    nvidia_api_key: str = ""

    # VSS Agent
    vss_agent_base_url: str = "http://localhost:8000"

    # VST
    vst_base_url: str = "http://localhost:30888"

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # API Bridge
    api_bridge_port: int = 8080
    debug: bool = False

    # Webhook (tùy chọn)
    webhook_url: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",")]


settings = Settings()

# ─── Logging ─────────────────────────────────────────────────────────────────

structlog.configure(
    processors=[
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.dev.ConsoleRenderer() if settings.debug else structlog.processors.JSONRenderer(),
    ]
)
logger = structlog.get_logger(__name__)

# ─── Shared Clients ──────────────────────────────────────────────────────────
# Dùng module-level để share giữa các routers

from services.vss_agent_client import VSSAgentClient
from services.vst_client import VSTClient

vss_client = VSSAgentClient(base_url=settings.vss_agent_base_url)
vst_client = VSTClient(base_url=settings.vst_base_url)

# ─── App Lifecycle ───────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Startup và shutdown logic."""
    logger.info(
        "vss_bridge.startup",
        standalone_mode=settings.standalone_mode,
        vss_agent_url=settings.vss_agent_base_url,
        vst_url=settings.vst_base_url,
    )
    # Store clients in app state cho routers access
    app.state.vss = vss_client
    app.state.vst = vst_client
    app.state.settings = settings

    # Cấu hình webhook
    from services import webhook_service
    webhook_service.configure(settings.webhook_url or None)

    yield  # App is running

    # Cleanup
    await vss_client.close()
    logger.info("vss_bridge.shutdown")

# ─── FastAPI App ─────────────────────────────────────────────────────────────

app = FastAPI(
    title="VSS Intelligence Platform — API Bridge",
    description=(
        "API Bridge giữa custom frontend và NVIDIA VSS Blueprint.\n\n"
        "Docs: https://docs.nvidia.com/vss/3.1.0/"
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ─── Middleware ───────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(GZipMiddleware, minimum_size=1000)

# ─── Static Files ────────────────────────────────────────────────────────────
# Thư mục lưu thumbnails, clips tạm thời
os.makedirs("static/thumbnails", exist_ok=True)
os.makedirs("static/reports", exist_ok=True)
os.makedirs("static/videos", exist_ok=True)
os.makedirs("static/clips", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

# ─── Routers ─────────────────────────────────────────────────────────────────

from routers import videos, ingest, chat, summarize, report, search, clips, alerts, analytics

app.include_router(videos.router, prefix="/api/videos", tags=["Videos"])
app.include_router(ingest.router, prefix="/api/ingest", tags=["Ingest"])
app.include_router(chat.router, prefix="/api/chat", tags=["Chat"])
app.include_router(summarize.router, prefix="/api/summarize", tags=["Summarize"])
app.include_router(report.router, prefix="/api/report", tags=["Report"])
app.include_router(search.router, prefix="/api/search", tags=["Search"])
app.include_router(clips.router, prefix="/api/clips", tags=["Clips"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])

# ─── Health Endpoint ──────────────────────────────────────────────────────────

from models.schemas import HealthResponse, ServiceStatus

@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    """
    Kiểm tra trạng thái của API Bridge và các services phụ thuộc.
    """
    if settings.standalone_mode:
        return HealthResponse(
            status="healthy", 
            services=[
                ServiceStatus(name="vss-agent-cloud", status="healthy", latency_ms=1.0),
                ServiceStatus(name="vst-mock", status="healthy", latency_ms=1.0)
            ]
        )

    services: list[ServiceStatus] = []

    # Check VSS Agent
    import time
    t0 = time.monotonic()
    try:
        await vss_client.health()
        vss_latency = (time.monotonic() - t0) * 1000
        services.append(ServiceStatus(
            name="vss-agent",
            status="healthy",
            latency_ms=round(vss_latency, 1),
        ))
    except Exception as e:
        services.append(ServiceStatus(
            name="vss-agent",
            status="down",
            message=str(e),
        ))

    # Check VST
    t0 = time.monotonic()
    try:
        await vst_client.health()
        vst_latency = (time.monotonic() - t0) * 1000
        services.append(ServiceStatus(
            name="vst",
            status="healthy",
            latency_ms=round(vst_latency, 1),
        ))
    except Exception as e:
        services.append(ServiceStatus(
            name="vst",
            status="down",
            message=str(e),
        ))

    overall = (
        "healthy"
        if all(s.status == "healthy" for s in services)
        else "degraded"
    )

    return HealthResponse(status=overall, services=services)


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": "VSS Intelligence Platform API Bridge",
        "docs": "/docs",
        "health": "/health",
    }


# ─── Entry Point ─────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.api_bridge_port,
        reload=settings.debug,
        log_level="debug" if settings.debug else "info",
    )
