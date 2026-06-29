'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatCurrency, formatDate } from '@/lib/utils'
import { toast } from 'sonner'
import { Download, FileText, Printer } from 'lucide-react'
import { EmptyState } from './empty-state'

type ReportCategory = { key: string; label: string; emoji: string; reports: Array<{ key: string; label: string; description: string }> }

const REPORT_CATEGORIES: ReportCategory[] = [
  { key: 'sales', label: 'Sales', emoji: '💰', reports: [
    { key: 'sales-summary', label: 'Sales Summary', description: 'Total sales, orders, average order value by date range' },
    { key: 'sales-by-item', label: 'Sales by Item', description: 'Best-selling items with quantities and revenue' },
    { key: 'sales-by-category', label: 'Sales by Category', description: 'Revenue breakdown by menu category' },
    { key: 'sales-by-hour', label: 'Peak Hours Analysis', description: 'Hourly sales distribution for staffing' },
    { key: 'sales-by-order-type', label: 'Dine-in vs Takeaway', description: 'Revenue split by order type' },
    { key: 'cancelled-orders', label: 'Cancelled Orders', description: 'Voided orders with reasons' },
  ]},
  { key: 'inventory', label: 'Inventory', emoji: '📦', reports: [
    { key: 'stock-levels', label: 'Stock Levels', description: 'Current stock with value and reorder alerts' },
    { key: 'stock-movement', label: 'Stock Movement Log', description: 'All stock in/out/adjustment entries' },
    { key: 'waste-report', label: 'Waste Report', description: 'Waste entries with cost loss' },
    { key: 'inventory-valuation', label: 'Inventory Valuation', description: 'Total stock value at cost' },
  ]},
  { key: 'finance', label: 'Finance', emoji: '📊', reports: [
    { key: 'profit-loss', label: 'P&L Statement', description: 'Revenue vs expenses with net profit' },
    { key: 'expenses', label: 'Expense Report', description: 'All expenses by category and type' },
    { key: 'vendor-payables', label: 'Vendor Payables', description: 'Outstanding vendor bills' },
    { key: 'tax-summary', label: 'Tax Summary (GST)', description: 'Output tax collected minus input tax paid' },
    { key: 'petty-cash', label: 'Petty Cash Log', description: 'All petty cash entries with running balance' },
    { key: 'daily-cash', label: 'Daily Cash History', description: 'Daily cash reconciliation with variances' },
  ]},
  { key: 'hr', label: 'HR', emoji: '👥', reports: [
    { key: 'attendance-summary', label: 'Attendance Summary', description: 'Present/absent/leave by employee' },
    { key: 'payroll', label: 'Payroll Report', description: 'Salaries paid by month' },
    { key: 'staff-cost', label: 'Staff Cost Report', description: 'Total labor cost including wages and tips' },
    { key: 'tip-distribution', label: 'Tip Distribution', description: 'Tips earned and paid out per employee' },
  ]},
  { key: 'customers', label: 'Customers', emoji: '🤝', reports: [
    { key: 'customer-stats', label: 'Customer Statistics', description: 'Top customers by spend, visits, loyalty' },
    { key: 'loyalty-summary', label: 'Loyalty Summary', description: 'Points earned and redeemed' },
    { key: 'feedback-report', label: 'Feedback Report', description: 'Customer ratings and complaints' },
  ]},
  { key: 'operations', label: 'Operations', emoji: '⚙️', reports: [
    { key: 'table-turn-time', label: 'Table Turn Time', description: 'Average seating duration by table' },
    { key: 'kitchen-performance', label: 'Kitchen Performance', description: 'Order-to-ready times by item' },
    { key: 'manager-daily', label: "Manager's Daily Report", description: 'MDR: sales, covers, labor %, waste, cash variance' },
  ]},
]

