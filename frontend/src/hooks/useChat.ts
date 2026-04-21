'use client'

import { useCallback, useRef, useState } from 'react'
import type { ChatMessage, TimestampRef, ChatAction } from '@/types'
import { streamChat } from '@/lib/api'

interface UseChatResult {
  messages: ChatMessage[]
  isStreaming: boolean
  conversationId: string | null
  timestamps: TimestampRef[]
  sendMessage: (
    videoId: string,
    content: string,
    action?: ChatAction,
  ) => Promise<void>
  clearChat: () => void
}

/**
 * Hook quản lý toàn bộ chat state:
 * - Message history
 * - SSE streaming response
 * - Timestamp extraction từ responses
 * - Quick actions (summarize, report)
 */
export function useChat(): UseChatResult {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [timestamps, setTimestamps] = useState<TimestampRef[]>([])
  const abortRef = useRef<(() => void) | null>(null)

  const sendMessage = useCallback(async (
    videoId: string,
    content: string,
    action: ChatAction = null,
  ) => {
    if (isStreaming) return

    // Thêm user message
    const userMsg: ChatMessage = {
      role: 'user',
      content: action === 'summarize'
        ? '📹 Tóm tắt video với timestamps...'
        : action === 'generate_report'
        ? '📋 Tạo báo cáo phân tích...'
        : content,
      timestamp: new Date().toISOString(),
    }
    setMessages(prev => [...prev, userMsg])
    setIsStreaming(true)

    // Placeholder cho assistant message
    const assistantMsg: ChatMessage = {
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    }
    setMessages(prev => [...prev, assistantMsg])

    try {
      await streamChat({
        videoId,
        message: content,
        conversationId: conversationId || undefined,
        history: messages.map(m => ({ role: m.role, content: m.content })),
        action: action || undefined,
        onDelta: (text) => {
          setMessages(prev => {
            const updated = [...prev]
            const last = updated[updated.length - 1]
            if (last.role === 'assistant') {
              updated[updated.length - 1] = {
                ...last,
                content: last.content + text,
              }
            }
            return updated
          })
        },
        onMetadata: (data) => {
          if (data.timestamps && Array.isArray(data.timestamps)) {
            setTimestamps(prev => [...prev, ...(data.timestamps as TimestampRef[])])
          }
        },
        onDone: (convId) => {
          setConversationId(convId)
          setIsStreaming(false)
        },
        onError: (err) => {
          setMessages(prev => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: `❌ Lỗi: ${err}`,
            }
            return updated
          })
          setIsStreaming(false)
        },
      })
    } catch (err) {
      setIsStreaming(false)
      console.error('Chat error:', err)
    }
  }, [isStreaming, messages, conversationId])

  const clearChat = useCallback(() => {
    setMessages([])
    setConversationId(null)
    setTimestamps([])
    setIsStreaming(false)
  }, [])

  return {
    messages,
    isStreaming,
    conversationId,
    timestamps,
    sendMessage,
    clearChat,
  }
}
