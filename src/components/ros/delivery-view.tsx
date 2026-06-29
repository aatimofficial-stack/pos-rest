'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { formatCurrency, timeAgo } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus, Phone, MapPin } from 'lucide-react'
import { EmptyState } from './empty-state'
import { DELIVERY_STATUS_LABELS } from '@/lib/constants'

type DeliveryOrder = { id: string; orderId: string | null; customerName: string; customerPhone: string; address: string; driverId: string | null; status: string; codAmount: number; codCollected: boolean; deliveryFee: number; notes: string | null; createdAt: string }
type Employee = { id: string; name: string }

export function DeliveryView() {
  const [orders, setOrders] = useState<DeliveryOrder[]>([])
  const [drivers, setDrivers] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [filter, setFilter] = useState('all')

  const load = () => { setLoading(true); fetch(`/api/delivery?status=${filter}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => { setOrders(d.deliveries ?? []); setLoading(false) }).catch(() => setLoading(false)) }
  useEffect(() => { load(); fetch('/api/hr/employees', { cache: 'no-store' }).then((r) => r.json()).then((d) => setDrivers((d.employees ?? []).filter((e: Employee & { role: string }) => e.role === 'delivery_boy'))).catch(() => {}) }, [filter])

  const assignDriver = async (id: string, driverId: string) => { await fetch(`/api/delivery/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ driverId, status: 'assigned' }) }); toast.success('Driver assigned.'); load() }
  const updateStatus = async (id: string, status: string) => { await fetch(`/api/delivery/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }); toast.success(`Status: ${status}.`); load() }
  const collectCOD = async (id: string) => { await fetch(`/api/delivery/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codCollected: true }) }); toast.success('COD collected.'); load() }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Delivery</h1><p className="text-slate-600 mt-1">Own-fleet delivery with driver assignment and COD</p></div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Delivery</Button></DialogTrigger><DialogContent><DeliveryForm onDone={() => { setAddOpen(false); load() }} /></DialogContent></Dialog>
      </div>
      <div className="flex gap-2 flex-wrap">{['all', 'pending', 'assigned', 'picked_up', 'delivered', 'cancelled'].map((s) => <Button key={s} variant={filter === s ? 'default' : 'outline'} size="sm" className="h-9" onClick={() => setFilter(s)}>{s === 'all' ? 'All' : DELIVERY_STATUS_LABELS[s] ?? s}</Button>)}</div>
      {loading ? <div className="animate-pulse space-y-2">{[1, 2].map((i) => <div key={i} className="h-24 bg-slate-200 rounded" />)}</div>
      : orders.length === 0 ? <EmptyState emoji="🛵" title="No deliveries" body="Create a delivery order and assign a driver." actionLabel="New Delivery" onAction={() => setAddOpen(true)} />
      : <div className="space-y-3">{orders.map((o) => (
          <Card key={o.id}><CardContent className="p-4">
            <div className="flex items-start justify-between mb-2"><div><div className="font-bold text-slate-900">{o.customerName}</div><div className="text-xs text-slate-500 flex items-center gap-1"><Phone className="w-3 h-3" />{o.customerPhone}</div></div><Badge variant="outline">{DELIVERY_STATUS_LABELS[o.status] ?? o.status}</Badge></div>
            <div className="text-sm text-slate-600 flex items-start gap-1 mb-2"><MapPin className="w-3.5 h-3.5 mt-0.5 text-slate-400" /> {o.address}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm"><div>COD: {formatCurrency(o.codAmount)}</div><div>Fee: {formatCurrency(o.deliveryFee)}</div><div>Collected: {o.codCollected ? '✓' : '✗'}</div><div>{timeAgo(o.createdAt)}</div></div>
            {o.notes && <div className="text-xs text-slate-500 mt-2 p-2 bg-slate-50 rounded">📝 {o.notes}</div>}
            {o.status === 'pending' && <div className="mt-3"><Select onValueChange={(v) => assignDriver(o.id, v)}><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Assign driver" /></SelectTrigger><SelectContent>{drivers.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>}
            <div className="flex gap-1 mt-2 flex-wrap">
              {o.status === 'assigned' && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => updateStatus(o.id, 'picked_up')}>Picked Up</Button>}
              {o.status === 'picked_up' && <Button size="sm" className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white" onClick={() => updateStatus(o.id, 'delivered')}>Delivered</Button>}
              {o.status === 'delivered' && o.codAmount > 0 && !o.codCollected && <Button size="sm" variant="outline" className="h-7 text-xs text-green-700" onClick={() => collectCOD(o.id)}>Collect COD</Button>}
              {(o.status === 'pending' || o.status === 'assigned') && <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => updateStatus(o.id, 'cancelled')}>Cancel</Button>}
            </div>
          </CardContent></Card>
        ))}</div>}
    </div>
  )
}

function DeliveryForm({ onDone }: { onDone: () => void }) {
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [codAmount, setCodAmount] = useState(0)
  const [deliveryFee, setDeliveryFee] = useState(0)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) { toast.error('Fill name, phone, and address.'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/delivery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerName, customerPhone, address, codAmount: Number(codAmount) * 100, deliveryFee: Number(deliveryFee) * 100, notes: notes || null }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed')
      toast.success('Created.'); onDone()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setSaving(false) }
  }

  return (<><DialogHeader><DialogTitle>New Delivery</DialogTitle></DialogHeader><div className="space-y-3">
    <div className="grid grid-cols-2 gap-2"><div><Label>Name *</Label><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-11" /></div><div><Label>Phone *</Label><Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="h-11" /></div></div>
    <div><Label>Address *</Label><Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} /></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>COD (₨)</Label><Input type="number" min={0} value={codAmount} onChange={(e) => setCodAmount(Number(e.target.value))} className="h-11" /></div><div><Label>Fee (₨)</Label><Input type="number" min={0} value={deliveryFee} onChange={(e) => setDeliveryFee(Number(e.target.value))} className="h-11" /></div></div>
    <div><Label>Notes</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} className="h-11" /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Create'}</Button>
  </div></>)
}