export function ReportsView() {
  const [activeCategory, setActiveCategory] = useState('sales')
  const [activeReport, setActiveReport] = useState('sales-summary')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [data, setData] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(false)
  const [favorites, setFavorites] = useState<string[]>([])

  useEffect(() => {
    try { setFavorites(JSON.parse(localStorage.getItem('reportFavorites') ?? '[]')) } catch {}
  }, [])

  const toggleFavorite = (key: string) => {
    setFavorites((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      localStorage.setItem('reportFavorites', JSON.stringify(next))
      return next
    })
  }

  const runReport = async () => {
    setLoading(true); setData(null)
    try {
      const params = new URLSearchParams()
      params.set('type', activeReport)
      if (fromDate) params.set('from', fromDate)
      if (toDate) params.set('to', toDate)
      const res = await fetch(`/api/reports?${params.toString()}`, { cache: 'no-store' })
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error ?? 'Failed')
      setData(d)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
    finally { setLoading(false) }
  }

  const exportCSV = () => {
    if (!data) return
    const rows = (data as { rows?: Array<Record<string, unknown>> }).rows ?? []
    if (rows.length === 0) { toast.error('No data to export'); return }
    const headers = Object.keys(rows[0])
    const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `${activeReport}-${new Date().toISOString().slice(0,10)}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  const printReport = () => {
    const printWin = window.open('', '_blank', 'width=800,height=900')
    if (!printWin) { toast.error('Allow popups to print.'); return }
    const rows = (data as { rows?: Array<Record<string, unknown>> })?.rows ?? []
    const headers = rows.length > 0 ? Object.keys(rows[0]) : []
    printWin.document.write(`<!DOCTYPE html><html><head><title>${activeReport}</title><style>@page{size:A4;margin:15mm}*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,sans-serif;font-size:11px}.header{text-align:center;border-bottom:2px solid #ea580c;padding-bottom:8px;margin-bottom:12px}.header h1{font-size:18px;color:#ea580c}.header p{font-size:10px;color:#666}table{width:100%;border-collapse:collapse}th{background:#f8f8f8;padding:6px;text-align:left;font-size:10px;border-bottom:2px solid #ddd}td{padding:5px;border-bottom:1px solid #eee;font-size:10px}.footer{margin-top:15px;text-align:center;font-size:9px;color:#999}</style></head><body><div class="header"><h1>Food Palace</h1><p>${activeReport} — Generated ${new Date().toLocaleString()}</p></div><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${headers.map((h) => `<td>${String(r[h] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="footer">Food Palace Restaurant OS — Offline Report</div><script>window.onload=function(){window.print()}</script></body></html>`)
    printWin.document.close()
  }

  const currentReportMeta = REPORT_CATEGORIES.flatMap((c) => c.reports).find((r) => r.key === activeReport)

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <p className="text-slate-600 mt-1">17 report types across 6 categories — CSV and A4 PDF export</p>
      </div>

      {favorites.length > 0 && (
        <Card className="bg-orange-50 border-orange-200">
          <CardContent className="p-3">
            <div className="text-xs font-bold text-orange-800 mb-2">⭐ Favorites</div>
            <div className="flex flex-wrap gap-2">
              {favorites.map((key) => {
                const r = REPORT_CATEGORIES.flatMap((c) => c.reports).find((rep) => rep.key === key)
                if (!r) return null
                return <Button key={key} size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setActiveReport(key); setActiveCategory(REPORT_CATEGORIES.find((c) => c.reports.some((rep) => rep.key === key))?.key ?? 'sales') }}>{r.label}</Button>
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {REPORT_CATEGORIES.map((cat) => (
          <Button key={cat.key} variant={activeCategory === cat.key ? 'default' : 'outline'} size="sm" className="h-9" onClick={() => setActiveCategory(cat.key)}>{cat.emoji} {cat.label}</Button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        <Card className="lg:col-span-1">
          <CardContent className="p-3 space-y-1">
            {REPORT_CATEGORIES.find((c) => c.key === activeCategory)?.reports.map((r) => (
              <div key={r.key} onClick={() => { setActiveReport(r.key); setData(null) }} className={`w-full text-left p-2 rounded-lg transition cursor-pointer ${activeReport === r.key ? 'bg-orange-100 text-orange-900' : 'hover:bg-slate-100'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{r.label}</span>
                  <button onClick={(e) => { e.stopPropagation(); toggleFavorite(r.key) }} className="text-xs" aria-label="Toggle favorite">{favorites.includes(r.key) ? '⭐' : '☆'}</button>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{r.description}</div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader><CardTitle className="text-base flex items-center justify-between">{currentReportMeta?.label ?? activeReport}<div className="flex gap-1">{favorites.includes(activeReport) && <span className="text-xs">⭐</span>}</div></CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 items-end">
              <div><Label className="text-xs">From</Label><Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9" /></div>
              <div><Label className="text-xs">To</Label><Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9" /></div>
              <Button onClick={runReport} disabled={loading} className="h-9 bg-orange-600 hover:bg-orange-700 text-white">{loading ? 'Running...' : 'Run Report'}</Button>
              {data && <Button variant="outline" onClick={exportCSV} className="h-9"><Download className="w-3 h-3 mr-1" />CSV</Button>}
              {data && <Button variant="outline" onClick={printReport} className="h-9"><Printer className="w-3 h-3 mr-1" />PDF</Button>}
            </div>

            {loading ? <div className="animate-pulse"><div className="h-40 bg-slate-200 rounded" /></div>
            : data ? (
              <div className="space-y-3">
                {(data as { summary?: Array<{ label: string; value: string }> }).summary && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(data as { summary: Array<{ label: string; value: string }> }).summary.map((s, i) => (
                      <div key={i} className="p-3 bg-slate-50 rounded-lg"><div className="text-xs text-slate-500">{s.label}</div><div className="text-lg font-bold text-slate-900">{s.value}</div></div>
                    ))}
                  </div>
                )}
                {(data as { rows?: Array<Record<string, unknown>> }).rows && (data as { rows: Array<Record<string, unknown>> }).rows.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead><tr className="border-b-2 border-slate-200">{Object.keys((data as { rows: Array<Record<string, unknown>> }).rows[0]).map((h) => <th key={h} className="text-left p-2 font-semibold text-slate-700">{h}</th>)}</tr></thead>
                      <tbody>{(data as { rows: Array<Record<string, unknown>> }).rows.map((r, i) => <tr key={i} className="border-b border-slate-100">{Object.entries(r).map(([k, v]) => <td key={k} className="p-2">{String(v ?? '')}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                ) : <EmptyState emoji="📊" title="No data" body="Try a different date range." />}
              </div>
            ) : <EmptyState emoji="📈" title="Select a report and click Run" body="Choose a report from the left panel, set date range, and run." />}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
