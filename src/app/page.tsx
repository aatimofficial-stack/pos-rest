'use client'

import { useEffect } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { LoginScreen } from '@/components/ros/login-screen'
import { AppShell } from '@/components/ros/app-shell'

export default function Home() {
  const { user, isLoading } = useAuth()

  // Register service worker for offline support
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Silent fail — service worker not critical for first load
      })
    }
  }, [])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="text-5xl mb-3 animate-pulse">🍽️</div>
          <p className="text-slate-600">Loading Food Palace...</p>
        </div>
      </div>
    )
  }

  if (!user) return <LoginScreen />
  return <AppShell user={user} />
}
