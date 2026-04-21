'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Send,
  Loader2,
  FileText,
  ScanSearch,
  Sparkles,
  Bot,
  User,
  Clock,
  Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useChat } from '@/hooks/useChat'
import type { ChatMessage, TimestampRef, ChatAction } from '@/types'

interface ChatInterfaceProps {
  videoId: string
  videoName: string
  onTimestampClick?: (seconds: number) => void
}

/**
 * ChatInterface — Giao diện chat với VSS Agent.
 *
 * Features:
 * - Streaming message display
 * - Quick action buttons (Summarize, Report)
 * - Timestamp pills trong messages
 * - Markdown rendering
 * - Auto-scroll
 */
export function ChatInterface({ videoId, videoName, onTimestampClick }: ChatInterfaceProps) {
  const { messages, isStreaming, timestamps, sendMessage, clearChat } = useChat()
  const [input, setInput] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async (action?: ChatAction) => {
    const text = input.trim()
    if ((!text && !action) || isStreaming) return
    setInput('')
    await sendMessage(videoId, text || ' ', action)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // ─── Quick actions ────────────────────────────────────────────────────────
  const QUICK_ACTIONS: Array<{
    label: string
    icon: React.ReactNode
    action: ChatAction
    color: string
  }> = [
    {
      label: 'Tóm tắt video',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      action: 'summarize',
      color: 'border-brand-500/40 text-brand-400 hover:bg-brand-500/10',
    },
    {
      label: 'Tạo báo cáo',
      icon: <FileText className="w-3.5 h-3.5" />,
      action: 'generate_report',
      color: 'border-accent-cyan/40 text-accent-cyan hover:bg-accent-cyan/10',
    },
    {
      label: 'Tìm kiếm',
      icon: <ScanSearch className="w-3.5 h-3.5" />,
      action: 'search',
      color: 'border-accent-purple/40 text-accent-purple hover:bg-accent-purple/10',
    },
  ]

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-dark-400/30">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-brand-400" />
          <span className="font-semibold text-sm text-white">VSS Agent</span>
          <span className="text-dark-700 text-xs">·</span>
          <span className="text-xs text-dark-800 truncate max-w-[150px]">{videoName}</span>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearChat}
            className="p-1.5 rounded-lg hover:bg-dark-400/50 text-dark-700 hover:text-red-400 transition-colors"
            title="Xóa chat"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {/* Empty state */}
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500/20 to-brand-500/5 border border-brand-500/20 flex items-center justify-center animate-float">
              <Bot className="w-8 h-8 text-brand-400" />
            </div>
            <div>
              <p className="text-white font-medium">Hỏi về video của bạn</p>
              <p className="text-sm text-dark-800 mt-1 max-w-xs">
                Tôi có thể tóm tắt nội dung, trả lời câu hỏi về video, tìm kiếm cảnh quay, và tạo báo cáo.
              </p>
            </div>
          </div>
        )}

        {/* Message list */}
        <AnimatePresence initial={false}>
          {messages.map((msg, idx) => (
            <MessageBubble
              key={idx}
              message={msg}
              onTimestampClick={onTimestampClick}
            />
          ))}
        </AnimatePresence>

        {/* Streaming indicator */}
        {isStreaming && messages[messages.length - 1]?.content === '' && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-500/20 border border-brand-500/30 flex items-center justify-center flex-shrink-0">
              <Bot className="w-4 h-4 text-brand-400" />
            </div>
            <div className="flex items-center gap-1 py-2">
              {[0, 1, 2].map(i => (
                <motion.div
                  key={i}
                  className="w-2 h-2 rounded-full bg-brand-400"
                  animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick actions */}
      <div className="px-5 py-2 flex gap-2 overflow-x-auto scrollbar-hidden border-t border-dark-400/20">
        {QUICK_ACTIONS.map(qa => (
          <button
            key={qa.action}
            onClick={() => handleSend(qa.action)}
            disabled={isStreaming}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium',
              'border transition-all duration-200 whitespace-nowrap',
              'disabled:opacity-40 disabled:cursor-not-allowed',
              qa.color,
            )}
          >
            {qa.icon}
            {qa.label}
          </button>
        ))}
      </div>

      {/* Input area */}
      <div className="px-5 pb-5 pt-2">
        <div className={cn(
          'flex items-end gap-3 p-3 rounded-2xl',
          'bg-dark-300/50 border border-dark-400/50',
          'focus-within:border-brand-500/50 focus-within:ring-1 focus-within:ring-brand-500/30',
          'transition-all duration-200',
        )}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Hỏi về video... (Enter để gửi, Shift+Enter xuống dòng)"
            rows={1}
            className={cn(
              'flex-1 bg-transparent text-white text-sm resize-none outline-none',
              'placeholder:text-dark-700 leading-relaxed max-h-32',
            )}
            style={{ minHeight: '24px' }}
          />
          <button
            onClick={() => handleSend()}
            disabled={(!input.trim() && !isStreaming) || isStreaming}
            className={cn(
              'w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0',
              'transition-all duration-200',
              input.trim() && !isStreaming
                ? 'bg-brand-500 hover:bg-brand-400 text-dark-100 shadow-glow-green'
                : 'bg-dark-400/50 text-dark-700 cursor-not-allowed',
            )}
          >
            {isStreaming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
        <p className="text-xs text-dark-700 mt-2 text-center">
          VSS Agent powered by Cosmos Reason2 VLM + Nemotron LLM
        </p>
      </div>
    </div>
  )
}

