"""
Clips Router — Trích xuất đoạn video (clip) theo timestamp.

Endpoints:
  POST /api/clips          → Tạo clip mới từ video
  GET  /api/clips/{id}     → Lấy thông tin clip
  GET  /api/clips          → Danh sách tất cả clips
  DELETE /api/clips/{id}   → Xóa clip
"""
from __future__ import annotations

import os
import uuid
import asyncio
import structlog
from datetime import datetime
from fastapi import APIRouter, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse

from models.schemas import ClipRequest, ClipResponse

logger = structlog.get_logger(__name__)
router = APIRouter()

# In-memory clip store
_clip_store: dict[str, ClipResponse] = {}

# Thư mục lưu clips
CLIPS_DIR = "static/clips"
os.makedirs(CLIPS_DIR, exist_ok=True)

# Kiểm tra ffmpeg có sẵn không
def _check_ffmpeg() -> bool:
    try:
        import subprocess
        result = subprocess.run(
            ["ffmpeg", "-version"],
            capture_output=True, timeout=5
        )
        return result.returncode == 0
    except Exception:
        return False

_FFMPEG_AVAILABLE = _check_ffmpeg()


@router.post("", response_model=ClipResponse)
async def create_clip(body: ClipRequest, background_tasks: BackgroundTasks) -> ClipResponse:
    """
    Cắt đoạn clip từ video theo thời gian bắt đầu/kết thúc.
    Dùng ffmpeg để extract đoạn video cụ thể.
    """
    if body.end_seconds <= body.start_seconds:
        raise HTTPException(status_code=400, detail="end_seconds phải lớn hơn start_seconds")

    duration = body.end_seconds - body.start_seconds
    if duration > 300:
        raise HTTPException(status_code=400, detail="Clip tối đa 5 phút (300 giây)")

    clip_id = str(uuid.uuid4())
    clip_filename = f"{clip_id}.mp4"
    clip_path = os.path.join(CLIPS_DIR, clip_filename)
    download_url = f"/static/clips/{clip_filename}"

    # Tìm file video gốc
    from routers.videos import MOCK_VIDEOS
    video_info = next((v for v in MOCK_VIDEOS if v["sensor_id"] == body.video_id), None)

    if not video_info:
        raise HTTPException(status_code=404, detail=f"Video không tồn tại: {body.video_id}")

    # Lấy path file video
    stream_url = video_info.get("stream_url", "")
    video_path = None

    if stream_url.startswith("http://localhost:8080/static/videos/"):
        video_path = "static/videos/" + stream_url.split("/static/videos/")[-1]
    elif os.path.exists(stream_url):
        video_path = stream_url

    # Tạo clip
    if video_path and os.path.exists(video_path) and _FFMPEG_AVAILABLE:
        # Dùng ffmpeg thực sự
        background_tasks.add_task(
            _extract_clip_ffmpeg, clip_id, video_path, clip_path, body.start_seconds, body.end_seconds
        )
        file_size = None
    elif not _FFMPEG_AVAILABLE:
        # ffmpeg không có — tạo placeholder
        logger.warning("clips.ffmpeg_not_found", clip_id=clip_id)
        download_url = _create_placeholder_clip(clip_path, body.start_seconds, body.end_seconds)
        file_size = None
    else:
        # File không có — tạo placeholder
        logger.warning("clips.source_not_found", video_path=video_path, clip_id=clip_id)
        download_url = _create_placeholder_clip(clip_path, body.start_seconds, body.end_seconds)
        file_size = None

    clip = ClipResponse(
        clip_id=clip_id,
        video_id=body.video_id,
        start_seconds=body.start_seconds,
        end_seconds=body.end_seconds,
        duration_seconds=duration,
        download_url=download_url,
        file_size_bytes=file_size,
    )
    _clip_store[clip_id] = clip

    # Log activity
    from routers.analytics import log_activity
    from models.schemas import ActivityType
    log_activity(
        ActivityType.CLIP,
        f"Tạo clip [{_fmt_time(body.start_seconds)} → {_fmt_time(body.end_seconds)}] từ video {body.video_id[:8]}...",
        video_id=body.video_id,
        metadata={"clip_id": clip_id, "duration": duration},
    )

    logger.info("clips.created", clip_id=clip_id, video_id=body.video_id,
                start=body.start_seconds, end=body.end_seconds)
    return clip


@router.get("", response_model=list[ClipResponse])
async def list_clips() -> list[ClipResponse]:
    """Danh sách tất cả clips đã tạo."""
    return list(reversed(list(_clip_store.values())))


@router.get("/{clip_id}", response_model=ClipResponse)
async def get_clip(clip_id: str) -> ClipResponse:
    """Lấy thông tin một clip."""
    clip = _clip_store.get(clip_id)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip không tồn tại")
    return clip


@router.delete("/{clip_id}")
async def delete_clip(clip_id: str) -> dict[str, str]:
    """Xóa clip và file tương ứng."""
    clip = _clip_store.pop(clip_id, None)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip không tồn tại")

    # Xóa file vật lý
    clip_path = "static/clips/" + clip.download_url.split("/static/clips/")[-1]
    if os.path.exists(clip_path):
        try:
            os.remove(clip_path)
        except Exception as e:
            logger.warning("clips.delete_file_failed", path=clip_path, error=str(e))

    return {"message": f"Clip {clip_id} đã được xóa"}


# ─── Helpers ─────────────────────────────────────────────────────────────────

async def _extract_clip_ffmpeg(
    clip_id: str, input_path: str, output_path: str,
    start: float, end: float,
) -> None:
    """Chạy ffmpeg trong asyncio subprocess để cắt clip."""
    duration = end - start
    cmd = [
        "ffmpeg", "-y",
        "-ss", str(start),
        "-i", input_path,
        "-t", str(duration),
        "-c:v", "libx264",
        "-c:a", "aac",
        "-movflags", "+faststart",
        output_path,
    ]
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await proc.communicate()
        if proc.returncode == 0:
            size = os.path.getsize(output_path)
            if clip_id in _clip_store:
                _clip_store[clip_id].file_size_bytes = size
            logger.info("clips.ffmpeg_done", clip_id=clip_id, size_bytes=size)
        else:
            logger.error("clips.ffmpeg_failed", clip_id=clip_id, stderr=stderr.decode()[:200])
    except Exception as e:
        logger.error("clips.ffmpeg_exception", clip_id=clip_id, error=str(e))


def _create_placeholder_clip(clip_path: str, start: float, end: float) -> str:
    """
    Tạo file text placeholder khi ffmpeg không có.
    Trả về URL đến file info thay vì video thực.
    """
    info_path = clip_path.replace(".mp4", ".txt")
    with open(info_path, "w", encoding="utf-8") as f:
        f.write(f"VSS Clip Placeholder\n")
        f.write(f"Start: {_fmt_time(start)}\n")
        f.write(f"End: {_fmt_time(end)}\n")
        f.write(f"Duration: {end - start:.1f}s\n\n")
        f.write("NOTE: ffmpeg không được cài đặt. Cài ffmpeg để extract clip thực.\n")
        f.write("Download: https://ffmpeg.org/download.html\n")
    return f"/static/clips/{os.path.basename(info_path)}"


def _fmt_time(seconds: float) -> str:
    """Format seconds thành MM:SS."""
    m = int(seconds // 60)
    s = int(seconds % 60)
    return f"{m:02d}:{s:02d}"
