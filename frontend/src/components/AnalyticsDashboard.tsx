'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart3, Video, FileText, MessageSquare,
  Search, ShieldAlert, Scissors, Clock,
  RefreshCw, Loader2,
} from 'lucide-react'
import { analyticsApi } from '@/lib/api'
import type { AnalyticsOverview, ActivityItem, ActivityType } from '@/types'

const ACTIVITY_ICONS: Record<ActivityType, React.ElementType> = {
  ingest: Video,
  chat: MessageSquare,
  report: FileText,
  search: Search,
  alert: ShieldAlert,
  clip: Scissors,
}

const ACTIVITY_COLORS: Record<ActivityType, string> = {
  ingest: 'text-brand-400 bg-brand-500/20',
  chat: 'text-accent-cyan bg-accent-cyan/20',
  report: 'text-accent-orange bg-accent-orange/20',
  search: 'text-accent-purple bg-accent-purple/20',
  alert: 'text-red-400 bg-red-500/20',
  clip: 'text-yellow-400 bg-yellow-500/20',
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(0)}s`
  const m = Math.floor(seconds / 60)
  const h = Math.floor(m / 60)
  if (h > 0) return `${h}h ${m % 60}m`
  return `${m}m`
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s trước`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}p trước`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h trước`
  return `${Math.floor(h / 24)} ngày trước`
}

interface StatCardProps {
  icon: React.ElementType
  label: string
  value: string | number
  color: string
  delay?: number
}

function StatCard({ icon: Icon, label, value, color, delay = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="glass-card p-4 space-y-2"
    >
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <div className="text-xl font-bold text-white">{value}</div>
        <div className="text-xs text-dark-700">{label}</div>
      </div>
    </motion.div>
  )
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const Icon = ACTIVITY_ICONS[item.activity_type] || BarChart3
  const colorClass = ACTIVITY_COLORS[item.activity_type] || 'text-white bg-white/10'

  return (
    <div className="flex items-center gap-3 py-2 border-b border-dark-400/20 last:border-0">
      <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${colorClass}`}>
        <Icon className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-white/80 truncate">{item.description}</p>
      </div>
      <span className="text-[10px] text-dark-600 flex-shrink-0">{timeAgo(item.created_at)}</span>
    </div>
  )
}

export function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsOverview | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const load = async () => {
    setIsLoading(true)
    try {
      const result = await analyticsApi.overview()
      setData(result)
    } catch (err) {
      console.error('Analytics failed:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  if (isLoading && !data) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-brand-400" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="text-center py-8 space-y-3">
        <BarChart3 className="w-10 h-10 text-dark-600 mx-auto" />
        <p className="text-sm text-dark-700">Chưa có dữ liệu thống kê</p>
        <button onClick={load} className="btn-brand text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> Tải lại
        </button>
      </div>
    )
  }

  const stats = [
    { icon: Video, label: 'Video đã xử lý', value: data.total_videos, color: 'text-brand-400 bg-brand-500/20', delay: 0 },
    { icon: Clock, label: 'Tổng thời lượng', value: formatDuration(data.total_duration_seconds), color: 'text-accent-cyan bg-accent-cyan/20', delay: 0.05 },
    { icon: FileText, label: 'Báo cáo đã tạo', value: data.total_reports, color: 'text-accent-orange bg-accent-orange/20', delay: 0.1 },
    { icon: MessageSquare, label: 'Câu hỏi đã trả lời', value: data.total_chats, color: 'text-accent-purple bg-accent-purple/20', delay: 0.15 },
    { icon: Search, label: 'Tìm kiếm', value: data.total_searches, color: 'text-yellow-400 bg-yellow-500/20', delay: 0.2 },
    { icon: ShieldAlert, label: 'Alerts phát hiện', value: data.total_alerts, color: 'text-red-400 bg-red-500/20', delay: 0.25 },
    { icon: Scissors, label: 'Clips đã cắt', value: data.total_clips, color: 'text-green-400 bg-green-500/20', delay: 0.3 },
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-brand-400" />
          <span className="text-sm font-semibold text-white">Thống kê hệ thống</span>
        </div>
        <button
          onClick={load}
          disabled={isLoading}
          className="p-1.5 rounded-lg hover:bg-white/5 text-dark-600 hover:text-white transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2">
        {stats.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      {/* Activity feed */}
      {data.recent_activities.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-dark-700 uppercase tracking-wider">Hoạt động gần đây</p>
          <div className="glass-card p-3">
            {data.recent_activities.slice(0, 10).map((item) => (
              <ActivityRow key={item.activity_id} item={item} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
