'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { UploadCloud, FileVideo, X, Loader2, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ingestApi } from '@/lib/api'
import { useVideoIngest } from '@/hooks/useVideoIngest'
import { IngestProgress } from './IngestProgress'

interface VideoUploaderProps {
  onComplete?: (sensorId: string, name: string) => void
}

export function VideoUploader({ onComplete }: VideoUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  
  const { upload, status: jobStatus, isUploading, reset: resetHook } = useVideoIngest()

  // Derive UI states from the hook's raw state
  const uiStatus = (() => {
    if (jobStatus?.status === 'failed') return 'error'
    if (jobStatus?.status === 'completed') return 'completed'
    if (isUploading) return jobStatus?.status || 'uploading'
    return 'idle'
  })()
  
  const progress = jobStatus?.progress_percent || 0
  const error = jobStatus?.message || 'Unknown error'

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile && droppedFile.type.startsWith('video/')) {
      setFile(droppedFile)
    }
  }, [])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0]
    if (selected) setFile(selected)
  }

  const handleUpload = async () => {
    if (!file) return
    const jobId = await upload(file, file.name)
    if (jobId && onComplete) {
      // It might take time to process, we rely on the parent or SSE completion to call onComplete.
      // But for simplicity if the upload call finishes the initial step, we wait for UI status 'completed'.
    }
  }

  // Effect to trigger onComplete when job finishes successfully
  useEffect(() => {
    if (uiStatus === 'completed' && jobStatus?.job_id && onComplete && file) {
      // Simulate waiting a moment so the user sees the completed checkmark
      const t = setTimeout(() => {
        onComplete(jobStatus.job_id, file.name)
      }, 1000)
      return () => clearTimeout(t)
    }
  }, [uiStatus, jobStatus?.job_id, onComplete, file])

  const handleReset = () => {
    setFile(null)
    resetHook()
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // State: Idle (No file selected)
  if (!file) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          'relative w-full h-[320px] rounded-[24px] border border-dashed transition-all duration-500 cursor-pointer overflow-hidden flex flex-col items-center justify-center group',
          isDragging
            ? 'border-brand-400 bg-brand-500/10'
            : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/20'
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/x-msvideo"
          className="hidden"
          onChange={handleFileSelect}
        />
        
        <div className="absolute inset-0 bg-gradient-to-br from-brand-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        
        <div className={cn(
          "w-20 h-20 rounded-full flex items-center justify-center mb-6 transition-transform duration-500 shadow-2xl relative z-10",
          isDragging ? "bg-brand-500/20 scale-110" : "bg-white/5 group-hover:scale-110 group-hover:bg-brand-500/10"
        )}>
          <UploadCloud className={cn(
            "w-10 h-10 transition-colors duration-500",
            isDragging ? "text-brand-400" : "text-white/40 group-hover:text-brand-400"
          )} />
        </div>
        
        <div className="text-center relative z-10 px-6">
          <p className="text-lg font-semibold text-white mb-2">
            {isDragging ? 'Drop video here' : 'Select or drag video'}
          </p>
          <p className="text-sm text-white/40 max-w-xs mx-auto">
            Supports MP4, MOV, AVI up to 2GB. NVIDIA Nim will process the video automatically.
          </p>
        </div>
      </div>
    )
  }

  // State: File selected / Uploading
  return (
    <div className="relative w-full rounded-[24px] bg-white/[0.03] border border-white/10 p-6 overflow-hidden">
      {/* Background progress fill */}
      {uiStatus !== 'idle' && (
        <motion.div 
          className="absolute left-0 top-0 bottom-0 bg-brand-500/10 z-0"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3 }}
        />
      )}

      <div className="relative z-10 flex items-start gap-4">
        <div className="w-14 h-14 rounded-2xl bg-white/5 flex items-center justify-center flex-shrink-0">
          <FileVideo className="w-7 h-7 text-brand-400" />
        </div>
        
        <div className="flex-1 min-w-0 pt-1">
          <p className="text-sm font-semibold text-white truncate pr-8">{file.name}</p>
          <p className="text-xs text-white/40 mt-1">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>

          {/* Progress / Status indicator */}
          <div className="mt-4 flex items-center gap-3">
            {uiStatus === 'idle' ? (
              <button 
                onClick={handleUpload}
                className="px-6 py-2 bg-brand-500 hover:bg-brand-400 text-black text-sm font-bold rounded-full transition-all shadow-[0_0_15px_rgba(118,185,0,0.4)]"
              >
                Start Upload & Analysis
              </button>
            ) : uiStatus === 'completed' ? (
              <div className="flex items-center gap-2 text-brand-400 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Processing Complete</span>
              </div>
            ) : uiStatus === 'error' ? (
              <div className="text-red-400 text-sm font-medium">
                Upload failed: {error || 'Unknown error'}
              </div>
            ) : (
              <div className="flex items-center gap-3 w-full">
                <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />
                <div className="flex-1 max-w-[200px]">
                  <div className="flex justify-between text-xs text-white/60 mb-1">
                    <span className="capitalize">{(uiStatus || '').replace('_', ' ')}...</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-brand-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {uiStatus === 'idle' && (
          <button 
            onClick={handleReset}
            className="absolute top-6 right-6 p-2 rounded-full hover:bg-white/10 text-white/40 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      
      {uiStatus !== 'idle' && uiStatus !== 'error' && (
        <div className="relative z-10 mt-6 pt-4 border-t border-white/10">
          <IngestProgress status={jobStatus} />
        </div>
      )}
    </div>
  )
}
