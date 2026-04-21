"""
API Bridge Dockerfile.
Build Python FastAPI bridge trong môi trường container.
"""
FROM python:3.11-slim

# System dependencies cho PDF generation (WeasyPrint)
RUN apt-get update && apt-get install -y \
    libcairo2-dev \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libgdk-pixbuf2.0-0 \
    libffi-dev \
    shared-mime-info \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies
COPY pyproject.toml .
RUN pip install --no-cache-dir build && \
    pip install --no-cache-dir -e ".[dev]" || \
    pip install --no-cache-dir \
        fastapi uvicorn httpx python-multipart sse-starlette \
        python-dotenv pydantic pydantic-settings aiofiles structlog \
        weasyprint markdown

# Copy source
COPY . .

# Create static directories
RUN mkdir -p static/thumbnails static/reports

EXPOSE 8080

CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
