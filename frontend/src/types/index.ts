/** TypeScript types toàn app */

// ─── Video ────────────────────────────────────────────────────────────────────

export interface VideoInfo {
  sensor_id: string
  name: string
  status: 'active' | 'ingested' | 'processing' | 'unknown'
  duration_seconds?: number
  file_size_bytes?: number
  created_at?: string
  thumbnail_url?: string
  stream_url?: string
}

// ─── Ingest ───────────────────────────────────────────────────────────────────

export type IngestStatus = 'pending' | 'uploading' | 'processing' | 'completed' | 'failed'

export interface IngestJobStatus {
  job_id: string
  sensor_id?: string
  status: IngestStatus
  progress_percent: number
  message: string
  created_at: string
  completed_at?: string
  error?: string
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

export type MessageRole = 'user' | 'assistant' | 'system'

export interface ChatMessage {
  role: MessageRole
  content: string
  timestamp: string
  metadata?: {
    timestamps?: TimestampRef[]
    clips?: ClipRef[]
  }
}

export interface TimestampRef {
  seconds: number
  display: string
  context: string
}

export interface ClipRef {
  start_seconds: number
  end_seconds: number
  url: string
}

export type ChatAction = 'summarize' | 'generate_report' | 'search' | null

// ─── Summary ─────────────────────────────────────────────────────────────────

export interface TimelineEvent {
  timestamp_seconds: number
  timestamp_display: string
  title: string
  description: string
  severity?: 'info' | 'warning' | 'critical'
  thumbnail_url?: string
  clip_url?: string
}

export interface SummaryResponse {
  video_id: string
  executive_summary: string
  timeline_events: TimelineEvent[]
  full_text: string
  generated_at: string
}

// ─── Report ──────────────────────────────────────────────────────────────────

export type ReportFormat = 'markdown' | 'pdf'

export interface ReportResponse {
  report_id: string
  video_id: string
  format: ReportFormat
  content?: string
  download_url?: string
  generated_at: string
}

// ─── Search ──────────────────────────────────────────────────────────────────

export interface SearchResult {
  video_id: string
  video_name: string
  timestamp_seconds: number
  timestamp_display: string
  description: string
  similarity_score: number
  thumbnail_url?: string
  clip_url?: string
}

export interface SearchResponse {
  results: SearchResult[]
  total: number
  query: string
}

// ─── Health ──────────────────────────────────────────────────────────────────

export interface ServiceStatus {
  name: string
  status: 'healthy' | 'degraded' | 'down'
  latency_ms?: number
  message?: string
}

export interface HealthResponse {
  status: string
  version: string
  services: ServiceStatus[]
  timestamp: string
}

// ─── Report Request ───────────────────────────────────────────────────────────

export interface ReportRequest {
  video_id: string
  title?: string
  format?: ReportFormat
  include_snapshots?: boolean
  custom_sections?: string[]
}

// ─── Clips ───────────────────────────────────────────────────────────────────

export interface ClipResponse {
  clip_id: string
  video_id: string
  start_seconds: number
  end_seconds: number
  duration_seconds: number
  download_url: string
  thumbnail_url?: string
  file_size_bytes?: number
  created_at: string
}

export interface ClipRequest {
  video_id: string
  start_seconds: number
  end_seconds: number
  format?: string
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

export type AlertSeverity = 'info' | 'warning' | 'critical'

export interface AlertItem {
  alert_id: string
  video_id: string
  timestamp_seconds: number
  timestamp_display: string
  title: string
  description: string
  severity: AlertSeverity
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  thumbnail_url?: string
  clip_url?: string
}

export interface AlertResponse {
  video_id: string
  alerts: AlertItem[]
  total: number
  critical_count: number
  warning_count: number
  info_count: number
  analyzed_at: string
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export type ActivityType = 'ingest' | 'chat' | 'report' | 'search' | 'alert' | 'clip'

export interface ActivityItem {
  activity_id: string
  activity_type: ActivityType
  description: string
  video_id?: string
  metadata?: Record<string, unknown>
  created_at: string
}

export interface AnalyticsOverview {
  total_videos: number
  total_duration_seconds: number
  total_reports: number
  total_chats: number
  total_searches: number
  total_alerts: number
  total_clips: number
  recent_activities: ActivityItem[]
  generated_at: string
}

