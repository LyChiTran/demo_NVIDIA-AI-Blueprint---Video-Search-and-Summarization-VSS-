"""
Analytics Router — Thống kê và lịch sử hoạt động toàn hệ thống.

Endpoints:
  GET /api/analytics/overview  → Tổng quan thống kê
  GET /api/analytics/activity  → Lịch sử hoạt động gần nhất
  POST /api/analytics/activity → Ghi nhận hoạt động mới (internal use)
"""
from __future__ import annotations

import uuid
import structlog
from datetime import datetime
from fastapi import APIRouter, Request

from models.schemas import (
    AnalyticsOverview, ActivityItem, ActivityType
)

logger = structlog.get_logger(__name__)
router = APIRouter()

# ─── In-memory activity log ───────────────────────────────────────────────────
# (production: lưu vào PostgreSQL/Redis)
_activity_log: list[ActivityItem] = []


def log_activity(
    activity_type: ActivityType,
    description: str,
    video_id: str | None = None,
    metadata: dict | None = None,
) -> None:
    """Ghi nhận một hoạt động vào log. Gọi từ các routers khác."""
    item = ActivityItem(
        activity_id=str(uuid.uuid4()),
        activity_type=activity_type,
        description=description,
        video_id=video_id,
        metadata=metadata,
    )
    _activity_log.append(item)
    # Giữ tối đa 500 activities
    if len(_activity_log) > 500:
        _activity_log.pop(0)


@router.get("/overview", response_model=AnalyticsOverview)
async def get_overview(request: Request) -> AnalyticsOverview:
    """
    Tổng quan thống kê toàn hệ thống.
    Tổng hợp dữ liệu từ tất cả in-memory stores của các routers khác.
    """
    # Đếm videos
    from routers.videos import MOCK_VIDEOS
    total_videos = len(MOCK_VIDEOS)
    total_duration = sum(v.get("duration_seconds", 0) for v in MOCK_VIDEOS)

    # Đếm reports
    from routers.report import _report_store
    total_reports = len(_report_store)

    # Đếm chats (conversations)
    from routers.chat import _conversations
    total_chats = sum(
        len([m for m in msgs if m.role.value == "user"])
        for msgs in _conversations.values()
    )

    # Đếm alerts
    from routers.alerts import _alert_cache
    total_alerts = sum(len(r.alerts) for r in _alert_cache.values())

    # Đếm clips
    from routers.clips import _clip_store
    total_clips = len(_clip_store)

    # Đếm searches từ activity log
    total_searches = sum(
        1 for a in _activity_log if a.activity_type == ActivityType.SEARCH
    )

    # Lấy 20 hoạt động gần nhất
    recent = list(reversed(_activity_log[-20:]))

    return AnalyticsOverview(
        total_videos=total_videos,
        total_duration_seconds=total_duration,
        total_reports=total_reports,
        total_chats=total_chats,
        total_searches=total_searches,
        total_alerts=total_alerts,
        total_clips=total_clips,
        recent_activities=recent,
    )


@router.get("/activity", response_model=list[ActivityItem])
async def get_activity(limit: int = 50) -> list[ActivityItem]:
    """Lấy lịch sử hoạt động gần nhất."""
    limit = min(limit, 200)
    return list(reversed(_activity_log[-limit:]))
