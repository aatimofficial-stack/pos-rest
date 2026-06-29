'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

export type InventoryItem = {
  id: string
  name: string
  unit: string
  quantity: number
  minQuantity: number
  costPerUnit: number
  category: string | null
  updatedAt: string
}

export type LowStockResponse = {
  outOfStock: InventoryItem[]
  belowThreshold: InventoryItem[]
}

export function useInventory() {
  return useQuery<InventoryItem[]>({
    queryKey: ['inventory-items'],
    queryFn: () => apiFetch<InventoryItem[]>('/api/inventory/items'),
    refetchInterval: 30000,
    staleTime: 0,
  })
}

export function useLowStock() {
  return useQuery<LowStockResponse>({
    queryKey: ['low-stock'],
    queryFn: () => apiFetch<LowStockResponse>('/api/inventory/low-stock'),
    refetchInterval: 30000,
    staleTime: 0,
  })
}

export function useCreateInventoryItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      name: string
      unit: string
      quantity?: number
      minQuantity?: number
      costPerUnit?: number
      category?: string
    }) =>
      apiFetch<InventoryItem>('/api/inventory/items', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items'] })
      qc.invalidateQueries({ queryKey: ['low-stock'] })
    },
  })
}

export function useUpdateInventoryItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      id: string
      name?: string
      unit?: string
      quantity?: number
      minQuantity?: number
      costPerUnit?: number
      category?: string
    }) =>
      apiFetch<InventoryItem>('/api/inventory/items', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items'] })
      qc.invalidateQueries({ queryKey: ['low-stock'] })
    },
  })
}

export function useStockIn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { itemId: string; quantity: number; reason?: string }) =>
      apiFetch<InventoryItem>('/api/inventory/stock-in', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items'] })
      qc.invalidateQueries({ queryKey: ['low-stock'] })
    },
  })
}

export function useStockOut() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { itemId: string; quantity: number; reason?: string }) =>
      apiFetch<InventoryItem>('/api/inventory/stock-out', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-items'] })
      qc.invalidateQueries({ queryKey: ['low-stock'] })
    },
  })
}
