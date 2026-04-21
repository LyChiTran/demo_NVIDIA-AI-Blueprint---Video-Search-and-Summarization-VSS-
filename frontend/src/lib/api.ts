/**
 * API Client — Tất cả calls tới API Bridge (FastAPI :8080)
 * 
 * Trong dev: Next.js rewrite proxy → http://localhost:8080
 * Trong prod: trực tiếp tới API_BASE_URL
 */

import type {
  VideoInfo,
  IngestJobStatus,
  SummaryResponse,
  ReportRequest,
  ReportResponse,
  SearchResponse,
  HealthResponse,
  ClipRequest,
  ClipResponse,
  AlertResponse,
  AnalyticsOverview,
  ActivityItem,
} from '@/types'

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL || ''

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${BASE}/api${path}`
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`API Error ${res.status}: ${err}`)
  }
  return res.json()
}

// ─── Videos ──────────────────────────────────────────────────────────────────

export const videosApi = {
  list: () => apiFetch<{ videos: VideoInfo[]; total: number }>('/videos'),
  get: (videoId: string) => apiFetch<VideoInfo>(`/videos/${videoId}`),
  delete: (videoId: string) =>
    apiFetch<{ message: string }>(`/videos/${videoId}`, { method: 'DELETE' }),
}

// ─── Ingest ──────────────────────────────────────────────────────────────────

export const ingestApi = {
  uploadFile: async (
    file: File,
    name: string,
    description = '',
  ): Promise<{ job_id: string }> => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('name', name)
    formData.append('description', description)
    const res = await fetch(`${BASE}/api/ingest`, { method: 'POST', body: formData })
    if (!res.ok) throw new Error(`Upload failed: ${await res.text()}`)
    return res.json()
  },

  ingestUrl: (sourceUrl: string, name: string) =>
    apiFetch<{ job_id: string }>(`/ingest/url?source_url=${encodeURIComponent(sourceUrl)}&name=${encodeURIComponent(name)}`, { method: 'POST' }),

  getStatus: (jobId: string) => apiFetch<IngestJobStatus>(`/ingest/${jobId}`),

  streamStatus: (jobId: string): EventSource =>
    new EventSource(`${BASE}/api/ingest/${jobId}/status`),
}

// ─── Chat ────────────────────────────────────────────────────────────────────

export interface ChatStreamOptions {
  videoId: string
  message: string
  conversationId?: string
  history?: Array<{ role: string; content: string }>
  action?: 'summarize' | 'generate_report' | 'search'
  actionParams?: Record<string, unknown>
  onDelta: (text: string) => void
  onMetadata?: (data: Record<string, unknown>) => void
  onDone?: (conversationId: string) => void
  onError?: (error: string) => void
}

export async function streamChat(opts: ChatStreamOptions): Promise<void> {
  const res = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      video_id: opts.videoId,
      message: opts.message,
      conversation_id: opts.conversationId,
      history: opts.history || [],
      action: opts.action,
      action_params: opts.actionParams,
    }),
  })

  if (!res.ok) throw new Error(`Chat failed: ${await res.text()}`)

  const reader = res.body?.getReader()
  if (!reader) throw new Error('No response body')

  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!line.trim() || line.startsWith('event: ')) continue
      if (line.startsWith('data: ')) {
        const raw = line.slice(6)
        if (raw === '[DONE]') continue
        try {
          const parsed = JSON.parse(raw)
          if ('text' in parsed) opts.onDelta(parsed.text)
          else if ('timestamps' in parsed || 'clips' in parsed) opts.onMetadata?.(parsed)
          else if ('conversation_id' in parsed && !('text' in parsed)) opts.onDone?.(parsed.conversation_id)
          else if ('error' in parsed) opts.onError?.(parsed.error)
        } catch {
          if (raw && raw !== '[DONE]') opts.onDelta(raw)
        }
      }
    }
  }
}

// ─── Summarize ────────────────────────────────────────────────────────────────

export const summarizeApi = {
  summarize: (videoId: string) =>
    apiFetch<SummaryResponse>(`/summarize/${videoId}`, { method: 'POST' }),
  clearCache: (videoId: string) =>
    apiFetch<{ message: string }>(`/summarize/${videoId}/cache`, { method: 'DELETE' }),
}

// ─── Report ──────────────────────────────────────────────────────────────────

export const reportApi = {
  generate: (body: ReportRequest) =>
    apiFetch<ReportResponse>('/report', { method: 'POST', body: JSON.stringify(body) }),

  get: (reportId: string) => apiFetch<ReportResponse>(`/report/${reportId}`),

  downloadMarkdown: async (reportId: string, filename?: string): Promise<void> => {
    const url = `${BASE}/api/report/${reportId}/download`
    const a = document.createElement('a')
    a.href = url
    a.download = filename || `report-${reportId.slice(0, 8)}.md`
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
  },

  downloadPdf: async (reportId: string, filename?: string): Promise<void> => {
    const url = `${BASE}/api/report/${reportId}/download`
    const res = await fetch(url)
    if (!res.ok) throw new Error('PDF download failed')
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = objectUrl
    a.download = filename || `report-${reportId.slice(0, 8)}.pdf`
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
    URL.revokeObjectURL(objectUrl)
  },
}

// ─── Search ──────────────────────────────────────────────────────────────────

export const searchApi = {
  search: (query: string, videoIds?: string[], maxResults = 10) =>
    apiFetch<SearchResponse>('/search', {
      method: 'POST',
      body: JSON.stringify({ query, video_ids: videoIds, max_results: maxResults, min_similarity: 0.6 }),
    }),
}

// ─── Clips ───────────────────────────────────────────────────────────────────

export const clipsApi = {
  create: (body: ClipRequest) =>
    apiFetch<ClipResponse>('/clips', { method: 'POST', body: JSON.stringify(body) }),

  list: () => apiFetch<ClipResponse[]>('/clips'),

  get: (clipId: string) => apiFetch<ClipResponse>(`/clips/${clipId}`),

  delete: (clipId: string) =>
    apiFetch<{ message: string }>(`/clips/${clipId}`, { method: 'DELETE' }),

  download: (downloadUrl: string, filename?: string) => {
    const url = downloadUrl.startsWith('http') ? downloadUrl : `${BASE}${downloadUrl}`
    const a = document.createElement('a')
    a.href = url
    a.download = filename || 'clip.mp4'
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
  },
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

export const alertsApi = {
  analyze: (videoId: string) =>
    apiFetch<AlertResponse>(`/alerts/${videoId}`, { method: 'POST' }),

  get: (videoId: string) => apiFetch<AlertResponse>(`/alerts/${videoId}`),

  clearCache: (videoId: string) =>
    apiFetch<{ message: string }>(`/alerts/${videoId}/cache`, { method: 'DELETE' }),
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export const analyticsApi = {
  overview: () => apiFetch<AnalyticsOverview>('/analytics/overview'),
  activity: (limit = 50) => apiFetch<ActivityItem[]>(`/analytics/activity?limit=${limit}`),
}

// ─── Health ──────────────────────────────────────────────────────────────────

export const healthApi = {
  check: () => apiFetch<HealthResponse>('/health').catch(() => null),
}
