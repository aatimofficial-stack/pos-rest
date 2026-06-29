'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime, timeAgo } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { EmptyState } from './empty-state'
import { RESERVATION_STATUS_LABELS, RESERVATION_STATUS_COLORS } from '@/lib/constants'

type Reservation = { id: string; customerName: string; customerPhone: string | null; partySize: number; tableId: string | null; table: { name: string } | null; reservedAt: string; durationMins: number; status: string; deposit: number; notes: string | null; createdAt: string }

export function ReservationsView() {
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [filter, setFilter] = useState('all')

  const load = () => { setLoading(true); fetch(`/api/reservations?status=${filter}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => { setReservations(d.reservations ?? []); setLoading(false) }).catch(() => setLoading(false)) }
  useEffect(() => { load() }, [filter])

  const changeStatus = async (id: string, status: string) => { await fetch(`/api/reservations/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }); toast.success(`Marked as ${status}.`); load() }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Reservations</h1><p className="text-slate-600 mt-1">Book tables, track no-shows, take deposits</p></div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Reservation</Button></DialogTrigger><DialogContent><NewReservationForm onDone={() => { setAddOpen(false); load() }} /></DialogContent></Dialog>
      </div>
      <div className="flex gap-2 flex-wrap">{['all', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show'].map((s) => <Button key={s} variant={filter === s ? 'default' : 'outline'} size="sm" className="h-9" onClick={() => setFilter(s)}>{s === 'all' ? 'All' : RESERVATION_STATUS_LABELS[s] ?? s}</Button>)}</div>
      {loading ? <div className="animate-pulse space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-20 bg-slate-200 rounded" />)}</div>
      : reservations.length === 0 ? <EmptyState emoji="📅" title="No reservations" body="Book a table for a customer." actionLabel="New Reservation" onAction={() => setAddOpen(true)} />
      : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">{reservations.map((r) => (
          <Card key={r.id}><CardContent className="p-4">
            <div className="flex items-start justify-between mb-2"><div><div className="font-bold text-slate-900">{r.customerName}</div>{r.customerPhone && <div className="text-xs text-slate-500">{r.customerPhone}</div>}</div><Badge className={RESERVATION_STATUS_COLORS[r.status]}>{RESERVATION_STATUS_LABELS[r.status]}</Badge></div>
            <div className="grid grid-cols-2 gap-2 text-sm"><div>📅 {formatDateTime(r.reservedAt)}</div><div>⏱️ {r.durationMins} min</div><div>👥 {r.partySize} guests</div><div>{r.table ? `🪑 ${r.table.name}` : 'No table'}</div></div>
            {r.notes && <div className="mt-2 text-xs text-slate-600 p-2 bg-slate-50 rounded">📝 {r.notes}</div>}
            <div className="text-[10px] text-slate-400 mt-2">Booked {timeAgo(r.createdAt)}</div>
            <div className="flex gap-1 mt-3 flex-wrap">
              {r.status === 'confirmed' && <Button size="sm" className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white" onClick={() => changeStatus(r.id, 'seated')}>Seat</Button>}
              {r.status === 'seated' && <Button size="sm" className="h-7 text-xs bg-slate-700 hover:bg-slate-800 text-white" onClick={() => changeStatus(r.id, 'completed')}>Complete</Button>}
              {(r.status === 'confirmed' || r.status === 'seated') && <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => changeStatus(r.id, 'cancelled')}>Cancel</Button>}
              {r.status === 'confirmed' && <Button size="sm" variant="outline" className="h-7 text-xs text-amber-700" onClick={() => changeStatus(r.id, 'no_show')}>No Show</Button>}
            </div>
          </CardContent></Card>
        ))}</div>}
    </div>
  )
}

function NewReservationForm({ onDone }: { onDone: () => void }) {
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [partySize, setPartySize] = useState(2)
  const [reservedAt, setReservedAt] = useState('')
  const [durationMins, setDurationMins] = useState(90)
  const [deposit, setDeposit] = useState(0)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!customerName.trim() || !reservedAt) { toast.error('Enter name and time.'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerName, customerPhone: customerPhone || null, partySize: Number(partySize), reservedAt, durationMins: Number(durationMins), deposit: Number(deposit) * 100, notes: notes || null }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed')
      toast.success('Reservation created.'); onDone()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setSaving(false) }
  }

  return (<><DialogHeader><DialogTitle>New Reservation</DialogTitle></DialogHeader><div className="space-y-3">
    <div className="grid grid-cols-2 gap-2"><div><Label>Name *</Label><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-11" /></div><div><Label>Phone</Label><Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="h-11" /></div></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Party Size</Label><Input type="number" min={1} value={partySize} onChange={(e) => setPartySize(Number(e.target.value))} className="h-11" /></div><div><Label>Duration (mins)</Label><Input type="number" min={15} step={15} value={durationMins} onChange={(e) => setDurationMins(Number(e.target.value))} className="h-11" /></div></div>
    <div><Label>Time *</Label><Input type="datetime-local" value={reservedAt} onChange={(e) => setReservedAt(e.target.value)} className="h-11" /></div>
    <div><Label>Deposit (₨)</Label><Input type="number" min={0} value={deposit} onChange={(e) => setDeposit(Number(e.target.value))} className="h-11" /></div>
    <div><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Create'}</Button>
  </div></>)
}
