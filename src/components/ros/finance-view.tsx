'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { formatDate, formatCurrency, pkrToPaisa, timeAgo } from '@/lib/utils'
import { useViewStore } from '@/stores/pos-store'
import { toast } from 'sonner'
import { Plus, Receipt, Banknote, Pencil, Trash2, Wallet, Lock, Unlock, Gift, PiggyBank } from 'lucide-react'

type FinanceData = {
  todaySalesFormatted: string
  todayExpensesFormatted: string
  todayProfit: number
  todayProfitFormatted: string
  monthProfitFormatted: string
  totalPayablesFormatted: string
  totalReceivablesFormatted: string
  totalAssetsFormatted: string
  totalLiabilitiesFormatted: string
  netWorthFormatted: string
  recentExpenses: Array<{ id: string; category: string; amount: number; amountFormatted: string; note: string | null; type: string; staffName?: string; date: string }>
  recentPayments: Array<{ id: string; vendor: string; amountFormatted: string; method: string; billNumber?: string; date: string }>
  openTabs: Array<{ id: string; customer: string; balance: number; balanceFormatted: string; createdAt: string }>
}

type Vendor = {
  id: string
  name: string
  phone: string | null
  balance: number
  bills?: Array<{ id: string; number: string; amount: number; paid: number; status: string }>
}

type Bill = {
  id: string
  number: string
  vendor: { name: string }
  amount: number
  paid: number
  status: string
  dueDate: string | null
  createdAt: string
}

type PnLRow = { month?: string; year?: number; revenue: number; revenueF: string; expenses: number; expensesF: string; profit: number; profitF: string }

type Asset = {
  id: string
  name: string
  type: string
  value: number
  currentValue: number
  depreciationRate: number
  notes: string | null
  purchaseDate: string | null
}
type Liability = {
  id: string
  name: string
  type: string
  amount: number
  paid: number
  notes: string | null
  dueDate: string | null
}
type PettyEntry = {
  id: string
  type: string
  amount: number
  description: string | null
  voucherNo: string | null
  receivedBy: string | null
  date: string
}
type TabRow = {
  id: string
  customerId: string
  customer: string
  phone: string | null
  amount: number
  paid: number
  balance: number
  notes: string | null
  version: number
  createdAt: string
}
type TipDist = {
  id: string
  tipId: string
  employeeId: string
  employee: { name: string }
  sharePercent: number
  amount: number
  paidOut: boolean
  paidAt: string | null
}
type DailyCash = {
  exists: boolean
  closed: boolean
  openingCash: number
  cashSales: number
  cashExpenses: number
  expectedCash: number
  countedCash: number | null
  difference: number | null
  record?: { id: string; openedBy: string | null; closedBy: string | null; closedAt: string | null; notes: string | null } | null
}

const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: '💵 Cash' },
  { value: 'bank', label: '🏦 Bank' },
  { value: 'card', label: '💳 Card' },
  { value: 'cheque', label: '🧾 Cheque' },
]

