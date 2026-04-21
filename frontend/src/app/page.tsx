'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Cpu, Zap, Activity, ChevronRight, PlayCircle } from 'lucide-react'
import { VideoUploader } from '@/components/VideoUploader'
import { VideoLibrary } from '@/components/VideoLibrary'
import { useRouter } from 'next/navigation'

/**
 * Dashboard — Trang chính của VSS Intelligence Platform.
 * Redesigned with premium dark aesthetics and glassmorphism.
 */
export default function DashboardPage() {
  const router = useRouter()
  const [refreshKey, setRefreshKey] = useState(0)

  const handleIngestComplete = (sensorId: string, name: string) => {
    setRefreshKey(k => k + 1)
    setTimeout(() => {
      router.push(`/chat/${sensorId}?name=${encodeURIComponent(name)}`)
    }, 1500)
  }

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#050505]">
      {/* ─── Animated Background Elements ────────────────────────────── */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-brand-500/20 blur-[120px] mix-blend-screen pointer-events-none animate-pulse-slow" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] rounded-full bg-accent-cyan/10 blur-[150px] mix-blend-screen pointer-events-none animate-float" />
      <div className="absolute top-[40%] left-[60%] w-[30%] h-[30%] rounded-full bg-accent-purple/15 blur-[100px] mix-blend-screen pointer-events-none" />
      <div className="absolute inset-0 bg-[url('/noise.png')] opacity-[0.03] pointer-events-none" />

      {/* ─── Navbar ─────────────────────────────────────────────────── */}
      <nav className="relative z-50 border-b border-white/5 bg-black/40 backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-6 h-18 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 shadow-[0_0_20px_rgba(118,185,0,0.4)]">
              <div className="absolute inset-0 rounded-xl bg-white/20 blur-[2px] mix-blend-overlay" />
              <Zap className="w-5 h-5 text-black relative z-10" />
            </div>
            <div>
              <h1 className="font-bold text-white text-lg tracking-tight">VSS Intelligence</h1>
              <p className="text-[10px] uppercase tracking-widest text-brand-400 font-semibold">Powered by NVIDIA</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-white/70">
              <Activity className="w-3.5 h-3.5 text-brand-400" />
              <span>Blueprint 3.1.0</span>
            </div>
            <button className="px-5 py-2 text-sm font-medium text-black bg-white rounded-full hover:bg-gray-100 transition-colors shadow-[0_0_15px_rgba(255,255,255,0.2)]">
              Documentation
            </button>
          </div>
        </div>
      </nav>

      {/* ─── Main Content ───────────────────────────────────────────── */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 py-12">
        
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 text-sm font-medium mb-4"
          >
            <Sparkles className="w-4 h-4" />
            <span>Cosmos Reason2 VLM + Nemotron LLM</span>
          </motion.div>
          
          <motion.h2 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-5xl sm:text-6xl font-extrabold text-white tracking-tight leading-[1.1]"
          >
            Unlock the power of <br/>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 via-accent-cyan to-brand-500">
              Video Intelligence
            </span>
          </motion.h2>
          
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg text-white/60 leading-relaxed"
          >
            Instantly summarize hours of footage, search for specific semantic events, and extract actionable insights through natural language conversations.
          </motion.p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8">
          {/* Left Column: Upload & Features */}
          <div className="lg:col-span-7 space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.3 }}
              className="relative p-[1px] rounded-[32px] bg-gradient-to-b from-white/10 to-transparent"
            >
              <div className="bg-[#0A0A0A]/80 backdrop-blur-3xl rounded-[31px] p-8 shadow-2xl">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <PlayCircle className="w-5 h-5 text-brand-400" />
                      Analyze New Video
                    </h3>
                    <p className="text-sm text-white/50 mt-1">Upload an MP4 or provide an RTSP stream to begin.</p>
                  </div>
                </div>
                <VideoUploader onComplete={handleIngestComplete} />
              </div>
            </motion.div>

            {/* Feature Grid underneath upload */}
            <div className="grid sm:grid-cols-2 gap-4">
              {FEATURES.slice(0, 4).map((feature, idx) => (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 + idx * 0.1 }}
                  className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-colors group"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${feature.iconBg} group-hover:scale-110 transition-transform duration-300`}>
                    <feature.icon className={`w-5 h-5 ${feature.iconColor}`} />
                  </div>
                  <h4 className="font-semibold text-white mb-1">{feature.title}</h4>
                  <p className="text-sm text-white/50">{feature.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Right Column: Video Library & Capabilities */}
          <div className="lg:col-span-5 space-y-8">
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.4 }}
              className="relative p-[1px] rounded-[32px] bg-gradient-to-b from-brand-500/30 to-transparent h-full"
            >
              <div className="bg-[#0A0A0A]/90 backdrop-blur-2xl rounded-[31px] p-6 h-full flex flex-col shadow-2xl">
                <VideoLibrary refreshTrigger={refreshKey} />
                
                {/* Embedded quick start guide at the bottom of the library panel */}
                <div className="mt-auto pt-8 border-t border-white/5">
                  <h4 className="text-sm font-semibold text-white/80 mb-4 flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-white/40" />
                    System Architecture
                  </h4>
                  <ul className="space-y-3">
                    {[
                      { l: 'Vision Model', v: 'Cosmos Reason2 8B' },
                      { l: 'Language Model', v: 'Nemotron Nano 9B v2' },
                      { l: 'Orchestration', v: 'MCP & Context-Aware RAG' }
                    ].map((item, i) => (
                      <li key={i} className="flex justify-between items-center text-sm">
                        <span className="text-white/40">{item.l}</span>
                        <span className="text-brand-400 font-mono text-xs">{item.v}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

      </div>
    </div>
  )
}

// ─── Data ────────────────────────────────────────────────────────────────────

import { 
  MessageSquare, Search, FileDown, 
  Eye, Sparkles
} from 'lucide-react'

const FEATURES = [
  {
    icon: Sparkles,
    iconBg: 'bg-brand-500/20',
    iconColor: 'text-brand-400',
    title: 'Timestamped Summaries',
    desc: 'Automatically chunk and summarize long videos with precise timeline markers.',
  },
  {
    icon: MessageSquare,
    iconBg: 'bg-accent-cyan/20',
    iconColor: 'text-accent-cyan',
    title: 'Visual Q&A',
    desc: 'Chat directly with your video footage. Ask complex visual questions and get grounded answers.',
  },
  {
    icon: Search,
    iconBg: 'bg-accent-purple/20',
    iconColor: 'text-accent-purple',
    title: 'Semantic Video Search',
    desc: 'Find exact moments using natural language descriptions, powered by dense embeddings.',
  },
  {
    icon: FileDown,
    iconBg: 'bg-accent-orange/20',
    iconColor: 'text-accent-orange',
    title: 'Automated Reports',
    desc: 'Generate comprehensive Markdown or PDF analysis reports with one click.',
  },
] as const
