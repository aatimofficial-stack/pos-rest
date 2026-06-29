'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCurrency, formatDate } from '@/lib/utils'
import { EmptyState } from './empty-state'
import { TrendingUp, TrendingDown, DollarSign, ShoppingCart, Users, Clock, Utensils, CreditCard, Star, ChefHat } from 'lucide-react'

type AnalyticsData = {
  todaySales: number; todaySalesF: string; todayOrders: number
  weekSales: number; weekSalesF: string; weekOrders: number; weekGrowth: number
  monthSales: number; monthSalesF: string; monthOrders: number; monthGrowth: number
  yearSales: number; yearSalesF: string; yearOrders: number
  avgOrder: number; avgOrderF: string; avgToday: number; avgTodayF: string
  totalTips: number; totalTipsF: string; totalTax: number; totalTaxF: string; totalDiscount: number; totalDiscountF: string
  totalOrders: number
  topItems: Array<{ name: string; count: number; revenue: number; revenueF: string }>
  topCustomers: Array<{ name: string; orders: number; spent: number; spentF: string }>
  orderTypes: { dineIn: number; takeaway: number; dineInPct: number; takeawayPct: number }
  paymentMethods: { cash: number; cashF: string; card: number; cardF: string; credit: number; creditF: string; cashPct: number; cardPct: number; creditPct: number }
  last7Days: Array<{ date: string; label: string; sales: number; salesF: string; orders: number }>
  last12Months: Array<{ month: string; label: string; sales: number; orders: number }>
  hourlyData: Array<{ hour: string; orders: number; sales: number }>
  dayOfWeekData: Array<{ day: string; orders: number; sales: number }>
  categorySales: Array<{ category: string; sales: number; orders: number }>
}

const FALLBACK: AnalyticsData = {
  todaySales: 0, todaySalesF: '₨ 0', todayOrders: 0,
  weekSales: 0, weekSalesF: '₨ 0', weekOrders: 0, weekGrowth: 0,
  monthSales: 0, monthSalesF: '₨ 0', monthOrders: 0, monthGrowth: 0,
  yearSales: 0, yearSalesF: '₨ 0', yearOrders: 0,
  avgOrder: 0, avgOrderF: '₨ 0', avgToday: 0, avgTodayF: '₨ 0',
  totalTips: 0, totalTipsF: '₨ 0', totalTax: 0, totalTaxF: '₨ 0', totalDiscount: 0, totalDiscountF: '₨ 0',
  totalOrders: 0, topItems: [], topCustomers: [],
  orderTypes: { dineIn: 0, takeaway: 0, dineInPct: 0, takeawayPct: 0 },
  paymentMethods: { cash: 0, cashF: '₨ 0', card: 0, cardF: '₨ 0', credit: 0, creditF: '₨ 0', cashPct: 0, cardPct: 0, creditPct: 0 },
  last7Days: [], last12Months: [], hourlyData: [], dayOfWeekData: [], categorySales: [],
}

