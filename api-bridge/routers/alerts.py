"""
Alerts Router — Phát hiện sự kiện bất thường trong video bằng AI.

Endpoints:
  POST /api/alerts/{video_id}        → Phân tích video, tìm alerts
  GET  /api/alerts/{video_id}        → Lấy alerts đã phân tích (cache)
  DELETE /api/alerts/{video_id}/cache → Xóa cache để phân tích lại
"""
from __future__ import annotations

import re
import uuid
import structlog
from datetime import datetime
from fastapi import APIRouter, Request, HTTPException

from models.schemas import AlertItem, AlertResponse, AlertSeverity

logger = structlog.get_logger(__name__)
router = APIRouter()

# Cache kết quả theo video_id
_alert_cache: dict[str, AlertResponse] = {}

ALERT_PROMPT = """Analyze this video for anomalies, incidents, and noteworthy events.

For each event found, provide:
- Timestamp [MM:SS] or [HH:MM:SS]
- Severity: CRITICAL / WARNING / INFO
- Confidence: HIGH / MEDIUM / LOW
- Short title (max 8 words)
- Description (1-2 sentences)

Categories to look for:
🔴 CRITICAL: accidents, violence, medical emergencies, fire/smoke, security breaches
⚠️ WARNING: near-misses, unsafe behavior, unusual gatherings, unattended items
ℹ️ INFO: key moments, person entries/exits, notable objects, environmental changes

Format each alert as:
[TIMESTAMP] | SEVERITY | CONFIDENCE | TITLE | DESCRIPTION

Respond in Vietnamese if the video context is Vietnamese."""


def _parse_alerts(video_id: str, text: str) -> AlertResponse:
    """Parse AI response thành AlertResponse có cấu trúc."""
    TS_PATTERN = re.compile(r"\[(\d{1,2}:\d{2}(?::\d{2})?)\]")
    alerts: list[AlertItem] = []

    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue

        ts_match = TS_PATTERN.search(line)
        if not ts_match:
            continue

        # Parse timestamp
        ts_str = ts_match.group(1)
        parts = ts_str.split(":")
        if len(parts) == 2:
            seconds = int(parts[0]) * 60 + int(parts[1])
            display = ts_str
        else:
            seconds = int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
            display = ts_str

        # Parse severity
        severity = AlertSeverity.INFO
        line_upper = line.upper()
        if "CRITICAL" in line_upper:
            severity = AlertSeverity.CRITICAL
        elif "WARNING" in line_upper:
            severity = AlertSeverity.WARNING

        # Parse confidence
        confidence = "MEDIUM"
        if "HIGH" in line_upper:
            confidence = "HIGH"
        elif "LOW" in line_upper:
            confidence = "LOW"

        # Lấy nội dung sau timestamp và severity
        rest = line[ts_match.end():].strip().lstrip("|: ")
        # Bỏ keywords severity/confidence
        for kw in ["CRITICAL", "WARNING", "INFO", "HIGH", "MEDIUM", "LOW", "|"]:
            rest = rest.replace(kw, "").strip()
        rest = rest.strip("| ").strip()

        if not rest:
            continue

        # Title = phần đầu trước dấu | hoặc câu đầu tiên
        parts_rest = [p.strip() for p in rest.split("|") if p.strip()]
        title = parts_rest[0][:80] if parts_rest else rest[:80]
        description = parts_rest[1] if len(parts_rest) > 1 else title

        alerts.append(AlertItem(
            alert_id=str(uuid.uuid4()),
            video_id=video_id,
            timestamp_seconds=float(seconds),
            timestamp_display=display,
            title=title,
            description=description,
            severity=severity,
            confidence=confidence,
        ))

    # Sort by time
    alerts.sort(key=lambda a: a.timestamp_seconds)

    return AlertResponse(
        video_id=video_id,
        alerts=alerts,
        total=len(alerts),
        critical_count=sum(1 for a in alerts if a.severity == AlertSeverity.CRITICAL),
        warning_count=sum(1 for a in alerts if a.severity == AlertSeverity.WARNING),
        info_count=sum(1 for a in alerts if a.severity == AlertSeverity.INFO),
    )


@router.post("/{video_id}", response_model=AlertResponse)
async def analyze_alerts(video_id: str, request: Request) -> AlertResponse:
    """
    Phân tích video để phát hiện sự kiện bất thường.
    Kết quả được cache lại — gọi DELETE cache để phân tích lại.
    """
    # Check cache
    if video_id in _alert_cache:
        logger.info("alerts.cache_hit", video_id=video_id)
        return _alert_cache[video_id]

    from main import settings
    logger.info("alerts.analyzing", video_id=video_id)

    try:
        if settings.standalone_mode and settings.nvidia_api_key:
            import openai
            client = openai.AsyncOpenAI(
                base_url="https://integrate.api.nvidia.com/v1",
                api_key=settings.nvidia_api_key,
            )

            # Mock video context cho Standalone mode
            from routers.videos import MOCK_VIDEOS
            video_info = next((v for v in MOCK_VIDEOS if v["sensor_id"] == video_id), None)
            video_name = video_info["name"] if video_info else video_id

            mock_context = (
                f"Video: {video_name} (ID: {video_id})\n"
                "Analyze for anomalies. The video contains the following scenes:\n"
                "- [00:15] Multiple people running quickly in an outdoor area\n"
                "- [01:20] A sudden collision/impact event occurs, crowd reacts\n"
                "- [02:45] Official/authority figure intervenes, stops activity\n"
                "- [03:30] Large crowd gathering in a confined space\n"
                "- [05:10] Rapid movement and chaotic activity\n\n"
            )

            response = await client.chat.completions.create(
                model="meta/llama-3.1-70b-instruct",
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are a video security analyst. "
                            "Always include exact timestamps [MM:SS] for each finding. "
                            "Be precise and structured."
                        ),
                    },
                    {"role": "user", "content": mock_context + ALERT_PROMPT},
                ],
                temperature=0.1,
                max_tokens=1024,
            )
            raw_text = response.choices[0].message.content
        else:
            vss = request.app.state.vss
            raw_text = await vss.generate_once(
                user_message=ALERT_PROMPT,
                video_id=video_id,
            )

        result = _parse_alerts(video_id, raw_text)
        _alert_cache[video_id] = result

        # Log activity
        from routers.analytics import log_activity
        from models.schemas import ActivityType
        log_activity(
            ActivityType.ALERT,
            f"Phân tích alert: {result.critical_count} critical, {result.warning_count} warning, {result.info_count} info",
            video_id=video_id,
            metadata={"total": result.total},
        )

        # Gửi webhook nếu có alerts
        from services import webhook_service
        if result.total > 0:
            await webhook_service.on_alert_detected(video_id, result.total, result.critical_count)

        logger.info("alerts.done", video_id=video_id, total=result.total,
                    critical=result.critical_count)
        return result

    except Exception as e:
        logger.error("alerts.error", video_id=video_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Alert analysis failed: {e}")


@router.get("/{video_id}", response_model=AlertResponse)
async def get_alerts(video_id: str) -> AlertResponse:
    """Lấy kết quả alerts đã phân tích từ cache."""
    result = _alert_cache.get(video_id)
    if not result:
        raise HTTPException(
            status_code=404,
            detail="Chưa có kết quả phân tích. Gọi POST /api/alerts/{video_id} để phân tích."
        )
    return result


@router.delete("/{video_id}/cache")
async def clear_alert_cache(video_id: str) -> dict[str, str]:
    """Xóa cache để force phân tích lại."""
    _alert_cache.pop(video_id, None)
    return {"message": f"Alert cache cleared for video {video_id}"}
