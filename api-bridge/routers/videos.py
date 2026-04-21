"""
Videos Router — Quản lý danh sách videos.

Endpoints:
  GET    /api/videos          → Danh sách tất cả videos
  GET    /api/videos/{id}     → Chi tiết một video
  DELETE /api/videos/{id}     → Xóa video
"""
from __future__ import annotations

import structlog
from fastapi import APIRouter, Request, HTTPException
from models.schemas import VideoInfo, VideoListResponse

logger = structlog.get_logger(__name__)
router = APIRouter()


MOCK_VIDEOS = []

@router.get("", response_model=VideoListResponse)
async def list_videos(request: Request) -> VideoListResponse:
    """
    Lấy danh sách tất cả videos đã ingest.
    Gọi VST API để lấy danh sách sensors.
    """
    from main import settings
    if settings.standalone_mode:
        videos = []
        for v in MOCK_VIDEOS:
            videos.append(VideoInfo(**v))
        return VideoListResponse(videos=videos, total=len(videos))

    vst = request.app.state.vst
    try:
        sensors = await vst.list_sensors()
        videos = []
        for sensor in sensors:
            videos.append(VideoInfo(
                sensor_id=sensor.get("sensor_id", sensor.get("id", "")),
                name=sensor.get("name", "Unknown"),
                status=sensor.get("status", "unknown"),
                duration_seconds=sensor.get("duration", sensor.get("duration_seconds")),
                file_size_bytes=sensor.get("file_size", sensor.get("file_size_bytes")),
                thumbnail_url=sensor.get("thumbnail_url"),
                stream_url=sensor.get("stream_url"),
            ))
        return VideoListResponse(videos=videos, total=len(videos))
    except Exception as e:
        logger.error("videos.list_error", error=str(e))
        # Trả về empty list nếu VST chưa sẵn sàng
        return VideoListResponse(videos=[], total=0)


@router.get("/{video_id}", response_model=VideoInfo)
async def get_video(video_id: str, request: Request) -> VideoInfo:
    """Lấy thông tin chi tiết của một video theo sensor_id."""
    from main import settings
    if settings.standalone_mode:
        for v in MOCK_VIDEOS:
            if v["sensor_id"] == video_id:
                return VideoInfo(**v)
        raise HTTPException(status_code=404, detail=f"Mock video not found: {video_id}")

    vst = request.app.state.vst
    try:
        sensor = await vst.get_sensor(video_id)
        return VideoInfo(
            sensor_id=sensor.get("sensor_id", video_id),
            name=sensor.get("name", "Unknown"),
            status=sensor.get("status", "unknown"),
            duration_seconds=sensor.get("duration", sensor.get("duration_seconds")),
            file_size_bytes=sensor.get("file_size"),
            thumbnail_url=sensor.get("thumbnail_url"),
            stream_url=sensor.get("stream_url"),
        )
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Video not found: {e}")


@router.delete("/{video_id}")
async def delete_video(video_id: str, request: Request) -> dict[str, str]:
    """Xóa video và dữ liệu liên quan khỏi VST."""
    vst = request.app.state.vst
    try:
        success = await vst.delete_sensor(video_id)
        if success:
            return {"message": f"Video {video_id} deleted successfully"}
        raise HTTPException(status_code=500, detail="Failed to delete video")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
