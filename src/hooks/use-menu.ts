'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

export type MenuCategory = {
  id: string
  name: string
  emoji: string | null
  sortOrder: number
  items: MenuItem[]
}

export type MenuItem = {
  id: string
  name: string
  description: string | null
  price: number
  emoji: string | null
  categoryId: string
  category?: { id: string; name: string; emoji: string | null }
  isAvailable: boolean
  sortOrder: number
}

export function useMenuCategories() {
  return useQuery<MenuCategory[]>({
    queryKey: ['menu-categories'],
    queryFn: () => apiFetch<MenuCategory[]>('/api/menu/categories'),
    staleTime: 30 * 1000,
  })
}

export function useMenuItems() {
  return useQuery<MenuItem[]>({
    queryKey: ['menu-items'],
    queryFn: () => apiFetch<MenuItem[]>('/api/menu/items'),
    staleTime: 30 * 1000,
  })
}

export function useCreateMenuItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      name: string
      price: number
      categoryId: string
      emoji?: string
      description?: string
      isAvailable?: boolean
    }) =>
      apiFetch<MenuItem>('/api/menu/items', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['menu-items'] })
      qc.invalidateQueries({ queryKey: ['menu-categories'] })
    },
  })
}

export function useUpdateMenuItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      id: string
      name?: string
      price?: number
      categoryId?: string
      emoji?: string
      description?: string
      isAvailable?: boolean
      sortOrder?: number
    }) =>
      apiFetch<MenuItem>('/api/menu/items', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['menu-items'] })
      qc.invalidateQueries({ queryKey: ['menu-categories'] })
    },
  })
}

export function useDeleteMenuItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ ok: boolean }>(`/api/menu/items?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['menu-items'] })
      qc.invalidateQueries({ queryKey: ['menu-categories'] })
    },
  })
}

export function useCreateCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; emoji?: string; sortOrder?: number }) =>
      apiFetch<MenuCategory>('/api/menu/categories', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['menu-categories'] })
    },
  })
}
