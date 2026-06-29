'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_COLORS,
  PAYMENT_METHOD_LABELS,
} from '@/lib/constants'
import { formatCurrency, formatDateTime, formatTime, pkrToPaisa, timeAgo } from '@/lib/utils'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import {
  Banknote,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Printer,
  Ban,
  Undo,
  Loader2,
  CheckCircle2,
  Utensils,
  ChefHat,
} from 'lucide-react'
import { EmptyState } from './empty-state'

type OrderModifier = { id: string; groupName: string; optionName: string; priceDelta: number }

type OrderItem = {
  id: string
  itemId: string
  itemName: string
  itemPrice: number
  quantity: number
  status: string
  notes: string | null
  voidReason: string | null
  modifiers: OrderModifier[]
}

type Payment = {
  id: string
  method: string
  amount: number
  tipAmount: number
  reference: string | null
  receivedAt: string
}

type Order = {
  id: string
  number: number
  table: string
  tableId: string | null
  customerId: string | null
  customerName: string | null
  orderType: string
  status: string
  paymentMethod: string | null
  subtotal: number
  tax: number
  discount: number
  serviceCharge: number
  tip: number
  total: number
  notes: string | null
  voidReason: string | null
  sentAt: string | null
  servedAt: string | null
  paidAt: string | null
  cancelledAt: string | null
  createdAt: string
  items: OrderItem[]
  payments: Payment[]
}

type Settings = Record<string, string>

const STATUS_CHIPS = [
  { id: 'all', label: 'All', statuses: '' },
  { id: 'active', label: 'Active', statuses: 'new,sent,cooking,ready,served' },
  { id: 'paid', label: 'Paid', statuses: 'paid' },
  { id: 'cancelled', label: 'Cancelled', statuses: 'cancelled' },
  { id: 'refunded', label: 'Refunded', statuses: 'refunded' },
]

const DATE_FILTERS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'all', label: 'All time' },
]

const PAGE_SIZE = 50

