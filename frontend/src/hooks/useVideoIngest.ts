'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { IngestJobStatus } from '@/types'
import { ingestApi } from '@/lib/api'

interface UseVideoIngestResult {
  jobId: string | null
  status: IngestJobStatus | null
  isUploading: boolean
  upload: (file: File, name: string, description?: string) => Promise<string | null>
  reset: () => void
}

/**
 * Hook để quản lý video ingest lifecycle:
 * upload → SSE status stream → completed
 */
export function useVideoIngest(): UseVideoIngestResult {
  const [jobId, setJobId] = useState<string | null>(null)
  const [status, setStatus] = useState<IngestJobStatus | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const eventSourceRef = useRef<EventSource | null>(null)

  // Cleanup EventSource khi component unmount
  useEffect(() => {
    return () => {
      eventSourceRef.current?.close()
    }
  }, [])

  const upload = useCallback(async (
    file: File,
    name: string,
    description = '',
  ): Promise<string | null> => {
    setIsUploading(true)
    setStatus(null)

    try {
      const { job_id } = await ingestApi.uploadFile(file, name, description)
      setJobId(job_id)

      // Subscribe to SSE status updates
      const es = ingestApi.streamStatus(job_id)
      eventSourceRef.current = es

      es.addEventListener('status', (e: MessageEvent) => {
        try {
          const job: IngestJobStatus = JSON.parse(e.data)
          setStatus(job)
          if (job.status === 'completed' || job.status === 'failed') {
            es.close()
            setIsUploading(false)
          }
        } catch {
          // ignore parse errors
        }
      })

      es.addEventListener('done', () => {
        es.close()
        setIsUploading(false)
      })

      es.addEventListener('error', () => {
        es.close()
        setIsUploading(false)
      })

      return job_id
    } catch (err) {
      setIsUploading(false)
      console.error('Upload failed:', err)
      return null
    }
  }, [])

  const reset = useCallback(() => {
    eventSourceRef.current?.close()
    setJobId(null)
    setStatus(null)
    setIsUploading(false)
  }, [])

  return { jobId, status, isUploading, upload, reset }
}
