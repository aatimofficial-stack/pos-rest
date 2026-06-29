'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { formatCurrency, formatDate, pkrToPaisa } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus, Trash2, Gift, CheckCircle2 } from 'lucide-react'

type Employee = {
  id: string
  userId: string | null
  name: string
  phone: string | null
  email: string | null
  role: string
  salary: number
  dailyWage: number
  paymentType: string
  hireDate: string
  status: string
  address: string | null
  cnic: string | null
  dateOfBirth: string | null
  gender: string | null
  emergencyContact: string | null
  emergencyContactName: string | null
  bankAccount: string | null
  taxId: string | null
  terminationDate: string | null
  terminationReason: string | null
  featureAccess: string | null
  responsibilities: string | null
  stats: {
    present: number
    absent: number
    leave: number
    halfDay: number
    tasksDone: number
    trainingsAttended: number
    lastReviewRating: number | null
    lastReviewPeriod: string | null
  }
  attendance: Array<{ id: string; date: string; status: string; checkIn: string | null; checkOut: string | null; lateMinutes: number; overtimeHours: number; breakMinutes: number; notes: string | null }>
  shifts: Array<{ id: string; date: string; startTime: string; endTime: string; role: string | null; notes: string | null }>
  salaries: Array<{ id: string; month: string; basic: number; bonus: number; deductions: number; overtime: number; taxWithheld: number; tipsAllocated: number; net: number; status: string; paidAt: string | null }>
  trainings: Array<{ id: string; trainingId: string; title: string; category: string | null; content: string | null; videoUrl: string | null; status: string; assignedAt: string; completedAt: string | null; acknowledgedAt: string | null }>
  reviews: Array<{ id: string; period: string; rating: number; strengths: string | null; improvements: string | null; goals: string | null; createdAt: string }>
  staffExpenses: Array<{ id: string; amount: number; category: string; note: string | null; date: string }>
  wages: Array<{ id: string; amount: number; date: string; note: string | null; period: string; paymentMethod: string }>
  tipDistributions: Array<{ id: string; tipId: string; amount: number; sharePercent: number; paidOut: boolean; paidAt: string | null }>
}

