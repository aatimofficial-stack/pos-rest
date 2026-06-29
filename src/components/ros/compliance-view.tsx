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
import { formatDate } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus, Check } from 'lucide-react'
import { EmptyState } from './empty-state'
import { COMPLIANCE_TYPES } from '@/lib/constants'

type ComplianceLog = { id: string; type: string; title: string; description: string | null; scheduledAt: string | null; completedAt: string | null; status: string; notes: string | null; createdAt: string }

export function ComplianceView() {
  const [logs, setLogs] = useState<ComplianceLog[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [filter, setFilter] = useState('all')

  const load = () => { setLoading(true); fetch(`/api/compliance-logs?type=${filter}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => { setLogs(d.logs ?? []); setLoading(false) }).catch(() => setLoading(false)) }
  useEffect(() => { load() }, [filter])

  const complete = async (id: string) => { const notes = prompt('Completion notes (optional):') ?? ''; await fetch(`/api/compliance-logs/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'completed', notes }) }); toast.success('Completed.'); load() }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Compliance</h1><p className="text-slate-600 mt-1">Health, cleaning, pest control, maintenance, fire safety</p></div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Log</Button></DialogTrigger><DialogContent><ComplianceForm onDone={() => { setAddOpen(false); load() }} /></DialogContent></Dialog>
      </div>
      <div className="flex gap-2 flex-wrap"><Button variant={filter === 'all' ? 'default' : 'outline'} size="sm" className="h-9" onClick={() => setFilter('all')}>All</Button>{COMPLIANCE_TYPES.map((t) => <Button key={t.value} variant={filter === t.value ? 'default' : 'outline'} size="sm" className="h-9" onClick={() => setFilter(t.value)}>{t.emoji} {t.label}</Button>)}</div>
      {loading ? <div className="animate-pulse space-y-2">{[1, 2].map((i) => <div key={i} className="h-20 bg-slate-200 rounded" />)}</div>
      : logs.length === 0 ? <EmptyState emoji="🛡️" title="No compliance logs" body="Track inspections, cleaning, maintenance." actionLabel="New Log" onAction={() => setAddOpen(true)} />
      : <div className="space-y-3">{logs.map((l) => { const tm = COMPLIANCE_TYPES.find((t) => t.value === l.type); return (
          <Card key={l.id}><CardContent className="p-4">
            <div className="flex items-start justify-between mb-2"><div className="flex items-center gap-2"><span className="text-2xl">{tm?.emoji ?? '📋'}</span><div><div className="font-bold text-slate-900">{l.title}</div><div className="text-xs text-slate-500">{tm?.label ?? l.type}</div></div></div><Badge variant="outline" className={l.status === 'completed' ? 'bg-green-100 text-green-800' : l.status === 'overdue' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>{l.status}</Badge></div>
            {l.description && <p className="text-sm text-slate-600">{l.description}</p>}
            <div className="grid grid-cols-2 gap-2 text-sm mt-2">{l.scheduledAt && <div>Scheduled: {formatDate(l.scheduledAt)}</div>}{l.completedAt && <div>Completed: {formatDate(l.completedAt)}</div>}</div>
            {l.notes && <div className="text-xs text-slate-500 mt-2 p-2 bg-slate-50 rounded">📝 {l.notes}</div>}
            {l.status !== 'completed' && <Button size="sm" className="h-7 text-xs mt-2 bg-green-600 hover:bg-green-700 text-white" onClick={() => complete(l.id)}><Check className="w-3 h-3 mr-1" /> Complete</Button>}
          </CardContent></Card>
        )})}</div>}
    </div>
  )
}

function ComplianceForm({ onDone }: { onDone: () => void }) {
  const [type, setType] = useState('cleaning')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!title.trim()) { toast.error('Enter a title.'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/compliance-logs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, title, description: description || null, scheduledAt: scheduledAt || null, notes: notes || null }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed')
      toast.success('Created.'); onDone()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setSaving(false) }
  }

  return (<><DialogHeader><DialogTitle>New Compliance Log</DialogTitle></DialogHeader><div className="space-y-3">
    <div><Label>Type</Label><Select value={type} onValueChange={setType}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent>{COMPLIANCE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.emoji} {t.label}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>Title *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-11" /></div>
    <div><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></div>
    <div><Label>Scheduled</Label><Input type="date" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="h-11" /></div>
    <div><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></div>
    <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Create'}</Button>
  </div></>)
}
