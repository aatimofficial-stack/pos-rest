'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerFooter } from '@/components/ui/drawer'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Checkbox } from '@/components/ui/checkbox'
import { usePosStore, type CartItem, type CartModifier } from '@/stores/pos-store'
import { formatCurrency, pkrToPaisa } from '@/lib/utils'
import { toast } from 'sonner'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { Minus, Plus, Trash2, ShoppingBag, Send, Banknote, Search, Sparkles, Tag, X } from 'lucide-react'

type Category = {
  id: string
  name: string
  emoji: string | null
  items: Array<{
    id: string
    name: string
    price: number
    emoji: string | null
    isAvailable: boolean
    station?: string | null
  }>
}

type Table = {
  id: string
  name: string
  seats: number
  status: string
}

type Customer = {
  id: string
  name: string
  phone: string | null
  type: string
  loyaltyPoints: number
  loyaltyTier?: string
}

type ModifierOption = { id: string; name: string; priceDelta: number; isDefault: boolean }
type ModifierGroup = {
  id: string
  name: string
  required: boolean
  multiple: boolean
  sortOrder: number
  options: ModifierOption[]
}

type PayMethod = 'cash' | 'card' | 'credit' | 'gift_card'

export function PosView() {
  const [categories, setCategories] = useState<Category[]>([])
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [tables, setTables] = useState<Table[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [tableDialogOpen, setTableDialogOpen] = useState(false)
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [sending, setSending] = useState(false)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [paying, setPaying] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)

  // Modifier drawer state
  const [modifierItem, setModifierItem] = useState<{
    id: string
    name: string
    price: number
    emoji: string | null
  } | null>(null)
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>([])
  const [modifierLoading, setModifierLoading] = useState(false)
  // selections: groupId -> { single: optionId } | { multi: Set<optionId> }
  const [singleSelections, setSingleSelections] = useState<Record<string, string>>({})
  const [multiSelections, setMultiSelections] = useState<Record<string, Set<string>>>({})
  const [lineNotes, setLineNotes] = useState('')

  // Customer info for current order
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway'>('dine_in')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null)
  const [customerSearch, setCustomerSearch] = useState('')

  // Tip quick buttons
  const [tipInput, setTipInput] = useState('') // PKR for custom tip
  const [tipPercent, setTipPercent] = useState<number | null>(null) // 10/15/20

  // Discount
  const [discountInput, setDiscountInput] = useState('')
  const [discountType, setDiscountType] = useState<'amount' | 'percent'>('amount')

  // Loyalty
  const [loyaltyInput, setLoyaltyInput] = useState('')

  const [lastOrderNumber, setLastOrderNumber] = useState<number | null>(null)
  const [lastOrderId, setLastOrderId] = useState<string | null>(null)
  const [lastOrderTotal, setLastOrderTotal] = useState<number>(0)

  const searchRef = useRef<HTMLInputElement>(null)

  const {
    cart,
    selectedTableId,
    selectedTableName,
    orderNotes,
    addItem,
    incrementQty,
    decrementQty,
    removeLine,
    clearCart,
    selectTable,
    clearTable,
    setOrderNotes,
    setTipPaisa,
    setDiscount,
    setLoyaltyRedeem,
  } = usePosStore()

  // Sync tip/discount/loyalty input → store
  useEffect(() => {
    if (tipPercent !== null) {
      const subtotal = computeSubtotal(cart)
      const t = Math.round((subtotal * tipPercent) / 100)
      setTipPaisa(t)
    } else {
      const t = pkrToPaisa(Number(tipInput) || 0)
      setTipPaisa(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipPercent, tipInput, cart])

  useEffect(() => {
    setDiscount(discountInput, discountType)
  }, [discountInput, discountType, setDiscount])

  useEffect(() => {
    setLoyaltyRedeem(Number(loyaltyInput) || 0)
  }, [loyaltyInput, setLoyaltyRedeem])

  useEffect(() => {
    fetch('/api/menu/categories', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setCategories(data.categories ?? [])
        if (data.categories?.length > 0 && !activeCategory) {
          setActiveCategory(data.categories[0].id)
        }
      })
      .catch(() => toast.error('Could not load menu.'))
  }, [activeCategory])

  useEffect(() => {
    fetch('/api/tables', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setTables(data.tables ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/customers', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setCustomers(data.customers ?? []))
      .catch(() => {})
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)

      if (e.key === 'F2') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      } else if (e.key === 'F9') {
        e.preventDefault()
        if (cart.length > 0 && !sending) {
          handleSendToKitchen()
        }
      } else if (e.key === 'Escape' && !isTyping) {
        if (cart.length > 0 && !clearConfirmOpen) {
          e.preventDefault()
          setClearConfirmOpen(true)
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, sending, clearConfirmOpen])

  const lookupCustomerByPhone = (phone: string) => {
    if (phone.length < 7) return
    const match = customers.find((c) => c.phone === phone)
    if (match) {
      setSelectedCustomerId(match.id)
      setCustomerName(match.name)
    }
  }

  const filteredCustomers = customerSearch.trim()
    ? customers.filter(
        (c) =>
          c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
          (c.phone ?? '').includes(customerSearch)
      )
    : customers.slice(0, 8)

  const filteredItems = useMemo(() => {
    const cat = categories.find((c) => c.id === activeCategory)
    if (!cat) return []
    if (!search.trim()) return cat.items.filter((i) => i.isAvailable)
    const q = search.toLowerCase()
    return cat.items.filter((i) => i.isAvailable && i.name.toLowerCase().includes(q))
  }, [categories, activeCategory, search])

  const subtotal = computeSubtotal(cart)

  const discountPaisa = useMemo(() => {
    const v = Number(discountInput) || 0
    if (discountType === 'amount') return pkrToPaisa(v)
    return Math.round((subtotal * v) / 100)
  }, [discountInput, discountType, subtotal])

  const loyaltyPoints = Number(loyaltyInput) || 0
  const loyaltyValuePaisa = loyaltyPoints * 100 // 1 point = ₨1 (default rate)
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null
  const loyaltyBalance = selectedCustomer?.loyaltyPoints ?? 0
  const loyaltyInsufficient = loyaltyPoints > loyaltyBalance

  const tax = Math.round(Math.max(0, subtotal - discountPaisa - loyaltyValuePaisa) * 0.05)
  const tipPaisa =
    tipPercent !== null
      ? Math.round((subtotal * tipPercent) / 100)
      : pkrToPaisa(Number(tipInput) || 0)
  const total = Math.max(0, subtotal - discountPaisa - loyaltyValuePaisa) + tax + tipPaisa

  // Tapping an item: open modifier drawer if it has groups, else add directly
  const handleItemTap = async (item: Category['items'][number]) => {
    // Reset modifier state
    setModifierItem({
      id: item.id,
      name: item.name,
      price: item.price,
      emoji: item.emoji,
    })
    setSingleSelections({})
    setMultiSelections({})
    setLineNotes('')
    setModifierLoading(true)

    try {
      const res = await fetch(`/api/menu/items/${item.id}/modifiers`, { cache: 'no-store' })
      const data = await res.json()
      const groups: ModifierGroup[] = data.groups ?? []
      setModifierGroups(groups)
      // Pre-select defaults
      const singles: Record<string, string> = {}
      const multis: Record<string, Set<string>> = {}
      for (const g of groups) {
        if (g.multiple) {
          const defaults = new Set(
            g.options.filter((o) => o.isDefault).map((o) => o.id)
          )
          if (defaults.size > 0) multis[g.id] = defaults
        } else {
          const def = g.options.find((o) => o.isDefault)
          if (def) singles[g.id] = def.id
        }
      }
      setSingleSelections(singles)
      setMultiSelections(multis)

      // If no modifier groups, add directly and skip drawer
      if (groups.length === 0) {
        addItem({
          itemId: item.id,
          itemName: item.name,
          itemPrice: item.price,
          emoji: item.emoji ?? undefined,
        })
        setModifierItem(null)
      }
    } catch {
      // If modifier fetch fails, just add the item directly
      addItem({
        itemId: item.id,
        itemName: item.name,
        itemPrice: item.price,
        emoji: item.emoji ?? undefined,
      })
      setModifierItem(null)
    } finally {
      setModifierLoading(false)
    }
  }

  const modifierRunningTotal = useMemo(() => {
    if (!modifierItem) return 0
    let delta = 0
    for (const g of modifierGroups) {
      if (g.multiple) {
        const sel = multiSelections[g.id]
        if (sel) {
          for (const optId of sel) {
            const opt = g.options.find((o) => o.id === optId)
            if (opt) delta += opt.priceDelta
          }
        }
      } else {
        const optId = singleSelections[g.id]
        if (optId) {
          const opt = g.options.find((o) => o.id === optId)
          if (opt) delta += opt.priceDelta
        }
      }
    }
    return modifierItem.price + delta
  }, [modifierItem, modifierGroups, singleSelections, multiSelections])

  const requiredGroupsUnfilled = modifierGroups
    .filter((g) => g.required && !g.multiple)
    .some((g) => !singleSelections[g.id])

  const addFromModifierDrawer = () => {
    if (!modifierItem) return
    if (requiredGroupsUnfilled) {
      toast.error('Please select a required option.')
      return
    }
    const mods: CartModifier[] = []
    for (const g of modifierGroups) {
      if (g.multiple) {
        const sel = multiSelections[g.id]
        if (sel) {
          for (const optId of sel) {
            const opt = g.options.find((o) => o.id === optId)
            if (opt) mods.push({ groupName: g.name, optionName: opt.name, priceDelta: opt.priceDelta })
          }
        }
      } else {
        const optId = singleSelections[g.id]
        if (optId) {
          const opt = g.options.find((o) => o.id === optId)
          if (opt) mods.push({ groupName: g.name, optionName: opt.name, priceDelta: opt.priceDelta })
        }
      }
    }
    addItem({
      itemId: modifierItem.id,
      itemName: modifierItem.name,
      itemPrice: modifierItem.price,
      emoji: modifierItem.emoji ?? undefined,
      modifiers: mods.length > 0 ? mods : undefined,
      notes: lineNotes.trim() || undefined,
    })
    setModifierItem(null)
    setModifierGroups([])
  }

  const handleSendToKitchen = async () => {
    if (cart.length === 0) {
      toast.error('Please add items to the order first.')
      return
    }
    if (loyaltyInsufficient) {
      toast.error(`Customer only has ${loyaltyBalance} loyalty points.`)
      return
    }
    setSending(true)
    try {
      // If customer name/phone provided but no customer selected, create one
      let customerId = selectedCustomerId
      if (!customerId && (customerName.trim() || customerPhone.trim())) {
        const custRes = await fetch('/api/customers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: customerName.trim() || 'Walk-in Customer',
            phone: customerPhone.trim() || null,
            type: orderType,
          }),
        })
        const custData = await custRes.json()
        if (custRes.ok && custData?.customer?.id) {
          customerId = custData.customer.id
        }
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableId: selectedTableId,
          customerId: customerId || null,
          orderType,
          notes: orderNotes || null,
          items: cart.map((c) => ({
            itemId: c.itemId,
            quantity: c.quantity,
            notes: c.notes ?? null,
            modifiers: (c.modifiers ?? []).map((m) => ({
              groupName: m.groupName,
              optionName: m.optionName,
              priceDelta: m.priceDelta,
            })),
          })),
          discount: discountPaisa,
          loyaltyRedeem: loyaltyPoints,
          tip: tipPaisa,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed to send order')
      setLastOrderNumber(data.order.number)
      setLastOrderId(data.order.id)
      setLastOrderTotal(data.order.total ?? total)
      toast.success(`Order #${data.order.number} sent to kitchen!`)
      clearCart()
      // Reset local UI state
      setCustomerName('')
      setCustomerPhone('')
      setSelectedCustomerId(null)
      setOrderType('dine_in')
      setTipInput('')
      setTipPercent(null)
      setDiscountInput('')
      setLoyaltyInput('')
      setPaymentDialogOpen(true)
      // Refresh customers list
      fetch('/api/customers', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => setCustomers(d.customers ?? []))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send order')
    } finally {
      setSending(false)
    }
  }

  const handlePay = async (
    method: PayMethod,
    extra?: { reference?: string; tipPaisa?: number }
  ) => {
    if (!lastOrderId || !lastOrderNumber) {
      toast.error('Send order to kitchen first, then pay.')
      return
    }
    setPaying(true)
    try {
      // Gift card: redeem first
      if (method === 'gift_card') {
        const code = extra?.reference?.trim().toUpperCase() ?? ''
        if (!code) throw new Error('Enter a gift card code.')
        const redeemRes = await fetch('/api/gift-cards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'redeem', code, amount: lastOrderTotal }),
        })
        const redeemData = await redeemRes.json()
        if (!redeemRes.ok) throw new Error(redeemData?.error ?? 'Gift card rejected.')
        toast.success(`Gift card redeemed. Balance: ${formatCurrency(redeemData.balance ?? 0)}.`)
      }

      const res = await fetch(`/api/orders/${lastOrderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'pay',
          paymentMethod: method,
          reference: extra?.reference ?? null,
          tip: extra?.tipPaisa ?? 0,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Payment failed')
      }
      toast.success(`Order #${lastOrderNumber} paid via ${method}.`)
      setLastOrderNumber(null)
      setLastOrderId(null)
      setPaymentDialogOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed')
    } finally {
      setPaying(false)
    }
  }

  return (
    <div className="flex flex-col lg:flex-row h-full">
      {/* LEFT — Menu */}
      <div className="flex-1 flex flex-col p-4 gap-4 overflow-hidden">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Take Order</h1>
            <p className="text-sm text-slate-600">
              Tap items to add them to the order ·{' '}
              <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-xs">F2</kbd>{' '}
              search ·{' '}
              <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-xs">F9</kbd>{' '}
              send ·{' '}
              <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-xs">Esc</kbd>{' '}
              clear
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-48 sm:w-64 h-11 pl-9"
              aria-label="Search menu items"
            />
          </div>
        </div>

        {/* Category tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
          {categories.map((cat) => (
            <button
              key={cat.id}
              role="tab"
              aria-selected={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap text-sm font-medium transition min-h-11 ${
                activeCategory === cat.id
                  ? 'bg-orange-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="text-base">{cat.emoji ?? '🍽️'}</span>
              {cat.name}
            </button>
          ))}
        </div>

        {/* Item grid */}
        <div className="flex-1 overflow-y-auto">
          {categories.length === 0 ? (
            <EmptyState emoji="🍽️" title="No menu items yet" body="Add items in the Menu section first." />
          ) : filteredItems.length === 0 ? (
            <EmptyState emoji="🔍" title="No items match" body="Try a different search or category." />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleItemTap(item)}
                  className="flex flex-col items-start p-4 rounded-xl border-2 border-slate-200 bg-white hover:border-orange-400 hover:bg-orange-50 transition text-left min-h-[120px]"
                  aria-label={`Add ${item.name}`}
                >
                  <div className="text-3xl mb-2">{item.emoji ?? '🍽️'}</div>
                  <div className="font-semibold text-sm text-slate-900 leading-tight">{item.name}</div>
                  <div className="text-orange-600 font-bold text-base mt-1">{formatCurrency(item.price)}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT — Cart */}
      <div className="w-full lg:w-96 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col">
        <div className="p-4 border-b border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5" /> Current Order
            </h2>
            {cart.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setClearConfirmOpen(true)}
                className="text-red-600 hover:text-red-700 h-9"
              >
                <Trash2 className="w-4 h-4 mr-1" /> Clear
              </Button>
            )}
          </div>

          {/* Order type toggle */}
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1" role="radiogroup" aria-label="Order type">
            <button
              role="radio"
              aria-checked={orderType === 'dine_in'}
              onClick={() => setOrderType('dine_in')}
              className={`flex-1 py-2 rounded text-sm font-medium transition min-h-10 ${
                orderType === 'dine_in' ? 'bg-white shadow text-orange-700' : 'text-slate-600'
              }`}
            >
              🍽️ Dine In
            </button>
            <button
              role="radio"
              aria-checked={orderType === 'takeaway'}
              onClick={() => setOrderType('takeaway')}
              className={`flex-1 py-2 rounded text-sm font-medium transition min-h-10 ${
                orderType === 'takeaway' ? 'bg-white shadow text-orange-700' : 'text-slate-600'
              }`}
            >
              🥡 Takeaway
            </button>
          </div>

          {/* Customer info */}
          <Dialog open={customerDialogOpen} onOpenChange={setCustomerDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="w-full h-11 justify-start mt-3">
                🤝 {selectedCustomerId ? `${customerName}${customerPhone ? ` · ${customerPhone}` : ''}` : 'Add customer (optional)'}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Customer Details</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label htmlFor="cname">Customer name</Label>
                  <Input
                    id="cname"
                    value={customerName}
                    onChange={(e) => { setCustomerName(e.target.value); setSelectedCustomerId(null) }}
                    placeholder="Walk-in customer"
                    className="h-11"
                  />
                </div>
                <div>
                  <Label htmlFor="cphone">Phone number</Label>
                  <Input
                    id="cphone"
                    value={customerPhone}
                    onChange={(e) => { setCustomerPhone(e.target.value); lookupCustomerByPhone(e.target.value) }}
                    placeholder="03XX-XXXXXXX"
                    className="h-11"
                  />
                </div>
                {selectedCustomerId && selectedCustomer && (
                  <div className="p-2 bg-green-50 border border-green-200 rounded text-sm text-green-800">
                    ✓ {selectedCustomer.name} · {selectedCustomer.loyaltyPoints} pts ·{' '}
                    {selectedCustomer.loyaltyTier ?? 'bronze'} tier
                  </div>
                )}
                <div>
                  <Label>Or pick existing customer</Label>
                  <Input
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search by name or phone..."
                    className="h-11 mb-2"
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCustomerId(c.id)
                          setCustomerName(c.name)
                          setCustomerPhone(c.phone ?? '')
                          setOrderType(c.type as 'dine_in' | 'takeaway')
                          setCustomerDialogOpen(false)
                        }}
                        className={`w-full text-left p-2 rounded border ${
                          selectedCustomerId === c.id
                            ? 'border-orange-500 bg-orange-50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-sm font-medium">{c.name}</div>
                        <div className="text-xs text-slate-500">
                          {c.phone ?? 'No phone'} · {c.loyaltyPoints} pts
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSelectedCustomerId(null)
                    setCustomerName('')
                    setCustomerPhone('')
                    setCustomerDialogOpen(false)
                  }}
                  className="w-full"
                >
                  Clear customer
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Table picker */}
          <Dialog open={tableDialogOpen} onOpenChange={setTableDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="w-full h-11 justify-start mt-2">
                🪑 {selectedTableName ? `Table: ${selectedTableName}` : 'Pick a table (optional)'}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Pick a table</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-2 max-h-96 overflow-y-auto">
                {tables.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      selectTable(t.id, t.name)
                      setTableDialogOpen(false)
                    }}
                    className={`p-3 rounded-lg border-2 text-left ${
                      selectedTableId === t.id
                        ? 'border-orange-500 bg-orange-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-semibold text-sm">{t.name}</div>
                    <div className="text-xs text-slate-500">{t.seats} seats</div>
                  </button>
                ))}
              </div>
              <Button
                variant="ghost"
                onClick={() => { clearTable(); setTableDialogOpen(false) }}
                className="w-full"
              >
                No table (takeaway)
              </Button>
            </DialogContent>
          </Dialog>
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto p-4">
          {cart.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <div className="text-4xl mb-2">🛒</div>
              <p className="text-sm">No items yet. Tap menu items to add them.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {cart.map((item) => (
                <CartLine
                  key={item.lineId}
                  item={item}
                  onInc={() => incrementQty(item.lineId)}
                  onDec={() => decrementQty(item.lineId)}
                  onRemove={() => removeLine(item.lineId)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Notes + Tip + Discount + Loyalty */}
        {cart.length > 0 && (
          <div className="p-4 border-t border-slate-200 space-y-3">
            <div>
              <Label htmlFor="notes" className="text-xs text-slate-600">Special instructions</Label>
              <Textarea
                id="notes"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="e.g., less spicy, no onions..."
                className="mt-1 text-sm"
                rows={2}
              />
            </div>

            {/* Tip */}
            <div>
              <Label className="text-xs text-slate-600 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Tip
              </Label>
              <div className="flex gap-1 mt-1">
                {[10, 15, 20].map((p) => (
                  <button
                    key={p}
                    onClick={() => { setTipPercent(p); setTipInput('') }}
                    className={`flex-1 h-11 rounded text-sm font-medium transition ${
                      tipPercent === p
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
              {tipPaisa > 0 && (
                <div className="text-xs text-slate-500 mt-1">Tip: {formatCurrency(tipPaisa)}</div>
              )}
            </div>

            {/* Discount */}
            <div>
              <Label className="text-xs text-slate-600 flex items-center gap-1">
                <Tag className="w-3 h-3" /> Discount
              </Label>
              <div className="flex gap-1 mt-1">
                <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
                  <button
                    onClick={() => setDiscountType('amount')}
                    className={`px-3 h-9 rounded text-xs font-medium ${
                      discountType === 'amount' ? 'bg-white shadow text-orange-700' : 'text-slate-600'
                    }`}
                  >
                    ₨
                  </button>
                  <button
                    onClick={() => setDiscountType('percent')}
                    className={`px-3 h-9 rounded text-xs font-medium ${
                      discountType === 'percent' ? 'bg-white shadow text-orange-700' : 'text-slate-600'
                    }`}
                  >
                    %
                  </button>
                </div>
                <Input
                  type="number"
                  min={0}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder={discountType === 'amount' ? 'Amount in ₨' : 'Percent (0-100)'}
                  className="h-11 flex-1"
                />
              </div>
              {discountPaisa > 0 && (
                <div className="text-xs text-slate-500 mt-1">Discount: −{formatCurrency(discountPaisa)}</div>
              )}
            </div>

            {/* Loyalty redemption */}
            {selectedCustomerId && (
              <div>
                <Label className="text-xs text-slate-600 flex items-center gap-1">
                  🎖️ Loyalty Redeem
                </Label>
                <div className="text-xs text-slate-500 mb-1">
                  Balance: {loyaltyBalance} pts (1 pt = ₨1)
                </div>
                <Input
                  type="number"
                  min={0}
                  max={loyaltyBalance}
                  value={loyaltyInput}
                  onChange={(e) => setLoyaltyInput(e.target.value)}
                  placeholder={`Points to redeem (max ${loyaltyBalance})`}
                  className={`h-11 ${loyaltyInsufficient ? 'border-red-400 focus-visible:ring-red-200' : ''}`}
                />
                {loyaltyInsufficient && (
                  <div className="text-xs text-red-600 mt-1">
                    Insufficient balance (only {loyaltyBalance} pts).
                  </div>
                )}
                {loyaltyPoints > 0 && !loyaltyInsufficient && (
                  <div className="text-xs text-slate-500 mt-1">
                    Redeem {loyaltyPoints} pts = −{formatCurrency(loyaltyValuePaisa)}
                  </div>
                )}
              </div>
            )}

            {/* Totals */}
            <div className="space-y-1 text-sm pt-2 border-t border-slate-200">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {discountPaisa > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>−{formatCurrency(discountPaisa)}</span>
                </div>
              )}
              {loyaltyPoints > 0 && !loyaltyInsufficient && (
                <div className="flex justify-between text-slate-600">
                  <span>Loyalty ({loyaltyPoints} pts)</span>
                  <span>−{formatCurrency(loyaltyValuePaisa)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Tax (5%)</span>
                <span>{formatCurrency(tax)}</span>
              </div>
              {tipPaisa > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Tip</span>
                  <span>{formatCurrency(tipPaisa)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>

            <Button
              onClick={handleSendToKitchen}
              disabled={sending || loyaltyInsufficient}
              className="w-full h-12 text-base bg-orange-600 hover:bg-orange-700 text-white"
            >
              <Send className="w-4 h-4 mr-2" />
              {sending ? 'Sending...' : 'Send to Kitchen'}
            </Button>
          </div>
        )}
      </div>

      {/* Modifier Drawer */}
      <Drawer open={!!modifierItem} onOpenChange={(open) => !open && setModifierItem(null)} direction="right">
        <DrawerContent className="sm:max-w-md">
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <span className="text-2xl">{modifierItem?.emoji ?? '🍽️'}</span>
              {modifierItem?.name}
            </DrawerTitle>
            <p className="text-sm text-slate-500">
              Base price: {modifierItem ? formatCurrency(modifierItem.price) : ''}
            </p>
          </DrawerHeader>

          {modifierLoading ? (
            <div className="p-6 text-center text-slate-500 text-sm">Loading options...</div>
          ) : (
            <div className="flex-1 overflow-y-auto px-4 pb-2 space-y-4">
              {modifierGroups.map((group) => (
                <div key={group.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">{group.name}</h3>
                    {group.required && (
                      <Badge variant="outline" className="text-[10px] text-red-700 border-red-300">
                        Required
                      </Badge>
                    )}
                    {group.multiple && (
                      <Badge variant="outline" className="text-[10px]">
                        Multi
                      </Badge>
                    )}
                  </div>
                  {group.multiple ? (
                    <div className="space-y-1.5">
                      {group.options.map((opt) => {
                        const checked = multiSelections[group.id]?.has(opt.id) ?? false
                        return (
                          <label
                            key={opt.id}
                            className="flex items-center gap-3 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) => {
                                setMultiSelections((prev) => {
                                  const next = { ...prev }
                                  const set = new Set(next[group.id] ?? [])
                                  if (v) set.add(opt.id)
                                  else set.delete(opt.id)
                                  if (set.size > 0) next[group.id] = set
                                  else delete next[group.id]
                                  return next
                                })
                              }}
                            />
                            <span className="flex-1 text-sm text-slate-900">{opt.name}</span>
                            {opt.priceDelta !== 0 && (
                              <span className="text-xs font-medium text-orange-700">
                                {opt.priceDelta > 0 ? '+' : ''}
                                {formatCurrency(opt.priceDelta)}
                              </span>
                            )}
                          </label>
                        )
                      })}
                    </div>
                  ) : (
                    <RadioGroup
                      value={singleSelections[group.id] ?? ''}
                      onValueChange={(v) =>
                        setSingleSelections((prev) => ({ ...prev, [group.id]: v }))
                      }
                    >
                      {group.options.map((opt) => (
                        <label
                          key={opt.id}
                          className="flex items-center gap-3 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <RadioGroupItem value={opt.id} id={`opt-${opt.id}`} />
                          <span className="flex-1 text-sm text-slate-900">{opt.name}</span>
                          {opt.priceDelta !== 0 && (
                            <span className="text-xs font-medium text-orange-700">
                              {opt.priceDelta > 0 ? '+' : ''}
                              {formatCurrency(opt.priceDelta)}
                            </span>
                          )}
                        </label>
                      ))}
                    </RadioGroup>
                  )}
                </div>
              ))}

              <div>
                <Label htmlFor="lineNotes" className="text-xs text-slate-600">
                  Notes for this item
                </Label>
                <Textarea
                  id="lineNotes"
                  value={lineNotes}
                  onChange={(e) => setLineNotes(e.target.value)}
                  placeholder="e.g., well done, extra crispy..."
                  rows={2}
                  className="mt-1 text-sm"
                />
              </div>
            </div>
          )}

          <DrawerFooter>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-slate-600">Running total</span>
              <span className="text-lg font-bold text-slate-900">
                {formatCurrency(modifierRunningTotal)}
              </span>
            </div>
            <Button
              onClick={addFromModifierDrawer}
              disabled={modifierLoading || requiredGroupsUnfilled}
              className="w-full h-12 bg-orange-600 hover:bg-orange-700 text-white"
            >
              <Plus className="w-4 h-4 mr-2" /> Add to Cart
            </Button>
            <Button variant="ghost" onClick={() => setModifierItem(null)} className="w-full">
              Cancel
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Payment dialog */}
      <PaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        orderNumber={lastOrderNumber}
        orderTotal={lastOrderTotal}
        paying={paying}
        onPay={handlePay}
      />

      {/* Clear cart confirm */}
      <ConfirmDialog
        open={clearConfirmOpen}
        onOpenChange={setClearConfirmOpen}
        title="Clear cart?"
        description="This will remove all items, customer info, and adjustments from the current order."
        confirmLabel="Clear"
        destructive
        onConfirm={() => {
          clearCart()
          setCustomerName('')
          setCustomerPhone('')
          setSelectedCustomerId(null)
          setOrderType('dine_in')
          setTipInput('')
          setTipPercent(null)
          setDiscountInput('')
          setLoyaltyInput('')
        }}
      />
    </div>
  )
}

function CartLine({
  item,
  onInc,
  onDec,
  onRemove,
}: {
  item: CartItem
  onInc: () => void
  onDec: () => void
  onRemove: () => void
}) {
  const unitPrice = item.itemPrice + (item.modifiers?.reduce((s, m) => s + m.priceDelta, 0) ?? 0)
  return (
    <div className="p-2 rounded-lg bg-slate-50">
      <div className="flex items-start gap-2">
        <div className="text-2xl">{item.emoji ?? '🍽️'}</div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-slate-900 truncate">{item.itemName}</div>
          {item.modifiers && item.modifiers.length > 0 && (
            <div className="text-xs text-slate-600 mt-0.5">
              {item.modifiers.map((m) => m.optionName).join(', ')}
            </div>
          )}
          {item.notes && <div className="text-xs text-slate-500 italic mt-0.5">↳ {item.notes}</div>}
          <div className="text-xs text-slate-500 mt-0.5">
            {formatCurrency(unitPrice)} each
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            className="h-10 w-10 p-0"
            onClick={onDec}
            aria-label={`Decrease ${item.itemName}`}
          >
            <Minus className="w-4 h-4" />
          </Button>
          <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
          <Button
            size="sm"
            variant="outline"
            className="h-10 w-10 p-0"
            onClick={onInc}
            aria-label={`Increase ${item.itemName}`}
          >
            <Plus className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-10 w-10 p-0 text-red-600 hover:text-red-700"
            onClick={onRemove}
            aria-label={`Remove ${item.itemName}`}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
      <div className="text-right text-sm font-bold text-slate-900 mt-1">
        {formatCurrency(unitPrice * item.quantity)}
      </div>
    </div>
  )
}

function PaymentDialog({
  open,
  onOpenChange,
  orderNumber,
  orderTotal,
  paying,
  onPay,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  orderNumber: number | null
  orderTotal: number
  paying: boolean
  onPay: (method: PayMethod, extra?: { reference?: string; tipPaisa?: number }) => Promise<void>
}) {
  const [method, setMethod] = useState<PayMethod | null>(null)
  const [cardLast4, setCardLast4] = useState('')
  const [giftCode, setGiftCode] = useState('')
  const [tipInput, setTipInput] = useState('')
  const [tipPercent, setTipPercent] = useState<number | null>(null)

  useEffect(() => {
    if (!open) {
      setMethod(null)
      setCardLast4('')
      setGiftCode('')
      setTipInput('')
      setTipPercent(null)
    }
  }, [open])

  const tipPaisa =
    tipPercent !== null
      ? Math.round((orderTotal * tipPercent) / 100)
      : pkrToPaisa(Number(tipInput) || 0)
  const totalWithTip = orderTotal + tipPaisa

  const submit = () => {
    if (!method) return
    if (method === 'card' && cardLast4.length < 4) {
      toast.error('Enter the last 4 digits of the card.')
      return
    }
    if (method === 'gift_card' && !giftCode.trim()) {
      toast.error('Enter the gift card code.')
      return
    }
    const reference =
      method === 'card' ? cardLast4.padStart(4, '*').slice(-4) : method === 'gift_card' ? giftCode.trim().toUpperCase() : undefined
    onPay(method, { reference, tipPaisa })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Order #{orderNumber} sent to kitchen! 🎉</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-slate-600 text-sm">
            The kitchen has been notified. Collect payment now (only available once order is served).
          </p>

          <div className="text-center py-3 bg-slate-50 rounded-lg">
            <div className="text-xs text-slate-500">Total Due{tipPaisa > 0 ? ' (incl. tip)' : ''}</div>
            <div className="text-3xl font-bold text-slate-900">{formatCurrency(totalWithTip)}</div>
          </div>

          {/* Tip quick buttons */}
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

          {/* Method picker */}
          <div className="grid grid-cols-2 gap-2">
            <MethodButton
              active={method === 'cash'}
              onClick={() => setMethod('cash')}
              icon={<Banknote className="w-5 h-5" />}
              label="Cash"
              color="bg-green-600 hover:bg-green-700"
            />
            <MethodButton
              active={method === 'card'}
              onClick={() => setMethod('card')}
              icon={<span className="text-2xl">💳</span>}
              label="Card"
              color="bg-slate-800 hover:bg-slate-900"
            />
            <MethodButton
              active={method === 'credit'}
              onClick={() => setMethod('credit')}
              icon={<span className="text-2xl">📝</span>}
              label="Credit"
              color="bg-amber-600 hover:bg-amber-700"
            />
            <MethodButton
              active={method === 'gift_card'}
              onClick={() => setMethod('gift_card')}
              icon={<span className="text-2xl">🎁</span>}
              label="Gift Card"
              color="bg-purple-600 hover:bg-purple-700"
            />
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
                ⚠ Gift card will be redeemed for {formatCurrency(totalWithTip)}.
              </p>
            </div>
          )}

          {method && (
            <Button
              onClick={submit}
              disabled={paying}
              className="w-full h-12 bg-orange-600 hover:bg-orange-700 text-white"
            >
              {paying ? 'Processing...' : `Collect ${formatCurrency(totalWithTip)}`}
            </Button>
          )}

          <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full">
            Pay later from Orders screen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function MethodButton({
  active,
  onClick,
  icon,
  label,
  color,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  color: string
}) {
  return (
    <button
      onClick={onClick}
      className={`h-16 rounded-lg ${color} text-white flex flex-col items-center justify-center transition ${
        active ? 'ring-4 ring-orange-300' : 'opacity-90 hover:opacity-100'
      }`}
    >
      {icon}
      <span className="text-xs mt-1">{label}</span>
    </button>
  )
}

function computeSubtotal(cart: CartItem[]): number {
  return cart.reduce((s, c) => {
    const modDelta = c.modifiers?.reduce((m, x) => m + x.priceDelta, 0) ?? 0
    return s + (c.itemPrice + modDelta) * c.quantity
  }, 0)
}
