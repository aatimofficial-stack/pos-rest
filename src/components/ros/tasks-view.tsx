'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { Plus, Check, Trash2, Repeat, Copy } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'

type Task = {
  id: string; title: string; description: string | null; type: string; status: string; priority: string
  planType: string; dueDate: string | null; recurrence: string | null; createdAt: string
  assignments: Array<{ id: string; employeeId: string; employeeName: string; status: string; completedAt: string | null }>
  checklistItems: Array<{ id: string; text: string; done: boolean; order: number }>
  checklistProgress: number
}
type Employee = { id: string; name: string }
type Training = { id: string; title: string; description: string | null; category: string | null; duration: number | null; mandatory: boolean; content: string | null; videoUrl: string | null; assigned: number; completed: number; inProgress: number; assignments: Array<{ id: string; employeeId: string; employeeName: string; status: string }> }
type SOP = { id: string; title: string; category: string; content: string; steps: string[] | null; priority: string; createdAt: string }
type Template = { id: string; title: string; description: string | null; type: string; priority: string; planType: string; checklistItems: string | null }

export function TasksView() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [trainings, setTrainings] = useState<Training[]>([])
  const [sops, setSops] = useState<SOP[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('tasks')
  const [planFilter, setPlanFilter] = useState('today')
  const [staffFilter, setStaffFilter] = useState('all')
  const [addOpen, setAddOpen] = useState(false)
  const [userRole, setUserRole] = useState('')
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null)

  const canManage = ['owner', 'manager'].includes(userRole)

  const load = () => {
    setLoading(true)
    const params = new URLSearchParams(); params.set('plan', planFilter)
    if (staffFilter !== 'all') params.set('employeeId', staffFilter)
    fetch(`/api/tasks?${params.toString()}`, { cache: 'no-store' }).then(r => r.json()).then(d => { setTasks(d.tasks ?? []); setLoading(false) }).catch(() => setLoading(false))
  }
  const loadTrainings = () => { fetch('/api/hr/trainings', { cache: 'no-store' }).then(r => r.json()).then(d => setTrainings(d.trainings ?? [])).catch(() => {}) }
  const loadSOPs = () => { fetch('/api/sops', { cache: 'no-store' }).then(r => r.json()).then(d => setSops(d.sops ?? [])).catch(() => {}) }
  const loadTemplates = () => { fetch('/api/task-templates', { cache: 'no-store' }).then(r => r.json()).then(d => setTemplates(d.templates ?? [])).catch(() => {}) }

  useEffect(() => { fetch('/api/auth/me', { cache: 'no-store' }).then(r => r.json()).then(d => setUserRole(d.user?.role ?? '')) }, [])
  useEffect(() => { load() }, [planFilter, staffFilter])
  useEffect(() => { fetch('/api/hr/employees', { cache: 'no-store' }).then(r => r.json()).then(d => setEmployees(d.employees?.map((e: Employee) => ({ id: e.id, name: e.name })) ?? [])); loadTrainings(); loadSOPs(); loadTemplates() }, [])

  const changeStatus = async (taskId: string, status: string) => { setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status } : t)); await fetch(`/api/tasks/${taskId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status', status }) }); toast.success('Updated.') }
  const toggleChecklist = async (taskId: string, itemId: string) => { setTasks(prev => prev.map(t => t.id === taskId ? { ...t, checklistItems: t.checklistItems.map(c => c.id === itemId ? { ...c, done: !c.done } : c) } : t)); await fetch(`/api/tasks/${taskId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'toggle-checklist', itemId }) }) }
  const completeAssignment = async (taskId: string, assignmentId: string) => { setTasks(prev => prev.map(t => t.id === taskId ? { ...t, assignments: t.assignments.map(a => a.id === assignmentId ? { ...a, status: 'done', completedAt: new Date().toISOString() } : a) } : t)); await fetch(`/api/tasks/${taskId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'complete-assignment', assignmentId }) }) }
  const deleteTask = async (id: string) => { await fetch(`/api/tasks/${id}`, { method: 'DELETE' }); toast.success('Deleted.'); load() }
  const instantiateTemplate = async (id: string) => { const res = await fetch(`/api/task-templates/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'instantiate' }) }); if (res.ok) { toast.success('Task created from template.'); setActiveTab('tasks'); load() } else toast.error('Failed.') }
  const acknowledgeTraining = async (employeeId: string, assignmentId: string) => { await fetch(`/api/hr/employees/${employeeId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'acknowledge-training', assignmentId }) }); toast.success('Acknowledged.'); loadTrainings() }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Tasks</h1><p className="text-slate-600 mt-1">Tasks, trainings, SOPs, and templates</p></div>
        {activeTab === 'tasks' && <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Task</Button></DialogTrigger><DialogContent><NewTaskDialog employees={employees} defaultPlan={planFilter} onDone={() => { setAddOpen(false); load() }} /></DialogContent></Dialog>}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="tasks">✅ Tasks</TabsTrigger>
          <TabsTrigger value="trainings">🎓 Trainings</TabsTrigger>
          <TabsTrigger value="sops">📕 SOPs</TabsTrigger>
          {canManage && <TabsTrigger value="templates">📋 Templates</TabsTrigger>}
        </TabsList>

        {/* TASKS */}
        <TabsContent value="tasks" className="space-y-3">
          <div className="flex gap-2 flex-wrap">
            <Tabs value={planFilter} onValueChange={setPlanFilter}><TabsList><TabsTrigger value="today">Today</TabsTrigger><TabsTrigger value="weekly">Weekly</TabsTrigger><TabsTrigger value="monthly">Monthly</TabsTrigger></TabsList></Tabs>
            {canManage && <Select value={staffFilter} onValueChange={setStaffFilter}><SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Staff</SelectItem>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent></Select>}
          </div>
          {loading ? <div className="animate-pulse space-y-2">{[1,2,3].map(i => <div key={i} className="h-20 bg-slate-200 rounded" />)}</div>
          : tasks.length === 0 ? <EmptyState emoji="✅" title="No tasks" body="Create a task to get started." />
          : (() => {
            const pending = tasks.filter(t => t.status === 'pending' || t.status === 'in_progress')
            const completed = tasks.filter(t => t.status === 'done')
            return (<>
              {pending.length > 0 && <div><div className="text-sm font-bold text-amber-700 mb-2">📋 To Complete ({pending.length})</div>{pending.map(t => <TaskCard key={t.id} task={t} onStatus={changeStatus} onToggle={toggleChecklist} onComplete={completeAssignment} onDelete={(id) => setDeleteTaskId(id)} />)}</div>}
              {completed.length > 0 && <div className="mt-4"><div className="text-sm font-bold text-green-700 mb-2">✅ Completed ({completed.length})</div>{completed.map(t => <TaskCard key={t.id} task={t} onStatus={changeStatus} onToggle={toggleChecklist} onComplete={completeAssignment} onDelete={(id) => setDeleteTaskId(id)} />)}</div>}
            </>)
          })()}
        </TabsContent>

        {/* TRAININGS */}
        <TabsContent value="trainings" className="space-y-3">
          {trainings.length === 0 ? <EmptyState emoji="🎓" title="No trainings" body="Create a training module." />
          : trainings.map(t => (
            <Card key={t.id}><CardContent className="p-4">
              <div className="flex items-start justify-between mb-2"><div><div className="font-bold text-slate-900">{t.title}</div><div className="text-xs text-slate-500">{t.category ?? 'Uncategorized'} · {t.duration ?? '?'} min · Assigned: {t.assigned} · Completed: {t.completed}</div></div>{t.mandatory && <Badge variant="outline" className="bg-red-100 text-red-800 text-xs">Mandatory</Badge>}</div>
              {t.content && <div className="text-sm text-slate-600 mt-1 p-2 bg-slate-50 rounded whitespace-pre-wrap">{t.content}</div>}
              {t.videoUrl && <a href={t.videoUrl} target="_blank" rel="noopener" className="text-sm text-blue-600 hover:underline mt-1 inline-block">📺 Watch Video</a>}
              {t.assignments && t.assignments.length > 0 && <div className="mt-2 space-y-1">{t.assignments.map(a => <div key={a.id} className="flex items-center justify-between text-xs p-1 bg-slate-50 rounded"><span>👤 {a.employeeName} · {a.status.replace('_', ' ')}</span>{a.status !== 'completed' && <Button size="sm" variant="ghost" className="h-6 text-xs text-green-700" onClick={() => acknowledgeTraining(a.employeeId, a.id)}>Acknowledge</Button>}</div>)}</div>}
            </CardContent></Card>
          ))}
        </TabsContent>

        {/* SOPs */}
        <TabsContent value="sops" className="space-y-3">
          {sops.length === 0 ? <EmptyState emoji="📕" title="No SOPs" body="Create standard operating procedures." />
          : sops.map(sop => { const steps = typeof sop.steps === 'string' ? (() => { try { return JSON.parse(sop.steps) as string[] } catch { return [] } })() : (sop.steps ?? []); return <Card key={sop.id}><CardContent className="p-4"><div className="font-bold text-slate-900">{sop.title}</div><div className="text-xs text-slate-500">{sop.category} · {sop.priority} priority</div><p className="text-sm text-slate-600 mt-1">{sop.content}</p>{steps.length > 0 && <ol className="mt-2 space-y-1">{steps.map((step: string, i: number) => <li key={i} className="text-sm flex gap-2"><span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-bold">{i+1}</span>{step}</li>)}</ol>}</CardContent></Card> })}
        </TabsContent>

        {/* TEMPLATES */}
        {canManage && <TabsContent value="templates" className="space-y-3">
          {templates.length === 0 ? <EmptyState emoji="📋" title="No templates" body="Create task templates for recurring workflows." />
          : templates.map(tpl => (
            <Card key={tpl.id}><CardContent className="p-4">
              <div className="flex items-start justify-between"><div><div className="font-bold text-slate-900">{tpl.title}</div><div className="text-xs text-slate-500">{tpl.type} · {tpl.priority} · {tpl.planType}</div>{tpl.description && <p className="text-sm text-slate-600 mt-1">{tpl.description}</p>}</div>
              <div className="flex gap-1"><Button size="sm" variant="outline" onClick={() => instantiateTemplate(tpl.id)}><Copy className="w-3 h-3 mr-1" /> Use</Button></div></div>
            </CardContent></Card>
          ))}
        </TabsContent>}
      </Tabs>

      <ConfirmDialog open={!!deleteTaskId} onOpenChange={open => !open && setDeleteTaskId(null)} title="Delete task?" description="This will permanently remove the task and its checklist." confirmLabel="Delete" destructive onConfirm={() => { if (deleteTaskId) deleteTask(deleteTaskId) }} />
    </div>
  )
}

function TaskCard({ task: t, onStatus, onToggle, onComplete, onDelete }: { task: Task; onStatus: (id: string, s: string) => void; onToggle: (taskId: string, itemId: string) => void; onComplete: (taskId: string, assignmentId: string) => void; onDelete: (id: string) => void }) {
  return (
    <Card className={t.status === 'done' ? 'opacity-60' : ''}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2">
          <div className="flex-1"><div className="flex items-center gap-2"><span className="font-semibold text-slate-900">{t.title}</span><Badge variant="outline" className="capitalize text-xs">{t.type}</Badge>{t.priority === 'high' && <Badge variant="outline" className="bg-red-100 text-red-800 text-xs">High</Badge>}{t.recurrence && <Badge variant="outline" className="bg-blue-50 text-blue-800 text-xs"><Repeat className="w-2 h-2 mr-0.5" />{t.recurrence}</Badge>}</div>
          {t.description && <div className="text-sm text-slate-600 mt-1">{t.description}</div>}
          {t.dueDate && <div className={`text-xs mt-1 ${new Date(t.dueDate) < new Date() ? 'text-red-600 font-bold' : 'text-amber-700'}`}>⏰ Due: {formatDate(t.dueDate)}</div>}</div>
          <Badge variant="outline" className={`capitalize ${t.status === 'done' ? 'bg-green-100 text-green-800' : t.status === 'in_progress' ? 'bg-amber-100 text-amber-800' : ''}`}>{t.status.replace('_', ' ')}</Badge>
        </div>
        {t.checklistItems.length > 0 && <div className="mt-2 space-y-1"><div className="text-xs text-slate-500 mb-1">Checklist ({t.checklistProgress}%)</div>{t.checklistItems.map(c => <button key={c.id} onClick={() => onToggle(t.id, c.id)} className="flex items-center gap-2 text-sm w-full text-left p-1 rounded hover:bg-slate-50"><div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${c.done ? 'bg-green-500 border-green-500' : 'border-slate-300'}`}>{c.done && <Check className="w-3 h-3 text-white" />}</div><span className={c.done ? 'line-through text-slate-400' : ''}>{c.text}</span></button>)}</div>}
        {t.assignments.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{t.assignments.map(a => <Badge key={a.id} variant="outline" className={`text-xs ${a.status === 'done' ? 'bg-green-100' : 'bg-slate-100'}`}>👤 {a.employeeName} {a.status === 'done' ? '✓' : ''}{a.status !== 'done' && <button onClick={() => onComplete(t.id, a.id)} className="ml-1 text-green-700">→ done</button>}</Badge>)}</div>}
        <div className="flex gap-1 mt-3">
          {t.status === 'pending' && <Button size="sm" variant="outline" onClick={() => onStatus(t.id, 'in_progress')}>Start</Button>}
          {t.status === 'in_progress' && <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => onStatus(t.id, 'done')}>Mark Done</Button>}
          {t.status !== 'done' && t.status !== 'cancelled' && <Button size="sm" variant="ghost" onClick={() => onStatus(t.id, 'cancelled')}>Cancel</Button>}
          <Button size="sm" variant="ghost" className="text-red-600 ml-auto" onClick={() => onDelete(t.id)}><Trash2 className="w-3 h-3" /></Button>
        </div>
      </CardContent>
    </Card>
  )
}

