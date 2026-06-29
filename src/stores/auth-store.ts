'use client'

import { create } from 'zustand'

export type CurrentUser = {
  userId: string
  role: string
  name: string
  canManage?: boolean
  mustChangePassword?: boolean
}

type AuthState = {
  user: CurrentUser | null
  isLoading: boolean
  setUser: (user: CurrentUser | null) => void
  setLoading: (loading: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  setUser: (user) => set({ user, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),
}))
