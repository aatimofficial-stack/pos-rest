'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { formatCurrency, formatDate } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { EmptyState } from './empty-state'
import { CATERING_STATUS_LABELS } from '@/lib/constants'

type CateringOrder = { id: string; customerName: string; customerPhone: string | null; eventDate: string; eventLocation: string | null; guestCount: number; menuSummary: string; totalAmount: number; advancePaid: number; status: string; notes: string | null }

export function CateringView() {
  const [orders, setOrders] = useState<CateringOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)

  const load = () => { setLoading(true); fetch('/api/catering', { cache: 'no-store' }).then((r) => r.json()).then((d) => { setOrders(d.catering ?? []); setLoading(false) }).catch(() => setLoading(false)) }
  useEffect(() => { load() }, [])

  const changeStatus = async (id: string, status: string) => { await fetch(`/api/catering/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }); toast.success(`Marked as ${status}.`); load() }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Catering</h1><p className="text-slate-600 mt-1">Banquet orders and event catering</p></div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Order</Button></DialogTrigger><DialogContent><CateringForm onDone={() => { setAddOpen(false); load() }} /></DialogContent></Dialog>
      </div>
      {loading ? <div className="animate-pulse space-y-2">{[1, 2].map((i) => <div key={i} className="h-24 bg-slate-200 rounded" />)}</div>
      : orders.length === 0 ? <EmptyState emoji="🍱" title="No catering orders" body="Track banquet orders and event catering." actionLabel="New Order" onAction={() => setAddOpen(true)} />
      : <div className="space-y-3">{orders.map((o) => (
          <Card key={o.id}><CardContent className="p-4">
            <div className="flex items-start justify-between mb-2"><div><div className="font-bold text-slate-900">{o.customerName}</div>{o.customerPhone && <div className="text-xs text-slate-500">{o.customerPhone}</div>}</div><Badge variant="outline">{CATERING_STATUS_LABELS[o.status] ?? o.status}</Badge></div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm"><div>📅 {formatDate(o.eventDate)}</div><div>👥 {o.guestCount}</div><div>💰 {formatCurrency(o.totalAmount)}</div><div>💵 {formatCurrency(o.advancePaid)}</div></div>
            {o.eventLocation && <div className="text-sm text-slate-600 mt-1">📍 {o.eventLocation}</div>}
            <div className="text-sm text-slate-600 mt-1">🍽️ {o.menuSummary}</div>
            {o.notes && <div className="text-xs text-slate-500 mt-2 p-2 bg-slate-50 rounded">📝 {o.notes}</div>}
            <div className="flex gap-1 mt-3 flex-wrap">
              {o.status === 'quoted' && <Button size="sm" className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white" onClick={() => changeStatus(o.id, 'confirmed')}>Confirm</Button>}
              {o.status === 'confirmed' && <Button size="sm" className="h-7 text-xs bg-slate-700 hover:bg-slate-800 text-white" onClick={() => changeStatus(o.id, 'completed')}>Complete</Button>}
              {(o.status === 'quoted' || o.status === 'confirmed') && <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => changeStatus(o.id, 'cancelled')}>Cancel</Button>}
            </div>
          </CardContent></Card>
        ))}</div>}
    </div>
  )
}

function CateringForm({ onDone }: { onDone: () => void }) {
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [eventLocation, setEventLocation] = useState('')
  const [guestCount, setGuestCount] = useState(50)
  const [menuSummary, setMenuSummary] = useState('')
  const [totalAmount, setTotalAmount] = useState(0)
  const [advancePaid, setAdvancePaid] = useState(0)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!customerName.trim() || !eventDate || !menuSummary.trim()) { toast.error('Fill customer, date, and menu.'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/catering', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerName, customerPhone: customerPhone || null, eventDate, eventLocation: eventLocation || null, guestCount: Number(guestCount), menuSummary, totalAmount: Number(totalAmount) * 100, advancePaid: Number(advancePaid) * 100, notes: notes || null }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed')
      toast.success('Created.'); onDone()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setSaving(false) }
  }

  return (<><DialogHeader><DialogTitle>New Catering Order</DialogTitle></DialogHeader><div className="space-y-3">
    <div className="grid grid-cols-2 gap-2"><div><Label>Name *</Label><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-11" /></div><div><Label>Phone</Label><Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="h-11" /></div></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Event Date *</Label><Input type="datetime-local" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="h-11" /></div><div><Label>Guests</Label><Input type="number" min={1} value={guestCount} onChange={(e) => setGuestCount(Number(e.target.value))} className="h-11" /></div></div>
    <div><Label>Location</Label><Input value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} className="h-11" /></div>
    <div><Label>Menu *</Label><Textarea value={menuSummary} onChange={(e) => setMenuSummary(e.target.value)} rows={3} /></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Total (₨)</Label><Input type="number" min={0} value={totalAmount} onChange={(e) => setTotalAmount(Number(e.target.value))} className="h-11" /></div><div><Label>Advance (₨)</Label><Input type="number" min={0} value={advancePaid} onChange={(e) => setAdvancePaid(Number(e.target.value))} className="h-11" /></div></div>
    <div><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Create'}</Button>
  </div></>)
}
