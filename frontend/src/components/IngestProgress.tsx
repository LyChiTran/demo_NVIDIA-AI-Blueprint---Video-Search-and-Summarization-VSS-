'use client'

import { motion } from 'framer-motion'
import { Loader2, CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { IngestJobStatus } from '@/types'

interface IngestProgressProps {
  status: IngestJobStatus | null
}

const STATUS_STEPS = [
  { key: 'uploading', label: 'Uploading' },
  { key: 'processing', label: 'Processing Pipeline' },
  { key: 'completed', label: 'Completed' },
] as const

/**
 * IngestProgress — Thanh tiến trình ingest video.
 * Hiển thị: progress bar + step indicators + message text.
 */
export function IngestProgress({ status }: IngestProgressProps) {
  if (!status) {
    return (
      <div className="glass-card p-5 flex items-center gap-3">
        <Loader2 className="w-5 h-5 text-brand-400 animate-spin" />
        <span className="text-sm text-dark-800">Đang kết nối...</span>
      </div>
    )
  }

  const progress = status.progress_percent ?? 0
  const isFailed = status.status === 'failed'
  const isCompleted = status.status === 'completed'

  // Active step index
  const stepIndex = STATUS_STEPS.findIndex(s => s.key === status.status)

  return (
    <div className="glass-card p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isFailed ? (
            <XCircle className="w-5 h-5 text-red-400" />
          ) : isCompleted ? (
            <CheckCircle2 className="w-5 h-5 text-brand-400" />
          ) : (
            <Loader2 className="w-5 h-5 text-brand-400 animate-spin" />
          )}
          <span className="text-sm font-medium text-white">
            {isFailed ? 'Ingest thất bại' : isCompleted ? 'Hoàn thành!' : 'Đang xử lý...'}
          </span>
        </div>
        <span className={cn(
          'text-sm font-mono font-semibold',
          isFailed ? 'text-red-400' : 'text-brand-400',
        )}>
          {progress.toFixed(0)}%
        </span>
      </div>

      {/* Progress bar */}
      <div className="relative h-2 bg-dark-400/50 rounded-full overflow-hidden">
        <motion.div
          className={cn(
            'absolute top-0 left-0 h-full rounded-full',
            isFailed
              ? 'bg-red-500'
              : 'bg-gradient-to-r from-brand-600 to-brand-400',
          )}
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
        {/* Shimmer effect khi đang processing */}
        {!isFailed && !isCompleted && (
          <div className="absolute inset-0 bg-shimmer-effect animate-shimmer opacity-50 rounded-full" />
        )}
      </div>

      {/* Step indicators */}
      <div className="flex items-center gap-2">
        {STATUS_STEPS.map((step, idx) => (
          <div key={step.key} className="flex items-center gap-2 flex-1">
            <div className="flex items-center gap-1.5">
              <div className={cn(
                'w-2 h-2 rounded-full transition-all duration-300',
                idx < stepIndex || isCompleted
                  ? 'bg-brand-500'
                  : idx === stepIndex
                  ? 'bg-brand-400 animate-pulse'
                  : 'bg-dark-500',
              )} />
              <span className={cn(
                'text-xs',
                idx <= stepIndex || isCompleted ? 'text-dark-800' : 'text-dark-600',
              )}>
                {step.label}
              </span>
            </div>
            {idx < STATUS_STEPS.length - 1 && (
              <div className={cn(
                'flex-1 h-px transition-all duration-500',
                idx < stepIndex ? 'bg-brand-500/50' : 'bg-dark-500/50',
              )} />
            )}
          </div>
        ))}
      </div>

      {/* Message */}
      {status.message && (
        <p className={cn(
          'text-xs',
          isFailed ? 'text-red-400' : 'text-dark-800',
        )}>
          {status.message}
        </p>
      )}
    </div>
  )
}
