import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

function fmt(paisa: number): string {
  return '₨ ' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(paisa / 100))
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const type = searchParams.get('type') ?? 'sales-summary'
  const fromStr = searchParams.get('from')
  const toStr = searchParams.get('to')
  const now = new Date()
  const from = fromStr ? new Date(fromStr) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = toStr ? new Date(toStr) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
  const dateRange = { gte: from, lte: to }

  let summary: Array<{ label: string; value: string }> = []
  let rows: Array<Record<string, unknown>> = []

  try {
    if (type === 'sales-summary') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'paid', deletedAt: null }, select: { total: true, tax: true, discount: true, tip: true, orderType: true } })
      const totalSales = orders.reduce((s, o) => s + o.total, 0)
      const avgOrder = orders.length > 0 ? Math.round(totalSales / orders.length) : 0
      summary = [
        { label: 'Total Sales', value: fmt(totalSales) },
        { label: 'Orders', value: String(orders.length) },
        { label: 'Avg Order', value: fmt(avgOrder) },
        { label: 'Tax', value: fmt(orders.reduce((s, o) => s + o.tax, 0)) },
        { label: 'Tips', value: fmt(orders.reduce((s, o) => s + o.tip, 0)) },
        { label: 'Dine-In', value: String(orders.filter(o => o.orderType === 'dine_in').length) },
        { label: 'Takeaway', value: String(orders.filter(o => o.orderType === 'takeaway').length) },
      ]
      rows = [{ period: from.toISOString().slice(0,10) + ' to ' + to.toISOString().slice(0,10), totalSales: fmt(totalSales), orders: orders.length, avgOrder: fmt(avgOrder) }]
    }
    else if (type === 'sales-by-item') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'paid', deletedAt: null }, include: { items: true } })
      const itemMap: Record<string, { name: string; qty: number; revenue: number }> = {}
      for (const o of orders) for (const it of o.items) { if (!itemMap[it.itemId]) itemMap[it.itemId] = { name: it.itemName, qty: 0, revenue: 0 }; itemMap[it.itemId].qty += it.quantity; itemMap[it.itemId].revenue += it.itemPrice * it.quantity }
      rows = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue).map((r, i) => ({ rank: i + 1, item: r.name, quantity: r.qty, revenue: fmt(r.revenue) }))
      summary = [{ label: 'Unique Items', value: String(rows.length) }]
    }
    else if (type === 'sales-by-category') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'paid', deletedAt: null }, include: { items: { include: { menuItem: { include: { category: true } } } } } })
      const catMap: Record<string, number> = {}
      for (const o of orders) for (const it of o.items) { const cat = it.menuItem?.category?.name ?? 'Unknown'; catMap[cat] = (catMap[cat] ?? 0) + it.itemPrice * it.quantity }
      rows = Object.entries(catMap).sort(([, a], [, b]) => b - a).map(([name, rev]) => ({ category: name, revenue: fmt(rev) }))
      summary = [{ label: 'Categories', value: String(rows.length) }]
    }
    else if (type === 'sales-by-hour' || type === 'peak-hours') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'paid', deletedAt: null }, select: { total: true, createdAt: true } })
      const hourMap: Record<number, { count: number; revenue: number }> = {}
      for (let h = 0; h < 24; h++) hourMap[h] = { count: 0, revenue: 0 }
      for (const o of orders) { const h = new Date(o.createdAt).getHours(); hourMap[h].count++; hourMap[h].revenue += o.total }
      rows = Object.entries(hourMap).map(([h, d]) => ({ hour: h + ':00', orders: d.count, revenue: fmt(d.revenue) }))
      const peak = Object.entries(hourMap).sort(([, a], [, b]) => b.count - a.count)[0]
      summary = [{ label: 'Peak Hour', value: peak ? peak[0] + ':00' : 'N/A' }, { label: 'Orders', value: String(orders.length) }]
    }
    else if (type === 'cancelled-orders') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'cancelled', deletedAt: null }, include: { items: true }, orderBy: { createdAt: 'desc' } })
      rows = orders.map(o => ({ number: o.number, date: new Date(o.createdAt).toLocaleString(), reason: o.voidReason ?? 'N/A', total: fmt(o.total), items: o.items.length }))
      summary = [{ label: 'Cancelled', value: String(orders.length) }, { label: 'Lost Revenue', value: fmt(orders.reduce((s, o) => s + o.total, 0)) }]
    }
    else if (type === 'stock-levels' || type === 'inventory-valuation') {
      const items = await db.inventoryItem.findMany({ where: { deletedAt: null } })
      const totalValue = items.reduce((s, i) => s + i.quantity * i.costPerUnit, 0)
      rows = items.map(i => ({ name: i.name, quantity: i.quantity + ' ' + i.unit, costPerUnit: fmt(i.costPerUnit), totalValue: fmt(i.quantity * i.costPerUnit), status: i.quantity <= i.minQuantity ? 'LOW' : 'OK' }))
      summary = [{ label: 'Items', value: String(items.length) }, { label: 'Total Value', value: fmt(totalValue) }, { label: 'Low Stock', value: String(items.filter(i => i.quantity <= i.minQuantity).length) }]
    }
    else if (type === 'stock-movement') {
      const movements = await db.stockMovement.findMany({ where: { createdAt: dateRange }, include: { item: { select: { name: true, unit: true } } }, orderBy: { createdAt: 'desc' }, take: 500 })
      rows = movements.map(m => ({ date: new Date(m.createdAt).toLocaleString(), item: m.item.name, type: m.type, quantity: m.quantity + ' ' + m.item.unit, reason: m.reason ?? '' }))
      summary = [{ label: 'Movements', value: String(movements.length) }]
    }
    else if (type === 'waste-report') {
      const waste = await db.wasteEntry.findMany({ where: { createdAt: dateRange }, include: { item: { select: { name: true, unit: true } } }, orderBy: { createdAt: 'desc' } })
      rows = waste.map(w => ({ date: new Date(w.createdAt).toLocaleString(), item: w.item.name, quantity: w.quantity + ' ' + w.item.unit, reason: w.reasonCode, costLoss: fmt(w.costLoss) }))
      summary = [{ label: 'Entries', value: String(waste.length) }, { label: 'Total Loss', value: fmt(waste.reduce((s, w) => s + w.costLoss, 0)) }]
    }
    else if (type === 'profit-loss') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'paid', deletedAt: null }, select: { subtotal: true, tax: true, discount: true, total: true } })
      const expenses = await db.expense.findMany({ where: { date: dateRange }, select: { amount: true, type: true } })
      const revenue = orders.reduce((s, o) => s + o.subtotal, 0)
      const totalExpenses = expenses.filter(e => e.amount > 0).reduce((s, e) => s + e.amount, 0)
      const profit = revenue - totalExpenses
      rows = [{ revenue: fmt(revenue), expenses: fmt(totalExpenses), netProfit: fmt(profit), margin: (revenue > 0 ? Math.round((profit / revenue) * 100) : 0) + '%' }]
      summary = [{ label: 'Revenue', value: fmt(revenue) }, { label: 'Expenses', value: fmt(totalExpenses) }, { label: 'Net Profit', value: fmt(profit) }]
    }
    else if (type === 'expenses') {
      const expenses = await db.expense.findMany({ where: { date: dateRange }, orderBy: { date: 'desc' }, take: 500 })
      rows = expenses.map(e => ({ date: new Date(e.date).toLocaleString(), category: e.category, type: e.type, amount: fmt(e.amount), note: e.note ?? '', method: e.paymentMethod }))
      summary = [{ label: 'Total', value: fmt(expenses.reduce((s, e) => s + e.amount, 0)) }, { label: 'Count', value: String(expenses.length) }]
    }
    else if (type === 'vendor-payables') {
      const bills = await db.vendorBill.findMany({ where: { status: { in: ['unpaid', 'partial'] } }, include: { vendor: { select: { name: true } } }, orderBy: { dueDate: 'asc' } })
      rows = bills.map(b => ({ vendor: b.vendor.name, billNo: b.number, amount: fmt(b.amount), paid: fmt(b.paid), balance: fmt(b.amount - b.paid), dueDate: b.dueDate ? new Date(b.dueDate).toLocaleDateString() : 'N/A', status: b.status }))
      summary = [{ label: 'Bills', value: String(bills.length) }, { label: 'Total Payable', value: fmt(bills.reduce((s, b) => s + (b.amount - b.paid), 0)) }]
    }
    else if (type === 'tax-summary') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, status: 'paid', deletedAt: null }, select: { tax: true, subtotal: true } })
      const expenses = await db.expense.findMany({ where: { date: dateRange, type: 'business' }, select: { amount: true } })
      const outputTax = orders.reduce((s, o) => s + o.tax, 0)
      const inputTax = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 0.05)
      rows = [{ outputTax: fmt(outputTax), inputTax: fmt(inputTax), netPayable: fmt(outputTax - inputTax) }]
      summary = [{ label: 'Output Tax', value: fmt(outputTax) }, { label: 'Input Tax', value: fmt(inputTax) }, { label: 'Net Payable', value: fmt(outputTax - inputTax) }]
    }
    else if (type === 'petty-cash') {
      const entries = await db.pettyCash.findMany({ where: { date: dateRange }, orderBy: { date: 'desc' } })
      rows = entries.map(e => ({ date: new Date(e.date).toLocaleString(), type: e.type, amount: fmt(e.amount), description: e.description ?? '', voucherNo: e.voucherNo ?? '' }))
      summary = [{ label: 'Balance', value: fmt(entries.reduce((s, e) => s + (e.type === 'voucher' ? -e.amount : e.amount), 0)) }]
    }
    else if (type === 'daily-cash') {
      const records = await db.dailyCash.findMany({ where: { date: dateRange }, orderBy: { date: 'desc' } })
      rows = records.map(c => ({ date: new Date(c.date).toLocaleDateString(), opening: fmt(c.openingCash), sales: fmt(c.cashSales), expenses: fmt(c.cashExpenses), expected: fmt(c.expectedCash), counted: c.countedCash ? fmt(c.countedCash) : 'N/A', difference: c.difference !== null ? fmt(c.difference) : 'N/A', status: c.closedAt ? 'Closed' : 'Open' }))
      summary = [{ label: 'Records', value: String(records.length) }]
    }
    else if (type === 'attendance-summary') {
      const attendance = await db.attendance.findMany({ where: { date: dateRange }, include: { employee: { select: { name: true, role: true } } }, orderBy: { date: 'desc' } })
      rows = attendance.map(a => ({ date: new Date(a.date).toLocaleDateString(), employee: a.employee.name, role: a.employee.role, status: a.status, checkIn: a.checkIn ? new Date(a.checkIn).toLocaleTimeString() : 'N/A', checkOut: a.checkOut ? new Date(a.checkOut).toLocaleTimeString() : 'N/A' }))
      summary = [{ label: 'Records', value: String(attendance.length) }, { label: 'Present', value: String(attendance.filter(a => a.status === 'present').length) }, { label: 'Absent', value: String(attendance.filter(a => a.status === 'absent').length) }]
    }
    else if (type === 'payroll') {
      const salaries = await db.salaryRecord.findMany({ include: { employee: { select: { name: true, role: true } } }, orderBy: { month: 'desc' } })
      rows = salaries.map(s => ({ month: s.month, employee: s.employee.name, role: s.employee.role, basic: fmt(s.basic), bonus: fmt(s.bonus), overtime: fmt(s.overtime), deductions: fmt(s.deductions), net: fmt(s.net), status: s.status }))
      summary = [{ label: 'Total Paid', value: fmt(salaries.filter(s => s.status === 'paid').reduce((s, r) => s + r.net, 0)) }]
    }
    else if (type === 'staff-cost' || type === 'tip-distribution') {
      const wages = await db.staffWage.findMany({ where: { date: dateRange }, include: { employee: { select: { name: true } } } })
      const salaries = await db.salaryRecord.findMany({ where: { status: 'paid' }, include: { employee: { select: { name: true } } } })
      const tips = await db.tipDistribution.findMany({ where: { paidOut: true }, include: { employee: { select: { name: true } } } })
      const empMap: Record<string, { name: string; wages: number; salary: number; tips: number }> = {}
      for (const w of wages) { if (!empMap[w.employeeId]) empMap[w.employeeId] = { name: w.employee.name, wages: 0, salary: 0, tips: 0 }; empMap[w.employeeId].wages += w.amount }
      for (const s of salaries) { if (!empMap[s.employeeId]) empMap[s.employeeId] = { name: s.employee.name, wages: 0, salary: 0, tips: 0 }; empMap[s.employeeId].salary += s.net }
      for (const t of tips) { if (!empMap[t.employeeId]) empMap[t.employeeId] = { name: t.employee.name, wages: 0, salary: 0, tips: 0 }; empMap[t.employeeId].tips += t.amount }
      rows = Object.values(empMap).map(e => ({ employee: e.name, wages: fmt(e.wages), salary: fmt(e.salary), tips: fmt(e.tips), total: fmt(e.wages + e.salary + e.tips) }))
      summary = [{ label: 'Staff Count', value: String(rows.length) }]
    }
    else if (type === 'customer-stats') {
      const customers = await db.customer.findMany({ where: { deletedAt: null }, include: { orders: { where: { status: 'paid' }, select: { total: true } } } })
      rows = customers.map(c => ({ name: c.name, phone: c.phone ?? '', tier: c.loyaltyTier, points: c.loyaltyPoints, orders: c.orders.length, totalSpent: fmt(c.orders.reduce((s, o) => s + o.total, 0)) })).sort((a, b) => b.orders - a.orders)
      summary = [{ label: 'Customers', value: String(customers.length) }]
    }
    else if (type === 'loyalty-summary') {
      const customers = await db.customer.findMany({ where: { deletedAt: null }, select: { loyaltyPoints: true, loyaltyTier: true } })
      const tierMap: Record<string, { count: number; points: number }> = {}
      for (const c of customers) { if (!tierMap[c.loyaltyTier]) tierMap[c.loyaltyTier] = { count: 0, points: 0 }; tierMap[c.loyaltyTier].count++; tierMap[c.loyaltyTier].points += c.loyaltyPoints }
      rows = Object.entries(tierMap).map(([tier, d]) => ({ tier, customers: d.count, totalPoints: d.points }))
      summary = [{ label: 'Total Points', value: String(customers.reduce((s, c) => s + c.loyaltyPoints, 0)) }]
    }
    else if (type === 'feedback-report') {
      const feedback = await db.customerFeedback.findMany({ include: { customer: { select: { name: true } } }, orderBy: { createdAt: 'desc' } })
      rows = feedback.map(f => ({ date: new Date(f.createdAt).toLocaleString(), customer: f.customer.name, rating: f.rating + '/5', category: f.category, comments: f.comments ?? '', resolved: f.resolvedAt ? 'Yes' : 'No' }))
      const avgRating = feedback.length > 0 ? (feedback.reduce((s, f) => s + f.rating, 0) / feedback.length).toFixed(1) : 'N/A'
      summary = [{ label: 'Count', value: String(feedback.length) }, { label: 'Avg Rating', value: avgRating + '/5' }]
    }
    else if (type === 'manager-daily' || type === 'table-turn-time' || type === 'kitchen-performance') {
      const orders = await db.order.findMany({ where: { createdAt: dateRange, deletedAt: null }, include: { items: true } })
      const paidOrders = orders.filter(o => o.status === 'paid')
      const totalSales = paidOrders.reduce((s, o) => s + o.total, 0)
      const covers = paidOrders.reduce((s, o) => s + o.items.reduce((ss, i) => ss + i.quantity, 0), 0)
      const expenses = await db.expense.findMany({ where: { date: dateRange }, select: { amount: true } })
      const laborCost = expenses.filter(e => e.amount > 0).reduce((s, e) => s + e.amount, 0)
      const laborPct = totalSales > 0 ? Math.round((laborCost / totalSales) * 100) : 0
      rows = [{ date: new Date().toLocaleDateString(), sales: fmt(totalSales), covers, avgOrder: fmt(paidOrders.length > 0 ? Math.round(totalSales / paidOrders.length) : 0), laborCost: fmt(laborCost), laborPct: laborPct + '%', orders: paidOrders.length }]
      summary = [{ label: 'Sales', value: fmt(totalSales) }, { label: 'Covers', value: String(covers) }, { label: 'Labor %', value: laborPct + '%' }]
    }
    else {
      rows = []
      summary = [{ label: 'Error', value: 'Unknown report type: ' + type }]
    }
  } catch (err) {
    console.error('Report error:', err)
    summary = [{ label: 'Error', value: 'Failed to generate report' }]
    rows = []
  }

  return NextResponse.json({ type, summary, rows })
}