export function OrdersView() {
  const { user } = useAuth()
  const canManage = !!user?.canManage
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('today')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [payOrder, setPayOrder] = useState<Order | null>(null)
  const [refundOrder, setRefundOrder] = useState<Order | null>(null)
  const [voidOrder, setVoidOrder] = useState<Order | null>(null)
  const [settings, setSettings] = useState<Settings>({})
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const settingsLoadedRef = useRef(false)

  // Load settings once
  useEffect(() => {
    if (settingsLoadedRef.current) return
    settingsLoadedRef.current = true
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setSettings(data.settings ?? {}))
      .catch(() => {})
  }, [])

  const load = useCallback(() => {
    setLoading(true)
    setCursor(null)
    const params = new URLSearchParams()
    const chip = STATUS_CHIPS.find((c) => c.id === statusFilter)
    if (chip && chip.statuses) params.set('status', chip.statuses)
    if (dateFilter) params.set('date', dateFilter)
    params.set('limit', String(PAGE_SIZE))
    fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setOrders(data.orders ?? [])
        setCursor(data.nextCursor ?? null)
        setHasMore(!!data.hasMore)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [statusFilter, dateFilter])

  useEffect(() => {
    load()
  }, [load])

  const loadMore = async () => {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    try {
      const params = new URLSearchParams()
      const chip = STATUS_CHIPS.find((c) => c.id === statusFilter)
      if (chip && chip.statuses) params.set('status', chip.statuses)
      if (dateFilter) params.set('date', dateFilter)
      params.set('limit', String(PAGE_SIZE))
      params.set('cursor', cursor)
      const res = await fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      const data = await res.json()
      setOrders((prev) => [...prev, ...(data.orders ?? [])])
      setCursor(data.nextCursor ?? null)
      setHasMore(!!data.hasMore)
    } catch {
      toast.error('Could not load more orders.')
    } finally {
      setLoadingMore(false)
    }
  }

  const updateOrderStatus = async (order: Order, status: string) => {
    setUpdatingId(order.id)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Failed to update')
      }
      toast.success(`Order #${order.number} → ${ORDER_STATUS_LABELS[status] ?? status}`)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    } finally {
      setUpdatingId(null)
    }
  }

  const payOrderApi = async (
    order: Order,
    method: string,
    tipPaisa: number,
    reference: string | null
  ) => {
    setUpdatingId(order.id)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pay', paymentMethod: method, tip: tipPaisa, reference }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Payment failed')
      }
      toast.success(`Order #${order.number} paid via ${PAYMENT_METHOD_LABELS[method] ?? method}.`)
      setPayOrder(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed')
    } finally {
      setUpdatingId(null)
    }
  }

  const refundOrderApi = async (order: Order, reason: string, method: string) => {
    setUpdatingId(order.id)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refund', reason, method }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Refund failed')
      }
      toast.success(`Order #${order.number} refunded.`)
      setRefundOrder(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Refund failed')
    } finally {
      setUpdatingId(null)
    }
  }

  const voidOrderApi = async (order: Order, reason: string) => {
    setUpdatingId(order.id)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'void', reason }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Void failed')
      }
      toast.success(`Order #${order.number} voided.`)
      setVoidOrder(null)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Void failed')
    } finally {
      setUpdatingId(null)
    }
  }

  const reprintReceipt = (order: Order) => {
    printReceipt(order, settings, true)
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Orders</h1>
          <p className="text-slate-600 mt-1">All orders — filter by status and date</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={dateFilter} onValueChange={setDateFilter}>
            <SelectTrigger className="w-36 h-10" aria-label="Date filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_FILTERS.map((d) => (
                <SelectItem key={d.id} value={d.id}>{d.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" className="h-10 w-10" onClick={load} aria-label="Refresh">
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Status chips */}
      <div className="flex gap-2 flex-wrap">
        {STATUS_CHIPS.map((chip) => (
          <Button
            key={chip.id}
            variant={statusFilter === chip.id ? 'default' : 'outline'}
            size="sm"
            className="h-10"
            onClick={() => setStatusFilter(chip.id)}
          >
            {chip.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="animate-pulse space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 bg-slate-200 rounded-lg"></div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          emoji="📋"
          title="No orders match your filters"
          body="Try a different status or date range."
        />
      ) : (
        <div className="space-y-2">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              expanded={expanded === order.id}
              onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
              canManage={canManage}
              updating={updatingId === order.id}
              onStatus={(s) => updateOrderStatus(order, s)}
              onPay={() => setPayOrder(order)}
              onRefund={() => setRefundOrder(order)}
              onVoid={() => setVoidOrder(order)}
              onReprint={() => reprintReceipt(order)}
              onPrint={() => printReceipt(order, settings, false)}
            />
          ))}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="h-11">
                {loadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Loading...
                  </>
                ) : (
                  'Load more'
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Pay dialog */}
      <PayDialog
        order={payOrder}
        onClose={() => setPayOrder(null)}
        onPay={(method, tipPaisa, reference) => payOrderApi(payOrder!, method, tipPaisa, reference)}
      />

      {/* Refund dialog */}
      <RefundDialog
        order={refundOrder}
        canManage={canManage}
        onClose={() => setRefundOrder(null)}
        onConfirm={(reason, method) => refundOrderApi(refundOrder!, reason, method)}
      />

      {/* Void dialog */}
      <VoidDialog
        order={voidOrder}
        onClose={() => setVoidOrder(null)}
        onConfirm={(reason) => voidOrderApi(voidOrder!, reason)}
      />
    </div>
  )
}