// ─── Message Bubble ───────────────────────────────────────────────────────────

function MessageBubble({
  message,
  onTimestampClick,
}: {
  message: ChatMessage
  onTimestampClick?: (seconds: number) => void
}) {
  const isUser = message.role === 'user'

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('flex gap-3', isUser && 'flex-row-reverse')}
    >
      {/* Avatar */}
      <div className={cn(
        'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5',
        isUser
          ? 'bg-brand-500/20 border border-brand-500/30'
          : 'bg-dark-400/50 border border-dark-500/30',
      )}>
        {isUser
          ? <User className="w-4 h-4 text-brand-400" />
          : <Bot className="w-4 h-4 text-dark-800" />
        }
      </div>

      {/* Content */}
      <div className={cn('flex flex-col gap-1 max-w-[80%]', isUser && 'items-end')}>
        <div className={cn(
          'px-4 py-3 rounded-2xl text-sm',
          isUser
            ? 'bg-brand-500/20 border border-brand-500/30 text-white rounded-tr-sm'
            : 'bg-dark-300/60 border border-dark-400/30 text-dark-900 rounded-tl-sm',
        )}>
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <div className="prose-dark">
              <MarkdownWithTimestamps
                content={message.content}
                onTimestampClick={onTimestampClick}
              />
            </div>
          )}
        </div>

        {/* Timestamp metadata pills */}
        {message.metadata?.timestamps && message.metadata.timestamps.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {message.metadata.timestamps.slice(0, 5).map((ts, i) => (
              <button
                key={i}
                onClick={() => onTimestampClick?.(ts.seconds)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs
                           bg-brand-500/15 border border-brand-500/30 text-brand-400
                           hover:bg-brand-500/25 transition-colors font-mono"
              >
                <Clock className="w-3 h-3" />
                {ts.display}
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ─── Markdown renderer với timestamp highlighting ─────────────────────────────

const TIMESTAMP_RE = /\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?/g

function MarkdownWithTimestamps({
  content,
  onTimestampClick,
}: {
  content: string
  onTimestampClick?: (seconds: number) => void
}) {
  if (!content) return null

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // Render timestamps as clickable pills
        p: ({ children }) => (
          <p>{processTimestamps(children, onTimestampClick)}</p>
        ),
        li: ({ children }) => (
          <li>{processTimestamps(children, onTimestampClick)}</li>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  )
}

function processTimestamps(
  children: React.ReactNode,
  onTimestampClick?: (seconds: number) => void,
): React.ReactNode {
  if (typeof children !== 'string') return children

  const parts = children.split(TIMESTAMP_RE)
  return parts.map((part, i) => {
    const tsMatch = part.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
    if (tsMatch) {
      const [_, a, b, c] = tsMatch
      const seconds = c
        ? parseInt(a) * 3600 + parseInt(b) * 60 + parseInt(c)
        : parseInt(a) * 60 + parseInt(b)
      return (
        <button
          key={i}
          onClick={() => onTimestampClick?.(seconds)}
          className="timestamp-badge mx-0.5"
        >
          <Clock className="w-3 h-3" />
          {part}
        </button>
      )
    }
    return part
  })
}
