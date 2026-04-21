'use client'

import { useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Zap,
  LayoutPanelLeft,
  MessageSquare,
  Clock,
  FileText,
  Sparkles,
  ShieldAlert,
  BarChart3,
} from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { ChatInterface } from '@/components/ChatInterface'
import { SummaryTimeline } from '@/components/SummaryTimeline'
import { ReportPanel } from '@/components/ReportPanel'
import { AlertsPanel } from '@/components/AlertsPanel'
import { AnalyticsDashboard } from '@/components/AnalyticsDashboard'
import { summarizeApi } from '@/lib/api'
import type { SummaryResponse, TimelineEvent } from '@/types'

type Tab = 'chat' | 'timeline' | 'report' | 'alerts' | 'analytics'

/**
 * Chat Page — Giao diện chính để tương tác với VSS Agent về một video.
 *
 * Layout 2 cột:
 * - Left: tab navigation (Chat / Timeline / Report)
 * - Right: ChatInterface (luôn hiển thị)
 */
export default function ChatPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const videoId = params.videoId as string
  const videoName = searchParams.get('name') || videoId

  const [activeTab, setActiveTab] = useState<Tab>('chat')
  const [summary, setSummary] = useState<SummaryResponse | null>(null)
  const [isSummarizing, setIsSummarizing] = useState(false)
  const [currentSeconds] = useState<number>(0)

  const handleSummarize = async () => {
    if (summary || isSummarizing) return
    setIsSummarizing(true)
    try {
      const result = await summarizeApi.summarize(videoId)
      setSummary(result)
      setActiveTab('timeline')
    } catch (err) {
      console.error('Summarize failed:', err)
    } finally {
      setIsSummarizing(false)
    }
  }

  const handleEventClick = (event: TimelineEvent) => {
    // TODO: seek video player to timestamp
    console.log('Seek to:', event.timestamp_seconds)
  }

  const TABS: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'chat',      label: 'Chat',       icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'timeline',  label: 'Timeline',   icon: <Clock className="w-4 h-4" /> },
    { id: 'report',    label: 'Báo cáo',   icon: <FileText className="w-4 h-4" /> },
    { id: 'alerts',    label: 'Alerts',     icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics',  icon: <BarChart3 className="w-4 h-4" /> },
  ]

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Top bar */}
      <header className="border-b border-dark-400/30 backdrop-blur-xl bg-dark-50/80 flex-shrink-0">
        <div className="max-w-full px-4 h-14 flex items-center gap-4">
          <Link href="/" className="p-2 rounded-lg hover:bg-dark-400/50 text-dark-700 hover:text-white transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-brand flex items-center justify-center flex-shrink-0">
              <Zap className="w-3.5 h-3.5 text-dark-100" />
            </div>
            <span className="font-semibold text-white text-sm truncate">{videoName}</span>
            <span className="text-xs text-dark-700 font-mono hidden sm:block">#{videoId.slice(0, 8)}</span>
          </div>

          {/* Summarize button */}
          <button
            onClick={handleSummarize}
            disabled={isSummarizing || !!summary}
            className={cn(
              'hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium',
              'border transition-all duration-200',
              summary
                ? 'border-brand-500/30 text-brand-500 bg-brand-500/10'
                : 'border-dark-400/50 text-dark-800 hover:border-brand-500/50 hover:text-brand-400',
              'disabled:opacity-50',
            )}
          >
            <Sparkles className={cn('w-3.5 h-3.5', isSummarizing && 'animate-spin')} />
            {isSummarizing ? 'Đang tóm tắt...' : summary ? 'Đã tóm tắt' : 'Tóm tắt video'}
          </button>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* ─── Left panel (tabs) ─────────────────────────────────── */}
        <div className="w-80 lg:w-96 border-r border-dark-400/30 flex flex-col flex-shrink-0">
          {/* Tab navigation */}
          <div className="flex border-b border-dark-400/30 flex-shrink-0">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium',
                  'transition-all duration-200 border-b-2',
                  activeTab === tab.id
                    ? 'border-brand-500 text-brand-400 bg-brand-500/5'
                    : 'border-transparent text-dark-700 hover:text-dark-800',
                )}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto p-4">
            <AnimatePresence mode="wait">
              {activeTab === 'chat' && (
                <motion.div
                  key="chat-placeholder"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-3"
                >
                  <p className="text-xs text-dark-700">
                    Chat với AI Agent về nội dung video này. Sử dụng các nút nhanh bên phải.
                  </p>
                  <div className="glass-card p-4 space-y-2">
                    <p className="text-xs font-semibold text-white">Gợi ý câu hỏi</p>
                    {SAMPLE_QUESTIONS.map((q, i) => (
                      <p key={i} className="text-xs text-dark-800 py-1.5 border-b border-dark-400/20 last:border-0">
                        {q}
                      </p>
                    ))}
                  </div>
                  
                  {/* Mobile summarize */}
                  <button
                    onClick={handleSummarize}
                    disabled={isSummarizing || !!summary}
                    className="sm:hidden btn-ghost w-full justify-center text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isSummarizing ? 'Đang tóm tắt...' : 'Tóm tắt video'}
                  </button>
                </motion.div>
              )}

              {activeTab === 'timeline' && (
                <motion.div
                  key="timeline"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                >
                  {!summary ? (
                    <div className="text-center py-8 space-y-3">
                      <Clock className="w-10 h-10 text-dark-600 mx-auto" />
                      <p className="text-sm text-dark-800">Chưa có timeline</p>
                      <button
                        onClick={handleSummarize}
                        disabled={isSummarizing}
                        className="btn-brand text-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Tạo timeline ngay
                      </button>
                    </div>
                  ) : (
                    <SummaryTimeline
                      summary={summary}
                      onEventClick={handleEventClick}
                      currentSeconds={currentSeconds}
                    />
                  )}
                </motion.div>
              )}

              {activeTab === 'report' && (
                <motion.div
                  key="report"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                >
                  <ReportPanel videoId={videoId} videoName={videoName} />
                </motion.div>
              )}
              {activeTab === 'alerts' && (
                <motion.div
                  key="alerts"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                >
                  <AlertsPanel
                    videoId={videoId}
                    onTimestampClick={(seconds) => console.log('Alert seek to:', seconds)}
                  />
                </motion.div>
              )}

              {activeTab === 'analytics' && (
                <motion.div
                  key="analytics"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                >
                  <AnalyticsDashboard />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* ─── Right panel (chat) ─────────────────────────────────── */}
        <div className="flex-1 overflow-hidden">
          <ChatInterface
            videoId={videoId}
            videoName={videoName}
            onTimestampClick={(seconds) => {
              // Update current seconds for timeline highlighting
              console.log('Jump to:', seconds)
            }}
          />
        </div>
      </div>
    </div>
  )
}

const SAMPLE_QUESTIONS = [
  '"Tóm tắt nội dung chính của video này"',
  '"Có sự kiện bất thường nào không?"',
  '"Những người xuất hiện trong video là ai?"',
  '"Mô tả cảnh ở phút 05:30"',
  '"Tạo báo cáo chi tiết về video"',
]
