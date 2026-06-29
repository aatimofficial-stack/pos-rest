'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDateTime } from '@/lib/utils'
import { EmptyState } from './empty-state'

type AuditLogEntry = { id: string; userId: string; userName: string; action: string; entity: string; entityId: string | null; before: string | null; after: string | null; at: string }

export function AuditLogView() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [entityFilter, setEntityFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)

  const load = (reset = false) => {
    setLoading(true)
    const params = new URLSearchParams()
    if (entityFilter !== 'all') params.set('entity', entityFilter)
    if (actionFilter) params.set('action', actionFilter)
    if (cursor && !reset) params.set('cursor', cursor)
    params.set('limit', '50')
    fetch(`/api/audit-log?${params.toString()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { const newLogs: AuditLogEntry[] = d.logs ?? []; setLogs(reset ? newLogs : [...logs, ...newLogs]); setHasMore(d.hasMore ?? false); setLoading(false) })
      .catch(() => setLoading(false))
  }

  useEffect(() => { setCursor(null); load(true) }, [entityFilter, actionFilter])

  const entities = ['all', 'Order', 'Customer', 'MenuItem', 'Employee', 'Vendor', 'VendorBill', 'VendorPayment', 'Expense', 'InventoryItem', 'Reservation', 'User']

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div><h1 className="text-2xl font-bold text-slate-900">Audit Log</h1><p className="text-slate-600 mt-1">Every create/update/delete is recorded. Owner-only.</p></div>
      <div className="flex flex-wrap gap-2">
        <Select value={entityFilter} onValueChange={setEntityFilter}><SelectTrigger className="h-9 w-48"><SelectValue placeholder="Entity" /></SelectTrigger><SelectContent>{entities.map((e) => <SelectItem key={e} value={e}>{e === 'all' ? 'All entities' : e}</SelectItem>)}</SelectContent></Select>
        <Input placeholder="Filter by action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="h-9 w-64" />
      </div>
      {loading && logs.length === 0 ? <div className="animate-pulse space-y-2">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-16 bg-slate-200 rounded" />)}</div>
      : logs.length === 0 ? <EmptyState emoji="📜" title="No audit entries" body="Audit entries appear as actions are performed." />
      : <div className="space-y-2">{logs.map((l) => (
          <Card key={l.id}><CardContent className="p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap"><Badge variant="outline" className="text-xs capitalize">{l.action.replace('_', ' ')}</Badge><Badge variant="outline" className="text-xs">{l.entity}</Badge>{l.entityId && <span className="text-[10px] text-slate-400 font-mono">{l.entityId.slice(-8)}</span>}</div>
                <div className="text-sm text-slate-700 mt-1"><span className="font-medium">{l.userName}</span><span className="text-slate-500"> · {formatDateTime(l.at)}</span></div>
                {l.before && <details className="mt-2 text-xs"><summary className="cursor-pointer text-slate-500">Before</summary><pre className="mt-1 p-2 bg-slate-50 rounded text-[10px] overflow-x-auto">{l.before}</pre></details>}
                {l.after && <details className="mt-1 text-xs"><summary className="cursor-pointer text-slate-500">After</summary><pre className="mt-1 p-2 bg-slate-50 rounded text-[10px] overflow-x-auto">{l.after}</pre></details>}
              </div>
            </div>
          </CardContent></Card>
        ))}
        {hasMore && <Button variant="outline" className="w-full h-10" onClick={() => { if (logs.length > 0) setCursor(logs[logs.length - 1].id); load(false) }}>Load more</Button>}
      </div>}
    </div>
  )
}
