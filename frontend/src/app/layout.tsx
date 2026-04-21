import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin', 'vietnamese'] })

export const metadata: Metadata = {
  title: 'VSS Intelligence Platform',
  description:
    'AI-powered Video Search and Summarization platform built on NVIDIA VSS Blueprint — ' +
    'featuring Cosmos Reason VLM, Nemotron LLM, CA-RAG, and intelligent video analytics.',
  keywords: ['NVIDIA', 'VSS', 'Video AI', 'Summarization', 'Computer Vision'],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning className={`${inter.className} min-h-screen bg-dark-50 text-white antialiased`}>
        {/* Grid overlay */}
        <div className="fixed inset-0 bg-grid-pattern opacity-30 pointer-events-none" />
        {/* Main content */}
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  )
}