function OrderCard({
  order,
  expanded,
  onToggle,
  canManage,
  updating,
  onStatus,
  onPay,
  onRefund,
  onVoid,
  onReprint,
  onPrint,
}: {
  order: Order
  expanded: boolean
  onToggle: () => void
  canManage: boolean
  updating: boolean
  onStatus: (status: string) => void
  onPay: () => void
  onRefund: () => void
  onVoid: () => void
  onReprint: () => void
  onPrint: () => void
}) {
  const isPaid = order.status === 'paid'
  const isRefunded = order.status === 'refunded'
  const isCancelled = order.status === 'cancelled'
  const isServed = order.status === 'served'
  const isSent = order.status === 'sent' || order.status === 'new'
  const isCooking = order.status === 'cooking'
  const isReady = order.status === 'ready'
  const isActionable = !isPaid && !isRefunded && !isCancelled

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-3 sm:p-4">
        <button
          onClick={onToggle}
          className="w-full flex items-center justify-between text-left"
          aria-expanded={expanded}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-sm font-bold text-slate-700 flex-shrink-0">
              #{order.number}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 truncate">
                {order.table}
                {order.customerName && ` · ${order.customerName}`}
              </div>
              <div className="text-xs text-slate-500">
                {order.orderType === 'takeaway' ? '🥡 Takeaway' : '🍽️ Dine-in'} ·{' '}
                {order.items.length} item{order.items.length !== 1 ? 's' : ''} · {timeAgo(order.createdAt)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Badge className={ORDER_STATUS_COLORS[order.status] ?? 'bg-slate-100'} variant="outline">
              {ORDER_STATUS_LABELS[order.status] ?? order.status}
            </Badge>
            <div className="font-bold text-slate-900 hidden sm:block">{formatCurrency(order.total)}</div>
            {expanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </div>
        </button>

        {expanded && (
          <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
              <div>📅 {formatDateTime(order.createdAt)}</div>
              <div>🆔 {order.id.slice(-8)}</div>
              {order.sentAt && <div>🔔 Sent: {formatTime(order.sentAt)}</div>}
              {order.servedAt && <div>🍽️ Served: {formatTime(order.servedAt)}</div>}
              {order.paidAt && <div>💰 Paid: {formatTime(order.paidAt)}</div>}
              {order.cancelledAt && <div>❌ Cancelled: {formatTime(order.cancelledAt)}</div>}
            </div>

            {order.notes && (
              <div className="text-xs bg-yellow-100 text-yellow-900 p-2 rounded">
                📝 {order.notes}
              </div>
            )}
            {order.voidReason && (
              <div className="text-xs bg-red-50 text-red-900 p-2 rounded border border-red-200">
                {isRefunded ? '💸 Refund reason: ' : '❌ Void reason: '}
                {order.voidReason}
              </div>
            )}

            {/* Items */}
            <div className="space-y-1">
              {order.items.map((it) => {
                const unitPrice = it.itemPrice + it.modifiers.reduce((s, m) => s + m.priceDelta, 0)
                return (
                  <div key={it.id} className={`text-sm ${it.voidReason ? 'line-through opacity-50' : ''}`}>
                    <div className="flex justify-between">
                      <span>
                        {it.quantity}× {it.itemName}
                      </span>
                      <span className="text-slate-600">{formatCurrency(unitPrice * it.quantity)}</span>
                    </div>
                    {it.modifiers.length > 0 && (
                      <div className="text-xs text-slate-500 pl-4">
                        ↳ {it.modifiers.map((m) => m.optionName).join(', ')}
                      </div>
                    )}
                    {it.notes && <div className="text-xs text-slate-500 pl-4 italic">↳ {it.notes}</div>}
                  </div>
                )
              })}
            </div>

            {/* Totals */}
            <div className="pt-2 border-t border-slate-100 text-sm space-y-1">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>−{formatCurrency(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>{formatCurrency(order.tax)}</span>
              </div>
              {order.serviceCharge > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Service charge</span>
                  <span>{formatCurrency(order.serviceCharge)}</span>
                </div>
              )}
              {order.tip > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Tip</span>
                  <span>{formatCurrency(order.tip)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold pt-1 border-t border-slate-100">
                <span>Total</span>
                <span>{formatCurrency(order.total)}</span>
              </div>
            </div>

            {/* Payment history */}
            {order.payments.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-500 mb-1">Payment history</div>
                {order.payments.map((p) => (
                  <div key={p.id} className="text-xs flex justify-between">
                    <span>
                      {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                      {p.reference ? ` · ${p.reference}` : ''}
                      {p.tipAmount > 0 && ` (tip ${formatCurrency(p.tipAmount)})`}
                    </span>
                    <span className="text-slate-500">{formatTime(p.receivedAt)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
              {isSent && (
                <Button size="sm" onClick={() => onStatus('cooking')} disabled={updating} className="h-9 bg-orange-600 hover:bg-orange-700 text-white">
                  <ChefHat className="w-3 h-3 mr-1" /> Mark Cooking
                </Button>
              )}
              {(isSent || isCooking) && (
                <Button size="sm" onClick={() => onStatus('ready')} disabled={updating} className="h-9 bg-green-600 hover:bg-green-700 text-white">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Mark Ready
                </Button>
              )}
              {(isCooking || isReady) && (
                <Button size="sm" onClick={() => onStatus('served')} disabled={updating} className="h-9 bg-slate-700 hover:bg-slate-800 text-white">
                  <Utensils className="w-3 h-3 mr-1" /> Mark Served
                </Button>
              )}

              {!isPaid && !isCancelled && !isRefunded && (
                <Button size="sm" onClick={onPay} disabled={updating} className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Banknote className="w-3 h-3 mr-1" /> Pay
                </Button>
              )}

              {isActionable && (
                <Button size="sm" variant="outline" onClick={onVoid} disabled={updating} className="h-9 text-red-600 border-red-200 hover:bg-red-50">
                  <Ban className="w-3 h-3 mr-1" /> Void
                </Button>
              )}

              {isPaid && canManage && (
                <Button size="sm" variant="outline" onClick={onRefund} disabled={updating} className="h-9 text-purple-700 border-purple-200 hover:bg-purple-50">
                  <Undo className="w-3 h-3 mr-1" /> Refund
                </Button>
              )}

              {(isPaid || isRefunded) && (
                <>
                  <Button size="sm" variant="outline" onClick={onPrint} className="h-9">
                    <Printer className="w-3 h-3 mr-1" /> Print Receipt
                  </Button>
                  <Button size="sm" variant="outline" onClick={onReprint} className="h-9">
                    <Printer className="w-3 h-3 mr-1" /> Reprint (Duplicate)
                  </Button>
                </>
              )}
              {!isPaid && !isCancelled && !isRefunded && (
                <Button size="sm" variant="outline" onClick={onPrint} className="h-9">
                  <Printer className="w-3 h-3 mr-1" /> Print Order
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PayDialog({
  order,
  onClose,
  onPay,
}: {
  order: Order | null
  onClose: () => void
  onPay: (method: string, tipPaisa: number, reference: string | null) => void
}) {
  const [method, setMethod] = useState<string>('cash')
  const [cardLast4, setCardLast4] = useState('')
  const [giftCode, setGiftCode] = useState('')
  const [reference, setReference] = useState('')
  const [tipInput, setTipInput] = useState('')
  const [tipPercent, setTipPercent] = useState<number | null>(null)

  useEffect(() => {
    if (!order) {
      setMethod('cash')
      setCardLast4('')
      setGiftCode('')
      setReference('')
      setTipInput('')
      setTipPercent(null)
    }
  }, [order])

  if (!order) return null

  const tipPaisa =
    tipPercent !== null
      ? Math.round((order.total * tipPercent) / 100)
      : pkrToPaisa(Number(tipInput) || 0)
  const totalWithTip = order.total + tipPaisa

  const submit = () => {
    if (method === 'card' && cardLast4.length < 4) {
      toast.error('Enter the last 4 digits of the card.')
      return
    }
    if (method === 'gift_card' && !giftCode.trim()) {
      toast.error('Enter the gift card code.')
      return
    }
    const ref =
      method === 'card'
        ? cardLast4.padStart(4, '*').slice(-4)
        : method === 'gift_card'
          ? giftCode.trim().toUpperCase()
          : reference.trim() || null
    onPay(method, tipPaisa, ref)
  }

  return (
    <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Collect Payment — Order #{order.number}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-center py-3 bg-slate-50 rounded-lg">
            <div className="text-xs text-slate-500">Total Due{tipPaisa > 0 ? ' (incl. tip)' : ''}</div>
            <div className="text-3xl font-bold text-slate-900">{formatCurrency(totalWithTip)}</div>
          </div>

          {/* Tip */}
          <div>
            <Label className="text-xs text-slate-600">Add tip (optional)</Label>
            <div className="flex gap-1 mt-1">
              {[10, 15, 20].map((p) => (
                <button
                  key={p}
                  onClick={() => { setTipPercent(p); setTipInput('') }}
                  className={`flex-1 h-11 rounded text-sm font-medium transition ${
                    tipPercent === p ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p}%
                </button>
              ))}
              <div className="flex-1 relative">
                <Input
                  type="number"
                  min={0}
                  value={tipInput}
                  onChange={(e) => { setTipInput(e.target.value); setTipPercent(null) }}
                  placeholder="Custom ₨"
                  className="h-11 pl-7"
                />
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">₨</span>
              </div>
            </div>
            {tipPaisa > 0 && <div className="text-xs text-slate-500 mt-1">Tip: {formatCurrency(tipPaisa)}</div>}
          </div>

          {/* Method */}
          <div>
            <Label className="text-xs text-slate-600">Payment method</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="h-11 mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">💵 Cash</SelectItem>
                <SelectItem value="card">💳 Card</SelectItem>
                <SelectItem value="credit">📝 Credit</SelectItem>
                <SelectItem value="gift_card">🎁 Gift Card</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {method === 'card' && (
            <div>
              <Label htmlFor="cardlast4">Card last 4 digits</Label>
              <Input
                id="cardlast4"
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                inputMode="numeric"
                className="h-11"
              />
            </div>
          )}
          {method === 'gift_card' && (
            <div>
              <Label htmlFor="giftcode">Gift card code</Label>
              <Input
                id="giftcode"
                value={giftCode}
                onChange={(e) => setGiftCode(e.target.value.toUpperCase())}
                placeholder="ABCD1234"
                className="h-11 font-mono uppercase"
              />
              <p className="text-xs text-slate-500 mt-1">
                ⚠ Will redeem {formatCurrency(totalWithTip)} from the gift card.
              </p>
            </div>
          )}
          {(method === 'cash' || method === 'credit') && (
            <div>
              <Label htmlFor="ref">Reference (optional)</Label>
              <Input
                id="ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g., receipt #, drawer #"
                className="h-11"
              />
            </div>
          )}

          <Button onClick={submit} className="w-full h-12 bg-orange-600 hover:bg-orange-700 text-white">
            Collect {formatCurrency(totalWithTip)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function RefundDialog({
  order,
  canManage,
  onClose,
  onConfirm,
}: {
  order: Order | null
  canManage: boolean
  onClose: () => void
  onConfirm: (reason: string, method: string) => void
}) {
  const [reason, setReason] = useState('')
  const [method, setMethod] = useState('cash')

  useEffect(() => {
    if (!order) {
      setReason('')
      setMethod('cash')
    }
  }, [order])

  if (!order) return null

  if (!canManage) {
    return (
      <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refund — Order #{order.number}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Only owners or managers can issue refunds. Please ask a manager to assist.
          </p>
          <Button variant="ghost" onClick={onClose} className="w-full">Close</Button>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund Order #{order.number}?</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-center py-2 bg-red-50 rounded-lg">
            <div className="text-xs text-red-700">Refund amount</div>
            <div className="text-2xl font-bold text-red-900">{formatCurrency(order.total)}</div>
          </div>
          <div>
            <Label htmlFor="refund-reason">Reason for refund *</Label>
            <Textarea
              id="refund-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., customer complaint, wrong order..."
              rows={3}
              className="mt-1"
            />
          </div>
          <div>
            <Label className="text-xs text-slate-600">Refund method</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="h-11 mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">💵 Cash</SelectItem>
                <SelectItem value="card">💳 Card</SelectItem>
                <SelectItem value="credit">📝 Credit</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={() => {
              if (!reason.trim()) {
                toast.error('Please enter a refund reason.')
                return
              }
              onConfirm(reason.trim(), method)
            }}
            className="w-full h-12 bg-purple-600 hover:bg-purple-700 text-white"
          >
            <Undo className="w-4 h-4 mr-2" /> Confirm Refund
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function VoidDialog({
  order,
  onClose,
  onConfirm,
}: {
  order: Order | null
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (!order) setReason('')
  }, [order])

  if (!order) return null

  return (
    <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Void Order #{order.number}?</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Voiding cancels this order and restocks inventory. This cannot be undone.
          </p>
          <div>
            <Label htmlFor="void-reason">Reason for void *</Label>
            <Textarea
              id="void-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., customer cancelled, wrong table..."
              rows={3}
              className="mt-1"
            />
          </div>
          <Button
            onClick={() => {
              if (!reason.trim()) {
                toast.error('Please enter a void reason.')
                return
              }
              onConfirm(reason.trim())
            }}
            className="w-full h-12 bg-red-600 hover:bg-red-700 text-white"
          >
            <Ban className="w-4 h-4 mr-2" /> Confirm Void
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ===== Receipt printing (80mm thermal) =====
function printReceipt(order: Order, settings: Settings, duplicate: boolean) {
  const restaurantName = settings.restaurantName ?? 'Food Palace'
  const tagline = settings.tagline ?? ''
  const phone = settings.phone ?? ''
  const address = settings.address ?? ''
  const header = settings.receiptHeader ?? ''
  const footer = settings.receiptFooter ?? ''

  const line = '<div class="line"></div>'
  const createdAt = new Date(order.createdAt)

  const itemRows = order.items
    .map((it) => {
      const unitPrice = it.itemPrice + it.modifiers.reduce((s, m) => s + m.priceDelta, 0)
      const lineTotal = unitPrice * it.quantity
      const mods = it.modifiers
        .map((m) => `<div class="mod">+ ${escapeHtml(m.optionName)}${m.priceDelta !== 0 ? ` (${formatCurrency(m.priceDelta)})` : ''}</div>`)
        .join('')
      const note = it.notes ? `<div class="mod">↳ ${escapeHtml(it.notes)}</div>` : ''
      return `
        <div class="row">
          <span class="qty">${it.quantity}×</span>
          <span class="name">${escapeHtml(it.itemName)}</span>
          <span class="amt">${formatCurrency(lineTotal)}</span>
        </div>
        ${mods}${note}
      `
    })
    .join('')

  const tipRow = order.tip > 0 ? `<div class="row"><span>Tip</span><span class="amt">${formatCurrency(order.tip)}</span></div>` : ''
  const discountRow = order.discount > 0 ? `<div class="row"><span>Discount</span><span class="amt">-${formatCurrency(order.discount)}</span></div>` : ''
  const scRow = order.serviceCharge > 0 ? `<div class="row"><span>Service charge</span><span class="amt">${formatCurrency(order.serviceCharge)}</span></div>` : ''

  const paymentLine = order.paymentMethod
    ? `<div class="center">Paid via ${escapeHtml(PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod)}${order.payments[0]?.reference ? ` · ${escapeHtml(order.payments[0].reference)}` : ''}</div>`
    : ''

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt #${order.number}${duplicate ? ' (Duplicate)' : ''}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; width: 72mm; margin: 0 auto; padding: 2mm 0; color: #000; font-size: 11px; line-height: 1.4; }
  .center { text-align: center; }
  .name { font-weight: bold; font-size: 14px; }
  .tag { font-size: 10px; }
  .meta { font-size: 10px; text-align: center; margin: 2px 0; }
  .line { border-top: 1px dashed #000; margin: 4px 0; }
  .row { display: flex; justify-content: space-between; align-items: flex-start; }
  .row .qty { width: 22px; flex-shrink: 0; }
  .row .name { flex: 1; font-weight: normal; font-size: 11px; }
  .row .amt { text-align: right; }
  .mod { padding-left: 24px; font-size: 10px; color: #333; }
  .total { font-weight: bold; font-size: 14px; }
  .stamp { position: fixed; top: 30mm; left: 18mm; transform: rotate(-15deg); border: 3px solid #000; padding: 8px 16px; font-size: 24px; font-weight: bold; opacity: 0.7; }
  .header-footer { font-style: italic; text-align: center; font-size: 10px; margin: 4px 0; }
  @media print { body { width: auto; } }
</style>
</head>
<body>
  ${duplicate ? '<div class="stamp">DUPLICATE</div>' : ''}
  <div class="center name">${escapeHtml(restaurantName)}</div>
  ${tagline ? `<div class="center tag">${escapeHtml(tagline)}</div>` : ''}
  ${phone ? `<div class="meta">Tel: ${escapeHtml(phone)}</div>` : ''}
  ${address ? `<div class="meta">${escapeHtml(address)}</div>` : ''}
  ${line}
  <div class="row"><span>Order #${order.number}</span><span class="amt">${formatTime(createdAt.toISOString())}</span></div>
  <div class="row"><span>${escapeHtml(order.table)}</span><span>${createdAt.toLocaleDateString('en-GB')}</span></div>
  <div class="row"><span>${order.orderType === 'takeaway' ? 'Takeaway' : 'Dine-in'}${order.customerName ? ' · ' + escapeHtml(order.customerName) : ''}</span><span></span></div>
  ${line}
  ${itemRows}
  ${line}
  <div class="row"><span>Subtotal</span><span class="amt">${formatCurrency(order.subtotal)}</span></div>
  ${discountRow}
  <div class="row"><span>Tax</span><span class="amt">${formatCurrency(order.tax)}</span></div>
  ${scRow}
  ${tipRow}
  ${line}
  <div class="row total"><span>TOTAL</span><span class="amt">${formatCurrency(order.total)}</span></div>
  ${line}
  ${paymentLine}
  ${order.voidReason ? `<div class="center">VOID: ${escapeHtml(order.voidReason)}</div>` : ''}
  ${header ? `<div class="header-footer">${escapeHtml(header)}</div>` : ''}
  ${footer ? `<div class="header-footer">${escapeHtml(footer)}</div>` : ''}
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`

  const w = window.open('', '_blank', 'width=400,height=600')
  if (!w) {
    toast.error('Pop-up blocked. Allow pop-ups to print receipts.')
    return
  }
  w.document.open()
  w.document.write(html)
  w.document.close()
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