function NewTaskDialog({ employees, defaultPlan, onDone }: { employees: Employee[]; defaultPlan: string; onDone: () => void }) {
  const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [type, setType] = useState('task'); const [plan, setPlan] = useState(defaultPlan); const [priority, setPriority] = useState('normal'); const [assignee, setAssignee] = useState(''); const [checklist, setChecklist] = useState(''); const [dueDate, setDueDate] = useState(''); const [recurrence, setRecurrence] = useState('')
  const save = async () => { if (!title.trim()) { toast.error('Enter a title.'); return }; const cl = checklist.split('\n').map(s => s.trim()).filter(Boolean); const res = await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description: desc || null, type, planType: plan, priority, dueDate: dueDate || null, recurrence: recurrence || null, assignedTo: assignee ? [assignee] : [], checklist: cl }) }); if (!res.ok) { toast.error('Failed'); return }; toast.success('Task created.'); onDone() }
  return (<><DialogHeader><DialogTitle>New Task</DialogTitle></DialogHeader><div className="space-y-3">
    <div><Label>Title *</Label><Input value={title} onChange={e => setTitle(e.target.value)} className="h-11" /></div>
    <div><Label>Description</Label><Textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2} /></div>
    <div className="grid grid-cols-3 gap-2"><div><Label>Type</Label><Select value={type} onValueChange={setType}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="task">Task</SelectItem><SelectItem value="event">Event</SelectItem><SelectItem value="checklist">Checklist</SelectItem></SelectContent></Select></div><div><Label>Plan</Label><Select value={plan} onValueChange={setPlan}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="today">Today</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem></SelectContent></Select></div><div><Label>Priority</Label><Select value={priority} onValueChange={setPriority}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="normal">Normal</SelectItem><SelectItem value="high">High</SelectItem></SelectContent></Select></div></div>
    <div className="grid grid-cols-2 gap-2"><div><Label>Assign To</Label><Select value={assignee} onValueChange={setAssignee}><SelectTrigger className="h-11"><SelectValue placeholder="Optional" /></SelectTrigger><SelectContent>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent></Select></div><div><Label>Due Date</Label><Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className="h-11" /></div></div>
    <div><Label>Recurrence</Label><Select value={recurrence} onValueChange={setRecurrence}><SelectTrigger className="h-11"><SelectValue placeholder="None" /></SelectTrigger><SelectContent><SelectItem value="">None</SelectItem><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem></SelectContent></Select></div>
    <div><Label>Checklist (one per line)</Label><Textarea value={checklist} onChange={e => setChecklist(e.target.value)} rows={3} placeholder="Wipe counters&#10;Clean grill&#10;Sweep floor" /></div>
    <Button onClick={save} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Create Task</Button>
  </div></>)
}
