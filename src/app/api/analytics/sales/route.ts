import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

function fmt(paisa: number): string {
  return '₨ ' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(paisa / 100))
}

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Please login first.' }, { status: 401 })

  const now = new Date()
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0)
  const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 7)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const yearStart = new Date(now.getFullYear(), 0, 1)

  const paidOrders = await db.order.findMany({
    where: { status: 'paid', deletedAt: null },
    select: { id: true, total: true, subtotal: true, tax: true, discount: true, tip: true, createdAt: true, orderType: true, paymentMethod: true, tableId: true, customerId: true, items: { select: { itemName: true, itemPrice: true, quantity: true, itemId: true } } },
  })

  const todayOrders = paidOrders.filter(o => o.createdAt >= todayStart)
  const weekOrders = paidOrders.filter(o => o.createdAt >= weekStart)
  const monthOrders = paidOrders.filter(o => o.createdAt >= monthStart)
  const yearOrders = paidOrders.filter(o => o.createdAt >= yearStart)

  const todaySales = todayOrders.reduce((s, o) => s + o.total, 0)
  const weekSales = weekOrders.reduce((s, o) => s + o.total, 0)
  const monthSales = monthOrders.reduce((s, o) => s + o.total, 0)
  const yearSales = yearOrders.reduce((s, o) => s + o.total, 0)

  const avgOrder = monthOrders.length > 0 ? Math.round(monthSales / monthOrders.length) : 0
  const avgToday = todayOrders.length > 0 ? Math.round(todaySales / todayOrders.length) : 0

  // Top items
  const itemCounts: Record<string, { name: string; count: number; revenue: number }> = {}
  for (const o of paidOrders) for (const it of o.items) { if (!itemCounts[it.itemName]) itemCounts[it.itemName] = { name: it.itemName, count: 0, revenue: 0 }; itemCounts[it.itemName].count += it.quantity; itemCounts[it.itemName].revenue += it.itemPrice * it.quantity }
  const topItems = Object.values(itemCounts).sort((a, b) => b.revenue - a.revenue).slice(0, 10).map(r => ({ ...r, revenueF: fmt(r.revenue) }))

  // Order types
  const dineIn = paidOrders.filter(o => o.orderType === 'dine_in').length
  const takeaway = paidOrders.filter(o => o.orderType === 'takeaway').length

  // Payment methods
  const cashOrders = paidOrders.filter(o => o.paymentMethod === 'cash')
  const cardOrders = paidOrders.filter(o => o.paymentMethod === 'card')
  const creditOrders = paidOrders.filter(o => o.paymentMethod === 'credit')
  const cashSales = cashOrders.reduce((s, o) => s + o.total, 0)
  const cardSales = cardOrders.reduce((s, o) => s + o.total, 0)
  const creditSales = creditOrders.reduce((s, o) => s + o.total, 0)

  // Last 7 days trend
  const last7Days: Array<{ date: string; label: string; sales: number; salesF: string; orders: number }> = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0, 0, 0, 0)
    const e = new Date(d); e.setHours(23, 59, 59, 999)
    const dayOrders = paidOrders.filter(o => o.createdAt >= d && o.createdAt <= e)
    const daySales = dayOrders.reduce((s, o) => s + o.total, 0)
    last7Days.push({ date: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }), sales: daySales, salesF: fmt(daySales), orders: dayOrders.length })
  }

  // Last 12 months trend
  const last12Months: Array<{ month: string; label: string; sales: number; orders: number }> = []
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59)
    const mOrders = paidOrders.filter(o => o.createdAt >= d && o.createdAt <= e)
    const mSales = mOrders.reduce((s, o) => s + o.total, 0)
    last12Months.push({ month: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en-US', { month: 'short' }), sales: mSales, orders: mOrders.length })
  }

  // Hourly distribution (peak hours)
  const hourlyData: Array<{ hour: string; orders: number; sales: number }> = []
  for (let h = 0; h < 24; h++) {
    const hOrders = paidOrders.filter(o => new Date(o.createdAt).getHours() === h)
    hourlyData.push({ hour: `${h}:00`, orders: hOrders.length, sales: hOrders.reduce((s, o) => s + o.total, 0) })
  }

  // Day of week distribution
  const dayOfWeekData: Array<{ day: string; orders: number; sales: number }> = []
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  for (let d = 0; d < 7; d++) {
    const dOrders = paidOrders.filter(o => new Date(o.createdAt).getDay() === d)
    dayOfWeekData.push({ day: dayNames[d], orders: dOrders.length, sales: dOrders.reduce((s, o) => s + o.total, 0) })
  }

  // Sales by category
  const categories = await db.menuCategory.findMany({ where: { deletedAt: null }, include: { items: { select: { id: true } } } })
  const categorySales: Array<{ category: string; sales: number; orders: number }> = []
  for (const cat of categories) {
    const catItemIds = new Set(cat.items.map(i => i.id))
    const catOrders = paidOrders.filter(o => o.items.some(it => catItemIds.has(it.itemId)))
    const catSales = catOrders.reduce((s, o) => s + o.items.filter(it => catItemIds.has(it.itemId)).reduce((ss, it) => ss + it.itemPrice * it.quantity, 0), 0)
    if (catSales > 0) categorySales.push({ category: cat.name, sales: catSales, orders: catOrders.length })
  }
  categorySales.sort((a, b) => b.sales - a.sales)

  // Top customers
  const customerMap: Record<string, { name: string; orders: number; spent: number }> = {}
  for (const o of paidOrders) {
    if (o.customerId) {
      if (!customerMap[o.customerId]) customerMap[o.customerId] = { name: 'Unknown', orders: 0, spent: 0 }
      customerMap[o.customerId].orders++
      customerMap[o.customerId].spent += o.total
    }
  }
  const customers = await db.customer.findMany({ where: { deletedAt: null }, select: { id: true, name: true } })
  const custMap = new Map(customers.map(c => [c.id, c.name]))
  for (const [id, data] of Object.entries(customerMap)) { data.name = custMap.get(id) ?? 'Unknown' }
  const topCustomers = Object.values(customerMap).sort((a, b) => b.spent - a.spent).slice(0, 8).map(c => ({ ...c, spentF: fmt(c.spent) }))

  // Tips total
  const totalTips = paidOrders.reduce((s, o) => s + o.tip, 0)
  const totalTax = paidOrders.reduce((s, o) => s + o.tax, 0)
  const totalDiscount = paidOrders.reduce((s, o) => s + o.discount, 0)

  // Growth calculations
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59)
  const prevMonthOrders = paidOrders.filter(o => o.createdAt >= prevMonthStart && o.createdAt <= prevMonthEnd)
  const prevMonthSales = prevMonthOrders.reduce((s, o) => s + o.total, 0)
  const monthGrowth = prevMonthSales > 0 ? Math.round(((monthSales - prevMonthSales) / prevMonthSales) * 100) : 0

  const prevWeekStart = new Date(); prevWeekStart.setDate(prevWeekStart.getDate() - 14)
  const prevWeekEnd = new Date(); prevWeekEnd.setDate(prevWeekEnd.getDate() - 7)
  const prevWeekOrders = paidOrders.filter(o => o.createdAt >= prevWeekStart && o.createdAt <= prevWeekEnd)
  const prevWeekSales = prevWeekOrders.reduce((s, o) => s + o.total, 0)
  const weekGrowth = prevWeekSales > 0 ? Math.round(((weekSales - prevWeekSales) / prevWeekSales) * 100) : 0

  return NextResponse.json({
    todaySales, todaySalesF: fmt(todaySales), todayOrders: todayOrders.length,
    weekSales, weekSalesF: fmt(weekSales), weekOrders: weekOrders.length, weekGrowth,
    monthSales, monthSalesF: fmt(monthSales), monthOrders: monthOrders.length, monthGrowth,
    yearSales, yearSalesF: fmt(yearSales), yearOrders: yearOrders.length,
    avgOrder, avgOrderF: fmt(avgOrder), avgToday, avgTodayF: fmt(avgToday),
    totalTips, totalTipsF: fmt(totalTips),
    totalTax, totalTaxF: fmt(totalTax),
    totalDiscount, totalDiscountF: fmt(totalDiscount),
    totalOrders: paidOrders.length,
    topItems, topCustomers,
    orderTypes: { dineIn, takeaway, dineInPct: paidOrders.length > 0 ? Math.round((dineIn / paidOrders.length) * 100) : 0, takeawayPct: paidOrders.length > 0 ? Math.round((takeaway / paidOrders.length) * 100) : 0 },
    paymentMethods: { cash: cashOrders.length, cashF: fmt(cashSales), card: cardOrders.length, cardF: fmt(cardSales), credit: creditOrders.length, creditF: fmt(creditSales), cashPct: paidOrders.length > 0 ? Math.round((cashOrders.length / paidOrders.length) * 100) : 0, cardPct: paidOrders.length > 0 ? Math.round((cardOrders.length / paidOrders.length) * 100) : 0, creditPct: paidOrders.length > 0 ? Math.round((creditOrders.length / paidOrders.length) * 100) : 0 },
    last7Days, last12Months, hourlyData, dayOfWeekData, categorySales,
  })
}