export function HrView() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Employee | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [dialogKind, setDialogKind] = useState<null | 'attendance' | 'shift' | 'review' | 'assign-training' | 'pay-salary' | 'pay-wage' | 'edit-profile'>(null)
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null)

  const load = () => {
    setLoading(true)
    fetch('/api/hr/employees', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setEmployees(data.employees ?? [])
        // Refresh the selected employee too, so the profile stays live
        if (selected) {
          const updated = (data.employees ?? []).find((e: Employee) => e.id === selected.id)
          if (updated) setSelected(updated)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const confirmDelete = async () => {
    if (!deleteTarget) return
    const res = await fetch(`/api/hr/employees/${deleteTarget.id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed to delete.'); return }
    toast.success('Staff deleted. Login disabled.')
    if (selected?.id === deleteTarget.id) setSelected(null)
    setDeleteTarget(null)
    load()
  }

  const payTip = async (tdId: string, amount: number) => {
    const res = await fetch(`/api/finance/tip-distributions/${tdId}/pay`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(`Tip paid (${formatCurrency(amount)}).`)
    load()
  }

  const acknowledgeTraining = async (assignmentId: string) => {
    if (!selected) return
    const res = await fetch(`/api/hr/employees/${selected.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'acknowledge-training', assignmentId }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Training acknowledged.')
    load()
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff (HR)</h1>
          <p className="text-slate-600 mt-1">Profiles, attendance, trainings, performance, payroll, tips</p>
        </div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Add Staff</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <AddEmployeeDialog onDone={() => { setAddOpen(false); load() }} />
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="animate-pulse space-y-2">{[1,2,3].map(i => <div key={i} className="h-20 bg-slate-200 rounded"></div>)}</div>
      ) : employees.length === 0 ? (
        <EmptyState emoji="👥" title="No staff yet" body="Add your first staff member to get started." actionLabel="Add Staff" onAction={() => setAddOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {employees.map((e) => (
            <Card key={e.id} className="cursor-pointer hover:shadow-md transition">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-bold text-lg text-slate-900">{e.name}</div>
                  <div className="flex items-center gap-1">
                    <Badge variant="outline" className="capitalize">{e.role}</Badge>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600 hover:text-red-700" onClick={(ev) => { ev.stopPropagation(); setDeleteTarget(e) }} title="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="text-xs text-slate-500 mb-2">
                  {e.paymentType === 'daily' ? `Daily Wage: ${formatCurrency(e.dailyWage)}/day` : `Salary: ${formatCurrency(e.salary)}/mo`} · Joined {formatDate(e.hireDate)}
                </div>
                <div className="grid grid-cols-4 gap-1 text-center text-xs">
                  <div className="p-1 rounded bg-green-50"><div className="font-bold text-green-800">{e.stats.present}</div><div className="text-slate-500">Present</div></div>
                  <div className="p-1 rounded bg-red-50"><div className="font-bold text-red-800">{e.stats.absent}</div><div className="text-slate-500">Absent</div></div>
                  <div className="p-1 rounded bg-amber-50"><div className="font-bold text-amber-800">{e.stats.leave}</div><div className="text-slate-500">Leave</div></div>
                  <div className="p-1 rounded bg-blue-50"><div className="font-bold text-blue-800">{e.stats.tasksDone}</div><div className="text-slate-500">Tasks</div></div>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  📚 {e.stats.trainingsAttended} trainings · ⭐ {e.stats.lastReviewRating ? `${e.stats.lastReviewRating}/5` : 'No review'}
                </div>
                <div className="flex gap-1 mt-3">
                  <Button size="sm" variant="outline" className="flex-1 h-8" onClick={() => setSelected(e)}>View Profile</Button>
                  <Button size="sm" variant="outline" className="h-8" onClick={() => { setSelected(e); setDialogKind('attendance') }}>Attendance</Button>
                </div>
                <div className="flex gap-1 mt-1">
                  {e.paymentType === 'daily' ? (
                    <Button size="sm" className="flex-1 h-8 bg-green-600 hover:bg-green-700 text-white" onClick={() => { setSelected(e); setDialogKind('pay-wage') }}>
                      💵 Pay Today&apos;s Wage
                    </Button>
                  ) : (
                    <Button size="sm" className="flex-1 h-8 bg-green-600 hover:bg-green-700 text-white" onClick={() => { setSelected(e); setDialogKind('pay-salary') }}>
                      💰 Pay Salary
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Profile Dialog */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <EmployeeProfile
              employee={selected}
              onAction={(type) => setDialogKind(type)}
              onAcknowledgeTraining={acknowledgeTraining}
              onPayTip={payTip}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Split Action Dialogs */}
      <Dialog open={dialogKind !== null} onOpenChange={(open) => !open && setDialogKind(null)}>
        <DialogContent>
          {selected && dialogKind === 'attendance' && <AttendanceDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
          {selected && dialogKind === 'shift' && <ShiftDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
          {selected && dialogKind === 'review' && <ReviewDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
          {selected && dialogKind === 'assign-training' && <AssignTrainingDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
          {selected && dialogKind === 'pay-salary' && <PaySalaryDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
          {selected && dialogKind === 'pay-wage' && <PayWageDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
          {selected && dialogKind === 'edit-profile' && <EditProfileDialog employee={selected} onDone={() => { setDialogKind(null); load() }} />}
        </DialogContent>
      </Dialog>

      {/* Delete staff confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete staff "${deleteTarget?.name ?? ''}"?`}
        description="This soft-deletes the staff record and disables their login (userId is nulled out). Past payroll and attendance are kept for history."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  )
}

function AddEmployeeDialog({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('cook')
  const [cnic, setCnic] = useState('')
  const [address, setAddress] = useState('')
  const [emergencyContact, setEmergencyContact] = useState('')
  const [hireDate, setHireDate] = useState(new Date().toISOString().slice(0, 10))
  const [status, setStatus] = useState('active')
  const [paymentType, setPaymentType] = useState<'monthly' | 'daily'>('monthly')
  const [salary, setSalary] = useState(30000)
  const [dailyWage, setDailyWage] = useState(1500)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!name.trim()) { toast.error('Please enter a name.'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/hr/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone: phone || null,
          email: email || null,
          role,
          cnic: cnic || null,
          address: address || null,
          emergencyContact: emergencyContact || null,
          hireDate: hireDate ? new Date(hireDate) : new Date(),
          status,
          paymentType,
          salary: pkrToPaisa(salary),
          dailyWage: pkrToPaisa(dailyWage),
        }),
      })
      const data = await res.json()
      if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
      toast.success('Staff added successfully.')
      onDone()
    } catch {
      toast.error('Failed to add staff.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add New Staff Member</DialogTitle>
      </DialogHeader>
      <div className="max-h-[70vh] overflow-y-auto pr-1 space-y-4">
        <div className="space-y-3">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wide border-b border-slate-200 pb-1">Personal Information</div>
          <div><Label>Name <span className="text-red-600">*</span></Label><Input value={name} onChange={(e) => setName(e.target.value)} className="h-11" placeholder="Full name" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11" placeholder="03XX-XXXXXXX" /></div>
            <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" placeholder="optional" /></div>
          </div>
          <div><Label>CNIC</Label><Input value={cnic} onChange={(e) => setCnic(e.target.value)} className="h-11" placeholder="XXXXX-XXXXXXX-X" /></div>
          <div><Label>Address</Label><Input value={address} onChange={(e) => setAddress(e.target.value)} className="h-11" placeholder="House, Street, City" /></div>
          <div><Label>Emergency Contact</Label><Input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} className="h-11" placeholder="Name & phone" /></div>
        </div>

        <div className="space-y-3">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wide border-b border-slate-200 pb-1">Job Details</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="cashier">Cashier</SelectItem>
                  <SelectItem value="cook">Cook</SelectItem>
                  <SelectItem value="waiter">Waiter</SelectItem>
                  <SelectItem value="cleaner">Cleaner</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="on_leave">On Leave</SelectItem>
                  <SelectItem value="terminated">Terminated</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Hire Date</Label><Input type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} className="h-11" /></div>
        </div>

        <div className="space-y-3">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wide border-b border-slate-200 pb-1">Payment</div>
          <div>
            <Label>Payment Type</Label>
            <div className="flex gap-1 bg-slate-100 rounded-lg p-1 mt-1">
              <button type="button" onClick={() => setPaymentType('monthly')} className={`flex-1 py-2 rounded text-sm font-medium transition ${paymentType === 'monthly' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}>
                💰 Fixed Monthly Salary
              </button>
              <button type="button" onClick={() => setPaymentType('daily')} className={`flex-1 py-2 rounded text-sm font-medium transition ${paymentType === 'daily' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}>
                📅 Daily Wage
              </button>
            </div>
          </div>
          {paymentType === 'monthly' ? (
            <div><Label>Monthly Salary (₨)</Label><Input type="number" min={0} value={salary} onChange={(e) => setSalary(Number(e.target.value))} className="h-11" /></div>
          ) : (
            <div><Label>Daily Wage (₨)</Label><Input type="number" min={0} value={dailyWage} onChange={(e) => setDailyWage(Number(e.target.value))} className="h-11" /></div>
          )}
        </div>

        <Button onClick={save} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">
          {saving ? 'Adding...' : 'Add Staff Member'}
        </Button>
      </div>
    </>
  )
}

function EmployeeProfile({
  employee: e, onAction, onAcknowledgeTraining, onPayTip,
}: {
  employee: Employee
  onAction: (type: 'attendance' | 'shift' | 'review' | 'assign-training' | 'pay-salary' | 'pay-wage' | 'edit-profile') => void
  onAcknowledgeTraining: (assignmentId: string) => void
  onPayTip: (tdId: string, amount: number) => void
}) {
  const unpaidTips = e.tipDistributions.filter((t) => !t.paidOut)
  const totalUnpaidTips = unpaidTips.reduce((s, t) => s + t.amount, 0)

  return (
    <>
      <DialogHeader><DialogTitle>{e.name} — {e.role}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-slate-500">Phone:</span> {e.phone ?? '—'}</div>
          <div><span className="text-slate-500">Salary:</span> {e.paymentType === 'daily' ? `${formatCurrency(e.dailyWage)}/day (daily wage)` : `${formatCurrency(e.salary)}/month`}</div>
          <div><span className="text-slate-500">Joined:</span> {formatDate(e.hireDate)}</div>
          <div><span className="text-slate-500">Status:</span> {e.status}</div>
          {e.dateOfBirth && <div><span className="text-slate-500">DOB:</span> {formatDate(e.dateOfBirth)}</div>}
          {e.gender && <div><span className="text-slate-500">Gender:</span> <span className="capitalize">{e.gender}</span></div>}
          {e.emergencyContactName && <div><span className="text-slate-500">Emergency:</span> {e.emergencyContactName}</div>}
          {e.bankAccount && <div><span className="text-slate-500">Bank A/C:</span> {e.bankAccount}</div>}
        </div>

        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => onAction('attendance')}>Mark Attendance</Button>
          <Button size="sm" variant="outline" onClick={() => onAction('shift')}>Add Shift</Button>
          <Button size="sm" variant="outline" onClick={() => onAction('review')}>Add Review</Button>
          <Button size="sm" variant="outline" onClick={() => onAction('assign-training')}>Assign Training</Button>
          {e.paymentType !== 'daily' && <Button size="sm" variant="outline" onClick={() => onAction('pay-salary')}>Pay Salary</Button>}
          <Button size="sm" variant="outline" onClick={() => onAction('edit-profile')}>Edit Profile</Button>
        </div>

        {/* Tip distributions */}
        {unpaidTips.length > 0 && (
          <Card className="border-purple-200 bg-purple-50">
            <CardContent className="p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Gift className="w-4 h-4 text-purple-600" />
                  <span className="font-bold text-purple-900">Unpaid Tips</span>
                </div>
                <div className="font-bold text-purple-900">{formatCurrency(totalUnpaidTips)}</div>
              </div>
              <div className="space-y-1">
                {unpaidTips.map((t) => (
                  <div key={t.id} className="flex justify-between text-sm p-1.5 bg-white rounded">
                    <span className="text-slate-700">{t.sharePercent}% share</span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{formatCurrency(t.amount)}</span>
                      <Button size="sm" className="h-7 bg-green-600 hover:bg-green-700 text-white" onClick={() => onPayTip(t.id, t.amount)}>Pay Out</Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="attendance">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            <TabsTrigger value="shifts">Shifts</TabsTrigger>
            <TabsTrigger value="trainings">Trainings</TabsTrigger>
            <TabsTrigger value="reviews">Reviews</TabsTrigger>
            <TabsTrigger value="payroll">Payroll</TabsTrigger>
            <TabsTrigger value="wages">Wages</TabsTrigger>
            <TabsTrigger value="expenses">Expenses</TabsTrigger>
          </TabsList>

          <TabsContent value="attendance" className="max-h-64 overflow-y-auto">
            {e.attendance.length === 0 ? <div className="text-center text-slate-500 py-4 text-sm">No attendance records.</div> : (
              <div className="space-y-1">
                {e.attendance.map((a) => (
                  <div key={a.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                    <div>
                      <span>{formatDate(a.date)}</span>
                      {a.lateMinutes > 0 && <span className="text-xs text-amber-700 ml-2">late {a.lateMinutes}m</span>}
                      {a.overtimeHours > 0 && <span className="text-xs text-green-700 ml-2">OT {a.overtimeHours}h</span>}
                      {a.breakMinutes > 0 && <span className="text-xs text-slate-500 ml-2">break {a.breakMinutes}m</span>}
                    </div>
                    <Badge variant="outline" className="capitalize">{a.status.replace('_', ' ')}</Badge>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="shifts" className="max-h-64 overflow-y-auto">
            {e.shifts.length === 0 ? <div className="text-center text-slate-500 py-4 text-sm">No shift records.</div> : (
              <div className="space-y-1">
                {e.shifts.map((s) => (
                  <div key={s.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                    <span>{formatDate(s.date)}</span>
                    <span className="text-slate-600">{new Date(s.startTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} - {new Date(s.endTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="trainings" className="max-h-80 overflow-y-auto space-y-2">
            {e.trainings.length === 0 ? <EmptyState emoji="📚" title="No trainings assigned" body="Assign training modules to upskill this employee." /> : (
              e.trainings.map((t) => (
                <Card key={t.id}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{t.title}</div>
                        <div className="text-xs text-slate-500 capitalize">{t.category ?? 'General'} · assigned {formatDate(t.assignedAt)}{t.acknowledgedAt && ` · acknowledged ${formatDate(t.acknowledgedAt)}`}</div>
                      </div>
                      <Badge variant="outline" className="capitalize">{t.status.replace('_', ' ')}</Badge>
                    </div>
                    {t.content && (
                      <div className="text-xs text-slate-700 whitespace-pre-wrap bg-slate-50 rounded p-2 max-h-40 overflow-y-auto">
                        {t.content}
                      </div>
                    )}
                    {t.videoUrl && (
                      <a href={t.videoUrl} target="_blank" rel="noreferrer" className="text-xs text-orange-700 underline">▶ Watch training video</a>
                    )}
                    {!t.acknowledgedAt && (
                      <Button size="sm" className="w-full h-8 bg-orange-600 hover:bg-orange-700 text-white" onClick={() => onAcknowledgeTraining(t.id)}>
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Acknowledge Training
                      </Button>
                    )}
                    {t.acknowledgedAt && (
                      <div className="text-xs text-green-700 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Acknowledged {formatDate(t.acknowledgedAt)}</div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="reviews" className="max-h-64 overflow-y-auto">
            {e.reviews.length === 0 ? <div className="text-center text-slate-500 py-4 text-sm">No reviews yet.</div> : (
              <div className="space-y-2">
                {e.reviews.map((r) => (
                  <div key={r.id} className="p-2 border border-slate-200 rounded">
                    <div className="flex justify-between"><span className="font-medium">{r.period}</span><span>{'⭐'.repeat(r.rating)}</span></div>
                    {r.strengths && <div className="text-xs mt-1"><strong>Strengths:</strong> {r.strengths}</div>}
                    {r.improvements && <div className="text-xs"><strong>Improve:</strong> {r.improvements}</div>}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="payroll" className="max-h-64 overflow-y-auto">
            {e.salaries.length === 0 ? <div className="text-center text-slate-500 py-4 text-sm">No payroll records.</div> : (
              <div className="space-y-1">
                {e.salaries.map((s) => (
                  <div key={s.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                    <div>
                      <div>{s.month}</div>
                      <div className="text-xs text-slate-500">Net: {formatCurrency(s.net)}{(s.overtime > 0 || s.tipsAllocated > 0 || s.taxWithheld > 0) && ` · OT ${formatCurrency(s.overtime)} · tips ${formatCurrency(s.tipsAllocated)} · tax ${formatCurrency(s.taxWithheld)}`}</div>
                    </div>
                    <Badge variant="outline" className={s.status === 'paid' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}>{s.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="wages" className="max-h-64 overflow-y-auto">
            {e.wages.length === 0 ? <div className="text-center text-slate-500 py-4 text-sm">No wage payments yet.</div> : (
              <div className="space-y-1">
                {e.wages.map((w) => (
                  <div key={w.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                    <div>
                      <div>{formatDate(w.date)}</div>
                      <div className="text-xs text-slate-500 capitalize">{w.period} · {w.paymentMethod}{w.note ? ` · ${w.note}` : ''}</div>
                    </div>
                    <span className="font-semibold text-green-700">{formatCurrency(w.amount)}</span>
                  </div>
                ))}
                <div className="border-t pt-2 flex justify-between font-bold">
                  <span>Total Paid</span>
                  <span className="text-green-700">{formatCurrency(e.wages.reduce((s, w) => s + w.amount, 0))}</span>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="expenses" className="max-h-64 overflow-y-auto">
            {e.staffExpenses.length === 0 ? <div className="text-center text-slate-500 py-4 text-sm">No staff expenses.</div> : (
              <div className="space-y-1">
                {e.staffExpenses.map((ex) => (
                  <div key={ex.id} className="flex justify-between text-sm p-2 border-b border-slate-100">
                    <span>{ex.category} · {formatDate(ex.date)}</span>
                    <span className="font-semibold">{formatCurrency(ex.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  )
}

// ============ SPLIT DIALOGS ============
function AttendanceDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [status, setStatus] = useState('present')
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [lateMinutes, setLateMinutes] = useState(0)
  const [overtimeHours, setOvertimeHours] = useState(0)
  const [breakMinutes, setBreakMinutes] = useState(0)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setSaving(true)
    const res = await fetch(`/api/hr/employees/${e.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'attendance',
        date: new Date(date),
        status,
        checkIn: checkIn ? new Date(`${date}T${checkIn}`) : null,
        checkOut: checkOut ? new Date(`${date}T${checkOut}`) : null,
        lateMinutes, overtimeHours, breakMinutes,
        notes: notes || null,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); setSaving(false); return }
    toast.success('Attendance saved.')
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Mark Attendance — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Date</Label><Input type="date" value={date} onChange={(ev) => setDate(ev.target.value)} className="h-11" /></div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="present">Present</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
                <SelectItem value="leave">Leave</SelectItem>
                <SelectItem value="half_day">Half Day</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Check In</Label><Input type="time" value={checkIn} onChange={(ev) => setCheckIn(ev.target.value)} className="h-11" /></div>
          <div><Label>Check Out</Label><Input type="time" value={checkOut} onChange={(ev) => setCheckOut(ev.target.value)} className="h-11" /></div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div><Label>Late (min)</Label><Input type="number" min={0} value={lateMinutes} onChange={(ev) => setLateMinutes(Number(ev.target.value))} className="h-11" /></div>
          <div><Label>Overtime (hr)</Label><Input type="number" min={0} step={0.5} value={overtimeHours} onChange={(ev) => setOvertimeHours(Number(ev.target.value))} className="h-11" /></div>
          <div><Label>Break (min)</Label><Input type="number" min={0} value={breakMinutes} onChange={(ev) => setBreakMinutes(Number(ev.target.value))} className="h-11" /></div>
        </div>
        <div><Label>Notes (optional)</Label><Textarea value={notes} onChange={(ev) => setNotes(ev.target.value)} rows={2} /></div>
        <Button onClick={submit} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Save'}</Button>
      </div>
    </>
  )
}

function ShiftDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [role, setRole] = useState('')
  const [notes, setNotes] = useState('')

  const submit = async () => {
    const res = await fetch(`/api/hr/employees/${e.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'shift',
        date: new Date(date),
        startTime: new Date(`${date}T${startTime}`),
        endTime: new Date(`${date}T${endTime}`),
        role: role || null,
        notes: notes || null,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Shift added.')
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Add Shift — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div><Label>Date</Label><Input type="date" value={date} onChange={(ev) => setDate(ev.target.value)} className="h-11" /></div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Start</Label><Input type="time" value={startTime} onChange={(ev) => setStartTime(ev.target.value)} className="h-11" /></div>
          <div><Label>End</Label><Input type="time" value={endTime} onChange={(ev) => setEndTime(ev.target.value)} className="h-11" /></div>
        </div>
        <div><Label>Role (optional)</Label><Input value={role} onChange={(ev) => setRole(ev.target.value)} className="h-11" placeholder="e.g., Grill cook" /></div>
        <div><Label>Notes</Label><Textarea value={notes} onChange={(ev) => setNotes(ev.target.value)} rows={2} /></div>
        <Button onClick={submit} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Save Shift</Button>
      </div>
    </>
  )
}

function ReviewDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const [period, setPeriod] = useState(new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }))
  const [rating, setRating] = useState(3)
  const [strengths, setStrengths] = useState('')
  const [improvements, setImprovements] = useState('')
  const [goals, setGoals] = useState('')

  const submit = async () => {
    const res = await fetch(`/api/hr/employees/${e.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'review', period, rating, strengths: strengths || null, improvements: improvements || null, goals: goals || null }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Review added.')
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Add Performance Review — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div><Label>Period</Label><Input value={period} onChange={(ev) => setPeriod(ev.target.value)} className="h-11" /></div>
        <div>
          <Label>Rating (1-5)</Label>
          <Select value={String(rating)} onValueChange={(v) => setRating(Number(v))}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>{'⭐'.repeat(n)} ({n}/5)</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div><Label>Strengths</Label><Textarea value={strengths} onChange={(ev) => setStrengths(ev.target.value)} rows={2} /></div>
        <div><Label>Areas to Improve</Label><Textarea value={improvements} onChange={(ev) => setImprovements(ev.target.value)} rows={2} /></div>
        <div><Label>Goals</Label><Textarea value={goals} onChange={(ev) => setGoals(ev.target.value)} rows={2} /></div>
        <Button onClick={submit} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Save Review</Button>
      </div>
    </>
  )
}

function AssignTrainingDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const [trainingId, setTrainingId] = useState('')
  const [trainings, setTrainings] = useState<Array<{ id: string; title: string }>>([])

  useEffect(() => {
    fetch('/api/hr/trainings', { cache: 'no-store' }).then(r => r.json()).then(d => setTrainings(d.trainings ?? []))
  }, [])

  const submit = async () => {
    if (!trainingId) { toast.error('Pick a training.'); return }
    const res = await fetch(`/api/hr/employees/${e.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assign-training', trainingId }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Training assigned.')
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Assign Training — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <Select value={trainingId} onValueChange={setTrainingId}>
          <SelectTrigger className="h-11"><SelectValue placeholder="Pick a training" /></SelectTrigger>
          <SelectContent>
            {trainings.map((t) => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button onClick={submit} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Assign</Button>
      </div>
    </>
  )
}

function PaySalaryDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const month = new Date().toISOString().slice(0, 7)
  const monthLabel = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const [bonus, setBonus] = useState(0)
  const [deductions, setDeductions] = useState(0)
  const [overtime, setOvertime] = useState(0)
  const [taxWithheld, setTaxWithheld] = useState(0)
  const [tipsAllocated, setTipsAllocated] = useState(0)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  // Live net calculation
  const net = e.salary + pkrToPaisa(bonus) + pkrToPaisa(overtime) + pkrToPaisa(tipsAllocated) - pkrToPaisa(deductions) - pkrToPaisa(taxWithheld)

  const submit = async () => {
    setSaving(true)
    // Create the salary record (with overtime/taxWithheld/tipsAllocated)
    const res = await fetch('/api/hr/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: e.id, month,
        basic: e.salary,
        bonus: pkrToPaisa(bonus),
        deductions: pkrToPaisa(deductions),
        overtime: pkrToPaisa(overtime),
        taxWithheld: pkrToPaisa(taxWithheld),
        tipsAllocated: pkrToPaisa(tipsAllocated),
        notes: notes || null,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); setSaving(false); return }
    // Mark as paid
    const payRes = await fetch('/api/hr/payroll', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: data.salary.id }),
    })
    if (!payRes.ok) { toast.error('Failed to mark as paid'); setSaving(false); return }
    toast.success('Salary paid.')
    setSaving(false)
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Pay Salary — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="text-center p-3 bg-slate-50 rounded">
          <div className="text-xs text-slate-500">Month</div>
          <div className="font-bold text-slate-900">{monthLabel}</div>
          <div className="text-xs text-slate-500 mt-1">Basic Salary: {formatCurrency(e.salary)}</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Bonus (₨)</Label><Input type="number" min={0} value={bonus} onChange={(ev) => setBonus(Number(ev.target.value))} className="h-11" /></div>
          <div><Label>Deductions (₨)</Label><Input type="number" min={0} value={deductions} onChange={(ev) => setDeductions(Number(ev.target.value))} className="h-11" /></div>
          <div><Label>Overtime (₨)</Label><Input type="number" min={0} value={overtime} onChange={(ev) => setOvertime(Number(ev.target.value))} className="h-11" /></div>
          <div><Label>Tax Withheld (₨)</Label><Input type="number" min={0} value={taxWithheld} onChange={(ev) => setTaxWithheld(Number(ev.target.value))} className="h-11" /></div>
          <div><Label>Tips Allocated (₨)</Label><Input type="number" min={0} value={tipsAllocated} onChange={(ev) => setTipsAllocated(Number(ev.target.value))} className="h-11" /></div>
        </div>
        <div className="p-2 bg-orange-50 border border-orange-200 rounded">
          <div className="flex justify-between text-sm">
            <span>Net Pay</span>
            <span className="font-bold text-orange-800">{formatCurrency(net)}</span>
          </div>
        </div>
        <div><Label>Notes (optional)</Label><Textarea value={notes} onChange={(ev) => setNotes(ev.target.value)} rows={2} /></div>
        <Button onClick={submit} disabled={saving} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white">{saving ? 'Paying...' : 'Confirm & Pay'}</Button>
      </div>
    </>
  )
}

function PayWageDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const [amount, setAmount] = useState(e.dailyWage || 0)
  const [period, setPeriod] = useState('daily')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [note, setNote] = useState('')

  const submit = async () => {
    if (amount <= 0) { toast.error('Enter an amount > 0.'); return }
    const res = await fetch(`/api/hr/employees/${e.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'pay-wage', amount, period, paymentMethod, note: note || null }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(`Wage of ${formatCurrency(amount)} paid.`)
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Pay Wage — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div><Label>Amount (₨)</Label><Input type="number" min={0} value={amount / 100} onChange={(ev) => setAmount(pkrToPaisa(Number(ev.target.value)))} className="h-11" /></div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Period</Label>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Method</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank">Bank</SelectItem>
                <SelectItem value="card">Card</SelectItem>
                <SelectItem value="cheque">Cheque</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div><Label>Note (optional)</Label><Input value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="e.g., Full day shift" className="h-11" /></div>
        <Button onClick={submit} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white">Confirm Pay</Button>
      </div>
    </>
  )
}

function EditProfileDialog({ employee: e, onDone }: { employee: Employee; onDone: () => void }) {
  const [form, setForm] = useState({
    name: e.name,
    phone: e.phone ?? '',
    email: e.email ?? '',
    role: e.role,
    status: e.status,
    address: e.address ?? '',
    cnic: e.cnic ?? '',
    emergencyContact: e.emergencyContact ?? '',
    emergencyContactName: e.emergencyContactName ?? '',
    dateOfBirth: e.dateOfBirth ? e.dateOfBirth.slice(0, 10) : '',
    gender: e.gender ?? '',
    bankAccount: e.bankAccount ?? '',
    taxId: e.taxId ?? '',
    hireDate: e.hireDate ? e.hireDate.slice(0, 10) : '',
    terminationDate: e.terminationDate ? e.terminationDate.slice(0, 10) : '',
    terminationReason: e.terminationReason ?? '',
    responsibilities: e.responsibilities ?? '',
  })
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!form.name.trim()) { toast.error('Name is required.'); return }
    setSaving(true)
    const res = await fetch(`/api/hr/employees/${e.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        phone: form.phone || null,
        email: form.email || null,
        role: form.role,
        status: form.status,
        address: form.address || null,
        cnic: form.cnic || null,
        emergencyContact: form.emergencyContact || null,
        emergencyContactName: form.emergencyContactName || null,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        bankAccount: form.bankAccount || null,
        taxId: form.taxId || null,
        hireDate: form.hireDate || null,
        terminationDate: form.terminationDate || null,
        terminationReason: form.terminationReason || null,
        responsibilities: form.responsibilities || null,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); setSaving(false); return }
    toast.success('Profile updated.')
    setSaving(false)
    onDone()
  }

  return (
    <>
      <DialogHeader><DialogTitle>Edit Profile — {e.name}</DialogTitle></DialogHeader>
      <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Name</Label><Input value={form.name} onChange={(ev) => setForm({ ...form, name: ev.target.value })} className="h-11" /></div>
          <div>
            <Label>Role</Label>
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="cashier">Cashier</SelectItem>
                <SelectItem value="cook">Cook</SelectItem>
                <SelectItem value="waiter">Waiter</SelectItem>
                <SelectItem value="cleaner">Cleaner</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Phone</Label><Input value={form.phone} onChange={(ev) => setForm({ ...form, phone: ev.target.value })} className="h-11" /></div>
          <div><Label>Email</Label><Input value={form.email} onChange={(ev) => setForm({ ...form, email: ev.target.value })} className="h-11" /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>CNIC</Label><Input value={form.cnic} onChange={(ev) => setForm({ ...form, cnic: ev.target.value })} className="h-11" /></div>
          <div><Label>Hire Date</Label><Input type="date" value={form.hireDate} onChange={(ev) => setForm({ ...form, hireDate: ev.target.value })} className="h-11" /></div>
        </div>
        <div><Label>Address</Label><Input value={form.address} onChange={(ev) => setForm({ ...form, address: ev.target.value })} className="h-11" /></div>

        <div className="border-t pt-2">
          <div className="text-xs font-bold text-slate-500 uppercase mb-2">Extended Profile</div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Date of Birth</Label><Input type="date" value={form.dateOfBirth} onChange={(ev) => setForm({ ...form, dateOfBirth: ev.target.value })} className="h-11" /></div>
            <div>
              <Label>Gender</Label>
              <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                <SelectTrigger className="h-11"><SelectValue placeholder="Not set" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div><Label>Emergency Contact Name</Label><Input value={form.emergencyContactName} onChange={(ev) => setForm({ ...form, emergencyContactName: ev.target.value })} className="h-11" /></div>
            <div><Label>Emergency Contact #</Label><Input value={form.emergencyContact} onChange={(ev) => setForm({ ...form, emergencyContact: ev.target.value })} className="h-11" /></div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div><Label>Bank Account</Label><Input value={form.bankAccount} onChange={(ev) => setForm({ ...form, bankAccount: ev.target.value })} className="h-11" /></div>
            <div><Label>Tax ID</Label><Input value={form.taxId} onChange={(ev) => setForm({ ...form, taxId: ev.target.value })} className="h-11" /></div>
          </div>
        </div>

        <div className="border-t pt-2">
          <div className="text-xs font-bold text-slate-500 uppercase mb-2">Employment Status</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="on_leave">On Leave</SelectItem>
                  <SelectItem value="terminated">Terminated</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Termination Date</Label><Input type="date" value={form.terminationDate} onChange={(ev) => setForm({ ...form, terminationDate: ev.target.value })} className="h-11" /></div>
          </div>
          <div className="mt-2"><Label>Termination Reason</Label><Input value={form.terminationReason} onChange={(ev) => setForm({ ...form, terminationReason: ev.target.value })} className="h-11" /></div>
          <div className="mt-2"><Label>Responsibilities</Label><Textarea value={form.responsibilities} onChange={(ev) => setForm({ ...form, responsibilities: ev.target.value })} rows={2} /></div>
        </div>

        <Button onClick={submit} disabled={saving} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">{saving ? 'Saving...' : 'Save Profile'}</Button>
      </div>
    </>
  )
}
