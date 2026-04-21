"""
Ingest Router — Upload và xử lý video.

Endpoints:
  POST /api/ingest              → Upload video file (multipart)
  POST /api/ingest/url          → Ingest từ URL
  GET  /api/ingest/{job_id}     → Status của ingest job (SSE stream)
"""
from __future__ import annotations

import asyncio
import json
import uuid
import structlog
from typing import Any, AsyncGenerator

from fastapi import APIRouter, Request, HTTPException, UploadFile, File, Form
from sse_starlette.sse import EventSourceResponse

from models.schemas import IngestJobStatus, IngestStatus

logger = structlog.get_logger(__name__)
router = APIRouter()

# In-memory job store (production: dùng Redis/DB)
_ingest_jobs: dict[str, IngestJobStatus] = {}


@router.post("")
async def ingest_file(
    request: Request,
    file: UploadFile = File(...),
    name: str = Form(...),
    description: str = Form(""),
) -> dict[str, str]:
    """
    Upload video file và bắt đầu quá trình ingest.
    
    Quy trình:
    1. Upload file lên VST storage
    2. Đăng ký VST sensor (file sensor)
    3. Background: trigger processing pipeline
    
    Returns job_id để track progress qua SSE endpoint.
    """
    vst = request.app.state.vst
    job_id = str(uuid.uuid4())

    # Khởi tạo job
    job = IngestJobStatus(
        job_id=job_id,
        status=IngestStatus.UPLOADING,
        progress_percent=0.0,
        message="Starting upload...",
    )
    _ingest_jobs[job_id] = job

    # Đọc file content
    content = await file.read()
    filename = file.filename or f"{job_id}.mp4"
    content_type = file.content_type or "video/mp4"

    # Background task để không block response
    asyncio.create_task(
        _run_ingest_pipeline(job_id, vst, content, filename, content_type, name, description)
    )

    logger.info(
        "ingest.started",
        job_id=job_id,
        filename=filename,
        size_mb=round(len(content) / 1_000_000, 2),
    )

    return {"job_id": job_id, "message": "Upload started"}


@router.post("/url")
async def ingest_url(
    request: Request,
    source_url: str,
    name: str,
    description: str = "",
) -> dict[str, str]:
    """
    Ingest video từ URL (HTTP/RTSP).
    Dùng khi video đã có sẵn trên server khác.
    """
    vst = request.app.state.vst
    job_id = str(uuid.uuid4())

    job = IngestJobStatus(
        job_id=job_id,
        status=IngestStatus.PROCESSING,
        progress_percent=0.0,
        message="Registering video source...",
    )
    _ingest_jobs[job_id] = job

    # Đăng ký trực tiếp với VST (không upload)
    asyncio.create_task(
        _register_url_sensor(job_id, vst, source_url, name, description)
    )

    return {"job_id": job_id, "message": "URL ingest started"}


@router.get("/{job_id}/status")
async def get_ingest_status(job_id: str) -> EventSourceResponse:
    """
    Stream trạng thái ingest job qua SSE.
    
    Frontend lắng nghe events này để cập nhật progress bar.
    Events: "status" → IngestJobStatus object
    """
    async def status_stream() -> AsyncGenerator[dict[str, Any], None]:
        max_polls = 300  # 5 phút timeout
        poll_count = 0
        
        while poll_count < max_polls:
            job = _ingest_jobs.get(job_id)
            if not job:
                yield {
                    "event": "error",
                    "data": json.dumps({"error": f"Job {job_id} not found"}),
                }
                return

            yield {
                "event": "status",
                "data": job.model_dump_json(),
            }

            if job.status in (IngestStatus.COMPLETED, IngestStatus.FAILED):
                yield {"event": "done", "data": json.dumps({"job_id": job_id})}
                return

            await asyncio.sleep(1)
            poll_count += 1

        yield {
            "event": "error",
            "data": json.dumps({"error": "Timeout waiting for ingest"}),
        }

    return EventSourceResponse(status_stream())


@router.get("/{job_id}")
async def get_ingest_job(job_id: str) -> IngestJobStatus:
    """Lấy trạng thái ingest job (single poll, không stream)."""
    job = _ingest_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail=f"Job {job_id} not found")
    return job


# ─── Background Tasks ────────────────────────────────────────────────────────

