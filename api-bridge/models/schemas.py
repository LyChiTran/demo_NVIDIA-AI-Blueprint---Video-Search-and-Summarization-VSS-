"""
Pydantic schemas cho VSS API Bridge.
Định nghĩa request/response models cho tất cả các endpoints.
"""
from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Optional
from pydantic import BaseModel, Field


# ─── Enums ───────────────────────────────────────────────────────────────────

class IngestStatus(str, Enum):
    PENDING = "pending"
    UPLOADING = "uploading"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class MessageRole(str, Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"


class ReportFormat(str, Enum):
    MARKDOWN = "markdown"
    PDF = "pdf"


# ─── Video Models ─────────────────────────────────────────────────────────────

class VideoInfo(BaseModel):
    """Thông tin về một video đã được đăng ký trong VST."""
    sensor_id: str
    name: str
    status: str  # "active", "ingested", "processing"
    duration_seconds: Optional[float] = None
    file_size_bytes: Optional[int] = None
    created_at: Optional[datetime] = None
    thumbnail_url: Optional[str] = None
    stream_url: Optional[str] = None


class VideoListResponse(BaseModel):
    videos: list[VideoInfo]
    total: int


# ─── Ingest Models ────────────────────────────────────────────────────────────

class IngestRequest(BaseModel):
    """Request để ingest một video file/URL."""
    name: str = Field(..., description="Tên hiển thị của video")
    source_url: Optional[str] = Field(None, description="URL của video (nếu không upload file)")
    description: Optional[str] = None
    language: str = Field("vi", description="Ngôn ngữ trong video (vi/en)")


class IngestJobStatus(BaseModel):
    """Trạng thái của một ingest job."""
    job_id: str
    sensor_id: Optional[str] = None
    status: IngestStatus
    progress_percent: float = Field(0.0, ge=0.0, le=100.0)
    message: str = ""
    created_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
    error: Optional[str] = None


# ─── Chat Models ──────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    """Một tin nhắn trong cuộc hội thoại."""
    role: MessageRole
    content: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    metadata: Optional[dict[str, Any]] = None  # timestamps, clips, etc.


class ChatRequest(BaseModel):
    """Request gửi tin nhắn đến VSS Agent."""
    video_id: str = Field(..., description="sensor_id của video trong VST")
    message: str = Field(..., description="Câu hỏi hoặc lệnh của người dùng")
    conversation_id: Optional[str] = None
    history: list[ChatMessage] = Field(default_factory=list)
    # Quick action triggers
    action: Optional[str] = Field(
        None,
        description="Quick action: 'summarize' | 'generate_report' | 'search'",
    )
    action_params: Optional[dict[str, Any]] = None


class ChatStreamEvent(BaseModel):
    """Event trong SSE stream của chat."""
    event: str  # "delta" | "done" | "error" | "tool_call"
    data: str
    metadata: Optional[dict[str, Any]] = None


# ─── Summary Models ───────────────────────────────────────────────────────────

class TimelineEvent(BaseModel):
    """Một sự kiện trong timeline tóm tắt video."""
    timestamp_seconds: float
    timestamp_display: str  # "HH:MM:SS"
    title: str
    description: str
    severity: Optional[str] = None  # "info" | "warning" | "critical"
    thumbnail_url: Optional[str] = None
    clip_url: Optional[str] = None


class SummaryResponse(BaseModel):
    """Kết quả tóm tắt video."""
    video_id: str
    executive_summary: str
    timeline_events: list[TimelineEvent]
    full_text: str  # Markdown full response
    generated_at: datetime = Field(default_factory=datetime.utcnow)


# ─── Report Models ────────────────────────────────────────────────────────────

class ReportRequest(BaseModel):
    """Request tạo report."""
    video_id: str
    title: Optional[str] = None
    format: ReportFormat = ReportFormat.MARKDOWN
    include_snapshots: bool = True
    custom_sections: Optional[list[str]] = None


class ReportResponse(BaseModel):
    """Kết quả tạo report."""
    report_id: str
    video_id: str
    format: ReportFormat
    content: Optional[str] = None  # Markdown content (nếu format=markdown)
    download_url: Optional[str] = None  # URL tải PDF
    generated_at: datetime = Field(default_factory=datetime.utcnow)


# ─── Search Models ────────────────────────────────────────────────────────────

class SearchRequest(BaseModel):
    """Request tìm kiếm trong video."""
    query: str = Field(..., description="Natural language search query")
    video_ids: Optional[list[str]] = None  # None = search tất cả videos
    max_results: int = Field(10, ge=1, le=50)
    min_similarity: float = Field(0.7, ge=0.0, le=1.0)


class SearchResult(BaseModel):
    """Một kết quả tìm kiếm."""
    video_id: str
    video_name: str
    timestamp_seconds: float
    timestamp_display: str
    description: str
    similarity_score: float
    thumbnail_url: Optional[str] = None
    clip_url: Optional[str] = None


class SearchResponse(BaseModel):
    results: list[SearchResult]
    total: int
    query: str


# ─── Clip Models ─────────────────────────────────────────────────────────────

class ClipRequest(BaseModel):
    """Request lấy clip từ video."""
    video_id: str
    start_seconds: float
    end_seconds: float
    format: str = "mp4"


class ClipResponse(BaseModel):
    clip_id: str
    video_id: str
    start_seconds: float
    end_seconds: float
    duration_seconds: float
    download_url: str
    thumbnail_url: Optional[str] = None
    file_size_bytes: Optional[int] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


# ─── Alert Models ─────────────────────────────────────────────────────────────

class AlertSeverity(str, Enum):
    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


class AlertItem(BaseModel):
    """Một sự kiện bất thường được phát hiện."""
    alert_id: str
    video_id: str
    timestamp_seconds: float
    timestamp_display: str
    title: str
    description: str
    severity: AlertSeverity = AlertSeverity.INFO
    confidence: str = "MEDIUM"  # HIGH | MEDIUM | LOW
    thumbnail_url: Optional[str] = None
    clip_url: Optional[str] = None


class AlertResponse(BaseModel):
    """Kết quả phân tích alert cho một video."""
    video_id: str
    alerts: list[AlertItem]
    total: int
    critical_count: int = 0
    warning_count: int = 0
    info_count: int = 0
    analyzed_at: datetime = Field(default_factory=datetime.utcnow)


# ─── Analytics Models ─────────────────────────────────────────────────────────

class ActivityType(str, Enum):
    INGEST = "ingest"
    CHAT = "chat"
    REPORT = "report"
    SEARCH = "search"
    ALERT = "alert"
    CLIP = "clip"


class ActivityItem(BaseModel):
    """Một hoạt động trong lịch sử hệ thống."""
    activity_id: str
    activity_type: ActivityType
    description: str
    video_id: Optional[str] = None
    metadata: Optional[dict[str, Any]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


class AnalyticsOverview(BaseModel):
    """Tổng quan thống kê toàn hệ thống."""
    total_videos: int = 0
    total_duration_seconds: float = 0.0
    total_reports: int = 0
    total_chats: int = 0
    total_searches: int = 0
    total_alerts: int = 0
    total_clips: int = 0
    recent_activities: list[ActivityItem] = Field(default_factory=list)
    generated_at: datetime = Field(default_factory=datetime.utcnow)


# ─── Health Models ────────────────────────────────────────────────────────────

class ServiceStatus(BaseModel):
    name: str
    status: str  # "healthy" | "degraded" | "down"
    latency_ms: Optional[float] = None
    message: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    version: str = "1.0.0"
    services: list[ServiceStatus]
    timestamp: datetime = Field(default_factory=datetime.utcnow)
