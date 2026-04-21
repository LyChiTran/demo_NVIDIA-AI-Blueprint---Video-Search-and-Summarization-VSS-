"""
Chat Router — SSE streaming chat với VSS Agent.

Endpoints:
  POST /api/chat          → Chat với video context (SSE stream)
  GET  /api/chat/history  → Lấy conversation history
"""
from __future__ import annotations

import json
import uuid
import structlog
from typing import Any, AsyncGenerator

from fastapi import APIRouter, Request, HTTPException
from sse_starlette.sse import EventSourceResponse

from models.schemas import ChatRequest, ChatMessage, MessageRole
from prompts.system_prompt import SUMMARIZE_PROMPT, REPORT_PROMPT, VQA_PROMPT_TEMPLATE

logger = structlog.get_logger(__name__)
router = APIRouter()

# In-memory conversation store (production: dùng Redis)
_conversations: dict[str, list[ChatMessage]] = {}


@router.post("")
async def chat(request: Request, body: ChatRequest) -> EventSourceResponse:
    """
    Chat với VSS Agent về nội dung video.
    """
    vss = request.app.state.vss
    from main import settings
    conversation_id = body.conversation_id or str(uuid.uuid4())

    # Lấy history hiện tại hoặc tạo mới
    history = _conversations.get(conversation_id, [])

    # Xây dựng message cuối cùng dựa trên action
    final_message = body.message
    if body.action == "summarize":
        final_message = SUMMARIZE_PROMPT
    elif body.action == "generate_report":
        final_message = REPORT_PROMPT
    elif body.action == "search" and body.action_params:
        query = body.action_params.get("query", body.message)
        final_message = f"Search the video for: {query}\nProvide timestamps and descriptions for each match."

    async def event_stream() -> AsyncGenerator[dict[str, Any], None]:
        """Generator tạo SSE events từ VSS Agent stream."""
        full_response = ""
        
        try:
            # Gửi conversation_id về client
            yield {
                "event": "start",
                "data": json.dumps({"conversation_id": conversation_id}),
            }

            if settings.standalone_mode and settings.nvidia_api_key:
                import openai
                client = openai.AsyncOpenAI(
                    base_url="https://integrate.api.nvidia.com/v1",
                    api_key=settings.nvidia_api_key
                )
                
                messages = []
                # System prompt for Nemotron
                messages.append({"role": "system", "content": "You are a senior AI Video Analyst. Provide detailed timestamps in the format [MM:SS] when discussing events."})
                for m in history:
                    messages.append({"role": "user" if m.role == MessageRole.USER else "assistant", "content": m.content})
                
                # Append context for Standalone mode since we don't have real VST frames
                mock_context = f"The user is asking about a video (ID: {body.video_id}). Use the following context to answer:\n"
                mock_context += "- [00:15] Several players are seen running across the field.\n"
                mock_context += "- [01:20] A goal is scored by the home team, crowd cheers.\n"
                mock_context += "- [02:45] Referee stops play for a foul near the penalty box.\n"
                mock_context += "- [05:10] Match highlights are shown in slow motion.\n\n"
                
                user_content = mock_context + final_message
                messages.append({"role": "user", "content": user_content})

                response = await client.chat.completions.create(
                    model="meta/llama-3.1-70b-instruct", # Using Llama-3.1-70B instead of Nemotron since it's universally available on NVIDIA NIM
                    messages=messages,
                    temperature=0.2,
                    top_p=0.7,
                    max_tokens=1024,
                    stream=True
                )
                
                async for chunk in response:
                    if chunk.choices[0].delta.content is not None:
                        text_chunk = chunk.choices[0].delta.content
                        full_response += text_chunk
                        yield {
                            "event": "delta",
                            "data": json.dumps({"text": text_chunk}),
                        }
            else:
                # Stream từ VSS Agent
                async for chunk in vss.generate_stream(
                    user_message=final_message,
                    video_id=body.video_id,
                    history=history,
                    conversation_id=conversation_id,
                ):
                    full_response += chunk
                    yield {
                        "event": "delta",
                        "data": json.dumps({"text": chunk}),
                    }

            # Lưu vào history
            user_msg = ChatMessage(role=MessageRole.USER, content=final_message)
            assistant_msg = ChatMessage(
                role=MessageRole.ASSISTANT, 
                content=full_response,
            )
            history.extend([user_msg, assistant_msg])
            _conversations[conversation_id] = history[-20:]  # Giữ 20 messages

            # Parse timestamps từ response
            timestamps = _extract_timestamps(full_response)
            if timestamps:
                yield {
                    "event": "metadata",
                    "data": json.dumps({"timestamps": timestamps}),
                }

            yield {"event": "done", "data": json.dumps({"conversation_id": conversation_id})}

        except Exception as e:
            logger.error(
                "chat.stream_error",
                video_id=body.video_id,
                error=str(e),
                exc_info=True,
            )
            yield {
                "event": "error",
                "data": json.dumps({"error": str(e)}),
            }

    return EventSourceResponse(event_stream())


@router.get("/history/{conversation_id}")
async def get_history(conversation_id: str) -> dict[str, Any]:
    """Lấy lịch sử chat của một conversation."""
    history = _conversations.get(conversation_id, [])
    return {
        "conversation_id": conversation_id,
        "messages": [m.model_dump() for m in history],
        "total": len(history),
    }


@router.delete("/history/{conversation_id}")
async def clear_history(conversation_id: str) -> dict[str, str]:
    """Xóa lịch sử chat."""
    _conversations.pop(conversation_id, None)
    return {"message": "History cleared"}


# ─── Helpers ─────────────────────────────────────────────────────────────────

import re

_TIMESTAMP_PATTERN = re.compile(
    r'\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?'
)

def _extract_timestamps(text: str) -> list[dict[str, Any]]:
    """
    Parse timestamps từ AI response text.
    Hỗ trợ format: [HH:MM:SS], [MM:SS], HH:MM:SS, MM:SS
    """
    timestamps = []
    for match in _TIMESTAMP_PATTERN.finditer(text):
        groups = match.groups()
        if groups[2] is not None:
            # HH:MM:SS
            h, m, s = int(groups[0]), int(groups[1]), int(groups[2])
        else:
            # MM:SS
            h, m, s = 0, int(groups[0]), int(groups[1])
        
        total_seconds = h * 3600 + m * 60 + s
        display = f"{h:02d}:{m:02d}:{s:02d}" if groups[2] else f"{m:02d}:{s:02d}"
        
        # Lấy context text xung quanh timestamp
        start = max(0, match.start() - 5)
        end = min(len(text), match.end() + 100)
        context = text[start:end].strip()
        
        timestamps.append({
            "seconds": total_seconds,
            "display": display,
            "context": context,
        })
    
    # Deduplicate theo seconds
    seen = set()
    unique = []
    for t in timestamps:
        if t["seconds"] not in seen:
            seen.add(t["seconds"])
            unique.append(t)
    
    return unique[:20]  # Tối đa 20 timestamps
