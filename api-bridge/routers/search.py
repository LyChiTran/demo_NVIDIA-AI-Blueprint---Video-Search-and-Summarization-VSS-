"""
Search Router — Tìm kiếm ngữ nghĩa trong video.

Endpoints:
  POST /api/search      → Tìm kiếm theo natural language
"""
from __future__ import annotations

import structlog
from fastapi import APIRouter, Request, HTTPException
from models.schemas import SearchRequest, SearchResponse, SearchResult

logger = structlog.get_logger(__name__)
router = APIRouter()


@router.post("", response_model=SearchResponse)
async def search_videos(body: SearchRequest, request: Request) -> SearchResponse:
    """
    Tìm kiếm ngữ nghĩa trong video(s).
    
    Gọi VSS Agent với search query, agent sẽ dùng
    semantic embedding search (Cosmos-Embed1) để tìm clips phù hợp.
    """
    vss = request.app.state.vss
    vst = request.app.state.vst

    # Build search prompt
    if body.video_ids:
        video_context = f"Search in videos: {', '.join(body.video_ids)}"
    else:
        video_context = "Search across all ingested videos"
    
    search_message = (
        f"{video_context}\n\n"
        f"Find all moments where: {body.query}\n\n"
        f"Provide results as a list with:\n"
        f"- Timestamp [HH:MM:SS]\n"
        f"- Video ID\n"
        f"- Brief description of the scene\n"
        f"- Relevance (0.0-1.0)\n\n"
        f"Maximum {body.max_results} results, minimum relevance {body.min_similarity}."
    )

    try:
        # Dùng video_id đầu tiên nếu có, không thì dùng "all"
        video_id = (body.video_ids[0] if body.video_ids else "all")
        
        response_text = await vss.generate_once(
            user_message=search_message,
            video_id=video_id,
        )

        # Parse search results từ response
        results = _parse_search_results(response_text, body.query)
        
        # Log activity
        from routers.analytics import log_activity
        from models.schemas import ActivityType
        log_activity(
            ActivityType.SEARCH,
            f"Tìm kiếm: '{body.query}' — {len(results)} kết quả",
            video_id=body.video_ids[0] if body.video_ids else None,
            metadata={"query": body.query, "results": len(results)},
        )

        return SearchResponse(
            results=results[:body.max_results],
            total=len(results),
            query=body.query,
        )

    except Exception as e:
        logger.error("search.error", query=body.query, error=str(e))
        raise HTTPException(status_code=500, detail=f"Search failed: {e}")


def _parse_search_results(text: str, query: str) -> list[SearchResult]:
    """Parse AI search response thành SearchResult list."""
    import re
    
    results = []
    ts_pattern = re.compile(r'\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?')
    
    lines = text.split('\n')
    current_result: dict = {}
    
    for line in lines:
        line = line.strip()
        if not line:
            if current_result.get("timestamp_seconds") is not None:
                results.append(_make_result(current_result, query))
                current_result = {}
            continue
        
        # Tìm timestamp
        ts_match = ts_pattern.search(line)
        if ts_match:
            groups = ts_match.groups()
            if groups[2] is not None:
                h, m, s = int(groups[0]), int(groups[1]), int(groups[2])
            else:
                h, m, s = 0, int(groups[0]), int(groups[1])
            
            seconds = h * 3600 + m * 60 + s
            display = f"{h:02d}:{m:02d}:{s:02d}" if groups[2] else f"{m:02d}:{s:02d}"
            
            current_result["timestamp_seconds"] = float(seconds)
            current_result["timestamp_display"] = display
            
            # Description sau timestamp
            desc = line[ts_match.end():].strip().lstrip("- :")
            if desc:
                current_result["description"] = desc
        
        # Tìm relevance/similarity score
        relevance_match = re.search(r'relevance[:\s]+([0-9.]+)', line, re.IGNORECASE)
        if relevance_match:
            current_result["similarity_score"] = float(relevance_match.group(1))
        
        # Tìm video ID
        vid_match = re.search(r'video[_\s]?id[:\s]+([a-zA-Z0-9\-_]+)', line, re.IGNORECASE)
        if vid_match:
            current_result["video_id"] = vid_match.group(1)
    
    # Đừng quên result cuối
    if current_result.get("timestamp_seconds") is not None:
        results.append(_make_result(current_result, query))
    
    return results


def _make_result(data: dict, query: str) -> SearchResult:
    """Tạo SearchResult từ parsed data."""
    return SearchResult(
        video_id=data.get("video_id", "unknown"),
        video_name=data.get("video_name", "Video"),
        timestamp_seconds=data.get("timestamp_seconds", 0.0),
        timestamp_display=data.get("timestamp_display", "00:00:00"),
        description=data.get("description", query),
        similarity_score=data.get("similarity_score", 0.8),
        thumbnail_url=data.get("thumbnail_url"),
        clip_url=data.get("clip_url"),
    )
