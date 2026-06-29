'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  useDraggable,
} from '@dnd-kit/core'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/components/ui/context-menu'
import { TABLE_STATUS_LABELS, TABLE_STATUS_COLORS } from '@/lib/constants'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import { Plus, Calendar, Clock, Move, Trash2, Pencil, ArrowRightLeft } from 'lucide-react'
import { EmptyState } from './empty-state'
import { ConfirmDialog } from './confirm-dialog'
import { formatCurrency } from '@/lib/utils'

type TableOrder = { id: string; number: number; total: number; status: string; createdAt: string }

type Table = {
  id: string
  name: string
  seats: number
  status: string
  location: string | null
  x: number
  y: number
  width: number
  height: number
  shape: string
  sectionId: string | null
  orders: TableOrder[]
}

type Section = {
  id: string
  name: string
  color: string
  waiterId: string | null
  waiter: { name: string } | null
  tables: Table[]
}

type Reservation = {
  id: string
  customerName: string
  tableId: string | null
  reservedAt: string
  durationMins: number
  partySize: number
  status: string
}

export function TablesView() {
  const { user } = useAuth()
  const canManage = !!user?.canManage
  const [tables, setTables] = useState<Table[]>([])
  const [sections, setSections] = useState<Section[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [editTable, setEditTable] = useState<Table | null>(null)
  const [transferTable, setTransferTable] = useState<Table | null>(null)
  const [deleteTable, setDeleteTable] = useState<Table | null>(null)
  const [activeDragId, setActiveDragId] = useState<string | null>(null)

  const load = useCallback(() => {
    Promise.all([
      fetch('/api/tables', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/table-sections', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/reservations?status=confirmed', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([tData, sData, rData]) => {
        setTables(tData.tables ?? [])
        setSections(sData.sections ?? [])
        setReservations(rData.reservations ?? [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, 15000)
    return () => clearInterval(interval)
  }, [load])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )

  const changeStatus = async (id: string, status: string) => {
    setTables((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)))
    try {
      const res = await fetch('/api/tables', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Update failed')
      }
      toast.success(`Table marked as ${TABLE_STATUS_LABELS[status]}.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
      load()
    }
  }

  const savePosition = async (id: string, x: number, y: number) => {
    try {
      const res = await fetch('/api/tables', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, x, y }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Could not save position')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save position')
      load()
    }
  }

  const handleDragStart = (e: DragStartEvent) => {
    setActiveDragId(String(e.active.id))
  }

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDragId(null)
    const id = String(e.active.id)
    const table = tables.find((t) => t.id === id)
    if (!table) return
    const { delta } = e
    if (!delta) return
    const newX = Math.max(0, Math.round(table.x + delta.x))
    const newY = Math.max(0, Math.round(table.y + delta.y))
    setTables((prev) =>
      prev.map((t) => (t.id === id ? { ...t, x: newX, y: newY } : t))
    )
    savePosition(id, newX, newY)
  }

  // Reservations in the next 2 hours, keyed by tableId
  const upcomingReservationsByTable = useMemo(() => {
    const now = Date.now()
    const twoHoursLater = now + 2 * 60 * 60 * 1000
    const map = new Map<string, Reservation[]>()
    for (const r of reservations) {
      if (r.status !== 'confirmed' || !r.tableId) continue
      const t = new Date(r.reservedAt).getTime()
      if (t >= now && t <= twoHoursLater) {
        const list = map.get(r.tableId) ?? []
        list.push(r)
        map.set(r.tableId, list)
      }
    }
    return map
  }, [reservations])

  const stats = {
    open: tables.filter((t) => t.status === 'open').length,
    occupied: tables.filter((t) => t.status === 'occupied').length,
    reserved: tables.filter((t) => t.status === 'reserved').length,
    cleaning: tables.filter((t) => t.status === 'cleaning').length,
  }

  // Compute canvas size based on table positions
  const canvasSize = useMemo(() => {
    let maxX = 800
    let maxY = 500
    for (const t of tables) {
      maxX = Math.max(maxX, t.x + t.width + 40)
      maxY = Math.max(maxY, t.y + t.height + 40)
    }
    return { width: maxX, height: maxY }
  }, [tables])

  // Snapshot of "now" — recomputed every render of this parent. Used so child
  // components don't call impure Date.now() during their own render.
  const now = Date.now()

  // Section bounding boxes (for background regions)
  const sectionRegions = useMemo(() => {
    const regions: Array<{
      id: string
      name: string
      color: string
      waiter: string | null
      x: number
      y: number
      width: number
      height: number
    }> = []
    for (const s of sections) {
      const sectionTables = tables.filter((t) => t.sectionId === s.id)
      if (sectionTables.length === 0) continue
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      for (const t of sectionTables) {
        minX = Math.min(minX, t.x)
        minY = Math.min(minY, t.y)
        maxX = Math.max(maxX, t.x + t.width)
        maxY = Math.max(maxY, t.y + t.height)
      }
      const pad = 16
      regions.push({
        id: s.id,
        name: s.name,
        color: s.color,
        waiter: s.waiter?.name ?? null,
        x: minX - pad,
        y: minY - pad,
        width: maxX - minX + pad * 2,
        height: maxY - minY + pad * 2,
      })
    }
    return regions
  }, [sections, tables])

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-slate-200 rounded w-1/4 mb-4"></div>
          <div className="h-96 bg-slate-200 rounded-lg"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tables — Floor Plan</h1>
          <p className="text-slate-600 mt-1">
            {canManage
              ? 'Drag tables to rearrange · Right-click for actions'
              : 'Right-click a table for actions'}
          </p>
        </div>
        {canManage && (
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11">
                <Plus className="w-4 h-4 mr-1" /> Add Table
              </Button>
            </DialogTrigger>
            <DialogContent>
              <AddTableForm
                sections={sections}
                onDone={() => {
                  setAddOpen(false)
                  load()
                }}
              />
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Card className="border-l-4 border-l-green-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Open</div>
            <div className="text-xl font-bold text-slate-900">{stats.open}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-red-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Occupied</div>
            <div className="text-xl font-bold text-slate-900">{stats.occupied}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Reserved</div>
            <div className="text-xl font-bold text-slate-900">{stats.reserved}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-slate-400">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Cleaning</div>
            <div className="text-xl font-bold text-slate-900">{stats.cleaning}</div>
          </CardContent>
        </Card>
      </div>

      {/* Section legend */}
      {sections.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sections.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full text-xs"
            >
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: s.color }}
                aria-hidden
              />
              <span className="font-medium text-slate-900">{s.name}</span>
              {s.waiter && <span className="text-slate-500">· {s.waiter.name}</span>}
            </div>
          ))}
        </div>
      )}

      {/* Floor plan */}
      {tables.length === 0 ? (
        <EmptyState
          emoji="🪑"
          title="No tables yet"
          body="Add your first table to start building the floor plan."
          actionLabel={canManage ? 'Add Table' : undefined}
          onAction={canManage ? () => setAddOpen(true) : undefined}
        />
      ) : (
        <div
          className="relative bg-slate-50 border border-slate-200 rounded-lg overflow-auto"
          style={{ maxHeight: '70vh' }}
        >
          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragId(null)}
          >
            <div
              className="relative"
              style={{ width: canvasSize.width, height: canvasSize.height, minWidth: '100%', minHeight: 400 }}
            >
              {/* Section background regions */}
              {sectionRegions.map((r) => (
                <div
                  key={r.id}
                  className="absolute rounded-xl border-2 border-dashed pointer-events-none"
                  style={{
                    left: r.x,
                    top: r.y,
                    width: r.width,
                    height: r.height,
                    backgroundColor: r.color + '20',
                    borderColor: r.color + '60',
                  }}
                >
                  <div
                    className="absolute -top-3 left-2 px-2 py-0.5 text-xs font-semibold rounded-full"
                    style={{ backgroundColor: r.color, color: 'white' }}
                  >
                    {r.name}
                    {r.waiter ? ` · ${r.waiter}` : ''}
                  </div>
                </div>
              ))}

              {/* Tables */}
              {tables.map((t) => (
                <TableCard
                  key={t.id}
                  table={t}
                  canManage={canManage}
                  reservations={upcomingReservationsByTable.get(t.id) ?? []}
                  isDragging={activeDragId === t.id}
                  now={now}
                  onStatus={(status) => changeStatus(t.id, status)}
                  onEdit={() => setEditTable(t)}
                  onDelete={() => setDeleteTable(t)}
                  onTransfer={() => setTransferTable(t)}
                />
              ))}
            </div>
          </DndContext>
        </div>
      )}

      {/* Edit dialog */}
      <Dialog open={!!editTable} onOpenChange={(open) => !open && setEditTable(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Table</DialogTitle>
          </DialogHeader>
          {editTable && (
            <EditTableForm
              table={editTable}
              sections={sections}
              onDone={() => {
                setEditTable(null)
                load()
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Transfer dialog */}
      <Dialog open={!!transferTable} onOpenChange={(open) => !open && setTransferTable(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Order — {transferTable?.name}</DialogTitle>
          </DialogHeader>
          {transferTable && transferTable.orders.length > 0 && (
            <TransferForm
              sourceTable={transferTable}
              allTables={tables}
              onDone={() => {
                setTransferTable(null)
                load()
              }}
            />
          )}
          {transferTable && transferTable.orders.length === 0 && (
            <p className="text-sm text-slate-500">This table has no active orders to transfer.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTable}
        onOpenChange={(open) => !open && setDeleteTable(null)}
        title={`Delete ${deleteTable?.name}?`}
        description="This permanently removes the table from the floor plan. Active orders on this table will not be moved."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleteTable) return
          try {
            const res = await fetch(`/api/tables?id=${deleteTable.id}`, { method: 'DELETE' })
            if (!res.ok) {
              const data = await res.json()
              throw new Error(data?.error ?? 'Delete failed')
            }
            toast.success(`${deleteTable.name} deleted.`)
            load()
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Delete failed')
          }
        }}
      />
    </div>
  )
}

function TableCard({
  table,
  canManage,
  reservations,
  isDragging,
  now,
  onStatus,
  onEdit,
  onDelete,
  onTransfer,
}: {
  table: Table
  canManage: boolean
  reservations: Reservation[]
  isDragging: boolean
  now: number
  onStatus: (status: string) => void
  onEdit: () => void
  onDelete: () => void
  onTransfer: () => void
}) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: table.id,
    disabled: !canManage,
  })

  const style: React.CSSProperties = {
    left: table.x,
    top: table.y,
    width: table.width,
    height: table.height,
    transform: transform
      ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
      : undefined,
    zIndex: isDragging ? 50 : 10,
    opacity: isDragging ? 0.8 : 1,
  }

  const statusColor = TABLE_STATUS_COLORS[table.status] ?? 'bg-white border-slate-200 text-slate-900'
  const shapeClass = table.shape === 'circle' ? 'rounded-full' : 'rounded-xl'

  // Seated time = earliest open order's createdAt
  const seatedMs = table.orders.length > 0
    ? Math.min(...table.orders.map((o) => new Date(o.createdAt).getTime()))
    : null
  const seatedMin = seatedMs !== null ? Math.floor((now - seatedMs) / 60000) : null

  const upcoming = reservations[0]

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={setNodeRef}
          style={style}
          className={`absolute border-2 p-2 flex flex-col items-center justify-center text-center cursor-${canManage ? 'grab' : 'pointer'} select-none transition-shadow hover:shadow-lg ${shapeClass} ${statusColor}`}
          {...(canManage ? listeners : {})}
          {...attributes}
        >
          <div className="font-bold text-base text-slate-900 leading-tight">{table.name}</div>
          <div className="text-xs opacity-75">👥 {table.seats}</div>
          {table.orders.length > 0 && (
            <div className="text-xs mt-0.5 font-medium">📋 {table.orders.length}</div>
          )}
          {seatedMin !== null && (
            <div className="text-[10px] mt-0.5 flex items-center gap-0.5">
              <Clock className="w-2.5 h-2.5" /> {seatedMin}m
            </div>
          )}
          {upcoming && (
            <div className="absolute -top-2 -right-2 w-6 h-6 bg-amber-500 text-white rounded-full flex items-center justify-center text-xs" title={`Reserved at ${new Date(upcoming.reservedAt).toLocaleTimeString()}`}>
              <Calendar className="w-3 h-3" />
            </div>
          )}
          {canManage && (
            <div className="absolute -top-2 -left-2 w-5 h-5 bg-slate-700 text-white rounded-full flex items-center justify-center opacity-50">
              <Move className="w-3 h-3" />
            </div>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <div className="px-2 py-1.5 text-xs text-slate-500">
          {table.name} · {TABLE_STATUS_LABELS[table.status] ?? table.status}
        </div>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => onStatus('open')} disabled={table.status === 'open'}>
          🟢 Open
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onStatus('occupied')} disabled={table.status === 'occupied'}>
          🔴 Occupied
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onStatus('reserved')} disabled={table.status === 'reserved'}>
          🟡 Reserved
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onStatus('cleaning')} disabled={table.status === 'cleaning'}>
          🧹 Cleaning
        </ContextMenuItem>
        {table.orders.length > 0 && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onClick={onTransfer}>
              <ArrowRightLeft className="w-4 h-4 mr-2" /> Transfer order
            </ContextMenuItem>
          </>
        )}
        {canManage && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onClick={onEdit}>
              <Pencil className="w-4 h-4 mr-2" /> Edit
            </ContextMenuItem>
            <ContextMenuItem onClick={onDelete} variant="destructive">
              <Trash2 className="w-4 h-4 mr-2" /> Delete
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function AddTableForm({ sections, onDone }: { sections: Section[]; onDone: () => void }) {
  const [name, setName] = useState('')
  const [seats, setSeats] = useState(4)
  const [location, setLocation] = useState('Indoor')
  const [shape, setShape] = useState<'rect' | 'circle'>('rect')
  const [sectionId, setSectionId] = useState<string>('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!name.trim()) {
      toast.error('Please enter a table name.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          seats: Number(seats),
          location: location.trim() || null,
          x: 20,
          y: 20,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Failed to add table')
      }
      const data = await res.json()
      // Update shape + section via PUT (POST endpoint doesn't accept these)
      if (shape !== 'rect' || sectionId) {
        await fetch('/api/tables', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: data.table.id,
            ...(shape !== 'rect' ? { shape } : {}),
            ...(sectionId ? { sectionId } : {}),
          }),
        })
      }
      toast.success(`Table ${name} added.`)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add table')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add a new table</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label htmlFor="tname">Table name</Label>
          <Input id="tname" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Table 11" className="h-11" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="tseats">Seats</Label>
            <Input id="tseats" type="number" min={1} max={30} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className="h-11" />
          </div>
          <div>
            <Label htmlFor="tloc">Location</Label>
            <Input id="tloc" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Indoor / Outdoor" className="h-11" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Shape</Label>
            <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
              <button
                onClick={() => setShape('rect')}
                className={`flex-1 py-2 rounded text-sm font-medium ${shape === 'rect' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}
              >
                ▭ Rect
              </button>
              <button
                onClick={() => setShape('circle')}
                className={`flex-1 py-2 rounded text-sm font-medium ${shape === 'circle' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}
              >
                ⬤ Circle
              </button>
            </div>
          </div>
          <div>
            <Label htmlFor="tsec">Section</Label>
            <select
              id="tsec"
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full h-11 px-3 rounded-md border border-slate-200 bg-white text-sm"
            >
              <option value="">— None —</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>
        <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">
          {saving ? 'Adding...' : 'Add Table'}
        </Button>
      </div>
    </>
  )
}

function EditTableForm({ table, sections, onDone }: { table: Table; sections: Section[]; onDone: () => void }) {
  const [name, setName] = useState(table.name)
  const [seats, setSeats] = useState(table.seats)
  const [location, setLocation] = useState(table.location ?? '')
  const [shape, setShape] = useState<'rect' | 'circle'>(table.shape === 'circle' ? 'circle' : 'rect')
  const [sectionId, setSectionId] = useState(table.sectionId ?? '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!name.trim()) {
      toast.error('Please enter a table name.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/tables', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: table.id,
          name: name.trim(),
          seats: Number(seats),
          location: location.trim() || null,
          shape,
          sectionId: sectionId || null,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Failed to update table')
      }
      toast.success(`Table ${name} updated.`)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update table')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor="ename">Table name</Label>
        <Input id="ename" value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="eseats">Seats</Label>
          <Input id="eseats" type="number" min={1} max={30} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className="h-11" />
        </div>
        <div>
          <Label htmlFor="eloc">Location</Label>
          <Input id="eloc" value={location} onChange={(e) => setLocation(e.target.value)} className="h-11" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Shape</Label>
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
            <button
              onClick={() => setShape('rect')}
              className={`flex-1 py-2 rounded text-sm font-medium ${shape === 'rect' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}
            >
              ▭ Rect
            </button>
            <button
              onClick={() => setShape('circle')}
              className={`flex-1 py-2 rounded text-sm font-medium ${shape === 'circle' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}
            >
              ⬤ Circle
            </button>
          </div>
        </div>
        <div>
          <Label htmlFor="esec">Section</Label>
          <select
            id="esec"
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="w-full h-11 px-3 rounded-md border border-slate-200 bg-white text-sm"
          >
            <option value="">— None —</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>
      <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">
        {saving ? 'Saving...' : 'Save Changes'}
      </Button>
    </div>
  )
}

function TransferForm({
  sourceTable,
  allTables,
  onDone,
}: {
  sourceTable: Table
  allTables: Table[]
  onDone: () => void
}) {
  const [orderId, setOrderId] = useState(sourceTable.orders[0]?.id ?? '')
  const [destTableId, setDestTableId] = useState('')
  const [saving, setSaving] = useState(false)

  const transfer = async () => {
    if (!orderId) {
      toast.error('Pick an order to transfer.')
      return
    }
    if (!destTableId) {
      toast.error('Pick a destination table.')
      return
    }
    if (destTableId === sourceTable.id) {
      toast.error('Choose a different table.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transfer', tableId: destTableId }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Transfer failed')
      }
      toast.success('Order transferred.')
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Transfer failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <Label>Order to transfer</Label>
        <div className="space-y-1 max-h-32 overflow-y-auto mt-1">
          {sourceTable.orders.map((o) => (
            <button
              key={o.id}
              onClick={() => setOrderId(o.id)}
              className={`w-full text-left p-2 rounded border ${orderId === o.id ? 'border-orange-500 bg-orange-50' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              <div className="text-sm font-medium">#{o.number}</div>
              <div className="text-xs text-slate-500">
                {o.status} · {formatCurrency(o.total)}
              </div>
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label htmlFor="dest">Destination table</Label>
        <select
          id="dest"
          value={destTableId}
          onChange={(e) => setDestTableId(e.target.value)}
          className="w-full h-11 px-3 rounded-md border border-slate-200 bg-white text-sm"
        >
          <option value="">— Pick a table —</option>
          {allTables
            .filter((t) => t.id !== sourceTable.id)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.status}, {t.seats} seats)
              </option>
            ))}
        </select>
      </div>
      <Button onClick={transfer} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">
        {saving ? 'Transferring...' : 'Transfer Order'}
      </Button>
    </div>
  )
}
