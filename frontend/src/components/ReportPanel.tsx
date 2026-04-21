'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  FileText,
  Download,
  Loader2,
  Sparkles,
  Eye,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { reportApi } from '@/lib/api'
import type { ReportResponse } from '@/types'

interface ReportPanelProps {
  videoId: string
  videoName: string
}

/**
 * ReportPanel — Tạo và xem báo cáo phân tích video.
 *
 * Features:
 * - Nút generate report (Markdown hoặc PDF)
 * - Preview Markdown trong panel
 * - Download Markdown/PDF
 * - Loading state với animation
 */
export function ReportPanel({ videoId, videoName }: ReportPanelProps) {
  const [report, setReport] = useState<ReportResponse | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleGenerate = async (format: 'markdown' | 'pdf' = 'markdown') => {
    setIsGenerating(true)
    setError(null)
    
    try {
      const result = await reportApi.generate({
        video_id: videoId,
        title: `Analysis Report — ${videoName}`,
        format,
        include_snapshots: true,
      })
      setReport(result)
      setShowPreview(true)
    } catch (err) {
      setError('Không thể tạo báo cáo. Vui lòng thử lại.')
      console.error('Report generation failed:', err)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleDownload = () => {
    if (!report) return
    reportApi.downloadMarkdown(report.report_id, `vss-report-${videoName}.md`)
  }

  const handleDownloadPdf = async () => {
    if (!report) {
      // Tạo PDF ngay
      await handleGenerate('pdf')
      return
    }
    if (report.download_url) {
      reportApi.downloadPdf(report.report_id, `vss-report-${videoName}.pdf`)
    } else {
      // Re-generate as PDF
      setIsGenerating(true)
      try {
        const result = await reportApi.generate({
          video_id: videoId,
          title: `Analysis Report — ${videoName}`,
          format: 'pdf',
          include_snapshots: true,
        })
        if (result.download_url) {
          reportApi.downloadPdf(result.report_id, `vss-report-${videoName}.pdf`)
        }
      } finally {
        setIsGenerating(false)
      }
    }
  }


  return (
    <div className="space-y-3">
      {/* Generate buttons */}
      {!report && (
        <div className="space-y-2">
          <button
            onClick={() => handleGenerate('markdown')}
            disabled={isGenerating}
            className={cn(
              'w-full flex items-center justify-center gap-2 px-5 py-3 rounded-2xl',
              'font-medium text-sm transition-all duration-300',
              'bg-gradient-to-r from-accent-cyan/20 to-brand-500/20',
              'border border-accent-cyan/30',
              'text-accent-cyan hover:from-accent-cyan/30 hover:to-brand-500/30',
              'disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            {isGenerating ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Đang tạo báo cáo...</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Tạo báo cáo Markdown</>
            )}
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={isGenerating}
            className={cn(
              'w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl',
              'font-medium text-sm transition-all duration-300',
              'bg-white/5 border border-white/10',
              'text-white/60 hover:text-white hover:bg-white/10',
              'disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            <Download className="w-4 h-4" />
            Xuất thẳng ra PDF
          </button>
        </div>
      )}

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-sm text-red-400 text-center"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Report ready */}
      <AnimatePresence>
        {report && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}

            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            {/* Action bar */}
            <div className="flex gap-2">
              <button
                onClick={() => setShowPreview(!showPreview)}
                className="btn-ghost flex-1 justify-center"
              >
                <Eye className="w-4 h-4" />
                {showPreview ? 'Ẩn preview' : 'Xem preview'}
              </button>
              <button onClick={handleDownload} className="btn-brand flex-1 justify-center">
                <Download className="w-4 h-4" />
                Tải về
              </button>
              <button
                onClick={() => handleGenerate('markdown')}
                disabled={isGenerating}
                className="btn-ghost px-3"
                title="Tạo lại"
              >
                <Sparkles className="w-4 h-4" />
              </button>
            </div>

            {/* Markdown preview */}
            <AnimatePresence>
              {showPreview && report.content && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="glass-card p-5 max-h-[60vh] overflow-y-auto">
                    <div className="prose-dark">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {report.content}
                      </ReactMarkdown>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
