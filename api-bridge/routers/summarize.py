"""
Summarize Router — Tóm tắt video với timestamps.

Endpoints:
  POST /api/summarize/{video_id}   → Trigger summarization
  GET  /api/summarize/{video_id}   → Lấy kết quả tóm tắt
"""
from __future__ import annotations

import re
import structlog
from fastapi import APIRouter, Request, HTTPException
from models.schemas import SummaryResponse, TimelineEvent
from prompts.system_prompt import SUMMARIZE_PROMPT

logger = structlog.get_logger(__name__)
router = APIRouter()

# Cache kết quả tóm tắt
_summary_cache: dict[str, SummaryResponse] = {}


@router.post("/{video_id}", response_model=SummaryResponse)
async def summarize_video(video_id: str, request: Request) -> SummaryResponse:
    """
    Tóm tắt toàn bộ nội dung video với timestamps.
    """
    # Check cache
    if video_id in _summary_cache:
        logger.info("summarize.cache_hit", video_id=video_id)
        return _summary_cache[video_id]

    from main import settings
    
    try:
        if settings.standalone_mode and settings.nvidia_api_key:
            logger.info("summarize.starting_standalone", video_id=video_id)
            import openai
            client = openai.AsyncOpenAI(
                base_url="https://integrate.api.nvidia.com/v1",
                api_key=settings.nvidia_api_key
            )
            
            mock_context = f"Video ID: {video_id}.\nContext:\n- [00:15] Several players are seen running across the field.\n- [01:20] A goal is scored by the home team, crowd cheers.\n- [02:45] Referee stops play for a foul near the penalty box.\n- [05:10] Match highlights are shown in slow motion.\n\n"
            
            response = await client.chat.completions.create(
                model="meta/llama-3.1-70b-instruct",
                messages=[
                    {"role": "system", "content": "You are a senior AI Video Analyst. Provide detailed timestamps in the format [MM:SS] when discussing events."},
                    {"role": "user", "content": mock_context + SUMMARIZE_PROMPT}
                ],
                temperature=0.2,
                top_p=0.7,
                max_tokens=1024,
            )
            full_text = response.choices[0].message.content
        else:
            vss = request.app.state.vss
            # Gọi VSS Agent (non-streaming)
            logger.info("summarize.starting", video_id=video_id)
            full_text = await vss.generate_once(
                user_message=SUMMARIZE_PROMPT,
                video_id=video_id,
            )

        # Parse kết quả
        summary = _parse_summary(video_id, full_text)

        # Cache
        _summary_cache[video_id] = summary
        logger.info(
            "summarize.completed",
            video_id=video_id,
            events_count=len(summary.timeline_events),
        )
        return summary

    except Exception as e:
        logger.error("summarize.error", video_id=video_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Summarization failed: {e}")


@router.delete("/{video_id}/cache")
async def clear_summary_cache(video_id: str) -> dict[str, str]:
    """Xóa cache tóm tắt để force re-summarize."""
    _summary_cache.pop(video_id, None)
    return {"message": f"Cache cleared for video {video_id}"}


# ─── Parser ──────────────────────────────────────────────────────────────────

_TS_PATTERN = re.compile(r'\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?')
_LIST_ITEM = re.compile(r'^[\-\*\•]\s+', re.MULTILINE)


def _parse_summary(video_id: str, text: str) -> SummaryResponse:
    """
    Parse AI-generated summary text thành structured SummaryResponse.
    
    Trích xuất:
    - Executive Summary (đoạn đầu không có timestamp)
    - Timeline events (từ lines có timestamp)
    """
    lines = text.split('\n')
    
    # Executive summary: lấy đoạn đầu
    exec_lines = []
    for line in lines[:10]:
        stripped = line.strip()
        if stripped and not _TS_PATTERN.search(stripped):
            # Bỏ markdown headers
            cleaned = re.sub(r'^#{1,6}\s+', '', stripped)
            if cleaned:
                exec_lines.append(cleaned)
        if len(exec_lines) >= 3:
            break
    executive_summary = ' '.join(exec_lines) or "Video analysis complete."

    # Timeline events: tìm lines có timestamp
    events: list[TimelineEvent] = []
    for line in lines:
        match = _TS_PATTERN.search(line)
        if match:
            groups = match.groups()
            if groups[2] is not None:
                h, m, s = int(groups[0]), int(groups[1]), int(groups[2])
            else:
                h, m, s = 0, int(groups[0]), int(groups[1])
            
            seconds = h * 3600 + m * 60 + s
            display = f"{h:02d}:{m:02d}:{s:02d}" if groups[2] else f"{m:02d}:{s:02d}"
            
            # Description: phần text sau timestamp
            desc = line[match.end():].strip()
            desc = _LIST_ITEM.sub('', desc).strip()
            desc = re.sub(r'^[\-:]\s+', '', desc).strip()
            
            if not desc:
                continue

            # Detect severity từ keywords
            severity = "info"
            desc_lower = desc.lower()
            if any(w in desc_lower for w in ["alert", "warning", "caution", "critical", "cảnh báo"]):
                severity = "warning"
            elif any(w in desc_lower for w in ["emergency", "critical", "error", "nguy hiểm"]):
                severity = "critical"

            # Title = first sentence
            title = desc.split('.')[0][:80]

            events.append(TimelineEvent(
                timestamp_seconds=float(seconds),
                timestamp_display=display,
                title=title,
                description=desc,
                severity=severity,
            ))

    # Sort by time
    events.sort(key=lambda e: e.timestamp_seconds)

    return SummaryResponse(
        video_id=video_id,
        executive_summary=executive_summary,
        timeline_events=events,
        full_text=text,
    )
