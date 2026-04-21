'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { Clock, AlertTriangle, AlertCircle, Info, ExternalLink } from 'lucide-react'
import { cn, formatDuration } from '@/lib/utils'
import type { SummaryResponse, TimelineEvent } from '@/types'

interface SummaryTimelineProps {
  summary: SummaryResponse
  onEventClick?: (event: TimelineEvent) => void
  currentSeconds?: number
}

const SEVERITY_CONFIG = {
  info:     { icon: Info,          color: 'text-blue-400',   bg: 'bg-blue-500/10',  border: 'border-blue-500/30' },
  warning:  { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30' },
  critical: { icon: AlertCircle,   color: 'text-red-400',    bg: 'bg-red-500/10',   border: 'border-red-500/30' },
}

/**
 * SummaryTimeline — Hiển thị timeline sự kiện video theo thứ tự thời gian.
 *
 * Features:
 * - Vertical timeline với timestamp markers
 * - Severity indicators (info/warning/critical)
 * - Highlight sự kiện hiện tại (dựa trên currentSeconds)
 * - Click để seek video
 */
export function SummaryTimeline({
  summary,
  onEventClick,
  currentSeconds,
}: SummaryTimelineProps) {
  const events = summary.timeline_events

  return (
    <div className="space-y-4">
      {/* Executive Summary */}
      <div className="glass-card p-4">
        <p className="text-xs font-semibold text-brand-400 uppercase tracking-wider mb-2">
          Tóm tắt chính
        </p>
        <p className="text-sm text-dark-900 leading-relaxed">
          {summary.executive_summary}
        </p>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Sự kiện', value: events.length },
          {
            label: 'Cảnh báo',
            value: events.filter(e => e.severity === 'warning' || e.severity === 'critical').length,
          },
          {
            label: 'Quan trọng',
            value: events.filter(e => e.severity === 'critical').length,
          },
        ].map(stat => (
          <div key={stat.label} className="glass-card p-3 text-center">
            <p className="text-2xl font-bold text-white">{stat.value}</p>
            <p className="text-xs text-dark-800">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Timeline */}
      {events.length === 0 ? (
        <div className="text-center py-8 text-dark-700 text-sm">
          Không có sự kiện nào được phát hiện
        </div>
      ) : (
        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-5 top-3 bottom-3 w-px bg-gradient-to-b from-brand-500/50 via-dark-500/50 to-transparent" />

          <div className="space-y-3 pl-14">
            {events.map((event, idx) => {
              const cfg = SEVERITY_CONFIG[event.severity ?? 'info']
              const Icon = cfg.icon
              const isActive =
                currentSeconds !== undefined &&
                Math.abs(currentSeconds - event.timestamp_seconds) < 5

              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="relative"
                >
                  {/* Timeline dot */}
                  <div className={cn(
                    'absolute -left-9 top-3 w-4 h-4 rounded-full border-2 flex items-center justify-center',
                    'transition-all duration-300',
                    isActive
                      ? 'border-brand-400 bg-brand-400 scale-125'
                      : 'border-dark-500 bg-dark-200',
                  )}>
                    <div className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      isActive ? 'bg-dark-100' : cfg.color.replace('text-', 'bg-').replace('-400', '-500'),
                    )} />
                  </div>

                  {/* Event card */}
                  <button
                    onClick={() => onEventClick?.(event)}
                    className={cn(
                      'w-full text-left glass-card-hover p-4 space-y-2',
                      isActive && 'neon-border',
                    )}
                  >
                    {/* Timestamp + severity */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 font-mono text-xs text-brand-400 bg-brand-500/10 border border-brand-500/20 px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3" />
                          {event.timestamp_display}
                        </span>
                        {event.severity && event.severity !== 'info' && (
                          <span className={cn(
                            'flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border',
                            cfg.bg, cfg.color, cfg.border,
                          )}>
                            <Icon className="w-3 h-3" />
                            {event.severity === 'warning' ? 'Cảnh báo' : 'Quan trọng'}
                          </span>
                        )}
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-dark-600" />
                    </div>

                    {/* Title */}
                    <p className="font-semibold text-sm text-white">{event.title}</p>

                    {/* Description */}
                    <p className="text-xs text-dark-800 leading-relaxed line-clamp-2">
                      {event.description}
                    </p>
                  </button>
                </motion.div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
