"""
Webhook Service — Gửi HTTP notification đến webhook URL khi có sự kiện.

Cấu hình: WEBHOOK_URL=https://... trong .env
"""
from __future__ import annotations

import structlog
import httpx
from datetime import datetime
from typing import Any, Optional

logger = structlog.get_logger(__name__)

# Global webhook URL (đọc từ settings)
_webhook_url: Optional[str] = None


def configure(webhook_url: Optional[str]) -> None:
    """Cấu hình webhook URL. Gọi khi app startup."""
    global _webhook_url
    _webhook_url = webhook_url
    if webhook_url:
        logger.info("webhook.configured", url=webhook_url)


async def send_event(
    event: str,
    payload: dict[str, Any],
    url: Optional[str] = None,
) -> bool:
    """
    Gửi webhook event.

    Args:
        event: Tên sự kiện (vd: "ingest.completed", "alert.detected")
        payload: Dữ liệu kèm theo
        url: Override URL (nếu None, dùng URL đã cấu hình)

    Returns:
        True nếu thành công, False nếu thất bại hoặc không có URL.
    """
    target_url = url or _webhook_url
    if not target_url:
        return False

    body = {
        "event": event,
        "timestamp": datetime.utcnow().isoformat() + "Z",
        "source": "vss-intelligence-platform",
        **payload,
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                target_url,
                json=body,
                headers={"Content-Type": "application/json", "X-VSS-Event": event},
            )
            response.raise_for_status()
            logger.info("webhook.sent", event=event, status=response.status_code)
            return True
    except Exception as e:
        logger.warning("webhook.failed", event=event, error=str(e))
        return False


# ─── Convenience wrappers ─────────────────────────────────────────────────────

async def on_ingest_completed(job_id: str, sensor_id: str, video_name: str) -> None:
    await send_event("ingest.completed", {
        "job_id": job_id,
        "sensor_id": sensor_id,
        "video_name": video_name,
    })


async def on_alert_detected(video_id: str, alert_count: int, critical_count: int) -> None:
    await send_event("alert.detected", {
        "video_id": video_id,
        "alert_count": alert_count,
        "critical_count": critical_count,
    })


async def on_report_generated(report_id: str, video_id: str, format: str) -> None:
    await send_event("report.generated", {
        "report_id": report_id,
        "video_id": video_id,
        "format": format,
    })