export function FinanceView() {
  const { setView } = useViewStore()
  const [data, setData] = useState<FinanceData | null>(null)
  const [loading, setLoading] = useState(true)

  // P&L
  const [pnlPeriod, setPnlPeriod] = useState<'monthly' | 'yearly'>('monthly')
  const [pnlYear, setPnlYear] = useState(new Date().getFullYear())
  const [pnlData, setPnlData] = useState<{ data: PnLRow[]; totals?: PnLRow } | null>(null)
  const [pnlLoading, setPnlLoading] = useState(false)

  // Vendors
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [vendorDialog, setVendorDialog] = useState(false)
  const [vName, setVName] = useState('')
  const [vPhone, setVPhone] = useState('')
  const [vBalance, setVBalance] = useState(0)

  // Bills
  const [bills, setBills] = useState<Bill[]>([])
  const [billDialog, setBillDialog] = useState(false)
  const [billVendorId, setBillVendorId] = useState('')
  const [billNumber, setBillNumber] = useState('')
  const [billAmount, setBillAmount] = useState(0)
  const [billDueDate, setBillDueDate] = useState('')

  // Payment
  const [payDialog, setPayDialog] = useState<{ open: boolean; vendorId: string; vendorName: string; balance: number } | null>(null)
  const [payAmount, setPayAmount] = useState(0)
  const [payMethod, setPayMethod] = useState('cash')

  // Expense
  const [expDialog, setExpDialog] = useState(false)
  const [expCategory, setExpCategory] = useState('')
  const [expAmount, setExpAmount] = useState(0)
  const [expNote, setExpNote] = useState('')
  const [expType, setExpType] = useState<'business' | 'staff_meal'>('business')
  const [expSplitStaff, setExpSplitStaff] = useState(1)
  const [expMethod, setExpMethod] = useState('cash')

  // Edit expense
  const [editExpDialog, setEditExpDialog] = useState(false)
  const [editExpId, setEditExpId] = useState('')
  const [editExpCategory, setEditExpCategory] = useState('')
  const [editExpAmount, setEditExpAmount] = useState(0)
  const [editExpNote, setEditExpNote] = useState('')
  const [editExpType, setEditExpType] = useState<'business' | 'staff_meal' | 'staff_expense' | 'staff_wage'>('business')
  const [editExpMethod, setEditExpMethod] = useState('cash')
  const [deleteExpId, setDeleteExpId] = useState<string | null>(null)

  // Assets & Liabilities
  const [assets, setAssets] = useState<Asset[]>([])
  const [liabilities, setLiabilities] = useState<Liability[]>([])
  const [assetDialog, setAssetDialog] = useState(false)
  const [aName, setAName] = useState(''); const [aType, setAType] = useState('current'); const [aValue, setAValue] = useState(0); const [aDep, setADep] = useState(0); const [aNotes, setANotes] = useState(''); const [aDate, setADate] = useState('')
  const [liabDialog, setLiabDialog] = useState(false)
  const [lName, setLName] = useState(''); const [lType, setLType] = useState('current'); const [lAmount, setLAmount] = useState(0); const [lPaid, setLPaid] = useState(0); const [lNotes, setLNotes] = useState(''); const [lDate, setLDate] = useState('')

  // Petty cash
  const [pettyEntries, setPettyEntries] = useState<PettyEntry[]>([])
  const [pettyBalance, setPettyBalance] = useState(0)
  const [pettyDialog, setPettyDialog] = useState<null | 'voucher' | 'topup'>(null)
  const [pettyAmount, setPettyAmount] = useState(0)
  const [pettyDesc, setPettyDesc] = useState('')
  const [pettyVoucher, setPettyVoucher] = useState('')
  const [pettyReceiver, setPettyReceiver] = useState('')

  // Tips
  const [tipDists, setTipDists] = useState<TipDist[]>([])
  const [tipUnpaidTotal, setTipUnpaidTotal] = useState(0)
  const [tipFilter, setTipFilter] = useState<'unpaid' | 'all'>('unpaid')

  // Customer tabs (with version for optimistic locking)
  const [tabs, setTabs] = useState<TabRow[]>([])
  const [tabPay, setTabPay] = useState<{ open: boolean; tab: TabRow | null }>({ open: false, tab: null })
  const [tabPayAmount, setTabPayAmount] = useState(0)

  // Daily cash
  const [dailyCash, setDailyCash] = useState<DailyCash | null>(null)
  const [openDrawerDialog, setOpenDrawerDialog] = useState(false)
  const [openingCash, setOpeningCash] = useState(0)
  const [closeDialog, setCloseDialog] = useState(false)
  const [countedCash, setCountedCash] = useState(0)
  const [closeNotes, setCloseNotes] = useState('')

  const loadDashboard = () => {
    fetch('/api/finance/dashboard', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d === 'object' && 'todaySalesFormatted' in d) setData(d)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  const loadVendors = () => {
    fetch('/api/finance/vendors', { cache: 'no-store' }).then(r => r.json()).then(d => {
      setVendors(d.vendors ?? [])
      if (d.vendors?.length > 0 && !billVendorId) setBillVendorId(d.vendors[0].id)
    }).catch(() => {})
  }

  const loadBills = () => {
    fetch('/api/finance/vendor-bills', { cache: 'no-store' }).then(r => r.json()).then(d => setBills(d.bills ?? [])).catch(() => {})
  }

  const loadPnL = () => {
    setPnlLoading(true)
    fetch(`/api/finance/profit-loss?period=${pnlPeriod}&year=${pnlYear}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { setPnlData(d); setPnlLoading(false) })
      .catch(() => setPnlLoading(false))
  }

  const loadAssets = () => fetch('/api/finance/assets', { cache: 'no-store' }).then(r => r.json()).then(d => setAssets(d.assets ?? [])).catch(() => {})
  const loadLiabilities = () => fetch('/api/finance/liabilities', { cache: 'no-store' }).then(r => r.json()).then(d => setLiabilities(d.liabilities ?? [])).catch(() => {})
  const loadPetty = () => fetch('/api/finance/petty-cash', { cache: 'no-store' }).then(r => r.json()).then(d => { setPettyEntries(d.entries ?? []); setPettyBalance(d.balance ?? 0) }).catch(() => {})
  const loadTips = () => fetch(`/api/finance/tip-distributions?paidOut=${tipFilter === 'unpaid' ? 'false' : 'all'}`, { cache: 'no-store' }).then(r => r.json()).then(d => { setTipDists(d.distributions ?? []); setTipUnpaidTotal(d.totalUnpaid ?? 0) }).catch(() => {})
  const loadTabs = () => fetch('/api/finance/customer-tabs', { cache: 'no-store' }).then(r => r.json()).then(d => setTabs(d.tabs ?? [])).catch(() => {})
  const loadDailyCash = () => fetch('/api/finance/daily-cash', { cache: 'no-store' }).then(r => r.json()).then(d => { setDailyCash(d); setCountedCash(d.countedCash ?? d.expectedCash ?? 0) }).catch(() => {})

  useEffect(() => { loadDashboard() }, [])
  useEffect(() => { loadVendors(); loadBills() }, [])
  useEffect(() => { loadPnL() }, [pnlPeriod, pnlYear]) // eslint-disable-line react-hooks/exhaustive-deps

  // Actions
  const addVendor = async () => {
    if (!vName.trim()) { toast.error('Please enter a vendor name.'); return }
    const res = await fetch('/api/finance/vendors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: vName, phone: vPhone || null, balance: pkrToPaisa(vBalance) }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Vendor added.')
    setVName(''); setVPhone(''); setVBalance(0); setVendorDialog(false)
    loadVendors()
  }

  const addBill = async () => {
    if (!billVendorId || billAmount <= 0) { toast.error('Pick a vendor and enter an amount.'); return }
    const res = await fetch('/api/finance/vendor-bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vendorId: billVendorId,
        number: billNumber || `BILL-${Date.now()}`,
        amount: pkrToPaisa(billAmount),
        dueDate: billDueDate || null,
      }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Bill added — vendor balance updated.')
    setBillNumber(''); setBillAmount(0); setBillDueDate(''); setBillDialog(false)
    loadBills(); loadVendors(); loadDashboard()
  }

  const recordPayment = async () => {
    if (!payDialog || payAmount <= 0) { toast.error('Enter an amount > 0.'); return }
    const res = await fetch('/api/finance/vendor-payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendorId: payDialog.vendorId, amount: pkrToPaisa(payAmount), method: payMethod }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(`Paid ${formatCurrency(pkrToPaisa(payAmount))} to ${payDialog.vendorName}.`)
    setPayAmount(0); setPayDialog(null)
    loadVendors(); loadBills(); loadDashboard()
  }

  const addExpense = async () => {
    if (!expCategory.trim() || expAmount <= 0) { toast.error('Enter category and amount.'); return }
    const isStaffMeal = expType === 'staff_meal'
    const splitCount = isStaffMeal && expSplitStaff > 0 ? expSplitStaff : 1
    const noteText = isStaffMeal
      ? `Staff meal split between ${splitCount} staff — ${formatCurrency(pkrToPaisa(expAmount / splitCount))}/person${expNote ? ` · ${expNote}` : ''}`
      : expNote || null
    const res = await fetch('/api/finance/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: isStaffMeal ? `Staff Meal — ${expCategory}` : expCategory,
        amount: pkrToPaisa(expAmount),
        note: noteText,
        type: isStaffMeal ? 'staff_meal' : 'business',
        splitBetweenStaff: isStaffMeal ? splitCount : null,
        paymentMethod: expMethod,
      }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(isStaffMeal ? `Staff meal logged — ${formatCurrency(pkrToPaisa(expAmount / splitCount))}/person (${splitCount} staff).` : 'Expense logged.')
    setExpCategory(''); setExpAmount(0); setExpNote(''); setExpType('business'); setExpSplitStaff(1); setExpMethod('cash'); setExpDialog(false)
    loadDashboard()
  }

  const openEditExpense = (e: { id: string; category: string; amount: number; note: string | null; type: string }) => {
    setEditExpId(e.id)
    setEditExpCategory(e.category.replace(/^Staff Meal — /, ''))
    setEditExpAmount(e.amount / 100) // paisa → pkr for input
    setEditExpNote(e.note ?? '')
    setEditExpType(e.type as 'business' | 'staff_meal' | 'staff_expense' | 'staff_wage')
    setEditExpDialog(true)
  }

  const saveEditExpense = async () => {
    if (!editExpCategory.trim() || editExpAmount <= 0) { toast.error('Enter category and amount.'); return }
    const isStaffMeal = editExpType === 'staff_meal'
    const res = await fetch(`/api/finance/expenses/${editExpId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: isStaffMeal ? `Staff Meal — ${editExpCategory}` : editExpCategory,
        amount: pkrToPaisa(editExpAmount),
        note: editExpNote || null,
        type: editExpType,
        paymentMethod: editExpMethod,
      }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Expense updated.')
    setEditExpDialog(false)
    loadDashboard()
  }

  const confirmDeleteExpense = async () => {
    if (!deleteExpId) return
    const res = await fetch(`/api/finance/expenses/${deleteExpId}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Failed to delete.'); return }
    toast.success('Expense deleted.')
    setDeleteExpId(null)
    loadDashboard()
  }

  const addAsset = async () => {
    if (!aName.trim() || aValue <= 0) { toast.error('Enter name and value.'); return }
    const res = await fetch('/api/finance/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: aName, type: aType, value: pkrToPaisa(aValue), depreciationRate: aDep, notes: aNotes || null, purchaseDate: aDate || null }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Asset added.')
    setAName(''); setAValue(0); setADep(0); setANotes(''); setADate(''); setAType('current'); setAssetDialog(false)
    loadAssets(); loadDashboard()
  }

  const addLiability = async () => {
    if (!lName.trim() || lAmount <= 0) { toast.error('Enter name and amount.'); return }
    const res = await fetch('/api/finance/liabilities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: lName, type: lType, amount: pkrToPaisa(lAmount), paid: pkrToPaisa(lPaid), notes: lNotes || null, dueDate: lDate || null }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Liability added.')
    setLName(''); lAmount && setLAmount(0); setLPaid(0); setLNotes(''); setLDate(''); setLType('current'); setLiabDialog(false)
    loadLiabilities(); loadDashboard()
  }

  const addPetty = async () => {
    if (pettyAmount <= 0) { toast.error('Enter an amount > 0.'); return }
    const type = pettyDialog === 'topup' ? 'topup' : 'voucher'
    const res = await fetch('/api/finance/petty-cash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, amount: pkrToPaisa(pettyAmount), description: pettyDesc || null, voucherNo: pettyVoucher || null, receivedBy: pettyReceiver || null }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(pettyDialog === 'topup' ? 'Petty cash topped up.' : 'Voucher recorded.')
    setPettyAmount(0); setPettyDesc(''); setPettyVoucher(''); setPettyReceiver(''); setPettyDialog(null)
    loadPetty()
  }

  const payTip = async (td: TipDist) => {
    const res = await fetch(`/api/finance/tip-distributions/${td.id}/pay`, { method: 'POST' })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success(`Paid ${formatCurrency(td.amount)} to ${td.employee.name}.`)
    loadTips()
  }

  const openTabPay = (t: TabRow) => {
    setTabPay({ open: true, tab: t })
    setTabPayAmount(t.balance)
  }

  const payTab = async () => {
    const t = tabPay.tab
    if (!t || tabPayAmount <= 0) { toast.error('Enter an amount > 0.'); return }
    const res = await fetch('/api/finance/customer-tabs', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      // Send the version we read from GET — server uses optimistic locking
      body: JSON.stringify({ id: t.id, amount: pkrToPaisa(tabPayAmount), version: t.version }),
    })
    const data = await res.json()
    if (!res.ok) {
      if (data?.stale) toast.error('This tab was just updated. Refreshing...')
      else toast.error(data?.error ?? 'Failed')
      loadTabs()
      return
    }
    toast.success(`Paid ${formatCurrency(pkrToPaisa(tabPayAmount))} for ${t.customer}.`)
    setTabPay({ open: false, tab: null })
    loadTabs(); loadDashboard()
  }

  const openDrawer = async () => {
    if (openingCash < 0) { toast.error('Enter a valid opening cash amount.'); return }
    const res = await fetch('/api/finance/daily-cash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ openingCash: pkrToPaisa(openingCash) }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Drawer opened.')
    setOpenDrawerDialog(false)
    setOpeningCash(0)
    loadDailyCash()
  }

  const closeDay = async () => {
    if (countedCash < 0) { toast.error('Enter a valid counted cash amount.'); return }
    const res = await fetch('/api/finance/daily-cash', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ countedCash: pkrToPaisa(countedCash), notes: closeNotes || null }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Day closed.')
    setCloseDialog(false); setCloseNotes('')
    loadDailyCash()
  }

  if (loading || !data) {
    return <div className="p-6 animate-pulse"><div className="h-8 bg-slate-200 rounded w-1/4 mb-4"></div><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[1,2,3,4].map(i => <div key={i} className="h-28 bg-slate-200 rounded"></div>)}</div></div>
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Finance</h1>
          <p className="text-slate-600 mt-1">P&L, vendors, bills, expenses, daily cash, tabs, petty cash, tips, assets, liabilities</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={expDialog} onOpenChange={setExpDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-11"><Plus className="w-4 h-4 mr-1" /> Log Expense</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Log Expense</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Expense Type</Label>
                  <div className="flex gap-1 bg-slate-100 rounded-lg p-1 mt-1">
                    <button type="button" onClick={() => setExpType('business')} className={`flex-1 py-2 rounded text-sm font-medium transition ${expType === 'business' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}>
                      💼 Business
                    </button>
                    <button type="button" onClick={() => setExpType('staff_meal')} className={`flex-1 py-2 rounded text-sm font-medium transition ${expType === 'staff_meal' ? 'bg-white shadow text-orange-700' : 'text-slate-600'}`}>
                      🍽️ Staff Meal (Split)
                    </button>
                  </div>
                </div>
                <div><Label>{expType === 'staff_meal' ? 'Meal description' : 'Category'}</Label><Input value={expCategory} onChange={(e) => setExpCategory(e.target.value)} placeholder={expType === 'staff_meal' ? 'e.g., Lunch, Dinner' : 'e.g., Electricity, Rent, Supplies'} className="h-11" /></div>
                <div><Label>Amount (₨)</Label><Input type="number" min={0} value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} className="h-11" /></div>
                <div>
                  <Label>Payment Method</Label>
                  <Select value={expMethod} onValueChange={setExpMethod}>
                    <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHOD_OPTIONS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {expType === 'staff_meal' && (
                  <div>
                    <Label>Split between how many staff?</Label>
                    <Input type="number" min={1} value={expSplitStaff} onChange={(e) => setExpSplitStaff(Math.max(1, Number(e.target.value)))} className="h-11" />
                    {expAmount > 0 && expSplitStaff > 0 && (
                      <div className="mt-2 p-2 bg-orange-50 border border-orange-200 rounded text-sm">
                        <div className="flex justify-between"><span>Total cost</span><span className="font-semibold">{formatCurrency(pkrToPaisa(expAmount))}</span></div>
                        <div className="flex justify-between"><span>Staff count</span><span className="font-semibold">{expSplitStaff}</span></div>
                        <div className="flex justify-between border-t border-orange-200 mt-1 pt-1"><span>Per person</span><span className="font-bold text-orange-700">{formatCurrency(pkrToPaisa(expAmount / expSplitStaff))}</span></div>
                      </div>
                    )}
                  </div>
                )}
                <div><Label>Note (optional)</Label><Input value={expNote} onChange={(e) => setExpNote(e.target.value)} className="h-11" /></div>
                <Button onClick={addExpense} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Save Expense</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Top stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-l-4 border-l-green-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Today&apos;s Sales</div><div className="text-xl font-bold text-slate-900">{data.todaySalesFormatted}</div></CardContent></Card>
        <Card className="border-l-4 border-l-red-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Today&apos;s Expenses</div><div className="text-xl font-bold text-slate-900">{data.todayExpensesFormatted}</div></CardContent></Card>
        <Card className={`border-l-4 ${data.todayProfit >= 0 ? 'border-l-emerald-500' : 'border-l-red-500'}`}><CardContent className="p-3"><div className="text-xs text-slate-600">Today&apos;s Profit</div><div className="text-xl font-bold text-slate-900">{data.todayProfitFormatted}</div></CardContent></Card>
        <Card className="border-l-4 border-l-amber-500"><CardContent className="p-3"><div className="text-xs text-slate-600">Month Profit</div><div className="text-xl font-bold text-slate-900">{data.monthProfitFormatted}</div></CardContent></Card>
      </div>

      {/* Balance sheet */}
      <Card>
        <CardHeader><CardTitle className="text-lg">Balance Sheet</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded bg-green-50 border border-green-200"><div className="text-xs text-slate-600">Total Assets</div><div className="text-lg font-bold text-green-900">{data.totalAssetsFormatted}</div></div>
          <div className="p-3 rounded bg-red-50 border border-red-200"><div className="text-xs text-slate-600">Total Liabilities</div><div className="text-lg font-bold text-red-900">{data.totalLiabilitiesFormatted}</div></div>
          <div className="p-3 rounded bg-amber-50 border border-amber-200"><div className="text-xs text-slate-600">Payables (Vendors)</div><div className="text-lg font-bold text-amber-900">{data.totalPayablesFormatted}</div></div>
          <div className="p-3 rounded bg-blue-50 border border-blue-200"><div className="text-xs text-slate-600">Receivables (Tabs)</div><div className="text-lg font-bold text-blue-900">{data.totalReceivablesFormatted}</div></div>
          <div className="col-span-2 lg:col-span-4 p-3 rounded bg-slate-100 border border-slate-300 text-center"><div className="text-xs text-slate-600">Net Worth (Assets − Liabilities)</div><div className="text-2xl font-bold text-slate-900">{data.netWorthFormatted}</div></div>
        </CardContent>
      </Card>

      <Tabs defaultValue="pnl" onValueChange={(v) => {
        if (v === 'assets') loadAssets()
        if (v === 'liabilities') loadLiabilities()
        if (v === 'petty') loadPetty()
        if (v === 'tips') loadTips()
        if (v === 'tabs') loadTabs()
        if (v === 'daily-cash') loadDailyCash()
      }}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="pnl">📈 P&L</TabsTrigger>
          <TabsTrigger value="vendors">🏪 Vendors</TabsTrigger>
          <TabsTrigger value="bills">🧾 Bills</TabsTrigger>
          <TabsTrigger value="expenses">💸 Expenses</TabsTrigger>
          <TabsTrigger value="payments">💵 Payments</TabsTrigger>
          <TabsTrigger value="assets">🏆 Assets</TabsTrigger>
          <TabsTrigger value="liabilities">📉 Liabilities</TabsTrigger>
          <TabsTrigger value="daily-cash">🔒 Daily Cash</TabsTrigger>
          <TabsTrigger value="tabs">🤝 Customer Tabs</TabsTrigger>
          <TabsTrigger value="petty">🐷 Petty Cash</TabsTrigger>
          <TabsTrigger value="tips">🎁 Tips</TabsTrigger>
        </TabsList>

        {/* P&L Report */}
        <TabsContent value="pnl" className="space-y-3">
          <Card>
            <CardContent className="p-3 flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Label className="text-xs">Period:</Label>
                <Select value={pnlPeriod} onValueChange={(v) => setPnlPeriod(v as 'monthly' | 'yearly')}>
                  <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {pnlPeriod === 'monthly' && (
                <div className="flex items-center gap-2">
                  <Label className="text-xs">Year:</Label>
                  <Input type="number" value={pnlYear} onChange={(e) => setPnlYear(Number(e.target.value))} className="h-9 w-24" />
                </div>
              )}
            </CardContent>
          </Card>

          {pnlLoading ? (
            <div className="animate-pulse h-64 bg-slate-200 rounded"></div>
          ) : pnlData ? (
            <Card>
              <CardHeader><CardTitle className="text-lg">{pnlPeriod === 'monthly' ? `Monthly P&L — ${pnlYear}` : 'Yearly P&L — Last 5 Years'}</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                      <th className="py-2 pr-4">{pnlPeriod === 'monthly' ? 'Month' : 'Year'}</th>
                      <th className="py-2 pr-4 text-right">Revenue</th>
                      <th className="py-2 pr-4 text-right">Expenses</th>
                      <th className="py-2 pr-4 text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pnlData.data.map((row, i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-2 pr-4 font-medium">{pnlPeriod === 'monthly' ? row.month : row.year}</td>
                        <td className="py-2 pr-4 text-right text-green-700">{row.revenueF}</td>
                        <td className="py-2 pr-4 text-right text-red-700">{row.expensesF}</td>
                        <td className={`py-2 pr-4 text-right font-bold ${row.profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{row.profitF}</td>
                      </tr>
                    ))}
                  </tbody>
                  {pnlData.totals && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 font-bold">
                        <td className="py-2 pr-4">Total</td>
                        <td className="py-2 pr-4 text-right text-green-700">{pnlData.totals.revenueF}</td>
                        <td className="py-2 pr-4 text-right text-red-700">{pnlData.totals.expensesF}</td>
                        <td className={`py-2 pr-4 text-right ${pnlData.totals.profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{pnlData.totals.profitF}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </CardContent>
            </Card>
          ) : (
            <EmptyState emoji="📈" title="No data available" body="P&L data will appear here once you have orders and expenses." />
          )}
        </TabsContent>

        {/* Vendors */}
        <TabsContent value="vendors" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={vendorDialog} onOpenChange={setVendorDialog}>
              <DialogTrigger asChild>
                <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Add Vendor</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Vendor</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Name</Label><Input value={vName} onChange={(e) => setVName(e.target.value)} placeholder="e.g., K-Electric, Sui Gas" className="h-11" /></div>
                  <div><Label>Phone (optional)</Label><Input value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="h-11" /></div>
                  <div><Label>Opening Balance (₨)</Label><Input type="number" min={0} value={vBalance} onChange={(e) => setVBalance(Number(e.target.value))} className="h-11" /></div>
                  <Button onClick={addVendor} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Vendor</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {vendors.length === 0 ? (
            <EmptyState emoji="🏪" title="No vendors yet" body="Add your first vendor to start tracking bills." actionLabel="Add Vendor" onAction={() => setVendorDialog(true)} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {vendors.map((v) => (
                <Card key={v.id} className={v.balance > 0 ? 'border-amber-300' : ''}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <div className="font-bold text-slate-900">{v.name}</div>
                        {v.phone && <div className="text-xs text-slate-500">📞 {v.phone}</div>}
                      </div>
                      <Badge variant="outline" className={v.balance > 0 ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}>
                        {v.balance > 0 ? 'Owed' : 'Clear'}
                      </Badge>
                    </div>
                    <div className="text-2xl font-bold text-slate-900">{formatCurrency(v.balance)}</div>
                    <div className="text-xs text-slate-500 mb-3">outstanding balance</div>
                    <Button
                      size="sm"
                      onClick={() => { setPayDialog({ open: true, vendorId: v.id, vendorName: v.name, balance: v.balance }); setPayAmount(v.balance / 100) }}
                      disabled={v.balance <= 0}
                      className="w-full h-9 bg-green-600 hover:bg-green-700 text-white"
                    >
                      <Banknote className="w-3 h-3 mr-1" /> Pay Vendor
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Bills */}
        <TabsContent value="bills" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={billDialog} onOpenChange={setBillDialog}>
              <DialogTrigger asChild>
                <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Receipt className="w-4 h-4 mr-1" /> Add Bill</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Vendor Bill</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>Vendor</Label>
                    <Select value={billVendorId} onValueChange={setBillVendorId}>
                      <SelectTrigger className="h-11"><SelectValue placeholder="Pick a vendor" /></SelectTrigger>
                      <SelectContent>{vendors.map(v => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Bill Number (optional)</Label><Input value={billNumber} onChange={(e) => setBillNumber(e.target.value)} placeholder="Auto-generated if blank" className="h-11" /></div>
                  <div><Label>Amount (₨)</Label><Input type="number" min={0} value={billAmount} onChange={(e) => setBillAmount(Number(e.target.value))} className="h-11" /></div>
                  <div><Label>Due Date (optional)</Label><Input type="date" value={billDueDate} onChange={(e) => setBillDueDate(e.target.value)} className="h-11" /></div>
                  <Button onClick={addBill} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Bill</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {bills.length === 0 ? (
            <EmptyState emoji="🧾" title="No bills yet" body="Add a bill to track what you owe vendors." actionLabel="Add Bill" onAction={() => setBillDialog(true)} />
          ) : (
            bills.map((b) => (
              <Card key={b.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">#{b.number} · {b.vendor.name}</div>
                    <div className="text-xs text-slate-500">
                      {formatCurrency(b.amount)} total · {formatCurrency(b.paid)} paid
                      {b.dueDate && ` · due ${formatDate(b.dueDate)}`}
                    </div>
                  </div>
                  <Badge variant="outline" className={
                    b.status === 'paid' ? 'bg-green-100 text-green-800' :
                    b.status === 'partial' ? 'bg-amber-100 text-amber-800' :
                    'bg-red-100 text-red-800'
                  }>{b.status}</Badge>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Expenses */}
        <TabsContent value="expenses" className="space-y-2">
          {data.recentExpenses.length === 0 ? (
            <EmptyState emoji="💸" title="No expenses logged yet" body="Click 'Log Expense' above to record one." actionLabel="Log Expense" onAction={() => setExpDialog(true)} />
          ) : (
            data.recentExpenses.map((e) => (
              <Card key={e.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{e.category}</div>
                    <div className="text-xs text-slate-500">{e.type === 'staff_meal' ? 'Staff meal' : e.type === 'staff' ? 'Staff expense' : 'Business'}{e.staffName ? ` · ${e.staffName}` : ''} · {formatDate(e.date)}{e.note ? ` · ${e.note}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="font-bold text-red-700">−{e.amountFormatted}</div>
                    <Button size="sm" variant="ghost" onClick={() => openEditExpense(e)} className="h-8 w-8 p-0 text-slate-600 hover:text-orange-700">
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteExpId(e.id)} className="h-8 w-8 p-0 text-red-600 hover:text-red-700">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Payments */}
        <TabsContent value="payments" className="space-y-2">
          {data.recentPayments.length === 0 ? (
            <EmptyState emoji="💵" title="No vendor payments yet" body="Pay a vendor from the Vendors tab." />
          ) : (
            data.recentPayments.map((p) => (
              <Card key={p.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{p.vendor}</div>
                    <div className="text-xs text-slate-500 capitalize">{p.method} · Bill {p.billNumber ?? 'N/A'} · {formatDate(p.date)}</div>
                  </div>
                  <div className="font-bold text-green-700">{p.amountFormatted}</div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Assets */}
        <TabsContent value="assets" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={assetDialog} onOpenChange={setAssetDialog}>
              <DialogTrigger asChild>
                <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Add Asset</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Asset</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Name</Label><Input value={aName} onChange={(e) => setAName(e.target.value)} placeholder="e.g., Delivery Bike, Oven" className="h-11" /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Type</Label>
                      <Select value={aType} onValueChange={setAType}>
                        <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="current">Current</SelectItem><SelectItem value="fixed">Fixed</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div><Label>Value (₨)</Label><Input type="number" min={0} value={aValue} onChange={(e) => setAValue(Number(e.target.value))} className="h-11" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Depreciation %/yr</Label><Input type="number" min={0} step={0.1} value={aDep} onChange={(e) => setADep(Number(e.target.value))} className="h-11" /></div>
                    <div><Label>Purchase date</Label><Input type="date" value={aDate} onChange={(e) => setADate(e.target.value)} className="h-11" /></div>
                  </div>
                  <div><Label>Notes (optional)</Label><Input value={aNotes} onChange={(e) => setANotes(e.target.value)} className="h-11" /></div>
                  <Button onClick={addAsset} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Asset</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          {assets.length === 0 ? (
            <EmptyState emoji="🏆" title="No assets recorded" body="Track equipment, vehicles, and other business assets." actionLabel="Add Asset" onAction={() => setAssetDialog(true)} />
          ) : (
            assets.map((a) => (
              <Card key={a.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{a.name}</div>
                    <div className="text-xs text-slate-500 capitalize">{a.type} · {formatCurrency(a.value)}{a.depreciationRate > 0 && ` · ${a.depreciationRate}%/yr dep`}{a.purchaseDate && ` · bought ${formatDate(a.purchaseDate)}`}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900">{formatCurrency(a.currentValue)}</div>
                    <div className="text-xs text-slate-500">current value</div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Liabilities */}
        <TabsContent value="liabilities" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={liabDialog} onOpenChange={setLiabDialog}>
              <DialogTrigger asChild>
                <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> Add Liability</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Liability</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Name</Label><Input value={lName} onChange={(e) => setLName(e.target.value)} placeholder="e.g., Bank Loan, Tax Owed" className="h-11" /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Type</Label>
                      <Select value={lType} onValueChange={setLType}>
                        <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="current">Current</SelectItem><SelectItem value="long_term">Long Term</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div><Label>Amount (₨)</Label><Input type="number" min={0} value={lAmount} onChange={(e) => setLAmount(Number(e.target.value))} className="h-11" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Paid so far (₨)</Label><Input type="number" min={0} value={lPaid} onChange={(e) => setLPaid(Number(e.target.value))} className="h-11" /></div>
                    <div><Label>Due date</Label><Input type="date" value={lDate} onChange={(e) => setLDate(e.target.value)} className="h-11" /></div>
                  </div>
                  <div><Label>Notes (optional)</Label><Input value={lNotes} onChange={(e) => setLNotes(e.target.value)} className="h-11" /></div>
                  <Button onClick={addLiability} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Liability</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          {liabilities.length === 0 ? (
            <EmptyState emoji="📉" title="No liabilities recorded" body="Track loans, taxes owed, and other payables." actionLabel="Add Liability" onAction={() => setLiabDialog(true)} />
          ) : (
            liabilities.map((l) => (
              <Card key={l.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{l.name}</div>
                    <div className="text-xs text-slate-500 capitalize">{l.type} · {formatCurrency(l.amount)} · paid {formatCurrency(l.paid)}{l.dueDate && ` · due ${formatDate(l.dueDate)}`}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-red-700">{formatCurrency(l.amount - l.paid)}</div>
                    <div className="text-xs text-slate-500">remaining</div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Daily Cash */}
        <TabsContent value="daily-cash" className="space-y-3">
          {dailyCash === null ? (
            <div className="animate-pulse h-40 bg-slate-200 rounded" />
          ) : !dailyCash.exists ? (
            <Card>
              <CardContent className="p-6 text-center space-y-4">
                <Unlock className="w-12 h-12 mx-auto text-amber-500" />
                <div>
                  <div className="text-lg font-bold text-slate-900">Today&apos;s cash drawer is not opened yet</div>
                  <p className="text-sm text-slate-600">Open the drawer with today&apos;s starting cash to begin tracking.</p>
                </div>
                <Dialog open={openDrawerDialog} onOpenChange={setOpenDrawerDialog}>
                  <DialogTrigger asChild>
                    <Button className="bg-green-600 hover:bg-green-700 text-white h-11"><Unlock className="w-4 h-4 mr-1" /> Open Drawer</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Open Cash Drawer</DialogTitle></DialogHeader>
                    <div className="space-y-3">
                      <div>
                        <Label>Opening Cash (₨)</Label>
                        <Input type="number" min={0} value={openingCash} onChange={(e) => setOpeningCash(Number(e.target.value))} className="h-11" />
                      </div>
                      <Button onClick={openDrawer} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white">Open Drawer</Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardContent>
            </Card>
          ) : dailyCash.closed ? (
            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Lock className="w-5 h-5 text-slate-500" /><span className="font-bold text-slate-900">Today&apos;s drawer is closed</span></div>
                  <Badge variant="outline" className="bg-slate-100">Closed</Badge>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-2 bg-slate-50 rounded"><div className="text-xs text-slate-500">Opening</div><div className="font-bold">{formatCurrency(dailyCash.openingCash)}</div></div>
                  <div className="p-2 bg-green-50 rounded"><div className="text-xs text-slate-500">Cash Sales</div><div className="font-bold text-green-700">{formatCurrency(dailyCash.cashSales)}</div></div>
                  <div className="p-2 bg-red-50 rounded"><div className="text-xs text-slate-500">Cash Expenses</div><div className="font-bold text-red-700">{formatCurrency(dailyCash.cashExpenses)}</div></div>
                  <div className="p-2 bg-amber-50 rounded"><div className="text-xs text-slate-500">Expected</div><div className="font-bold">{formatCurrency(dailyCash.expectedCash)}</div></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded border border-slate-200">
                    <div className="text-xs text-slate-500">Counted Cash</div>
                    <div className="font-bold text-slate-900">{formatCurrency(dailyCash.countedCash ?? 0)}</div>
                  </div>
                  <div className={`p-3 rounded border ${(dailyCash.difference ?? 0) === 0 ? 'border-green-300 bg-green-50' : (dailyCash.difference ?? 0) > 0 ? 'border-amber-300 bg-amber-50' : 'border-red-300 bg-red-50'}`}>
                    <div className="text-xs text-slate-500">Difference</div>
                    <div className={`font-bold ${(dailyCash.difference ?? 0) === 0 ? 'text-green-700' : (dailyCash.difference ?? 0) > 0 ? 'text-amber-700' : 'text-red-700'}`}>
                      {(dailyCash.difference ?? 0) > 0 ? '+' : ''}{formatCurrency(dailyCash.difference ?? 0)}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Unlock className="w-5 h-5 text-green-600" /><span className="font-bold text-slate-900">Drawer is open</span></div>
                  <Badge variant="outline" className="bg-green-100 text-green-800 border-green-300">Open</Badge>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-2 bg-slate-50 rounded"><div className="text-xs text-slate-500">Opening</div><div className="font-bold">{formatCurrency(dailyCash.openingCash)}</div></div>
                  <div className="p-2 bg-green-50 rounded"><div className="text-xs text-slate-500">Cash Sales</div><div className="font-bold text-green-700">{formatCurrency(dailyCash.cashSales)}</div></div>
                  <div className="p-2 bg-red-50 rounded"><div className="text-xs text-slate-500">Cash Expenses</div><div className="font-bold text-red-700">{formatCurrency(dailyCash.cashExpenses)}</div></div>
                  <div className="p-2 bg-amber-50 rounded"><div className="text-xs text-slate-500">Expected</div><div className="font-bold">{formatCurrency(dailyCash.expectedCash)}</div></div>
                </div>
                <Dialog open={closeDialog} onOpenChange={setCloseDialog}>
                  <DialogTrigger asChild>
                    <Button className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white"><Lock className="w-4 h-4 mr-1" /> Close Day</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Close Day — Count Cash</DialogTitle></DialogHeader>
                    <div className="space-y-3">
                      <div className="p-2 bg-slate-50 rounded text-sm flex justify-between"><span>Expected cash</span><span className="font-bold">{formatCurrency(dailyCash.expectedCash)}</span></div>
                      <div><Label>Counted Cash (₨)</Label><Input type="number" min={0} value={countedCash} onChange={(e) => setCountedCash(Number(e.target.value))} className="h-11" /></div>
                      <div className="text-xs text-slate-500">Difference: <span className={`font-bold ${(countedCash * 100 - dailyCash.expectedCash) === 0 ? 'text-green-700' : (countedCash * 100 - dailyCash.expectedCash) > 0 ? 'text-amber-700' : 'text-red-700'}`}>{formatCurrency(countedCash * 100 - dailyCash.expectedCash)}</span></div>
                      <div><Label>Notes (optional)</Label><Textarea value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} rows={2} /></div>
                      <Button onClick={closeDay} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Confirm Close</Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Customer Tabs */}
        <TabsContent value="tabs" className="space-y-2">
          {tabs.length === 0 ? (
            <EmptyState emoji="🤝" title="No open customer tabs" body="Tabs are created from the customer profile." />
          ) : (
            tabs.map((t) => (
              <Card key={t.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{t.customer}</div>
                    <div className="text-xs text-slate-500">Opened {timeAgo(t.createdAt)}{t.phone && ` · ${t.phone}`}{t.notes && ` · ${t.notes}`}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <div className="font-bold text-amber-700">{formatCurrency(t.balance)}</div>
                      <div className="text-xs text-slate-500">outstanding</div>
                    </div>
                    <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-8" onClick={() => openTabPay(t)}>Pay Tab</Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Petty Cash */}
        <TabsContent value="petty" className="space-y-3">
          <Card className="border-l-4 border-l-pink-500">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <PiggyBank className="w-8 h-8 text-pink-600" />
                <div>
                  <div className="text-xs text-slate-600">Current Petty Cash Balance</div>
                  <div className="text-2xl font-bold text-slate-900">{formatCurrency(pettyBalance)}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="h-11" onClick={() => setPettyDialog('voucher')}><Wallet className="w-4 h-4 mr-1" /> Add Voucher</Button>
                <Button className="h-11 bg-green-600 hover:bg-green-700 text-white" onClick={() => setPettyDialog('topup')}><Plus className="w-4 h-4 mr-1" /> Top Up</Button>
              </div>
            </CardContent>
          </Card>

          {pettyEntries.length === 0 ? (
            <EmptyState emoji="🐷" title="No petty cash entries yet" body="Add a voucher for small cash expenses, or top up the float." />
          ) : (
            pettyEntries.map((e) => (
              <Card key={e.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900 capitalize">{e.type}{e.voucherNo && ` · #${e.voucherNo}`}</div>
                    <div className="text-xs text-slate-500">{formatDate(e.date)}{e.description && ` · ${e.description}`}{e.receivedBy && ` · to ${e.receivedBy}`}</div>
                  </div>
                  <div className={`font-bold ${e.type === 'voucher' ? 'text-red-700' : 'text-green-700'}`}>
                    {e.type === 'voucher' ? '−' : '+'}{formatCurrency(e.amount)}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Tips */}
        <TabsContent value="tips" className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Card className="border-l-4 border-l-purple-500">
              <CardContent className="p-3">
                <div className="text-xs text-slate-600">Unpaid Tip Distributions</div>
                <div className="text-xl font-bold text-slate-900">{formatCurrency(tipUnpaidTotal)}</div>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-pink-500">
              <CardContent className="p-3">
                <div className="text-xs text-slate-600">Total Distributions Shown</div>
                <div className="text-xl font-bold text-slate-900">{tipDists.length}</div>
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center gap-2">
            <Label className="text-sm">Filter:</Label>
            <Select value={tipFilter} onValueChange={(v) => setTipFilter(v as 'unpaid' | 'all')}>
              <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unpaid">Unpaid only</SelectItem>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-9 ml-auto" onClick={loadTips}>Refresh</Button>
          </div>

          {tipDists.length === 0 ? (
            <EmptyState emoji="🎁" title="No tip distributions" body="Tips collected on paid orders will appear here, distributed to staff by share %." />
          ) : (
            tipDists.map((td) => (
              <Card key={td.id}>
                <CardContent className="p-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Gift className="w-5 h-5 text-purple-500" />
                    <div>
                      <div className="font-semibold text-slate-900">{td.employee.name}</div>
                      <div className="text-xs text-slate-500">{td.sharePercent}% share · {td.paidOut ? `Paid ${td.paidAt ? formatDate(td.paidAt) : ''}` : 'Unpaid'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="font-bold text-slate-900">{formatCurrency(td.amount)}</div>
                    {!td.paidOut && <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-8" onClick={() => payTip(td)}>Pay Out</Button>}
                    {td.paidOut && <Badge variant="outline" className="bg-green-100 text-green-800 border-green-300">Paid</Badge>}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Payment dialog */}
      <Dialog open={!!payDialog} onOpenChange={(open) => !open && setPayDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Pay Vendor — {payDialog?.vendorName}</DialogTitle></DialogHeader>
          {payDialog && (
            <div className="space-y-3">
              <div className="text-center p-3 bg-amber-50 rounded">
                <div className="text-xs text-slate-500">Outstanding Balance</div>
                <div className="text-2xl font-bold text-amber-800">{formatCurrency(payDialog.balance)}</div>
              </div>
              <div>
                <Label>Payment Amount (₨)</Label>
                <Input type="number" min={0} max={payDialog.balance / 100} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="h-11" />
              </div>
              <div>
                <Label>Payment Method</Label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="bank">Bank Transfer</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={recordPayment} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white">
                <Banknote className="w-4 h-4 mr-1" /> Confirm Payment
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Expense dialog */}
      <Dialog open={editExpDialog} onOpenChange={setEditExpDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Expense</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Expense Type</Label>
              <Select value={editExpType} onValueChange={(v) => setEditExpType(v as 'business' | 'staff_meal' | 'staff_expense' | 'staff_wage')}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="business">💼 Business</SelectItem>
                  <SelectItem value="staff_meal">🍽️ Staff Meal</SelectItem>
                  <SelectItem value="staff_expense">👤 Staff Expense</SelectItem>
                  <SelectItem value="staff_wage">💵 Staff Wage</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Category</Label><Input value={editExpCategory} onChange={(e) => setEditExpCategory(e.target.value)} className="h-11" /></div>
            <div><Label>Amount (₨)</Label><Input type="number" min={0} value={editExpAmount} onChange={(e) => setEditExpAmount(Number(e.target.value))} className="h-11" /></div>
            <div>
              <Label>Payment Method</Label>
              <Select value={editExpMethod} onValueChange={setEditExpMethod}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHOD_OPTIONS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Note (optional)</Label><Input value={editExpNote} onChange={(e) => setEditExpNote(e.target.value)} className="h-11" /></div>
            <div className="flex gap-2">
              <Button onClick={() => setEditExpDialog(false)} variant="outline" className="flex-1 h-11">Cancel</Button>
              <Button onClick={saveEditExpense} className="flex-1 h-11 bg-orange-600 hover:bg-orange-700 text-white">Save Changes</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Petty cash dialog */}
      <Dialog open={pettyDialog !== null} onOpenChange={(open) => !open && setPettyDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{pettyDialog === 'topup' ? 'Top Up Petty Cash' : 'Add Petty Cash Voucher'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Amount (₨)</Label><Input type="number" min={0} value={pettyAmount} onChange={(e) => setPettyAmount(Number(e.target.value))} className="h-11" /></div>
            <div><Label>Description</Label><Input value={pettyDesc} onChange={(e) => setPettyDesc(e.target.value)} placeholder="What was this for?" className="h-11" /></div>
            {pettyDialog === 'voucher' && (
              <>
                <div><Label>Voucher #</Label><Input value={pettyVoucher} onChange={(e) => setPettyVoucher(e.target.value)} placeholder="optional" className="h-11" /></div>
                <div><Label>Received By</Label><Input value={pettyReceiver} onChange={(e) => setPettyReceiver(e.target.value)} placeholder="Name" className="h-11" /></div>
              </>
            )}
            <Button onClick={addPetty} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pay tab dialog */}
      <Dialog open={tabPay.open} onOpenChange={(open) => !open && setTabPay({ open: false, tab: null })}>
        <DialogContent>
          <DialogHeader><DialogTitle>Pay Tab — {tabPay.tab?.customer}</DialogTitle></DialogHeader>
          {tabPay.tab && (
            <div className="space-y-3">
              <div className="text-center p-3 bg-amber-50 rounded">
                <div className="text-xs text-slate-500">Outstanding Balance</div>
                <div className="text-2xl font-bold text-amber-800">{formatCurrency(tabPay.tab.balance)}</div>
              </div>
              <div>
                <Label>Payment Amount (₨)</Label>
                <Input type="number" min={0} max={tabPay.tab.balance / 100} value={tabPayAmount} onChange={(e) => setTabPayAmount(Number(e.target.value))} className="h-11" />
                <div className="text-xs text-slate-500 mt-1">Optimistic lock version: {tabPay.tab.version}</div>
              </div>
              <Button onClick={payTab} className="w-full h-11 bg-green-600 hover:bg-green-700 text-white">
                <Banknote className="w-4 h-4 mr-1" /> Confirm Payment
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete expense confirmation */}
      <ConfirmDialog
        open={!!deleteExpId}
        onOpenChange={(open) => !open && setDeleteExpId(null)}
        title="Delete this expense?"
        description="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDeleteExpense}
      />

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setView('analytics')} variant="outline" className="h-11">📊 View Analytics</Button>
        <Button onClick={() => setView('hr')} variant="outline" className="h-11">👥 Manage Staff</Button>
        <Button onClick={() => setView('customers')} variant="outline" className="h-11">🤝 View Customers</Button>
      </div>
    </div>
  )
}
