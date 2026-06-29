'use client'

import { useEffect, useState, useCallback } from 'react'

export type AppNotification = {
  id: string; type: string; title: string; body: string; link?: string | null; read: boolean; createdAt: string
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    fetch('/api/notifications?take=20', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => { const list: AppNotification[] = data.notifications ?? []; setNotifications(list); setUnreadCount(list.filter((n) => !n.read).length); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => { load(); const i = setInterval(load, 30000); return () => clearInterval(i) }, [load])

  const markAsRead = useCallback(async (id: string) => {
    await fetch(`/api/notifications/${id}/read`, { method: 'POST' })
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n))
    setUnreadCount((c) => Math.max(0, c - 1))
  }, [])

  const markAllAsRead = useCallback(async () => {
    await fetch('/api/notifications/read-all', { method: 'POST' })
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
  }, [])

  return { notifications, unreadCount, loading, markAsRead, markAllAsRead, refresh: load }
}
