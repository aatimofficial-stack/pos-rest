'use client'

import { useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'

async function safeFetch(url: string, options?: RequestInit) {
  try {
    const res = await fetch(url, { ...options, cache: 'no-store' })
    if (!res.ok) {
      // Try to parse JSON, but if it's HTML (server error page), throw a friendly error
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        throw new Error(res.status >= 500 ? 'Server error. The dev server may have crashed — please wait a moment and refresh.' : `Request failed (${res.status})`)
      }
      return res.json()
    }
    const ct = res.headers.get('content-type') || ''
    if (!ct.includes('application/json')) {
      throw new Error('Server returned non-JSON response. The dev server may have crashed — please refresh.')
    }
    return res.json()
  } catch (err) {
    if (err instanceof TypeError && err.message.includes('fetch')) {
      throw new Error('Cannot connect to server. Please wait a moment and refresh the page.')
    }
    throw err
  }
}

export function useAuth() {
  const { user, isLoading, setUser, setLoading } = useAuthStore()

  useEffect(() => {
    let mounted = true
    safeFetch('/api/auth/me')
      .then((data) => {
        if (!mounted) return
        const u = data?.user
        if (u && u.userId) {
          setUser({ userId: u.userId, name: u.name ?? '', role: u.role ?? '', canManage: u.canManage ?? (u.role === 'owner' || u.role === 'manager'), mustChangePassword: u.mustChangePassword ?? false })
        } else {
          setUser(null)
        }
      })
      .catch(() => { if (mounted) setUser(null) })
    return () => { mounted = false }
  }, [setUser, setLoading])

  const login = async (username: string, password: string) => {
    const data = await safeFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    if (!data) throw new Error('No response from server')
    setUser({ userId: data.id ?? '', name: data.name ?? '', role: data.role ?? '', canManage: data.role === 'owner' || data.role === 'manager', mustChangePassword: data.mustChangePassword ?? false })
    return data
  }

  const logout = async () => {
    try { await fetch('/api/auth/logout', { method: 'POST' }) } catch {}
    setUser(null)
  }

  return { user, isLoading, login, logout }
}
