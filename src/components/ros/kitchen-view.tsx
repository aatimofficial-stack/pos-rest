'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { timeAgo } from '@/lib/utils'
import { toast } from 'sonner'
import { KITCHEN_STATIONS } from '@/lib/constants'
import { EmptyState } from './empty-state'
import { RotateCcw, History, ChevronDown, Flame } from 'lucide-react'

type KitchenOrderItem = {
  id: string
  itemId: string
  itemName: string
  quantity: number
  status: string
  notes: string | null
  modifiers?: Array<{ groupName: string; optionName: string; priceDelta: number }>
}

type KitchenOrder = {
  id: string
  number: number
  table: string
  status: string
  notes: string | null
  createdAt: string
  sentAt?: string | null
  items: KitchenOrderItem[]
}

type BumpedOrder = KitchenOrder & { bumpedAt: number }

const STATIONS = ['All', ...KITCHEN_STATIONS.filter((s) => s !== 'General')]

const AMBER_MS = 8 * 60 * 1000
const RED_MS = 12 * 60 * 1000

export function KitchenView() {
  const [orders, setOrders] = useState<KitchenOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [stationFilter, setStationFilter] = useState<string>('All')
  const [bumped, setBumped] = useState<BumpedOrder[]>([])
  const [recallOpen, setRecallOpen] = useState(false)
  const [, setTick] = useState(0) // forces re-render every second for elapsed timers
  const audioCtxRef = useRef<AudioContext | null>(null)
  const prevOrderIdsRef = useRef<Set<string>>(new Set())

  // Item station map: itemId -> station
  const [stationMap, setStationMap] = useState<Record<string, string>>({})

  // 1-second ticker for elapsed timers
  useEffect(() => {
    const i = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(i)
  }, [])

  const loadOrders = () => {
    fetch('/api/orders?status=new,sent,cooking,ready&date=today', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const active = ((data.orders ?? []) as KitchenOrder[]).filter((o) =>
          ['new', 'sent', 'cooking', 'ready', 'served'].includes(o.status)
        )
        // Beep when a new order arrives
        const newIds = new Set<string>(active.map((o) => o.id))
        let hasNew = false
        for (const id of newIds) {
          if (!prevOrderIdsRef.current.has(id)) {
            hasNew = true
            break
          }
        }
        if (prevOrderIdsRef.current.size > 0 && hasNew) playBeep()
        prevOrderIdsRef.current = newIds
        setOrders(active)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  // Fetch menu items once to build station map
  useEffect(() => {
    fetch('/api/menu/items', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const map: Record<string, string> = {}
        for (const it of data.items ?? []) map[it.id] = it.station ?? 'General'
        setStationMap(map)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadOrders()
    const interval = setInterval(loadOrders, 5000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const playBeep = () => {
    try {
      if (!audioCtxRef.current) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        audioCtxRef.current = new Ctx()
      }
      const ctx = audioCtxRef.current
      if (!ctx) return
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = 880
      gain.gain.value = 0.1
      osc.start()
      setTimeout(() => {
        osc.stop()
      }, 200)
    } catch {
      // Audio not supported — silent
    }
  }

  const updateItemStatus = async (orderId: string, itemId: string, newStatus: string) => {
    // Optimistic update
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              items: o.items.map((it) =>
                it.id === itemId ? { ...it, status: newStatus } : it
              ),
            }
          : o
      )
    )

    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'item-status', itemId, itemStatus: newStatus }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Update failed')
      }
      // Reload after a short delay to get server-truth
      setTimeout(loadOrders, 300)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
      loadOrders()
    }
  }

  const bumpOrder = (order: KitchenOrder) => {
    setBumped((prev) => [{ ...order, bumpedAt: Date.now() }, ...prev].slice(0, 50))
    setOrders((prev) => prev.filter((o) => o.id !== order.id))
    toast.success(`Order #${order.number} bumped.`)
  }

  const recallOrder = (orderId: string) => {
    setBumped((prev) => {
      const found = prev.find((b) => b.id === orderId)
      if (found) {
        const { bumpedAt: _bumpedAt, ...rest } = found
        void _bumpedAt
        setOrders((prevOrders) => {
          if (prevOrders.some((o) => o.id === orderId)) return prevOrders
          return [...prevOrders, rest as KitchenOrder]
        })
      }
      return prev.filter((b) => b.id !== orderId)
    })
    toast.success('Order recalled.')
  }

  // Filter orders by station
  const visibleOrders = useMemo(() => {
    if (stationFilter === 'All') return orders
    return orders.filter((o) =>
      o.items.some((it) => (stationMap[it.itemId] ?? 'General') === stationFilter)
    )
  }, [orders, stationFilter, stationMap])

  // All-day tally — aggregate item counts across all active orders
  const allDayTally = useMemo(() => {
    const counts = new Map<string, { name: string; qty: number; stations: Set<string> }>()
    for (const o of orders) {
      for (const it of o.items) {
        if (it.status === 'cancelled') continue
        const existing = counts.get(it.itemId)
        const station = stationMap[it.itemId] ?? 'General'
        if (existing) {
          existing.qty += it.quantity
          existing.stations.add(station)
        } else {
          counts.set(it.itemId, { name: it.itemName, qty: it.quantity, stations: new Set([station]) })
        }
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.qty - a.qty)
  }, [orders, stationMap])

  // Hide items in cards that don't match the station filter
  const filterItemsByStation = (items: KitchenOrderItem[]) => {
    if (stationFilter === 'All') return items
    return items.filter((it) => (stationMap[it.itemId] ?? 'General') === stationFilter)
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-200 rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 bg-slate-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const sentOrders = visibleOrders.filter((o) => o.status === 'sent' || o.status === 'new')
  const cookingOrders = visibleOrders.filter((o) => o.status === 'cooking')
  const readyOrders = visibleOrders.filter((o) => o.status === 'ready' || o.status === 'served')

  // Recall list: only show entries from last 60 minutes
  const now = Date.now()
  const recentBumped = bumped.filter((b) => now - b.bumpedAt < 60 * 60 * 1000)

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kitchen Display</h1>
          <p className="text-slate-600 mt-1">Live orders — auto-refreshes every 5 seconds</p>
        </div>
        <div className="flex gap-2 text-xs">
          <Badge className="bg-amber-100 text-amber-900 border-amber-300" variant="outline">
            New: {sentOrders.length}
          </Badge>
          <Badge className="bg-orange-100 text-orange-900 border-orange-300" variant="outline">
            Cooking: {cookingOrders.length}
          </Badge>
          <Badge className="bg-green-100 text-green-900 border-green-300" variant="outline">
            Ready: {readyOrders.length}
          </Badge>
        </div>
      </div>

      {/* All-Day Tally */}
      <Card className="border-slate-200">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Flame className="w-4 h-4 text-orange-600" />
            <h2 className="text-sm font-semibold text-slate-900">All-Day Tally</h2>
            <span className="text-xs text-slate-500">({allDayTally.length} unique items)</span>
          </div>
          {allDayTally.length === 0 ? (
            <p className="text-sm text-slate-500">No active items.</p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
              {allDayTally.map((t) => (
                <div
                  key={t.name}
                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full text-sm"
                >
                  <span className="font-semibold text-slate-900">{t.qty}×</span>
                  <span className="text-slate-700">{t.name}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Station filter chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {STATIONS.map((s) => (
          <button
            key={s}
            onClick={() => setStationFilter(s)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition min-h-10 ${
              stationFilter === s
                ? 'bg-orange-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Recall panel */}
      <Collapsible open={recallOpen} onOpenChange={setRecallOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="w-full h-11 justify-between">
            <span className="flex items-center gap-2">
              <History className="w-4 h-4" />
              Recall bumped orders
              {recentBumped.length > 0 && (
                <Badge variant="secondary" className="ml-1">{recentBumped.length}</Badge>
              )}
            </span>
            <ChevronDown
              className={`w-4 h-4 transition ${recallOpen ? 'rotate-180' : ''}`}
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="mt-2">
            <CardContent className="p-3 space-y-2">
              {recentBumped.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-3">No bumped orders in the last hour.</p>
              ) : (
                recentBumped.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50"
                  >
                    <div>
                      <div className="font-semibold text-sm">#{b.number} · {b.table}</div>
                      <div className="text-xs text-slate-500">
                        Bumped {timeAgo(new Date(b.bumpedAt).toISOString())} ·{' '}
                        {b.items.length} item{b.items.length > 1 ? 's' : ''}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => recallOrder(b.id)}
                      className="h-9"
                    >
                      <RotateCcw className="w-3 h-3 mr-1" /> Recall
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>

      {/* Orders */}
      {visibleOrders.length === 0 ? (
        <EmptyState
          emoji="🍳"
          title="No active orders right now"
          body="New orders from the POS will show up here automatically."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleOrders.map((order) => {
            const createdAt = new Date(order.sentAt ?? order.createdAt).getTime()
            const elapsedMs = now - createdAt
            const elapsedMin = Math.floor(elapsedMs / 60000)
            const elapsedSec = Math.floor((elapsedMs % 60000) / 1000)
            const isAmber = elapsedMs >= AMBER_MS && elapsedMs < RED_MS
            const isRed = elapsedMs >= RED_MS

            const borderColor =
              order.status === 'sent' || order.status === 'new'
                ? 'border-amber-400 bg-amber-50'
                : order.status === 'cooking'
                  ? 'border-orange-400 bg-orange-50'
                  : 'border-green-400 bg-green-50'

            const filteredItems = filterItemsByStation(order.items)

            return (
              <Card
                key={order.id}
                className={`border-2 ${borderColor} ${isRed ? 'animate-pulse' : ''}`}
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xl font-bold text-slate-900">#{order.number}</div>
                      <div className="text-sm text-slate-600">
                        {order.table} · {timeAgo(order.createdAt)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge
                        variant="outline"
                        className={`capitalize ${
                          isRed
                            ? 'bg-red-600 text-white border-red-700'
                            : isAmber
                              ? 'bg-amber-500 text-white border-amber-600'
                              : ''
                        }`}
                      >
                        {order.status}
                      </Badge>
                      <div
                        className={`text-xs font-mono font-semibold ${
                          isRed ? 'text-red-700' : isAmber ? 'text-amber-700' : 'text-slate-500'
                        }`}
                      >
                        Elapsed {elapsedMin}m {elapsedSec}s
                      </div>
                    </div>
                  </div>

                  {order.notes && (
                    <div className="text-xs bg-yellow-100 text-yellow-900 p-2 rounded">
                      📝 {order.notes}
                    </div>
                  )}

                  <div className="space-y-2">
                    {filteredItems.map((item) => {
                      const station = stationMap[item.itemId] ?? 'General'
                      const itemColor =
                        item.status === 'pending'
                          ? 'bg-white border-slate-200'
                          : item.status === 'cooking'
                            ? 'bg-orange-100 border-orange-300'
                            : item.status === 'ready'
                              ? 'bg-green-100 border-green-300'
                              : item.status === 'served'
                                ? 'bg-slate-100 border-slate-300'
                                : 'bg-slate-100 border-slate-300'

                      return (
                        <div key={item.id} className={`p-2 rounded-lg border ${itemColor}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-sm text-slate-900">
                                {item.quantity}× {item.itemName}
                              </div>
                              {item.modifiers && item.modifiers.length > 0 && (
                                <div className="text-xs text-slate-600 mt-0.5">
                                  ↳ {item.modifiers.map((m) => m.optionName).join(', ')}
                                </div>
                              )}
                              {item.notes && (
                                <div className="text-xs text-slate-600 mt-0.5">↳ {item.notes}</div>
                              )}
                              {station !== 'General' && (
                                <Badge variant="outline" className="mt-1 text-[10px]">
                                  {station}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1 mt-2 flex-wrap">
                            {item.status === 'pending' && (
                              <Button
                                size="sm"
                                onClick={() => updateItemStatus(order.id, item.id, 'cooking')}
                                className="h-9 text-xs bg-orange-600 hover:bg-orange-700 text-white"
                              >
                                Start Cooking
                              </Button>
                            )}
                            {item.status === 'cooking' && (
                              <Button
                                size="sm"
                                onClick={() => updateItemStatus(order.id, item.id, 'ready')}
                                className="h-9 text-xs bg-green-600 hover:bg-green-700 text-white"
                              >
                                Mark Ready
                              </Button>
                            )}
                            {item.status === 'ready' && (
                              <Button
                                size="sm"
                                onClick={() => updateItemStatus(order.id, item.id, 'served')}
                                className="h-9 text-xs bg-slate-700 hover:bg-slate-800 text-white"
                              >
                                Mark Served
                              </Button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {(order.status === 'ready' || order.status === 'served') && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => bumpOrder(order)}
                      className="w-full h-11 text-sm border-slate-400 text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="w-4 h-4 mr-2 rotate-180" /> Bump
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
