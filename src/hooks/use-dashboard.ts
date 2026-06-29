'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

export type DashboardData = {
  todaysSales: number
  ordersToday: number
  activeTables: number
  totalTables: number
  lowStockCount: number
  lowStockItems: {
    id: string
    name: string
    unit: string
    quantity: number
    minQuantity: number
  }[]
  recentOrders: {
    id: string
    number: number
    table: string
    status: string
    total: number
    createdAt: string
    itemCount: number
  }[]
  settings: Record<string, string>
}

export function useDashboard() {
  return useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardData>('/api/dashboard'),
    refetchInterval: 10000,
    staleTime: 0,
  })
}

export function useSettings() {
  return useQuery<Record<string, string>>({
    queryKey: ['settings'],
    queryFn: () => apiFetch<Record<string, string>>('/api/settings'),
    staleTime: 60 * 1000,
  })
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, string>) =>
      apiFetch<Record<string, string>>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}
