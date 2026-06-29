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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatCurrency, formatDate, timeAgo } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, Star, Gift, MessageSquare, Cake } from 'lucide-react'
import { EmptyState } from './empty-state'
import { ConfirmDialog } from './confirm-dialog'

type Customer = {
  id: string; name: string; phone: string | null; email: string | null; address: string | null
  type: string; loyaltyPoints: number; loyaltyTier: string; birthday: string | null; anniversary: string | null; notes: string | null
  totalSpent: number; visits: number; maxOrder: number; openTabsAmount: number; lastVisit: string | null
}

type Tier = { id: string; name: string; minPoints: number; color: string; pointEarnRate: number; redeemRate: number }

export function CustomersView() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [tiers, setTiers] = useState<Tier[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('totalSpent')
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [selected, setSelected] = useState<Customer | null>(null)
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (typeFilter !== 'all') params.set('type', typeFilter)
    if (sortBy) params.set('sortBy', sortBy)
    fetch(`/api/customers?${params.toString()}`, { cache: 'no-store' })
      .then(r => r.json()).then(data => { setCustomers(data.customers ?? []); setLoading(false) }).catch(() => setLoading(false))
  }

  useEffect(() => { load() }, [typeFilter, sortBy]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetch('/api/loyalty-tiers', { cache: 'no-store' }).then(r => r.json()).then(d => setTiers(d.tiers ?? [])) }, [])

  const openProfile = async (c: Customer) => {
    setSelected(c); setProfile(null)
    const res = await fetch(`/api/customers/${c.id}`, { cache: 'no-store' })
    const data = await res.json(); setProfile(data.customer)
  }

  const birthdaysThisWeek = customers.filter(c => {
    if (!c.birthday) return false
    const bd = new Date(c.birthday); const now = new Date()
    const bdThisYear = new Date(now.getFullYear(), bd.getMonth(), bd.getDate())
    const diff = (bdThisYear.getTime() - now.getTime()) / 86400000
    return diff >= -1 && diff <= 7
  })

  const tierColors: Record<string, string> = { bronze: '#92400e', silver: '#64748b', gold: '#ca8a04', platinum: '#7c3aed' }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div><h1 className="text-2xl font-bold text-slate-900">Customers</h1><p className="text-slate-600 mt-1">Profiles, loyalty, gift cards, feedback</p></div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Add Customer</Button></DialogTrigger><DialogContent><AddCustomerDialog tiers={tiers} onDone={() => { setAddOpen(false); load() }} /></DialogContent></Dialog>
      </div>

      {birthdaysThisWeek.length > 0 && (
        <Card className="bg-pink-50 border-pink-200"><CardContent className="p-3">
          <div className="flex items-center gap-2 mb-2"><Cake className="w-4 h-4 text-pink-600" /><span className="text-sm font-semibold text-pink-900">Birthdays This Week ({birthdaysThisWeek.length})</span></div>
          <div className="flex flex-wrap gap-2">{birthdaysThisWeek.map(c => <Badge key={c.id} className="bg-pink-100 text-pink-800">🎂 {c.name}</Badge>)}</div>
        </CardContent></Card>
      )}

      <div className="flex flex-wrap gap-2">
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, phone, email..." className="w-full sm:w-64 h-10" onKeyDown={e => e.key === 'Enter' && load()} />
        <Select value={typeFilter} onValueChange={setTypeFilter}><SelectTrigger className="w-32 h-10"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Types</SelectItem><SelectItem value="dine_in">Dine In</SelectItem><SelectItem value="takeaway">Takeaway</SelectItem></SelectContent></Select>
        <Select value={sortBy} onValueChange={setSortBy}><SelectTrigger className="w-40 h-10"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="totalSpent">Sort: Total Spent</SelectItem><SelectItem value="visits">Sort: Visits</SelectItem><SelectItem value="loyaltyPoints">Sort: Loyalty</SelectItem></SelectContent></Select>
        <Button variant="outline" className="h-10" onClick={load}>Search</Button>
      </div>

      {loading ? <div className="animate-pulse space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 bg-slate-200 rounded" />)}</div>
      : customers.length === 0 ? <EmptyState emoji="🤝" title="No customers found" body="Add your first customer to start tracking loyalty and visits." actionLabel="Add Customer" onAction={() => setAddOpen(true)} />
      : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">{customers.map(c => (
          <Card key={c.id} className="cursor-pointer hover:shadow-md transition" >
            <CardContent className="p-4" onClick={() => openProfile(c)}>
              <div className="flex items-center justify-between mb-1">
                <div className="font-bold text-slate-900">{c.name}</div>
                <div className="flex gap-1">
                  <Badge style={{ backgroundColor: tierColors[c.loyaltyTier] ?? '#92400e', color: 'white' }} className="text-xs capitalize">{c.loyaltyTier}</Badge>
                  {c.birthday && <span title="Birthday this week">🎂</span>}
                </div>
              </div>
              <div className="text-xs text-slate-500 mb-2">{c.phone ?? 'No phone'}</div>
              <div className="grid grid-cols-2 gap-1 text-sm">
                <div><span className="text-slate-500">Spent:</span> <span className="font-semibold">{formatCurrency(c.totalSpent)}</span></div>
                <div><span className="text-slate-500">Visits:</span> <span className="font-semibold">{c.visits}</span></div>
                <div><span className="text-slate-500">Points:</span> <span className="font-semibold text-orange-700">{c.loyaltyPoints}</span></div>
                <div><span className="text-slate-500">Type:</span> <span className="capitalize">{c.type.replace('_', ' ')}</span></div>
              </div>
              {c.openTabsAmount > 0 && <div className="mt-2 text-xs p-1 bg-amber-50 border border-amber-200 rounded text-amber-800">⚠️ Outstanding: {formatCurrency(c.openTabsAmount)}</div>}
            </CardContent>
          </Card>
        ))}</div>}

      {/* Profile dialog */}
      <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader><DialogTitle className="flex items-center justify-between"><span>{selected.name}</span><div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setEditOpen(true)}><Pencil className="w-3.5 h-3.5" /></Button><Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeleteId(selected.id)}><Trash2 className="w-3.5 h-3.5" /></Button></div></DialogTitle></DialogHeader>
              {profile ? (
                <Tabs defaultValue="overview">
                  <TabsList className="flex-wrap h-auto"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="orders">Orders</TabsTrigger><TabsTrigger value="tabs">Tabs</TabsTrigger><TabsTrigger value="feedback">Feedback</TabsTrigger><TabsTrigger value="giftcards">Gift Cards</TabsTrigger></TabsList>
                  <TabsContent value="overview" className="space-y-2">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div><span className="text-slate-500">Phone:</span> {selected.phone ?? '—'}</div>
                      <div><span className="text-slate-500">Tier:</span> <Badge style={{ backgroundColor: tierColors[selected.loyaltyTier] ?? '#92400e', color: 'white' }} className="text-xs capitalize">{selected.loyaltyTier}</Badge></div>
                      <div><span className="text-slate-500">Total Spent:</span> {formatCurrency(selected.totalSpent)}</div>
                      <div><span className="text-slate-500">Visits:</span> {selected.visits}</div>
                      <div><span className="text-slate-500">Points:</span> {selected.loyaltyPoints}</div>
                      <div><span className="text-slate-500">Birthday:</span> {selected.birthday ? formatDate(selected.birthday) : '—'}</div>
                    </div>
                    {(profile as { notes?: string }).notes && <div className="text-xs p-2 bg-slate-50 rounded">📝 {(profile as { notes: string }).notes}</div>}
                  </TabsContent>
                  <TabsContent value="orders" className="space-y-1">
                    {((profile as { orders?: Array<{ id: string; number: number; total: number; status: string; createdAt: string }> }).orders ?? []).slice(0, 10).map(o => (
                      <div key={o.id} className="flex justify-between text-sm p-1 border-b border-slate-100"><span>#{o.number} · {formatDate(o.createdAt)}</span><span>{formatCurrency(o.total)} <Badge variant="outline" className="text-xs ml-1">{o.status}</Badge></span></div>
                    )) || <p className="text-sm text-slate-500">No orders yet.</p>}
                  </TabsContent>
                  <TabsContent value="tabs" className="space-y-2">
                    {((profile as { tabs?: Array<{ id: string; amount: number; paid: number; status: string; version: number; createdAt: string }> }).tabs ?? []).filter(t => t.status === 'open').length === 0 ? <p className="text-sm text-slate-500">No open tabs.</p> : (
                      (profile as { tabs: Array<{ id: string; amount: number; paid: number; status: string; version: number; createdAt: string }> }).tabs.filter(t => t.status === 'open').map(t => (
                        <div key={t.id} className="flex justify-between items-center text-sm p-2 bg-amber-50 rounded">
                          <span>Opened {timeAgo(t.createdAt)} — {formatCurrency(t.amount - t.paid)} due</span>
                          <Button size="sm" className="h-7 bg-green-600 hover:bg-green-700 text-white text-xs" onClick={async () => { const amt = prompt('Pay amount (PKR):'); if (!amt) return; const res = await fetch('/api/finance/customer-tabs', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id, payAmount: Math.round(Number(amt) * 100), version: t.version }) }); if (res.ok) { toast.success('Payment recorded.'); openProfile(selected) } else toast.error('Failed.') }}>Pay</Button>
                        </div>
                      ))
                    )}
                    <Button size="sm" variant="outline" onClick={async () => { const amt = prompt('Tab amount (PKR):'); if (!amt) return; const res = await fetch('/api/finance/customer-tabs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerId: selected.id, amount: Math.round(Number(amt) * 100) }) }); if (res.ok) { toast.success('Tab opened.'); openProfile(selected) } }}>+ Open Tab</Button>
                  </TabsContent>
                  <TabsContent value="feedback" className="space-y-2">
                    {((profile as { feedback?: Array<{ id: string; rating: number; category: string; comments: string | null; resolvedAt: string | null }> }).feedback ?? []).length === 0 ? <p className="text-sm text-slate-500">No feedback yet.</p> : (
                      (profile as { feedback: Array<{ id: string; rating: number; category: string; comments: string | null; resolvedAt: string | null }> }).feedback.map(f => (
                        <div key={f.id} className="p-2 border rounded text-sm"><div className="flex justify-between"><span>{'⭐'.repeat(f.rating)} ({f.rating}/5)</span><Badge variant="outline" className="text-xs">{f.category}</Badge></div>{f.comments && <p className="text-xs text-slate-600 mt-1">{f.comments}</p>}{!f.resolvedAt && <Button size="sm" variant="ghost" className="text-xs h-6 text-green-700" onClick={async () => { await fetch(`/api/customer-feedback/${f.id}/resolve`, { method: 'POST' }); toast.success('Resolved.'); openProfile(selected) }}>Resolve</Button>}</div>
                      ))
                    )}
                    <FeedbackDialog customerId={selected.id} onDone={() => openProfile(selected)} />
                  </TabsContent>
                  <TabsContent value="giftcards" className="space-y-2">
                    {((profile as { giftCards?: Array<{ id: string; code: string; balance: number; expiresAt: string | null }> }).giftCards ?? []).length === 0 ? <p className="text-sm text-slate-500">No gift cards.</p> : (
                      (profile as { giftCards: Array<{ id: string; code: string; balance: number; expiresAt: string | null }> }).giftCards.map(g => (
                        <div key={g.id} className="p-2 border rounded text-sm"><div className="flex justify-between"><span className="font-mono">🎁 {g.code}</span><span className="font-bold">{formatCurrency(g.balance)}</span></div>{g.expiresAt && <div className="text-xs text-slate-500">Expires: {formatDate(g.expiresAt)}</div>}</div>
                      ))
                    )}
                    <GiftCardDialog customerId={selected.id} onDone={() => openProfile(selected)} />
                  </TabsContent>
                </Tabs>
              ) : <div className="text-center text-slate-500 py-4">Loading...</div>}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}><DialogContent><DialogHeader><DialogTitle>Edit Customer</DialogTitle></DialogHeader>{selected && <EditCustomerDialog customer={selected} tiers={tiers} onDone={() => { setEditOpen(false); load() }} />}</DialogContent></Dialog>

      {/* Delete confirm */}
      <ConfirmDialog open={!!deleteId} onOpenChange={open => !open && setDeleteId(null)} title="Delete Customer?" description="This will soft-delete the customer. Their order history will be preserved." confirmLabel="Delete" destructive onConfirm={async () => { if (!deleteId) return; const res = await fetch(`/api/customers/${deleteId}`, { method: 'DELETE' }); if (res.ok) { toast.success('Customer deleted.'); setSelected(null); load() } else toast.error('Failed.') }} />
    </div>
  )
}

