"""
VSS Agent Client — Giao tiếp với VSS Agent REST API (port 8000).

VSS Agent được build bằng NVIDIA AIQ Toolkit và expose:
  POST /generate          → Chat / LLM generation (streaming)
  GET  /health            → Health check
  GET  /static/{path}     → Static files (reports, snapshots)

Doc: https://docs.nvidia.com/vss/3.1.0/vss-agent/vss-agent-api.html
"""
from __future__ import annotations

import json
import structlog
from typing import AsyncIterator, Any
from collections.abc import AsyncGenerator

import httpx

from models.schemas import ChatMessage, MessageRole
from prompts.system_prompt import VSS_SYSTEM_PROMPT

logger = structlog.get_logger(__name__)


class VSSAgentClient:
    """
    Async HTTP client để giao tiếp với VSS Agent.
    Hỗ trợ streaming responses qua SSE.
    """

    def __init__(self, base_url: str, timeout: float = 120.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self._client: httpx.AsyncClient | None = None

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                base_url=self.base_url,
                timeout=httpx.Timeout(self.timeout),
                headers={"Content-Type": "application/json"},
            )
        return self._client

    async def close(self) -> None:
        if self._client and not self._client.is_closed:
            await self._client.aclose()

    # ─── Health ──────────────────────────────────────────────────────────────

    async def health(self) -> dict[str, Any]:
        """Kiểm tra VSS Agent có sẵn sàng không."""
        client = await self._get_client()
        try:
            resp = await client.get("/health")
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPError as e:
            logger.error("vss_agent.health_check_failed", error=str(e))
            raise

    # ─── Generate (Chat) ─────────────────────────────────────────────────────

    async def generate_stream(
        self,
        user_message: str,
        video_id: str,
        history: list[ChatMessage] | None = None,
        conversation_id: str | None = None,
    ) -> AsyncGenerator[str, None]:
        """
        Gửi tin nhắn đến VSS Agent và stream response về.
        
        VSS Agent sử dụng OpenAI-compatible /generate endpoint.
        Trả về Server-Sent Events với delta chunks.
        """
        client = await self._get_client()

        # Build messages array (OpenAI format)
        messages = [{"role": "system", "content": VSS_SYSTEM_PROMPT}]

        # Thêm history nếu có
        if history:
            for msg in history[-10:]:  # Giữ 10 messages gần nhất
                messages.append({
                    "role": msg.role.value,
                    "content": msg.content,
                })

        # Thêm context về video ID vào user message
        augmented_message = (
            f"[Video Context: sensor_id={video_id}]\n\n{user_message}"
        )
        messages.append({"role": "user", "content": augmented_message})

        payload = {
            "messages": messages,
            "stream": True,
            "user_id": conversation_id or "default",
            # VSS Agent specific params
            "use_knowledge_base": True,
            "sensor_ids": [video_id],
        }

        logger.info(
            "vss_agent.generate_stream.start",
            video_id=video_id,
            message_preview=user_message[:100],
        )

        async with client.stream(
            "POST", "/generate", json=payload
        ) as response:
            response.raise_for_status()
            async for line in response.aiter_lines():
                if not line:
                    continue
                # SSE format: "data: {...}" hoặc "data: [DONE]"
                if line.startswith("data: "):
                    data = line[6:]
                    if data == "[DONE]":
                        return
                    try:
                        chunk = json.loads(data)
                        # Extract text delta từ OpenAI-compatible format
                        choices = chunk.get("choices", [])
                        if choices:
                            delta = choices[0].get("delta", {})
                            content = delta.get("content", "")
                            if content:
                                yield content
                    except json.JSONDecodeError:
                        # Một số implementations trả raw text
                        yield data

    async def generate_once(
        self,
        user_message: str,
        video_id: str,
        history: list[ChatMessage] | None = None,
    ) -> str:
        """
        Non-streaming version của generate.
        Chờ response hoàn chỉnh rồi trả về.
        """
        chunks = []
        async for chunk in self.generate_stream(user_message, video_id, history):
            chunks.append(chunk)
        return "".join(chunks)

    # ─── Static Files (Reports, Snapshots) ───────────────────────────────────

    async def get_static_file_url(self, path: str) -> str:
        """Tạo URL public cho file static của VSS Agent."""
        return f"{self.base_url}/static/{path.lstrip('/')}"

    async def download_report(self, report_path: str) -> bytes:
        """Download nội dung report từ VSS Agent static storage."""
        client = await self._get_client()
        resp = await client.get(f"/static/{report_path.lstrip('/')}")
        resp.raise_for_status()
        return resp.content
