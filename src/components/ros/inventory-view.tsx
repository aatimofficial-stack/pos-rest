'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { formatCurrency, formatDate, pkrToPaisa } from '@/lib/utils'
import { WASTE_REASONS } from '@/lib/constants'
import { toast } from 'sonner'
import { Plus, Minus, PackagePlus, PackageMinus, Trash2, AlertTriangle, Boxes, ClipboardCheck } from 'lucide-react'

type Item = {
  id: string
  name: string
  unit: string
  quantity: number
  minQuantity: number
  maxQuantity: number
  reorderQty: number
  costPerUnit: number
  category: string | null
}
type Batch = {
  id: string
  batchNumber: string | null
  quantity: number
  costPerUnit: number
  receivedAt: string
  expiresAt: string | null
  supplierId: string | null
}
type Supplier = { id: string; name: string }
type POLine = { id: string; itemId: string; itemName: string; quantity: number; unitPrice: number; received: boolean; receivedQty: number; damagedQty: number }
type Purchase = {
  id: string
  number: number
  supplier: { id: string; name: string }
  status: string
  total: number
  createdAt: string
  items: POLine[]
}
type StockCountType = {
  id: string
  name: string
  status: string
  createdAt: string
  items: Array<{ id: string; itemId: string; systemQty: number; countedQty: number | null; variance: number | null; item: { name: string; unit: string } }>
}
type Waste = { id: string; quantity: number; reason: string; reasonCode: string; notes: string | null; createdAt: string; item: { name: string; unit: string; costPerUnit: number } }
type Analytics = {
  totalValue: number
  totalValueFormatted: string
  totalItems: number
  lowStockCount: number
  stockIn7d: string
  stockIn7dFormatted: string
  stockOut7dFormatted: string
  wasteValue7dFormatted: string
  lowStockItems: Array<{ id: string; name: string; quantity: number; minQuantity: number; unit: string }>
}

