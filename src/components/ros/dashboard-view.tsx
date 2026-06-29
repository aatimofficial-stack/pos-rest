'use client'

import { useEffect, useState, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useViewStore } from '@/stores/pos-store'
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS, RESERVATION_STATUS_LABELS } from '@/lib/constants'
import { formatCurrency, timeAgo, formatDateTime } from '@/lib/utils'
import { EmptyState } from './empty-state'

type DashboardData = {
  todaySales: number; todaySalesFormatted: string; ordersToday: number; paidOrders: number; activeOrders: number
  totalTables: number; occupiedTables: number
  lowStockItems: Array<{ id: string; name: string; unit: string; quantity: number; minQuantity: number }>
  recentOrders: Array<{ id: string; number: number; table: string; status: string; total: number; totalFormatted: string; items: number; createdAt: string }>
  unreadNotifications: number
  birthdaysThisWeek: Array<{ id: string; name: string; phone: string | null; birthday: string }>
  todaysReservations: number
}

const EMPTY: DashboardData = {
  todaySales: 0, todaySalesFormatted: '₨ 0', ordersToday: 0, paidOrders: 0, activeOrders: 0,
  totalTables: 0, occupiedTables: 0, lowStockItems: [], recentOrders: [], unreadNotifications: 0, birthdaysThisWeek: [], todaysReservations: 0,
}

function normalize(d: unknown): DashboardData {
  const obj = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
  return {
    todaySales: Number(obj.todaySales ?? 0),
    todaySalesFormatted: String(obj.todaySalesFormatted ?? '₨ 0'),
    ordersToday: Number(obj.ordersToday ?? 0),
    paidOrders: Number(obj.paidOrders ?? 0),
    activeOrders: Number(obj.activeOrders ?? 0),
    totalTables: Number(obj.totalTables ?? 0),
    occupiedTables: Number(obj.occupiedTables ?? 0),
    lowStockItems: Array.isArray(obj.lowStockItems) ? obj.lowStockItems as DashboardData['lowStockItems'] : [],
    recentOrders: Array.isArray(obj.recentOrders) ? obj.recentOrders as DashboardData['recentOrders'] : [],
    unreadNotifications: Number(obj.unreadNotifications ?? 0),
    birthdaysThisWeek: Array.isArray(obj.birthdaysThisWeek) ? obj.birthdaysThisWeek as DashboardData['birthdaysThisWeek'] : [],
    todaysReservations: Number(obj.todaysReservations ?? 0),
  }
}

export function DashboardView() {
  const { setView } = useViewStore()
  const [data, setData] = useState<DashboardData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [reservations, setReservations] = useState<Array<{ id: string; customerName: string; partySize: number; reservedAt: string; status: string; table: { name: string } | null }>>([])

  const load = useCallback(() => {
    fetch('/api/dashboard', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { setData(normalize(d)); setLoading(false); setLastUpdated(new Date()) })
      .catch(() => setLoading(false))
    fetch('/api/reservations?status=confirmed', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        const all = d.reservations ?? []
        const today = new Date(); today.setHours(0,0,0,0); const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1)
        setReservations(all.filter((r: { reservedAt: string }) => { const d = new Date(r.reservedAt); return d >= today && d < tomorrow }))
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, 10000)
    return () => clearInterval(interval)
  }, [load])

  if (loading) {
    return <div className="p-6 space-y-4">{[1,2,3,4].map(i => <div key={i} className="h-24 bg-slate-200 rounded animate-pulse" />)}</div>
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          {lastUpdated && <p className="text-xs text-slate-400 mt-1">↻ Updated {timeAgo(lastUpdated)}</p>}
        </div>
      </div>

      {data.unreadNotifications > 0 && (
        <Card className="bg-orange-50 border-orange-200"><CardContent className="p-3 flex items-center justify-between">
          <div className="text-sm text-orange-800">🔔 You have {data.unreadNotifications} unread notification(s)</div>
          <Button size="sm" variant="ghost" onClick={() => setView('settings')} className="text-orange-700">View</Button>
        </CardContent></Card>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-live="polite">
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Today's Sales</div><div className="text-2xl font-bold text-slate-900">{data.todaySalesFormatted}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Orders Today</div><div className="text-2xl font-bold text-slate-900">{data.ordersToday}</div><div className="text-xs text-green-600">{data.paidOrders} paid</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Active Tables</div><div className="text-2xl font-bold text-slate-900">{data.occupiedTables}/{data.totalTables}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Low Stock Items</div><div className="text-2xl font-bold text-slate-900">{data.lowStockItems.length}</div></CardContent></Card>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setView('pos')} className="bg-orange-600 hover:bg-orange-700 text-white h-10">🛒 New Order</Button>
        <Button onClick={() => setView('reservations')} variant="outline" className="h-10">📅 New Reservation</Button>
        <Button onClick={() => setView('tables')} variant="outline" className="h-10">🪑 Floor Plan</Button>
        <Button onClick={() => setView('inventory')} variant="outline" className="h-10">📦 Stock</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Today's Reservations */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center justify-between">📅 Today's Reservations <Badge variant="outline">{reservations.length}</Badge></CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {reservations.length === 0 ? <p className="text-sm text-slate-500">No reservations today.</p> : reservations.slice(0, 5).map(r => (
              <div key={r.id} className="flex justify-between text-sm p-1 border-b border-slate-100">
                <span>{r.customerName} ({r.partySize}p)</span>
                <span className="text-slate-500">{formatDateTime(r.reservedAt)} {r.table ? `· ${r.table.name}` : ''}</span>
              </div>
            ))}
            {reservations.length > 5 && <Button size="sm" variant="ghost" onClick={() => setView('reservations')} className="w-full text-xs">View all ({reservations.length}) →</Button>}
          </CardContent>
        </Card>

        {/* Low Stock */}
        <Card>
          <CardHeader><CardTitle className="text-base">⚠️ Low Stock</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {data.lowStockItems.length === 0 ? <p className="text-sm text-slate-500">All items above minimum.</p> : data.lowStockItems.slice(0, 5).map(item => (
              <div key={item.id} className="flex justify-between text-sm p-1 border-b border-slate-100">
                <span>{item.name}</span>
                <span className="text-red-600">{item.quantity} {item.unit} (min: {item.minQuantity})</span>
              </div>
            ))}
            {data.lowStockItems.length > 5 && <Button size="sm" variant="ghost" onClick={() => setView('inventory')} className="w-full text-xs">View all ({data.lowStockItems.length}) →</Button>}
          </CardContent>
        </Card>

        {/* Recent Orders */}
        <Card>
          <CardHeader><CardTitle className="text-base">📋 Recent Orders</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {data.recentOrders.length === 0 ? <p className="text-sm text-slate-500">No orders yet today.</p> : data.recentOrders.slice(0, 5).map(o => (
              <div key={o.id} className="flex justify-between text-sm p-1 border-b border-slate-100">
                <span>#{o.number} · {o.table}</span>
                <span>{o.totalFormatted} <Badge variant="outline" className={`text-xs ml-1 ${ORDER_STATUS_COLORS[o.status] ?? ''}`}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</Badge></span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Birthdays This Week */}
        <Card>
          <CardHeader><CardTitle className="text-base">🎂 Birthdays This Week</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {data.birthdaysThisWeek.length === 0 ? <p className="text-sm text-slate-500">No birthdays this week.</p> : data.birthdaysThisWeek.map(c => (
              <div key={c.id} className="flex justify-between text-sm p-1 border-b border-slate-100">
                <span>🎂 {c.name}</span>
                <span className="text-slate-500">{c.phone ?? ''}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
