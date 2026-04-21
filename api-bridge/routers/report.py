"""
Report Router — Tạo báo cáo phân tích video.

Endpoints:
  POST /api/report           → Tạo report mới
  GET  /api/report/{id}      → Lấy report (Markdown hoặc PDF)
  GET  /api/report/{id}/pdf  → Download PDF
"""
from __future__ import annotations

import uuid
import structlog
from datetime import datetime
from fastapi import APIRouter, Request, HTTPException
from fastapi.responses import Response
from models.schemas import ReportRequest, ReportResponse, ReportFormat
from prompts.system_prompt import REPORT_PROMPT

logger = structlog.get_logger(__name__)
router = APIRouter()

_report_store: dict[str, ReportResponse] = {}


@router.post("", response_model=ReportResponse)
async def generate_report(body: ReportRequest, request: Request) -> ReportResponse:
    """
    Tạo báo cáo phân tích chuyên nghiệp cho video.
    """
    from main import settings
    report_id = str(uuid.uuid4())
    
    # Build custom prompt nếu có sections tùy chỉnh
    prompt = REPORT_PROMPT
    if body.custom_sections:
        extra = "\n\nAdditional sections to include:\n" + "\n".join(
            f"- {s}" for s in body.custom_sections
        )
        prompt += extra
    
    if body.title:
        prompt = f"Report title: {body.title}\n\n" + prompt

    logger.info("report.generating", video_id=body.video_id, report_id=report_id)

    try:
        if settings.standalone_mode and settings.nvidia_api_key:
            import openai
            client = openai.AsyncOpenAI(
                base_url="https://integrate.api.nvidia.com/v1",
                api_key=settings.nvidia_api_key
            )
            
            mock_context = f"Video ID: {body.video_id}.\nContext:\n- [00:15] Several players are seen running across the field.\n- [01:20] A goal is scored by the home team, crowd cheers.\n- [02:45] Referee stops play for a foul near the penalty box.\n- [05:10] Match highlights are shown in slow motion.\n\n"
            
            response = await client.chat.completions.create(
                model="meta/llama-3.1-70b-instruct",
                messages=[
                    {"role": "system", "content": "You are a senior AI Video Analyst. Provide detailed timestamps in the format [MM:SS] when discussing events."},
                    {"role": "user", "content": mock_context + prompt}
                ],
                temperature=0.2,
                top_p=0.7,
                max_tokens=2048,
            )
            markdown_content = response.choices[0].message.content
        else:
            vss = request.app.state.vss
            # Gọi VSS Agent
            markdown_content = await vss.generate_once(
                user_message=prompt,
                video_id=body.video_id,
            )

        report = ReportResponse(
            report_id=report_id,
            video_id=body.video_id,
            format=body.format,
            content=markdown_content,
            generated_at=datetime.utcnow(),
        )
        
        # Nếu request PDF, convert dùng reportlab
        if body.format == ReportFormat.PDF:
            try:
                from services.pdf_service import markdown_to_pdf
                pdf_path = f"static/reports/{report_id}.pdf"
                report_title = body.title or f"VSS Report — {body.video_id[:8]}"
                markdown_to_pdf(markdown_content, pdf_path, title=report_title)
                report.download_url = f"/static/reports/{report_id}.pdf"
            except Exception as pdf_err:
                logger.warning("report.pdf_failed", error=str(pdf_err))
                report.format = ReportFormat.MARKDOWN

        _report_store[report_id] = report

        # Log activity
        from routers.analytics import log_activity
        from models.schemas import ActivityType
        log_activity(
            ActivityType.REPORT,
            f"Báo cáo '{body.title or 'không có tiêu đề'}' được tạo (format: {body.format})",
            video_id=body.video_id,
            metadata={"report_id": report_id, "format": body.format},
        )

        # Gửi webhook
        from services import webhook_service
        await webhook_service.on_report_generated(report_id, body.video_id, body.format)

        logger.info("report.generated", report_id=report_id)
        return report

    except Exception as e:
        logger.error("report.error", report_id=report_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Report generation failed: {e}")


@router.get("/{report_id}", response_model=ReportResponse)
async def get_report(report_id: str) -> ReportResponse:
    """Lấy report đã tạo."""
    report = _report_store.get(report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


@router.get("/{report_id}/download")
async def download_report(report_id: str) -> Response:
    """Download report dưới dạng Markdown file."""
    report = _report_store.get(report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    
    if not report.content:
        raise HTTPException(status_code=404, detail="Report content not available")
    
    filename = f"vss-report-{report_id[:8]}.md"
    return Response(
        content=report.content.encode("utf-8"),
        media_type="text/markdown",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ─── PDF Conversion ──────────────────────────────────────────────────────────

async def _convert_to_pdf(report_id: str, markdown: str) -> str:
    """
    Convert Markdown sang PDF dùng WeasyPrint hoặc pandoc.
    
    Cần install: pip install weasyprint markdown
    Hoặc: apt-get install pandoc
    """
    import os
    pdf_path = f"static/reports/{report_id}.pdf"
    os.makedirs("static/reports", exist_ok=True)
    
    try:
        # Thử WeasyPrint (cần libcairo2)
        import markdown as md
        from weasyprint import HTML, CSS
        
        html_content = md.markdown(
            markdown,
            extensions=["tables", "fenced_code", "toc"],
        )
        
        # Styled HTML template
        html_full = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: 'Helvetica Neue', Arial, sans-serif; margin: 40px; color: #1a1a2e; }}
                h1 {{ color: #16213e; border-bottom: 3px solid #0f3460; padding-bottom: 10px; }}
                h2 {{ color: #16213e; border-bottom: 1px solid #e0e0e0; }}
                table {{ border-collapse: collapse; width: 100%; margin: 20px 0; }}
                th {{ background: #0f3460; color: white; padding: 8px 12px; }}
                td {{ border: 1px solid #ddd; padding: 8px 12px; }}
                tr:nth-child(even) {{ background: #f8f9fa; }}
                code {{ background: #f4f4f4; padding: 2px 6px; border-radius: 3px; }}
                pre {{ background: #1a1a2e; color: #e0e0e0; padding: 16px; border-radius: 6px; overflow-x: auto; }}
                .timestamp {{ color: #0f3460; font-weight: bold; font-family: monospace; }}
            </style>
        </head>
        <body>
            {html_content}
        </body>
        </html>
        """
        
        HTML(string=html_full).write_pdf(pdf_path)
        return pdf_path
        
    except ImportError:
        # Fallback: lưu Markdown với .md extension
        md_path = f"static/reports/{report_id}.md"
        with open(md_path, "w", encoding="utf-8") as f:
            f.write(markdown)
        return md_path
