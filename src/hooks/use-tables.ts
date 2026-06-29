'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

export type DiningTable = {
  id: string
  name: string
  seats: number
  status: string
  location: string | null
  x: number
  y: number
}

export function useTables() {
  return useQuery<DiningTable[]>({
    queryKey: ['tables'],
    queryFn: () => apiFetch<DiningTable[]>('/api/tables'),
    refetchInterval: 10000,
    staleTime: 0,
  })
}

export function useCreateTable() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; seats?: number; location?: string }) =>
      apiFetch<DiningTable>('/api/tables', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tables'] }),
  })
}

export function useUpdateTable() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      id: string
      name?: string
      seats?: number
      status?: string
      location?: string | null
    }) =>
      apiFetch<DiningTable>('/api/tables', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tables'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useDeleteTable() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ ok: boolean }>(`/api/tables?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tables'] }),
  })
}
