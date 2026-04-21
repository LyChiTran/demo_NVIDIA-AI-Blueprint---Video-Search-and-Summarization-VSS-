'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Film, Clock, HardDrive, MessageSquare, Loader2, RefreshCw, Trash2, Search } from 'lucide-react'
import Link from 'next/link'
import { cn, formatDuration, formatFileSize } from '@/lib/utils'
import { videosApi } from '@/lib/api'
import type { VideoInfo } from '@/types'

interface VideoLibraryProps {
  refreshTrigger?: number
}

const STATUS_CONFIG = {
  active:     { label: 'Ready', class: 'badge-green' },
  ingested:   { label: 'Ingested', class: 'badge-green' },
  processing: { label: 'Processing', class: 'badge-yellow' },
  unknown:    { label: 'Unknown', class: 'badge-gray' },
}

export function VideoLibrary({ refreshTrigger }: VideoLibraryProps) {
  const [videos, setVideos] = useState<VideoInfo[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const fetchVideos = async () => {
    setIsLoading(true)
    try {
      const { videos: list } = await videosApi.list()
      setVideos(list)
    } catch (err) {
      console.error('Failed to fetch videos:', err)
      setVideos([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchVideos()
  }, [refreshTrigger])

  const handleDelete = async (e: React.MouseEvent, videoId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (!confirm('Are you sure you want to delete this video?')) return
    try {
      await videosApi.delete(videoId)
      setVideos(prev => prev.filter(v => v.sensor_id !== videoId))
    } catch (err) {
      console.error('Delete failed:', err)
    }
  }

  return (
    <div className="space-y-4 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Film className="w-5 h-5 text-brand-400" />
          Recent Videos
          {!isLoading && (
            <span className="text-xs badge badge-gray ml-2">{videos.length}</span>
          )}
        </h2>
        <button
          onClick={fetchVideos}
          disabled={isLoading}
          className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors disabled:opacity-50"
          title="Refresh Library"
        >
          <RefreshCw className={cn('w-4 h-4', isLoading && 'animate-spin')} />
        </button>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid gap-3 flex-1">
          {[1, 2, 3].map(i => (
            <div key={i} className="glass-card p-4 space-y-3 relative overflow-hidden">
              <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />
              <div className="h-5 w-3/4 rounded bg-white/5" />
              <div className="h-3 w-1/2 rounded bg-white/5" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && videos.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-12 space-y-4 rounded-3xl bg-white/[0.01] border border-white/5 border-dashed">
          <div className="w-16 h-16 rounded-2xl bg-white/[0.03] flex items-center justify-center mb-2">
            <Search className="w-8 h-8 text-white/20" />
          </div>
          <div>
            <p className="text-base font-semibold text-white/80">No videos found</p>
            <p className="text-sm text-white/40 mt-1 max-w-[200px] mx-auto">Upload a video to start analyzing with Cosmos Reason2.</p>
          </div>
        </div>
      )}

      {/* Video List */}
      <div className="flex-1 overflow-y-auto pr-2 space-y-3 pb-4">
        <AnimatePresence>
          {!isLoading && videos.map((video, idx) => {
            const status = STATUS_CONFIG[video.status] || STATUS_CONFIG.unknown
            
            return (
              <motion.div
                key={video.sensor_id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
              >
                <Link
                  href={`/chat/${video.sensor_id}?name=${encodeURIComponent(video.name)}`}
                  className="block group"
                >
                  <div className="glass-card-hover p-4 relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-r from-brand-500/0 via-brand-500/0 to-brand-500/0 group-hover:from-brand-500/5 group-hover:to-transparent transition-all duration-500" />
                    
                    <div className="relative z-10 flex items-start gap-4">
                      {/* Thumbnail/Icon placeholder */}
                      <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 group-hover:border-brand-500/30 group-hover:bg-brand-500/10 transition-colors">
                        <Film className="w-5 h-5 text-white/40 group-hover:text-brand-400 transition-colors" />
                      </div>
                      
                      {/* Info */}
                      <div className="flex-1 min-w-0 pt-0.5">
                        <p className="font-semibold text-white text-sm truncate group-hover:text-brand-300 transition-colors">
                          {video.name}
                        </p>
                        <div className="flex items-center flex-wrap gap-2 mt-2">
                          <span className={status.class}>{status.label}</span>
                          {video.duration_seconds && (
                            <span className="flex items-center gap-1 text-[11px] font-medium text-white/50 bg-white/5 px-2 py-0.5 rounded-full">
                              <Clock className="w-3 h-3" />
                              {formatDuration(video.duration_seconds)}
                            </span>
                          )}
                          {video.file_size_bytes && (
                            <span className="flex items-center gap-1 text-[11px] font-medium text-white/50 bg-white/5 px-2 py-0.5 rounded-full">
                              <HardDrive className="w-3 h-3" />
                              {formatFileSize(video.file_size_bytes)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity translate-x-2 group-hover:translate-x-0 duration-300">
                        <div className="p-2 rounded-full bg-brand-500 hover:bg-brand-400 text-black shadow-[0_0_10px_rgba(118,185,0,0.3)] transition-all" title="Open Chat">
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <button
                          onClick={(e) => handleDelete(e, video.sensor_id)}
                          className="p-2 rounded-full bg-white/5 hover:bg-red-500/20 text-white/50 hover:text-red-400 transition-colors"
                          title="Delete Video"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}