async def _run_ingest_pipeline(
    job_id: str,
    vst: Any,
    content: bytes,
    filename: str,
    content_type: str,
    name: str,
    description: str,
) -> None:
    """
    Pipeline đầy đủ để ingest một video file:
    1. Upload file → VST storage
    2. Đăng ký sensor
    3. Update job status theo từng bước
    """
    job = _ingest_jobs[job_id]
    
    # Check Standalone Mode
    from main import settings
    import os
    if settings.standalone_mode:
        try:
            _update_job(job_id, IngestStatus.UPLOADING, 10, "Uploading video file locally...")
            file_path = os.path.join("static", "videos", filename)
            with open(file_path, "wb") as f:
                f.write(content)
            
            await asyncio.sleep(1)
            _update_job(job_id, IngestStatus.PROCESSING, 30, "Mocking sensor registration...")
            sensor_id = f"mock-sensor-{job_id}"
            
            await asyncio.sleep(1)
            _update_job(job_id, IngestStatus.PROCESSING, 60, "Running fake processing pipeline...")
            
            await asyncio.sleep(1.5)
            _update_job(job_id, IngestStatus.PROCESSING, 90, "Extracting fake metadata...")
            
            await asyncio.sleep(0.5)
            _update_job(
                job_id,
                IngestStatus.COMPLETED,
                100,
                f"Video ingested in Standalone Mode. sensor_id: {sensor_id}",
                sensor_id=sensor_id,
            )
            logger.info("ingest.mock_completed", job_id=job_id, sensor_id=sensor_id)
            
            # Save mock video info to memory for videos.py to read
            from routers.videos import MOCK_VIDEOS
            MOCK_VIDEOS.append({
                "sensor_id": sensor_id,
                "name": name or filename,
                "status": "ready",
                "duration_seconds": 120,
                "file_size_bytes": len(content),
                "thumbnail_url": "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=500&q=80",
                "stream_url": f"http://localhost:8080/static/videos/{filename}"
            })

            # Log activity
            from routers.analytics import log_activity
            from models.schemas import ActivityType
            log_activity(
                ActivityType.INGEST,
                f"Video '{name or filename}' đã ingest thành công ({round(len(content)/1_000_000, 1)} MB)",
                video_id=sensor_id,
                metadata={"filename": filename, "size_bytes": len(content)},
            )

            # Gửi webhook
            from services import webhook_service
            await webhook_service.on_ingest_completed(job_id, sensor_id, name or filename)
            return
        except Exception as e:
            logger.error("ingest.mock_failed", job_id=job_id, error=str(e), exc_info=True)
            _update_job(job_id, IngestStatus.FAILED, 0, f"Mock Ingest failed: {e}")
            return
    
    try:
        # Step 1: Upload
        _update_job(job_id, IngestStatus.UPLOADING, 10, "Uploading video file...")
        upload_result = await vst.upload_video(content, filename, content_type)
        file_path = upload_result.get("file_path", upload_result.get("path", filename))

        # Step 2: Register sensor
        _update_job(job_id, IngestStatus.PROCESSING, 50, "Registering video source...")
        sensor_result = await vst.register_file_sensor(
            name=name,
            file_path=file_path,
            description=description,
        )
        sensor_id = sensor_result.get("sensor_id", sensor_result.get("id"))

        # Step 3: Wait for pipeline (polling)
        _update_job(job_id, IngestStatus.PROCESSING, 70, "Processing video pipeline...")
        await asyncio.sleep(3)  # VST needs time to index

        # Step 4: Complete
        _update_job(
            job_id,
            IngestStatus.COMPLETED,
            100,
            f"Video ingested successfully. sensor_id: {sensor_id}",
            sensor_id=sensor_id,
        )
        logger.info("ingest.completed", job_id=job_id, sensor_id=sensor_id)

    except Exception as e:
        logger.error("ingest.failed", job_id=job_id, error=str(e), exc_info=True)
        _update_job(job_id, IngestStatus.FAILED, 0, f"Ingest failed: {e}")


async def _register_url_sensor(
    job_id: str,
    vst: Any,
    source_url: str,
    name: str,
    description: str,
) -> None:
    """Đăng ký video từ URL trực tiếp với VST."""
    from main import settings
    if settings.standalone_mode:
        _update_job(job_id, IngestStatus.PROCESSING, 50, "Mocking URL sensor...")
        await asyncio.sleep(1)
        sensor_id = f"mock-url-sensor-{job_id}"
        _update_job(
            job_id,
            IngestStatus.COMPLETED,
            100,
            f"URL source registered in Standalone Mode. sensor_id: {sensor_id}",
            sensor_id=sensor_id,
        )
        
        from routers.videos import MOCK_VIDEOS
        MOCK_VIDEOS.append({
            "sensor_id": sensor_id,
            "name": name,
            "status": "ready",
            "duration_seconds": 300,
            "file_size_bytes": 0,
            "thumbnail_url": "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=500&q=80",
            "stream_url": source_url
        })
        return

    try:
        _update_job(job_id, IngestStatus.PROCESSING, 30, "Connecting to video source...")
        result = await vst.register_file_sensor(
            name=name,
            file_path=source_url,
            description=description,
        )
        sensor_id = result.get("sensor_id", result.get("id"))
        _update_job(
            job_id,
            IngestStatus.COMPLETED,
            100,
            f"URL source registered. sensor_id: {sensor_id}",
            sensor_id=sensor_id,
        )
    except Exception as e:
        _update_job(job_id, IngestStatus.FAILED, 0, f"Failed: {e}")


def _update_job(
    job_id: str,
    status: IngestStatus,
    progress: float,
    message: str,
    sensor_id: str | None = None,
) -> None:
    """Helper để cập nhật trạng thái job."""
    if job_id in _ingest_jobs:
        job = _ingest_jobs[job_id]
        job.status = status
        job.progress_percent = progress
        job.message = message
        if sensor_id:
            job.sensor_id = sensor_id
        if status == IngestStatus.COMPLETED:
            from datetime import datetime
            job.completed_at = datetime.utcnow()
