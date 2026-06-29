'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

export type OrderItem = {
  id: string
  itemId: string
  itemName: string
  itemPrice: number
  quantity: number
  status: string
  notes: string | null
}

export type Order = {
  id: string
  number: number
  tableId: string | null
  table: { id: string; name: string; seats: number; status: string } | null
  status: string
  paymentMethod: string | null
  subtotal: number
  tax: number
  total: number
  notes: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  items: OrderItem[]
}

export function useOrders(params?: { status?: string; date?: string }) {
  const search = new URLSearchParams()
  if (params?.status) search.set('status', params.status)
  if (params?.date) search.set('date', params.date)
  const qs = search.toString()
  return useQuery<Order[]>({
    queryKey: ['orders', params?.status || 'all', params?.date || 'all'],
    queryFn: () => apiFetch<Order[]>(`/api/orders${qs ? `?${qs}` : ''}`),
    refetchInterval: 5000,
    staleTime: 0,
  })
}

export function useKitchenOrders() {
  return useQuery<Order[]>({
    queryKey: ['kitchen-orders'],
    queryFn: async () => {
      const all = await apiFetch<Order[]>('/api/orders')
      // Active orders for kitchen view: new, sent, cooking, ready
      return all.filter((o) =>
        ['new', 'sent', 'cooking', 'ready', 'served'].includes(o.status)
      )
    },
    refetchInterval: 5000,
    staleTime: 0,
  })
}

export function useCreateOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      tableId?: string | null
      items: {
        itemId: string
        itemName: string
        itemPrice: number
        quantity: number
        notes?: string | null
      }[]
      notes?: string | null
      status?: string
    }) =>
      apiFetch<Order>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['kitchen-orders'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['tables'] })
    },
  })
}

export function useUpdateOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      id: string
      status?: string
      paymentMethod?: string | null
      notes?: string | null
      items?: { id: string; status: string }[]
    }) =>
      apiFetch<Order>(`/api/orders/${data.id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['kitchen-orders'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['tables'] })
    },
  })
}