export function AnalyticsView() {
  const [data, setData] = useState<AnalyticsData>(FALLBACK)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState('week')

  useEffect(() => {
    fetch('/api/analytics/sales', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { setData(d ?? FALLBACK); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="p-4 sm:p-6 space-y-4">{[1,2,3,4].map(i => <div key={i} className="h-32 bg-slate-200 rounded-xl animate-pulse" />)}</div>
  }

  const d = data
  const maxBarHeight = 160
  const maxSales = Math.max(...d.last7Days.map(x => x.sales), 1)
  const maxHourly = Math.max(...d.hourlyData.map(x => x.orders), 1)
  const maxMonthly = Math.max(...d.last12Months.map(x => x.sales), 1)
  const maxCatSales = Math.max(...d.categorySales.map(x => x.sales), 1)
  const maxDaySales = Math.max(...d.dayOfWeekData.map(x => x.sales), 1)

  // Colors matching the reference image theme
  const COLORS = {
    primary: '#ea580c',     // Orange
    secondary: '#9f1239',   // Maroon/Rose
    accent: '#f59e0b',      // Amber
    bg: '#fff7ed',          // Cream
    bgDark: '#fef3c7',      // Light amber
    text: '#1e293b',        // Dark slate
    textLight: '#64748b',   // Slate
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analytics Dashboard</h1>
          <p className="text-slate-600 mt-1 text-sm">Advanced sales insights, trends, and performance metrics — fully offline</p>
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="week">This Week</SelectItem>
            <SelectItem value="month">This Month</SelectItem>
            <SelectItem value="year">This Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KPICard icon={<DollarSign className="w-4 h-4" />} label="Today's Sales" value={d.todaySalesF} subtext={`${d.todayOrders} orders`} color={COLORS.primary} bgColor={COLORS.bg} />
        <KPICard icon={<ShoppingCart className="w-4 h-4" />} label="Week Sales" value={d.weekSalesF} subtext={`${d.weekOrders} orders`} growth={d.weekGrowth} color={COLORS.secondary} bgColor="#fff1f2" />
        <KPICard icon={<TrendingUp className="w-4 h-4" />} label="Month Sales" value={d.monthSalesF} subtext={`${d.monthOrders} orders`} growth={d.monthGrowth} color={COLORS.accent} bgColor={COLORS.bgDark} />
        <KPICard icon={<Star className="w-4 h-4" />} label="Avg Order" value={d.avgOrderF} subtext={`${d.totalOrders} total orders`} color="#7c3aed" bgColor="#f5f3ff" />
      </div>

      {/* Secondary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat icon={<DollarSign className="w-3 h-3" />} label="Year Sales" value={d.yearSalesF} color={COLORS.primary} />
        <MiniStat icon={<CreditCard className="w-3 h-3" />} label="Tax Collected" value={d.totalTaxF} color={COLORS.secondary} />
        <MiniStat icon={<Users className="w-3 h-3" />} label="Tips Earned" value={d.totalTipsF} color={COLORS.accent} />
        <MiniStat icon={<Utensils className="w-3 h-3" />} label="Discounts" value={d.totalDiscountF} color="#7c3aed" />
      </div>

      {/* Main Charts Row 1: 7-Day Trend + Payment Methods Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* 7-Day Sales Trend (Line/Bar chart) */}
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="w-4 h-4 text-orange-600" /> 7-Day Sales Trend</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-2 h-48 px-2">
              {d.last7Days.map((day, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="text-[10px] font-semibold text-slate-700 opacity-0 group-hover:opacity-100 transition">{day.salesF}</div>
                  <div className="w-full rounded-t-lg transition-all hover:opacity-80" style={{ height: `${Math.max(4, (day.sales / maxSales) * maxBarHeight)}px`, background: `linear-gradient(to top, ${COLORS.primary}, ${COLORS.accent})` }} />
                  <div className="text-[10px] text-slate-500 text-center">{day.label}</div>
                  <div className="text-[10px] font-semibold text-slate-700">{day.orders} ord</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Payment Methods Donut */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><CreditCard className="w-4 h-4 text-rose-700" /> Payment Methods</CardTitle></CardHeader>
          <CardContent className="flex flex-col items-center justify-center">
            <div className="relative w-40 h-40">
              <DonutChart segments={[
                { label: 'Cash', value: d.paymentMethods.cashPct, color: COLORS.primary },
                { label: 'Card', value: d.paymentMethods.cardPct, color: COLORS.secondary },
                { label: 'Credit', value: d.paymentMethods.creditPct, color: COLORS.accent },
              ]} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-2xl font-bold text-slate-900">{d.totalOrders}</div>
                <div className="text-xs text-slate-500">Total Orders</div>
              </div>
            </div>
            <div className="mt-3 space-y-1 w-full">
              <LegendRow color={COLORS.primary} label="Cash" value={`${d.paymentMethods.cashPct}%`} subtext={d.paymentMethods.cashF} />
              <LegendRow color={COLORS.secondary} label="Card" value={`${d.paymentMethods.cardPct}%`} subtext={d.paymentMethods.cardF} />
              <LegendRow color={COLORS.accent} label="Credit" value={`${d.paymentMethods.creditPct}%`} subtext={d.paymentMethods.creditF} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Charts Row 2: Order Types + Top Items + Peak Hours */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Order Type Donut */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Utensils className="w-4 h-4 text-orange-600" /> Order Types</CardTitle></CardHeader>
          <CardContent className="flex flex-col items-center">
            <div className="relative w-40 h-40">
              <DonutChart segments={[
                { label: 'Dine In', value: d.orderTypes.dineInPct, color: COLORS.primary },
                { label: 'Takeaway', value: d.orderTypes.takeawayPct, color: COLORS.secondary },
              ]} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-2xl font-bold text-slate-900">{d.orderTypes.dineIn + d.orderTypes.takeaway}</div>
                <div className="text-xs text-slate-500">Orders</div>
              </div>
            </div>
            <div className="mt-3 space-y-1 w-full">
              <LegendRow color={COLORS.primary} label="Dine In" value={`${d.orderTypes.dineInPct}%`} subtext={`${d.orderTypes.dineIn} orders`} />
              <LegendRow color={COLORS.secondary} label="Takeaway" value={`${d.orderTypes.takeawayPct}%`} subtext={`${d.orderTypes.takeaway} orders`} />
            </div>
          </CardContent>
        </Card>

        {/* Top Items */}
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><ChefHat className="w-4 h-4 text-rose-700" /> Top Selling Items</CardTitle></CardHeader>
          <CardContent>
            {d.topItems.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No sales data yet.</p> : (
              <div className="space-y-2">
                {d.topItems.slice(0, 8).map((item, i) => {
                  const maxRev = d.topItems[0]?.revenue || 1
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: i < 3 ? COLORS.primary : COLORS.textLight }}>{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center mb-0.5">
                          <span className="text-sm font-medium text-slate-800 truncate">{item.name}</span>
                          <span className="text-xs font-bold text-slate-900 ml-2">{item.revenueF}</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all" style={{ width: `${(item.revenue / maxRev) * 100}%`, background: `linear-gradient(to right, ${COLORS.primary}, ${COLORS.accent})` }} />
                        </div>
                      </div>
                      <span className="text-xs text-slate-500 whitespace-nowrap">{item.count} sold</span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Main Charts Row 3: Peak Hours Heatmap + Day of Week */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Peak Hours */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Clock className="w-4 h-4 text-orange-600" /> Peak Hours Analysis</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-0.5 h-32">
              {d.hourlyData.filter(h => h.orders > 0).length === 0 ? <p className="text-sm text-slate-500 text-center w-full">No hourly data yet.</p> :
                d.hourlyData.map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center group" title={`${h.hour}: ${h.orders} orders`}>
                    <div className="w-full rounded-t transition-all hover:opacity-80" style={{ height: `${Math.max(2, (h.orders / maxHourly) * 100)}px`, background: h.orders > 0 ? `linear-gradient(to top, ${COLORS.primary}, ${COLORS.accent})` : 'transparent' }} />
                    {i % 3 === 0 && <div className="text-[8px] text-slate-400 mt-1">{h.hour}</div>}
                  </div>
                ))
              }
            </div>
          </CardContent>
        </Card>

        {/* Day of Week */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="w-4 h-4 text-rose-700" /> Sales by Day of Week</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-2 h-32">
              {d.dayOfWeekData.map((day, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="text-[10px] font-semibold text-slate-700 opacity-0 group-hover:opacity-100 transition">{formatCurrency(day.sales)}</div>
                  <div className="w-full rounded-t-lg transition-all hover:opacity-80" style={{ height: `${Math.max(4, (day.sales / maxDaySales) * 100)}px`, background: `linear-gradient(to top, ${COLORS.secondary}, ${COLORS.primary})` }} />
                  <div className="text-xs text-slate-500">{day.day}</div>
                  <div className="text-[10px] font-semibold text-slate-700">{day.orders}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Charts Row 4: Monthly Trend + Category Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* 12-Month Trend */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="w-4 h-4 text-orange-600" /> 12-Month Sales Trend</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-1 h-40">
              {d.last12Months.map((m, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="text-[9px] font-semibold text-slate-700 opacity-0 group-hover:opacity-100 transition whitespace-nowrap">{formatCurrency(m.sales)}</div>
                  <div className="w-full rounded-t transition-all hover:opacity-80" style={{ height: `${Math.max(2, (m.sales / maxMonthly) * 120)}px`, background: i === d.last12Months.length - 1 ? COLORS.primary : `linear-gradient(to top, ${COLORS.secondary}aa, ${COLORS.primary}aa)` }} />
                  <div className="text-[9px] text-slate-500">{m.label}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Category Sales (Horizontal bars) */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Utensils className="w-4 h-4 text-rose-700" /> Sales by Menu Category</CardTitle></CardHeader>
          <CardContent>
            {d.categorySales.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No category data yet.</p> : (
              <div className="space-y-2">
                {d.categorySales.map((cat, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-700 w-24 truncate">{cat.category}</span>
                    <div className="flex-1 h-6 bg-slate-100 rounded overflow-hidden">
                      <div className="h-full rounded flex items-center justify-end pr-2 transition-all" style={{ width: `${(cat.sales / maxCatSales) * 100}%`, background: `linear-gradient(to right, ${COLORS.secondary}, ${COLORS.primary})` }}>
                        <span className="text-[10px] font-bold text-white">{formatCurrency(cat.sales)}</span>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 w-12 text-right">{cat.orders} ord</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Customers */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4 text-orange-600" /> Top Customers</CardTitle></CardHeader>
        <CardContent>
          {d.topCustomers.length === 0 ? <p className="text-sm text-slate-500 text-center py-4">No customer data yet.</p> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {d.topCustomers.map((c, i) => (
                <div key={i} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: i < 3 ? COLORS.primary : COLORS.textLight }}>{i + 1}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800 truncate">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.orders} orders · {c.spentF}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// === Helper Components ===

function KPICard({ icon, label, value, subtext, growth, color, bgColor }: { icon: React.ReactNode; label: string; value: string; subtext: string; growth?: number; color: string; bgColor: string }) {
  return (
    <Card className="border-0 shadow-sm" style={{ backgroundColor: bgColor }}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: color }}>{icon}</div>
          {growth !== undefined && (
            <Badge className={`text-xs ${growth >= 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
              {growth >= 0 ? <TrendingUp className="w-3 h-3 mr-0.5" /> : <TrendingDown className="w-3 h-3 mr-0.5" />}
              {Math.abs(growth)}%
            </Badge>
          )}
        </div>
        <div className="text-2xl font-bold text-slate-900">{value}</div>
        <div className="text-xs text-slate-600 mt-0.5">{label}</div>
        <div className="text-xs text-slate-400 mt-0.5">{subtext}</div>
      </CardContent>
    </Card>
  )
}

function MiniStat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <Card className="border border-slate-200">
      <CardContent className="p-3 flex items-center gap-2">
        <div className="w-7 h-7 rounded flex items-center justify-center text-white" style={{ backgroundColor: color }}>{icon}</div>
        <div>
          <div className="text-sm font-bold text-slate-900">{value}</div>
          <div className="text-[10px] text-slate-500">{label}</div>
        </div>
      </CardContent>
    </Card>
  )
}

function DonutChart({ segments }: { segments: Array<{ label: string; value: number; color: string }> }) {
  const total = segments.reduce((s, seg) => s + seg.value, 0) || 1
  let offset = 0
  const radius = 60
  const circumference = 2 * Math.PI * radius

  return (
    <svg viewBox="0 0 160 160" className="w-full h-full">
      <circle cx="80" cy="80" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="20" />
      {segments.map((seg, i) => {
        const dash = (seg.value / total) * circumference
        const el = (
          <circle key={i} cx="80" cy="80" r={radius} fill="none" stroke={seg.color} strokeWidth="20"
            strokeDasharray={`${dash} ${circumference - dash}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 80 80)"
            style={{ transition: 'stroke-dasharray 0.5s ease' }}
          />
        )
        offset += dash
        return el
      })}
    </svg>
  )
}

function LegendRow({ color, label, value, subtext }: { color: string; label: string; value: string; subtext: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="flex items-center gap-2">
        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-slate-700">{label}</span>
      </div>
      <div className="text-right">
        <span className="font-semibold text-slate-900">{value}</span>
        <span className="text-xs text-slate-400 ml-1">{subtext}</span>
      </div>
    </div>
  )
}
