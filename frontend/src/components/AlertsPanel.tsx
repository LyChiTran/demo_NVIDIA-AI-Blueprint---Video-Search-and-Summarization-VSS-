'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldAlert, AlertTriangle, Info, Loader2,
  RefreshCw, Clock, ChevronRight, BarChart3,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { alertsApi, clipsApi } from '@/lib/api'
import type { AlertItem, AlertResponse } from '@/types'

interface AlertsPanelProps {
  videoId: string
  onTimestampClick?: (seconds: number) => void
}

const SEVERITY_CONFIG = {
  critical: {
    icon: ShieldAlert,
    label: 'Critical',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    dot: 'bg-red-500',
    badge: 'bg-red-500/20 text-red-400',
  },
  warning: {
    icon: AlertTriangle,
    label: 'Warning',
    color: 'text-yellow-400',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/30',
    dot: 'bg-yellow-400',
    badge: 'bg-yellow-500/20 text-yellow-400',
  },
  info: {
    icon: Info,
    label: 'Info',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    dot: 'bg-blue-400',
    badge: 'bg-blue-500/20 text-blue-400',
  },
}

export function AlertsPanel({ videoId, onTimestampClick }: AlertsPanelProps) {
  const [result, setResult] = useState<AlertResponse | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clippingId, setClippingId] = useState<string | null>(null)

  const handleAnalyze = async () => {
    setIsAnalyzing(true)
    setError(null)
    try {
      const data = await alertsApi.analyze(videoId)
      setResult(data)
    } catch (err) {
      setError('Phân tích thất bại. Vui lòng thử lại.')
      console.error(err)
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleClip = async (alert: AlertItem) => {
    setClippingId(alert.alert_id)
    try {
      const clip = await clipsApi.create({
        video_id: videoId,
        start_seconds: Math.max(0, alert.timestamp_seconds - 5),
        end_seconds: alert.timestamp_seconds + 15,
      })
      clipsApi.download(clip.download_url, `alert-${alert.timestamp_display}.mp4`)
    } catch (err) {
      console.error('Clip failed:', err)
    } finally {
      setClippingId(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Header + Analyze button */}
      {!result && (
        <button
          onClick={handleAnalyze}
          disabled={isAnalyzing}
          className={cn(
            'w-full flex items-center justify-center gap-2 px-5 py-3 rounded-2xl',
            'font-medium text-sm transition-all duration-300',
            'bg-gradient-to-r from-red-500/20 to-orange-500/20',
            'border border-red-500/30',
            'text-red-400 hover:from-red-500/30 hover:to-orange-500/30',
            'disabled:opacity-50 disabled:cursor-not-allowed',
          )}
        >
          {isAnalyzing ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Đang phân tích...</>
          ) : (
            <><ShieldAlert className="w-4 h-4" /> Phát hiện sự kiện bất thường</>
          )}
        </button>
      )}

      {/* Error */}
      {error && (
        <p className="text-sm text-red-400 text-center py-2">{error}</p>
      )}

      {/* Results */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Summary badges */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-dark-700 font-medium">Kết quả:</span>
              {result.critical_count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-500/20 text-red-400">
                  🔴 {result.critical_count} Critical
                </span>
              )}
              {result.warning_count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-yellow-500/20 text-yellow-400">
                  ⚠️ {result.warning_count} Warning
                </span>
              )}
              {result.info_count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-400">
                  ℹ️ {result.info_count} Info
                </span>
              )}
              <button
                onClick={handleAnalyze}
                disabled={isAnalyzing}
                className="ml-auto p-1.5 rounded-lg hover:bg-white/5 text-dark-600 hover:text-white transition-colors"
                title="Phân tích lại"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', isAnalyzing && 'animate-spin')} />
              </button>
            </div>

            {/* Alert list */}
            {result.alerts.length === 0 ? (
              <div className="text-center py-8 space-y-2">
                <ShieldAlert className="w-10 h-10 text-green-500/50 mx-auto" />
                <p className="text-sm text-dark-700">Không phát hiện sự kiện bất thường</p>
              </div>
            ) : (
              <div className="space-y-2">
                {result.alerts.map((alert, idx) => {
                  const cfg = SEVERITY_CONFIG[alert.severity]
                  const Icon = cfg.icon
                  return (
                    <motion.div
                      key={alert.alert_id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      className={cn(
                        'rounded-xl border p-3 space-y-1.5 transition-colors',
                        cfg.bg, cfg.border,
                        'hover:brightness-110',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className={cn('w-4 h-4 flex-shrink-0', cfg.color)} />
                          <span className="text-xs font-semibold text-white truncate">{alert.title}</span>
                        </div>
                        <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-bold flex-shrink-0', cfg.badge)}>
                          {alert.confidence}
                        </span>
                      </div>

                      <p className="text-xs text-dark-800 leading-relaxed pl-6">{alert.description}</p>

                      <div className="flex items-center gap-2 pl-6">
                        <button
                          onClick={() => onTimestampClick?.(alert.timestamp_seconds)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-xs text-dark-700 hover:text-white"
                        >
                          <Clock className="w-3 h-3" />
                          {alert.timestamp_display}
                        </button>
                        <button
                          onClick={() => handleClip(alert)}
                          disabled={clippingId === alert.alert_id}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-xs text-dark-600 hover:text-white disabled:opacity-50"
                        >
                          {clippingId === alert.alert_id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                          Cắt clip
                        </button>
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