export function InventoryView() {
  const [items, setItems] = useState<Item[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [counts, setCounts] = useState<StockCountType[]>([])
  const [waste, setWaste] = useState<Waste[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)

  const [stockItemId, setStockItemId] = useState('')
  const [stockQty, setStockQty] = useState(1)
  const [stockReason, setStockReason] = useState('')
  const [stockBatchNumber, setStockBatchNumber] = useState('')
  const [stockExpiry, setStockExpiry] = useState('')
  const [stockSupplierId, setStockSupplierId] = useState('')
  const [stockCostPerUnit, setStockCostPerUnit] = useState<number | ''>('')
  const [submitting, setSubmitting] = useState(false)

  // New purchase dialog
  const [poOpen, setPoOpen] = useState(false)
  const [poSupplier, setPoSupplier] = useState('')
  const [poItem, setPoItem] = useState('')
  const [poQty, setPoQty] = useState(1)
  const [poPrice, setPoPrice] = useState(0)
  const [poLines, setPoLines] = useState<Array<{ itemId: string; itemName: string; quantity: number; unitPrice: number }>>([])

  // Receive PO dialog
  const [receivePo, setReceivePo] = useState<Purchase | null>(null)
  const [receiveLines, setReceiveLines] = useState<Record<string, { receivedQty: number; damagedQty: number; batchNumber: string; expiryDate: string }>>({})
  const [qualityRating, setQualityRating] = useState(5)

  // New waste dialog
  const [wasteOpen, setWasteOpen] = useState(false)
  const [wasteItem, setWasteItem] = useState('')
  const [wasteQty, setWasteQty] = useState(1)
  const [wasteReasonCode, setWasteReasonCode] = useState('spoiled')
  const [wasteNotes, setWasteNotes] = useState('')

  // Batches dialog
  const [batchesFor, setBatchesFor] = useState<Item | null>(null)
  const [batches, setBatches] = useState<Batch[]>([])

  // Add item dialog
  const [itemAddOpen, setItemAddOpen] = useState(false)
  const [newItemName, setNewItemName] = useState('')
  const [newItemUnit, setNewItemUnit] = useState('kg')
  const [newItemQty, setNewItemQty] = useState(0)
  const [newItemMin, setNewItemMin] = useState(0)
  const [newItemMax, setNewItemMax] = useState(0)
  const [newItemCost, setNewItemCost] = useState(0)
  const [newItemCategory, setNewItemCategory] = useState('')

  // Add supplier dialog
  const [supplierAddOpen, setSupplierAddOpen] = useState(false)
  const [newSupplierName, setNewSupplierName] = useState('')
  const [newSupplierPhone, setNewSupplierPhone] = useState('')
  const [newSupplierAddress, setNewSupplierAddress] = useState('')

  // Soft-delete confirm
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null)

  // Usage report
  const [usagePeriod, setUsagePeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly')
  const [usageData, setUsageData] = useState<Array<{ id: string; name: string; unit: string; in: number; out: number; waste: number; inValue: number; outValue: number }>>([])
  const [usageLoading, setUsageLoading] = useState(false)

  // Active stock count + controlled inputs (state map, NOT DOM queries)
  const [activeCount, setActiveCount] = useState<StockCountType | null>(null)
  const [countInputs, setCountInputs] = useState<Record<string, string>>({})

  const load = (tab?: string) => {
    if (tab === 'purchases' || !tab) {
      fetch('/api/purchases', { cache: 'no-store' }).then(r => r.json()).then(d => setPurchases(d.purchases ?? [])).catch(() => {})
    }
    if (tab === 'count' || !tab) {
      fetch('/api/inventory/stock-count', { cache: 'no-store' }).then(r => r.json()).then(d => {
        setCounts(d.counts ?? [])
        // Pick the most recent open count for the Stock Count tab
        const open = (d.counts ?? []).find((c: StockCountType) => c.status === 'open') ?? (d.counts ?? [])[0] ?? null
        setActiveCount(open)
        if (open) {
          const initial: Record<string, string> = {}
          for (const it of open.items) initial[it.itemId] = it.countedQty != null ? String(it.countedQty) : ''
          setCountInputs(initial)
        }
      }).catch(() => {})
    }
    if (tab === 'waste' || !tab) {
      fetch('/api/inventory/waste', { cache: 'no-store' }).then(r => r.json()).then(d => setWaste(d.waste ?? [])).catch(() => {})
    }
    if (tab === 'analytics' || !tab) {
      fetch('/api/inventory/analytics', { cache: 'no-store' }).then(r => r.json()).then(d => setAnalytics(d)).catch(() => {})
    }
    fetch('/api/inventory/items', { cache: 'no-store' }).then(r => r.json()).then(d => {
      setItems(d.items ?? [])
      if (d.items?.length > 0) {
        setStockItemId((cur) => cur || d.items[0].id)
        setWasteItem((cur) => cur || d.items[0].id)
        setPoItem((cur) => cur || d.items[0].id)
      }
    }).catch(() => {})
    fetch('/api/suppliers', { cache: 'no-store' }).then(r => r.json()).then(d => {
      setSuppliers(d.suppliers ?? [])
      if (d.suppliers?.length > 0) setPoSupplier((cur) => cur || d.suppliers[0].id)
    }).catch(() => {})
  }

  useEffect(() => { load() }, [])

  const doStockMovement = async (type: 'in' | 'out') => {
    if (!stockItemId || stockQty <= 0) { toast.error('Pick an item and quantity > 0.'); return }
    setSubmitting(true)
    try {
      const body: Record<string, unknown> = { itemId: stockItemId, quantity: stockQty, reason: stockReason || (type === 'in' ? 'Stock received' : 'Used in kitchen') }
      if (type === 'in') {
        if (stockBatchNumber) body.batchNumber = stockBatchNumber
        if (stockExpiry) body.expiryDate = stockExpiry
        if (stockSupplierId) body.supplierId = stockSupplierId
        if (stockCostPerUnit !== '') body.costPerUnit = pkrToPaisa(Number(stockCostPerUnit))
      }
      const res = await fetch(`/api/inventory/${type === 'in' ? 'stock-in' : 'stock-out'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed')
      toast.success(type === 'in' ? 'Stock added.' : 'Stock removed.')
      setStockQty(1); setStockReason(''); setStockBatchNumber(''); setStockExpiry(''); setStockCostPerUnit('')
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    } finally {
      setSubmitting(false)
    }
  }

  const addPoLine = () => {
    const it = items.find(i => i.id === poItem)
    if (!it) return
    setPoLines(prev => [...prev, { itemId: it.id, itemName: it.name, quantity: poQty, unitPrice: poPrice || it.costPerUnit }])
    setPoQty(1); setPoPrice(0)
  }

  const createPurchase = async (autoReceive: boolean) => {
    if (!poSupplier || poLines.length === 0) { toast.error('Pick a supplier and add items.'); return }
    const res = await fetch('/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supplierId: poSupplier, items: poLines, autoReceive }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(autoReceive ? 'Purchase received — stock added.' : 'Purchase created as draft.')
    setPoLines([]); setPoOpen(false)
    load('purchases')
  }

  const openReceivePo = (p: Purchase) => {
    setReceivePo(p)
    const init: Record<string, { receivedQty: number; damagedQty: number; batchNumber: string; expiryDate: string }> = {}
    for (const it of p.items) {
      init[it.id] = { receivedQty: it.quantity, damagedQty: 0, batchNumber: '', expiryDate: '' }
    }
    setReceiveLines(init)
    setQualityRating(5)
  }

  const receivePurchase = async () => {
    if (!receivePo) return
    const lines = receivePo.items.map((it) => ({
      poItemId: it.id,
      receivedQty: receiveLines[it.id]?.receivedQty ?? it.quantity,
      damagedQty: receiveLines[it.id]?.damagedQty ?? 0,
      batchNumber: receiveLines[it.id]?.batchNumber || null,
      expiryDate: receiveLines[it.id]?.expiryDate || null,
    }))
    const res = await fetch(`/api/purchases/${receivePo.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines, qualityRating }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Purchase received — stock updated.')
    setReceivePo(null)
    load('purchases')
    load()
  }

  const createStockCount = async () => {
    const res = await fetch('/api/inventory/stock-count', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
    if (res.ok) {
      toast.success('Stock count created.')
      load('count')
    } else toast.error('Failed.')
  }

  // CONTROLLED save — uses countInputs state, never DOM
  const saveCount = async (complete: boolean) => {
    if (!activeCount) return
    const counts = Object.entries(countInputs)
      .filter(([, v]) => v !== '')
      .map(([itemId, v]) => ({ itemId, countedQty: Number(v) }))
    const res = await fetch(`/api/inventory/stock-count/${activeCount.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ counts, complete }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(complete ? 'Stock count completed — inventory adjusted.' : 'Progress saved.')
    load('count')
    if (complete) load()
  }

  const liveVariance = (itemId: string, systemQty: number): number | null => {
    const v = countInputs[itemId]
    if (v === '' || v === undefined) return null
    const n = Number(v)
    if (Number.isNaN(n)) return null
    return n - systemQty
  }

  const recordWaste = async () => {
    if (!wasteItem || wasteQty <= 0) { toast.error('Pick an item and quantity > 0.'); return }
    const res = await fetch('/api/inventory/waste', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: wasteItem, quantity: wasteQty, reason: wasteReasonCode, notes: wasteNotes || null }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Waste recorded.')
    setWasteQty(1); setWasteNotes(''); setWasteOpen(false)
    load('waste')
    load()
  }

  const addItem = async () => {
    if (!newItemName.trim()) { toast.error('Please enter an item name.'); return }
    const res = await fetch('/api/inventory/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newItemName,
        unit: newItemUnit,
        quantity: newItemQty,
        minQuantity: newItemMin,
        costPerUnit: pkrToPaisa(newItemCost),
        category: newItemCategory || null,
      }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Item added.')
    setNewItemName(''); setNewItemQty(0); setNewItemMin(0); setNewItemMax(0); setNewItemCost(0); setNewItemCategory('')
    setItemAddOpen(false)
    load()
  }

  const addSupplier = async () => {
    if (!newSupplierName.trim()) { toast.error('Please enter a supplier name.'); return }
    const res = await fetch('/api/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newSupplierName, phone: newSupplierPhone || null, address: newSupplierAddress || null }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Supplier added.')
    setNewSupplierName(''); setNewSupplierPhone(''); setNewSupplierAddress('')
    setSupplierAddOpen(false)
    load()
  }

  const viewBatches = async (item: Item) => {
    setBatchesFor(item)
    try {
      const res = await fetch(`/api/inventory/items/${item.id}/batches`, { cache: 'no-store' })
      const data = await res.json()
      setBatches(data.batches ?? [])
    } catch {
      setBatches([])
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    const res = await fetch(`/api/inventory/items/${deleteTarget.id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      toast.error(data?.error ?? 'Failed to delete.')
      return
    }
    toast.success('Item deleted.')
    setDeleteTarget(null)
    load()
  }

  const loadUsage = () => {
    setUsageLoading(true)
    fetch(`/api/inventory/usage?period=${usagePeriod}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { setUsageData(d.items ?? []); setUsageLoading(false) })
      .catch(() => setUsageLoading(false))
  }

  useEffect(() => { loadUsage() }, [usagePeriod]) // eslint-disable-line react-hooks/exhaustive-deps

  // Group items by category for the items tab
  const groupedItems = items.reduce<Record<string, Item[]>>((acc, item) => {
    const cat = item.category ?? 'Uncategorized'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(item)
    return acc
  }, {})

  const stockValue = items.reduce((sum, i) => sum + i.quantity * i.costPerUnit, 0)
  const lowStock = items.filter((i) => i.quantity <= i.minQuantity)

  const daysUntil = (iso: string | null): number | null => {
    if (!iso) return null
    const d = new Date(iso).getTime()
    const now = Date.now()
    return Math.ceil((d - now) / (1000 * 60 * 60 * 24))
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Stock & Purchases</h1>
          <p className="text-slate-600 mt-1">Items, batches, GRN, purchases, stock counts, waste, usage, analytics</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={itemAddOpen} onOpenChange={setItemAddOpen}>
            <DialogTrigger asChild>
              <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Add Item</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add New Stock Item</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Name</Label><Input value={newItemName} onChange={(e) => setNewItemName(e.target.value)} placeholder="e.g., Chicken Breast" className="h-11" /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Unit</Label>
                    <Select value={newItemUnit} onValueChange={setNewItemUnit}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="kg">kg</SelectItem>
                        <SelectItem value="g">gram</SelectItem>
                        <SelectItem value="liter">liter</SelectItem>
                        <SelectItem value="ml">ml</SelectItem>
                        <SelectItem value="piece">piece</SelectItem>
                        <SelectItem value="box">box</SelectItem>
                        <SelectItem value="dozen">dozen</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Category</Label><Input value={newItemCategory} onChange={(e) => setNewItemCategory(e.target.value)} placeholder="e.g., Meat" className="h-11" /></div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label>Qty</Label><Input type="number" min={0} step={0.01} value={newItemQty} onChange={(e) => setNewItemQty(Number(e.target.value))} className="h-11" /></div>
                  <div><Label>Min Qty</Label><Input type="number" min={0} step={0.01} value={newItemMin} onChange={(e) => setNewItemMin(Number(e.target.value))} className="h-11" /></div>
                  <div><Label>Max Qty</Label><Input type="number" min={0} step={0.01} value={newItemMax} onChange={(e) => setNewItemMax(Number(e.target.value))} className="h-11" /></div>
                </div>
                <div><Label>Cost/Unit (₨)</Label><Input type="number" min={0} value={newItemCost} onChange={(e) => setNewItemCost(Number(e.target.value))} className="h-11" /></div>
                <Button onClick={addItem} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Item</Button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={supplierAddOpen} onOpenChange={setSupplierAddOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-11"><Plus className="w-4 h-4 mr-1" /> Add Supplier</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add New Supplier</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Name</Label><Input value={newSupplierName} onChange={(e) => setNewSupplierName(e.target.value)} placeholder="e.g., ABC Foods" className="h-11" /></div>
                <div><Label>Phone</Label><Input value={newSupplierPhone} onChange={(e) => setNewSupplierPhone(e.target.value)} className="h-11" /></div>
                <div><Label>Address</Label><Input value={newSupplierAddress} onChange={(e) => setNewSupplierAddress(e.target.value)} className="h-11" /></div>
                <Button onClick={addSupplier} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Supplier</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <Card className="border-l-4 border-l-orange-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Total Items</div><div className="text-xl font-bold text-slate-900">{items.length}</div></CardContent></Card>
        <Card className="border-l-4 border-l-green-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Stock Value</div><div className="text-xl font-bold text-slate-900">{formatCurrency(stockValue)}</div></CardContent></Card>
        <Card className="border-l-4 border-l-red-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Low Stock</div><div className="text-xl font-bold text-slate-900">{lowStock.length}</div></CardContent></Card>
        <Card className="border-l-4 border-l-amber-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Suppliers</div><div className="text-xl font-bold text-slate-900">{suppliers.length}</div></CardContent></Card>
      </div>

      <Tabs defaultValue="items" onValueChange={(v) => load(v)}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="items">Items</TabsTrigger>
          <TabsTrigger value="in">Stock In</TabsTrigger>
          <TabsTrigger value="out">Stock Out</TabsTrigger>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="count">Stock Count</TabsTrigger>
          <TabsTrigger value="waste">Waste</TabsTrigger>
          <TabsTrigger value="usage">Usage Reports</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="space-y-3">
          {/* Reorder suggestion card */}
          {lowStock.length > 0 && (
            <Card className="border-amber-300 bg-amber-50">
              <CardContent className="p-3">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  <div className="font-bold text-amber-900">Reorder Suggestions ({lowStock.length})</div>
                </div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {lowStock.map((i) => (
                    <div key={i.id} className="flex items-center justify-between text-sm p-1.5 bg-white rounded">
                      <div>
                        <div className="font-medium text-slate-900">{i.name}</div>
                        <div className="text-xs text-slate-500">{i.quantity} {i.unit} on hand · min {i.minQuantity} {i.unit}</div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() => {
                          setPoSupplier(suppliers[0]?.id ?? '')
                          setPoLines([{ itemId: i.id, itemName: i.name, quantity: Math.max(i.reorderQty || (i.maxQuantity - i.quantity) || i.minQuantity * 2, 1), unitPrice: i.costPerUnit }])
                          setPoOpen(true)
                        }}
                      >
                        Create PO
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {items.length === 0 ? (
            <EmptyState emoji="📦" title="No items yet" body="Click 'Add Item' above to start tracking stock." actionLabel="Add Item" onAction={() => setItemAddOpen(true)} />
          ) : (
            Object.entries(groupedItems).sort(([a], [b]) => a.localeCompare(b)).map(([category, catItems]) => (
              <div key={category}>
                <div className="text-sm font-semibold text-slate-700 mb-2 mt-3 px-1">{category} ({catItems.length})</div>
                <div className="space-y-2">
                  {catItems.map((item) => {
                    const isLow = item.quantity <= item.minQuantity
                    const totalValue = item.quantity * item.costPerUnit
                    return (
                      <Card key={item.id} className={isLow ? 'border-red-300 bg-red-50' : ''}>
                        <CardContent className="p-3 flex items-center gap-3 flex-wrap">
                          <div className="text-2xl">📦</div>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{item.name}</div>
                            <div className="text-xs text-slate-500">
                              {item.category ?? 'Uncategorized'} · {formatCurrency(item.costPerUnit)}/{item.unit}
                              {item.maxQuantity > 0 && ` · max ${item.maxQuantity} ${item.unit}`}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`font-bold ${isLow ? 'text-red-700' : 'text-slate-900'}`}>{item.quantity} {item.unit}</div>
                            <div className="text-xs text-slate-500">Min: {item.minQuantity} · Val: {formatCurrency(totalValue)}</div>
                          </div>
                          {isLow && <Badge variant="outline" className="bg-red-100 text-red-800 border-red-300 text-xs">Low</Badge>}
                          <Button size="sm" variant="outline" onClick={() => viewBatches(item)}><Boxes className="w-3 h-3 mr-1" /> Batches</Button>
                          <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(item)} className="text-red-600 hover:text-red-700"><Trash2 className="w-4 h-4" /></Button>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="in" className="space-y-3">
          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-green-700 font-medium"><PackagePlus className="w-5 h-5" /> Add Stock (Goods Receipt)</div>
              <div>
                <Label>Item</Label>
                <Select value={stockItemId} onValueChange={setStockItemId}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>{items.map(i => <SelectItem key={i.id} value={i.id}>{i.name} ({i.quantity} {i.unit})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Quantity to add</Label><Input type="number" min={0.01} step={0.01} value={stockQty} onChange={(e) => setStockQty(Number(e.target.value))} className="h-11" /></div>
                <div><Label>Cost/Unit (₨) — optional</Label><Input type="number" min={0} value={stockCostPerUnit} onChange={(e) => setStockCostPerUnit(e.target.value === '' ? '' : Number(e.target.value))} placeholder="updates std cost" className="h-11" /></div>
              </div>
              <div><Label>Reason (optional)</Label><Input value={stockReason} onChange={(e) => setStockReason(e.target.value)} placeholder="e.g., Received from supplier" className="h-11" /></div>

              <div className="border-t pt-3 space-y-2">
                <div className="text-xs font-bold text-slate-500 uppercase">Batch tracking (optional)</div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Batch #</Label><Input value={stockBatchNumber} onChange={(e) => setStockBatchNumber(e.target.value)} placeholder="e.g., LOT-2024-001" className="h-11" /></div>
                  <div><Label>Expiry date</Label><Input type="date" value={stockExpiry} onChange={(e) => setStockExpiry(e.target.value)} className="h-11" /></div>
                </div>
                <div>
                  <Label>Supplier (optional)</Label>
                  <Select value={stockSupplierId} onValueChange={setStockSupplierId}>
                    <SelectTrigger className="h-11"><SelectValue placeholder="Pick a supplier" /></SelectTrigger>
                    <SelectContent>{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              <Button onClick={() => doStockMovement('in')} disabled={submitting} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white"><Plus className="w-4 h-4 mr-1" /> Add Stock</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="out" className="space-y-3">
          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-red-700 font-medium"><PackageMinus className="w-5 h-5" /> Remove Stock</div>
              <div>
                <Label>Item</Label>
                <Select value={stockItemId} onValueChange={setStockItemId}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>{items.map(i => <SelectItem key={i.id} value={i.id}>{i.name} ({i.quantity} {i.unit})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {stockItemId && (
                <div className="p-2 bg-slate-50 rounded text-sm">
                  Current stock: <span className="font-bold text-slate-900">{items.find(i => i.id === stockItemId)?.quantity ?? 0} {items.find(i => i.id === stockItemId)?.unit}</span>
                </div>
              )}
              <div><Label>Quantity to remove</Label><Input type="number" min={0.01} step={0.01} value={stockQty} onChange={(e) => setStockQty(Number(e.target.value))} className="h-11" /></div>
              <div><Label>Reason (optional)</Label><Input value={stockReason} onChange={(e) => setStockReason(e.target.value)} placeholder="e.g., Used in kitchen" className="h-11" /></div>
              <Button onClick={() => doStockMovement('out')} disabled={submitting} className="w-full h-11 bg-red-600 hover:bg-red-700 text-white"><Minus className="w-4 h-4 mr-1" /> Remove Stock</Button>
              <div className="text-xs text-slate-500">Removal is blocked atomically if stock is insufficient.</div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="purchases" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={poOpen} onOpenChange={setPoOpen}>
              <DialogTrigger asChild>
                <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Purchase</Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>New Purchase Order</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>Supplier</Label>
                    <Select value={poSupplier} onValueChange={setPoSupplier}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>{suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label>Item</Label>
                      <Select value={poItem} onValueChange={setPoItem}>
                        <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                        <SelectContent>{items.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Qty</Label><Input type="number" min={0.01} value={poQty} onChange={(e) => setPoQty(Number(e.target.value))} className="h-11" /></div>
                    <div><Label>Unit Price (₨)</Label><Input type="number" min={0} value={poPrice} onChange={(e) => setPoPrice(Number(e.target.value))} className="h-11" /></div>
                  </div>
                  <Button onClick={addPoLine} variant="outline" className="w-full h-10">+ Add Line</Button>
                  {poLines.length > 0 && (
                    <div className="space-y-1 max-h-40 overflow-y-auto border rounded p-2">
                      {poLines.map((l, i) => (
                        <div key={i} className="flex justify-between text-sm">
                          <span>{l.quantity} × {l.itemName}</span>
                          <span>{formatCurrency(l.quantity * l.unitPrice)}</span>
                        </div>
                      ))}
                      <div className="border-t pt-1 flex justify-between font-bold">
                        <span>Total</span>
                        <span>{formatCurrency(poLines.reduce((s, l) => s + l.quantity * l.unitPrice, 0))}</span>
                      </div>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button onClick={() => createPurchase(false)} variant="outline" className="flex-1 h-11">Save as Draft</Button>
                    <Button onClick={() => createPurchase(true)} className="flex-1 h-11 bg-green-600 hover:bg-green-700 text-white">Receive Now</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          {purchases.length === 0 ? (
            <EmptyState emoji="🧾" title="No purchases yet" body="Create a purchase order to track goods received from suppliers." actionLabel="New Purchase" onAction={() => setPoOpen(true)} />
          ) : (
            purchases.map((p) => (
              <Card key={p.id}>
                <CardContent className="p-3 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">PO #{p.number}</div>
                    <div className="text-xs text-slate-500">{p.supplier.name} · {formatDate(p.createdAt)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={
                      p.status === 'received' ? 'bg-green-100 text-green-800 border-green-300' :
                      p.status === 'draft' ? 'bg-slate-100 text-slate-800' : 'bg-amber-100 text-amber-800 border-amber-300'
                    }>{p.status}</Badge>
                    <div className="font-bold">{formatCurrency(p.total)}</div>
                    {p.status !== 'received' && <Button size="sm" onClick={() => openReceivePo(p)} className="h-8 bg-green-600 hover:bg-green-700 text-white">Receive</Button>}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="count" className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <Button onClick={createStockCount} className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Start New Stock Count</Button>
            {activeCount && (
              <div className="flex gap-2">
                <Button variant="outline" className="h-11" onClick={() => saveCount(false)}>Save Progress</Button>
                <Button className="h-11 bg-green-600 hover:bg-green-700 text-white" onClick={() => saveCount(true)}>Complete &amp; Adjust</Button>
              </div>
            )}
          </div>

          {activeCount ? (
            <Card>
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="font-semibold text-slate-900 flex items-center gap-2"><ClipboardCheck className="w-4 h-4" /> {activeCount.name}</div>
                    <div className="text-xs text-slate-500">{formatDate(activeCount.createdAt)} · {activeCount.items.length} items</div>
                  </div>
                  <Badge variant="outline" className={activeCount.status === 'completed' ? 'bg-green-100' : 'bg-amber-100'}>{activeCount.status}</Badge>
                </div>
                <div className="space-y-1 max-h-[28rem] overflow-y-auto">
                  {activeCount.items.map((it) => {
                    const v = liveVariance(it.itemId, it.systemQty)
                    return (
                      <div key={it.id} className="flex items-center gap-2 text-sm p-2 border-b border-slate-100">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{it.item.name}</div>
                          <div className="text-xs text-slate-500">System: {it.systemQty} {it.item.unit}</div>
                        </div>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="count"
                          value={countInputs[it.itemId] ?? ''}
                          onChange={(e) => setCountInputs((prev) => ({ ...prev, [it.itemId]: e.target.value }))}
                          className="h-9 w-28"
                          disabled={activeCount.status === 'completed'}
                        />
                        <div className="w-20 text-right">
                          {v !== null && (
                            <Badge variant="outline" className={
                              v === 0 ? 'bg-green-100 text-green-800 border-green-300' :
                              v > 0 ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-red-100 text-red-800 border-red-300'
                            }>
                              {v > 0 ? '+' : ''}{v.toFixed(2)}
                            </Badge>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          ) : (
            <EmptyState emoji="📋" title="No active stock count" body="Start a new stock count to reconcile your physical inventory with the system." actionLabel="Start Stock Count" onAction={createStockCount} />
          )}

          {counts.length > 1 && (
            <Card>
              <CardHeader><CardTitle className="text-sm">Previous Counts</CardTitle></CardHeader>
              <CardContent className="space-y-1 max-h-48 overflow-y-auto">
                {counts.slice(1).map((c) => (
                  <div key={c.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                    <div>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-slate-500">{formatDate(c.createdAt)} · {c.items.length} items</div>
                    </div>
                    <Badge variant="outline" className={c.status === 'completed' ? 'bg-green-100' : 'bg-amber-100'}>{c.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="waste" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={wasteOpen} onOpenChange={setWasteOpen}>
              <DialogTrigger asChild>
                <Button className="bg-red-600 hover:bg-red-700 text-white h-11"><Trash2 className="w-4 h-4 mr-1" /> Record Waste</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Record Waste</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>Item</Label>
                    <Select value={wasteItem} onValueChange={setWasteItem}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>{items.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Quantity</Label><Input type="number" min={0.01} step={0.01} value={wasteQty} onChange={(e) => setWasteQty(Number(e.target.value))} className="h-11" /></div>
                  <div>
                    <Label>Reason</Label>
                    <Select value={wasteReasonCode} onValueChange={setWasteReasonCode}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {WASTE_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Notes (optional)</Label><Textarea value={wasteNotes} onChange={(e) => setWasteNotes(e.target.value)} rows={2} placeholder="What happened?" /></div>
                  {wasteItem && (
                    <div className="p-2 bg-red-50 rounded text-sm">
                      Cost loss: <span className="font-bold text-red-700">{formatCurrency(wasteQty * (items.find(i => i.id === wasteItem)?.costPerUnit ?? 0))}</span>
                    </div>
                  )}
                  <Button onClick={recordWaste} className="w-full h-11 bg-red-600 hover:bg-red-700 text-white">Record Waste</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          {waste.length === 0 ? (
            <EmptyState emoji="🗑️" title="No waste recorded" body="Tracking waste helps you spot training or process gaps." actionLabel="Record Waste" onAction={() => setWasteOpen(true)} />
          ) : (
            waste.map((w) => (
              <Card key={w.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{w.item.name}</div>
                    <div className="text-xs text-slate-500 capitalize">{w.quantity} {w.item.unit} · {w.reasonCode} · {formatDate(w.createdAt)}{w.notes ? ` · ${w.notes}` : ''}</div>
                  </div>
                  <div className="font-bold text-red-700">−{formatCurrency(w.quantity * w.item.costPerUnit)}</div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="usage" className="space-y-3">
          <Card>
            <CardContent className="p-3 flex items-center gap-3">
              <Label className="text-sm">Period:</Label>
              <Select value={usagePeriod} onValueChange={(v) => setUsagePeriod(v as 'daily' | 'weekly' | 'monthly' | 'yearly')}>
                <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Today</SelectItem>
                  <SelectItem value="weekly">Last 7 days</SelectItem>
                  <SelectItem value="monthly">Last 30 days</SelectItem>
                  <SelectItem value="yearly">Last 12 months</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {usageLoading ? (
            <div className="animate-pulse h-40 bg-slate-200 rounded"></div>
          ) : usageData.length === 0 ? (
            <EmptyState emoji="📈" title="No stock movements" body="No stock movements recorded in this period." />
          ) : (
            <Card>
              <CardHeader><CardTitle className="text-lg">Stock Used Per Item — {usagePeriod}</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                      <th className="py-2 pr-4">Item</th>
                      <th className="py-2 pr-4 text-right">Stock In</th>
                      <th className="py-2 pr-4 text-right">Stock Out</th>
                      <th className="py-2 pr-4 text-right">Waste</th>
                      <th className="py-2 pr-4 text-right">Out Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usageData.map((u) => (
                      <tr key={u.id} className="border-b border-slate-100">
                        <td className="py-2 pr-4 font-medium">{u.name}</td>
                        <td className="py-2 pr-4 text-right text-green-700">+{u.in} {u.unit}</td>
                        <td className="py-2 pr-4 text-right text-red-700">−{u.out} {u.unit}</td>
                        <td className="py-2 pr-4 text-right text-amber-700">{u.waste} {u.unit}</td>
                        <td className="py-2 pr-4 text-right font-semibold">{formatCurrency(u.outValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="analytics" className="space-y-3">
          {analytics ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card className="border-l-4 border-l-green-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Stock Value</div><div className="text-lg font-bold">{analytics.totalValueFormatted}</div></CardContent></Card>
                <Card className="border-l-4 border-l-orange-500"><CardContent className="p-3"><div className="text-xs text-slate-600">7-Day Stock In</div><div className="text-lg font-bold">{analytics.stockIn7dFormatted}</div></CardContent></Card>
                <Card className="border-l-4 border-l-red-500"><CardContent className="p-3"><div className="text-xs text-slate-600">7-Day Stock Out</div><div className="text-lg font-bold">{analytics.stockOut7dFormatted}</div></CardContent></Card>
                <Card className="border-l-4 border-l-amber-500"><CardContent className="p-3"><div className="text-xs text-slate-600">7-Day Waste</div><div className="text-lg font-bold">{analytics.wasteValue7dFormatted}</div></CardContent></Card>
              </div>
              <Card>
                <CardContent className="p-4">
                  <div className="font-semibold text-slate-900 mb-2">Low Stock Items</div>
                  {analytics.lowStockItems.length === 0 ? (
                    <div className="text-sm text-slate-500">All items above minimum. ✅</div>
                  ) : (
                    analytics.lowStockItems.map(i => (
                      <div key={i.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                        <span>{i.name}</span>
                        <span className="text-red-700 font-semibold">{i.quantity} {i.unit} (min: {i.minQuantity})</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </>
          ) : <div className="text-center text-slate-500 py-8">Loading analytics...</div>}
        </TabsContent>
      </Tabs>

      {/* Batches dialog */}
      <Dialog open={!!batchesFor} onOpenChange={(open) => !open && setBatchesFor(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Batches — {batchesFor?.name}</DialogTitle></DialogHeader>
          {batches.length === 0 ? (
            <EmptyState emoji="📦" title="No batches" body="Batches are created when stock is received with a batch number or expiry date." />
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto">
              {batches.map((b) => {
                const dleft = daysUntil(b.expiresAt)
                return (
                  <Card key={b.id}>
                    <CardContent className="p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-900">{b.batchNumber ?? 'No batch #'}</div>
                        <Badge variant="outline">{b.quantity} {batchesFor?.unit}</Badge>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Received: {formatDate(b.receivedAt)} · {formatCurrency(b.costPerUnit)}/{batchesFor?.unit}
                      </div>
                      {b.expiresAt && (
                        <div className={`text-xs mt-1 ${dleft !== null && dleft < 7 ? 'text-red-700 font-bold' : 'text-slate-500'}`}>
                          Expiry: {formatDate(b.expiresAt)}
                          {dleft !== null && ` · ${dleft} day${dleft === 1 ? '' : 's'} left`}
                          {dleft !== null && dleft < 0 && ' · EXPIRED'}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Receive PO dialog */}
      <Dialog open={!!receivePo} onOpenChange={(open) => !open && setReceivePo(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Receive PO #{receivePo?.number} — {receivePo?.supplier.name}</DialogTitle></DialogHeader>
          {receivePo && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">Enter per-line received quantity, damaged quantity, batch # and expiry. Stock will be added when you confirm.</p>
              <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                {receivePo.items.map((it) => (
                  <Card key={it.id}>
                    <CardContent className="p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-900">{it.itemName}</div>
                        <div className="text-xs text-slate-500">Ordered: {it.quantity} · {formatCurrency(it.unitPrice)}/{it.unitPrice ? '' : ''}</div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <Label className="text-xs">Received Qty</Label>
                          <Input
                            type="number" min={0} step={0.01}
                            value={receiveLines[it.id]?.receivedQty ?? 0}
                            onChange={(e) => setReceiveLines((p) => ({ ...p, [it.id]: { ...(p[it.id] ?? { damagedQty: 0, batchNumber: '', expiryDate: '' }), receivedQty: Number(e.target.value) } }))}
                            className="h-9"
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Damaged Qty</Label>
                          <Input
                            type="number" min={0} step={0.01}
                            value={receiveLines[it.id]?.damagedQty ?? 0}
                            onChange={(e) => setReceiveLines((p) => ({ ...p, [it.id]: { ...(p[it.id] ?? { receivedQty: it.quantity, batchNumber: '', expiryDate: '' }), damagedQty: Number(e.target.value) } }))}
                            className="h-9"
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Batch #</Label>
                          <Input
                            value={receiveLines[it.id]?.batchNumber ?? ''}
                            onChange={(e) => setReceiveLines((p) => ({ ...p, [it.id]: { ...(p[it.id] ?? { receivedQty: it.quantity, damagedQty: 0, expiryDate: '' }), batchNumber: e.target.value } }))}
                            className="h-9"
                            placeholder="optional"
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Expiry</Label>
                          <Input
                            type="date"
                            value={receiveLines[it.id]?.expiryDate ?? ''}
                            onChange={(e) => setReceiveLines((p) => ({ ...p, [it.id]: { ...(p[it.id] ?? { receivedQty: it.quantity, damagedQty: 0, batchNumber: '' }), expiryDate: e.target.value } }))}
                            className="h-9"
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div>
                <Label>Supplier Quality Rating (1-5)</Label>
                <Select value={String(qualityRating)} onValueChange={(v) => setQualityRating(Number(v))}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>{'⭐'.repeat(n)} ({n}/5)</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={receivePurchase} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white">Confirm Receipt</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete item confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        description="This soft-deletes the item. It will be hidden from lists but kept for historical references. If it's used in recipes, deletion will be blocked."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  )
}
