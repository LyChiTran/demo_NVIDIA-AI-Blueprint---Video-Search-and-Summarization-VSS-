"""
VST Client — Giao tiếp với Video Storage & Transcoding (VST) service.

VST là core middleware của VSS Blueprint:
  - Quản lý camera sensors / video streams
  - Lưu trữ và replay video
  - Trigger processing pipelines

Ports:
  :30888 — VST main API

Docs:
  https://docs.nvidia.com/vss/3.1.0/vst-sensor-management-api.html
  https://docs.nvidia.com/vss/3.1.0/vst-record-stream-management-api.html
"""
from __future__ import annotations

import uuid
import structlog
from pathlib import Path
from typing import Any, BinaryIO

import httpx

logger = structlog.get_logger(__name__)


class VSTClient:
    """
    Async client cho VST (Video Storage & Transcoding) API.
    
    Sensor Management:
      - Sensor = đơn vị video source trong VST
      - Mỗi video upload được đăng ký như một "file sensor"
    """

    def __init__(self, base_url: str, timeout: float = 300.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def _make_client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            base_url=self.base_url,
            timeout=httpx.Timeout(self.timeout),
        )

    # ─── Health ──────────────────────────────────────────────────────────────

    async def health(self) -> dict[str, Any]:
        async with self._make_client() as client:
            resp = await client.get("/health")
            resp.raise_for_status()
            return resp.json()

    # ─── Sensor Management ────────────────────────────────────────────────────

    async def list_sensors(self) -> list[dict[str, Any]]:
        """Lấy danh sách tất cả sensors (cameras/videos) đã đăng ký."""
        async with self._make_client() as client:
            resp = await client.get("/api/sensors")
            resp.raise_for_status()
            data = resp.json()
            # VST trả về {"sensors": [...]}
            return data.get("sensors", data if isinstance(data, list) else [])

    async def get_sensor(self, sensor_id: str) -> dict[str, Any]:
        """Lấy thông tin chi tiết của một sensor."""
        async with self._make_client() as client:
            resp = await client.get(f"/api/sensors/{sensor_id}")
            resp.raise_for_status()
            return resp.json()

    async def register_file_sensor(
        self,
        name: str,
        file_path: str,
        description: str = "",
    ) -> dict[str, Any]:
        """
        Đăng ký một video file như là sensor trong VST.
        
        VST sẽ index video này và cho phép:
        - Replay streams
        - Frame extraction
        - Integration với VLM pipeline
        """
        sensor_id = str(uuid.uuid4())
        payload = {
            "sensor_id": sensor_id,
            "name": name,
            "description": description,
            "type": "file",  # file sensor (vs live RTSP)
            "config": {
                "file_path": file_path,
            },
        }
        async with self._make_client() as client:
            resp = await client.post("/api/sensors", json=payload)
            resp.raise_for_status()
            result = resp.json()
            logger.info(
                "vst.sensor_registered",
                sensor_id=sensor_id,
                name=name,
            )
            return result

    async def delete_sensor(self, sensor_id: str) -> bool:
        """Xóa sensor và dữ liệu liên quan."""
        async with self._make_client() as client:
            resp = await client.delete(f"/api/sensors/{sensor_id}")
            return resp.status_code in (200, 204)

    # ─── Stream Management ───────────────────────────────────────────────────

    async def get_live_stream_url(self, sensor_id: str) -> str:
        """Lấy URL stream trực tiếp của video (RTSP hoặc HLS)."""
        async with self._make_client() as client:
            resp = await client.get(f"/api/streams/live/{sensor_id}")
            resp.raise_for_status()
            data = resp.json()
            return data.get("stream_url", "")

    async def get_replay_stream_url(
        self, 
        sensor_id: str, 
        start_seconds: float = 0,
    ) -> str:
        """Lấy URL để replay video từ vị trí cụ thể."""
        async with self._make_client() as client:
            resp = await client.post(
                f"/api/streams/replay/{sensor_id}",
                json={"start_time_seconds": start_seconds},
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("stream_url", "")

    # ─── Storage / File Access ───────────────────────────────────────────────

    async def upload_video(
        self,
        file_content: bytes,
        filename: str,
        content_type: str = "video/mp4",
    ) -> dict[str, Any]:
        """
        Upload video file lên VST storage.
        
        Returns:
            dict với 'file_path' để dùng khi đăng ký sensor
        """
        async with self._make_client() as client:
            files = {"file": (filename, file_content, content_type)}
            resp = await client.post("/api/storage/upload", files=files)
            resp.raise_for_status()
            result = resp.json()
            logger.info(
                "vst.video_uploaded",
                filename=filename,
                size_bytes=len(file_content),
                result=result,
            )
            return result

    async def get_snapshot(
        self,
        sensor_id: str,
        timestamp_seconds: float,
    ) -> bytes | None:
        """Lấy frame snapshot tại timestamp cụ thể."""
        async with self._make_client() as client:
            resp = await client.get(
                f"/api/storage/snapshot/{sensor_id}",
                params={"timestamp": timestamp_seconds},
            )
            if resp.status_code == 200:
                return resp.content
            return None

    async def get_clip(
        self,
        sensor_id: str,
        start_seconds: float,
        end_seconds: float,
    ) -> dict[str, Any]:
        """
        Request tạo video clip từ khoảng thời gian cụ thể.
        
        Returns:
            dict với 'clip_url' hoặc 'clip_id' để track progress
        """
        async with self._make_client() as client:
            resp = await client.post(
                f"/api/storage/clip/{sensor_id}",
                json={
                    "start_time": start_seconds,
                    "end_time": end_seconds,
                    "format": "mp4",
                },
            )
            resp.raise_for_status()
            return resp.json()

    # ─── Recording Management ────────────────────────────────────────────────

    async def start_recording(self, sensor_id: str) -> dict[str, Any]:
        """Bắt đầu ghi video từ sensor."""
        async with self._make_client() as client:
            resp = await client.post(f"/api/recording/start/{sensor_id}")
            resp.raise_for_status()
            return resp.json()

    async def stop_recording(self, sensor_id: str) -> dict[str, Any]:
        """Dừng ghi video."""
        async with self._make_client() as client:
            resp = await client.post(f"/api/recording/stop/{sensor_id}")
            resp.raise_for_status()
            return resp.json()