function AddCustomerDialog({ tiers, onDone }: { tiers: Tier[]; onDone: () => void }) {
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [email, setEmail] = useState(''); const [address, setAddress] = useState(''); const [type, setType] = useState('dine_in'); const [birthday, setBirthday] = useState(''); const [loyaltyTier, setLoyaltyTier] = useState('bronze'); const [notes, setNotes] = useState(''); const [saving, setSaving] = useState(false)
  const save = async () => { if (!name.trim()) { toast.error('Enter a name.'); return }; setSaving(true); try { const res = await fetch('/api/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, phone: phone || null, email: email || null, address: address || null, type, birthday: birthday || null, loyaltyTier, notes: notes || null }) }); if (!res.ok) throw new Error('Failed'); toast.success('Customer added.'); onDone() } catch { toast.error('Failed.') } finally { setSaving(false) } }
  return (<><DialogHeader><DialogTitle>Add New Customer</DialogTitle></DialogHeader><div className="space-y-3">
    <div><Label>Name *</Label><Input value={name} onChange={e => setName(e.target.value)} className="h-11" /></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Phone</Label><Input value={phone} onChange={e => setPhone(e.target.value)} className="h-11" /></div><div><Label>Type</Label><Select value={type} onValueChange={setType}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="dine_in">Dine In</SelectItem><SelectItem value="takeaway">Takeaway</SelectItem></SelectContent></Select></div></div>
    <div><Label>Email</Label><Input value={email} onChange={e => setEmail(e.target.value)} className="h-11" /></div>
    <div><Label>Address</Label><Input value={address} onChange={e => setAddress(e.target.value)} className="h-11" /></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Birthday</Label><Input type="date" value={birthday} onChange={e => setBirthday(e.target.value)} className="h-11" /></div><div><Label>Loyalty Tier</Label><Select value={loyaltyTier} onValueChange={setLoyaltyTier}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent>{tiers.map(t => <SelectItem key={t.id} value={t.name.toLowerCase()}>{t.name}</SelectItem>)}</SelectContent></Select></div></div>
    <div><Label>Notes</Label><Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Adding...' : 'Add Customer'}</Button>
  </div></>)
}

function EditCustomerDialog({ customer, tiers, onDone }: { customer: Customer; tiers: Tier[]; onDone: () => void }) {
  const [name, setName] = useState(customer.name); const [phone, setPhone] = useState(customer.phone ?? ''); const [email, setEmail] = useState(customer.email ?? ''); const [address, setAddress] = useState(customer.address ?? ''); const [type, setType] = useState(customer.type); const [birthday, setBirthday] = useState(customer.birthday ? customer.birthday.slice(0, 10) : ''); const [loyaltyTier, setLoyaltyTier] = useState(customer.loyaltyTier); const [notes, setNotes] = useState(customer.notes ?? ''); const [saving, setSaving] = useState(false)
  const save = async () => { setSaving(true); try { const res = await fetch(`/api/customers/${customer.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, phone: phone || null, email: email || null, address: address || null, type, birthday: birthday || null, loyaltyTier, notes: notes || null }) }); if (!res.ok) throw new Error('Failed'); toast.success('Customer updated.'); onDone() } catch { toast.error('Failed.') } finally { setSaving(false) } }
  return (<div className="space-y-3">
    <div><Label>Name</Label><Input value={name} onChange={e => setName(e.target.value)} className="h-11" /></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Phone</Label><Input value={phone} onChange={e => setPhone(e.target.value)} className="h-11" /></div><div><Label>Type</Label><Select value={type} onValueChange={setType}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="dine_in">Dine In</SelectItem><SelectItem value="takeaway">Takeaway</SelectItem></SelectContent></Select></div></div>
    <div><Label>Email</Label><Input value={email} onChange={e => setEmail(e.target.value)} className="h-11" /></div>
    <div><Label>Address</Label><Input value={address} onChange={e => setAddress(e.target.value)} className="h-11" /></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Birthday</Label><Input type="date" value={birthday} onChange={e => setBirthday(e.target.value)} className="h-11" /></div><div><Label>Tier</Label><Select value={loyaltyTier} onValueChange={setLoyaltyTier}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent>{tiers.map(t => <SelectItem key={t.id} value={t.name.toLowerCase()}>{t.name}</SelectItem>)}</SelectContent></Select></div></div>
    <div><Label>Notes</Label><Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Save Changes'}</Button>
  </div>)
}

function FeedbackDialog({ customerId, onDone }: { customerId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [rating, setRating] = useState(5); const [category, setCategory] = useState('food'); const [comments, setComments] = useState(''); const [saving, setSaving] = useState(false)
  const save = async () => { setSaving(true); try { const res = await fetch('/api/customer-feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerId, rating, category, comments: comments || null }) }); if (!res.ok) throw new Error('Failed'); toast.success('Feedback added.'); setOpen(false); setComments(''); onDone() } catch { toast.error('Failed.') } finally { setSaving(false) } }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button size="sm" variant="outline"><MessageSquare className="w-3 h-3 mr-1" /> Add Feedback</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Add Customer Feedback</DialogTitle></DialogHeader><div className="space-y-3">
    <div><Label>Rating</Label><div className="flex gap-1">{[1,2,3,4,5].map(n => <button key={n} onClick={() => setRating(n)} className="text-2xl">{n <= rating ? '⭐' : '☆'}</button>)}</div></div>
    <div><Label>Category</Label><Select value={category} onValueChange={setCategory}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="food">Food</SelectItem><SelectItem value="service">Service</SelectItem><SelectItem value="cleanliness">Cleanliness</SelectItem><SelectItem value="value">Value</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></div>
    <div><Label>Comments</Label><Textarea value={comments} onChange={e => setComments(e.target.value)} rows={3} /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Submit</Button>
  </div></DialogContent></Dialog>
}

function GiftCardDialog({ customerId, onDone }: { customerId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [amount, setAmount] = useState(1000); const [saving, setSaving] = useState(false)
  const save = async () => { setSaving(true); try { const res = await fetch('/api/gift-cards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerId, initialBalance: Math.round(amount * 100) }) }); const data = await res.json(); if (!res.ok) throw new Error('Failed'); toast.success(`Gift card created: ${data.giftCard?.code}`); setOpen(false); onDone() } catch { toast.error('Failed.') } finally { setSaving(false) } }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button size="sm" variant="outline"><Gift className="w-3 h-3 mr-1" /> Sell Gift Card</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Sell Gift Card</DialogTitle></DialogHeader><div className="space-y-3">
    <div><Label>Initial Balance (₨)</Label><Input type="number" min={100} value={amount} onChange={e => setAmount(Number(e.target.value))} className="h-11" /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Creating...' : 'Create Gift Card'}</Button>
  </div></DialogContent></Dialog>
}
