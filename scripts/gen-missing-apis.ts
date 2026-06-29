// Generate all missing API routes
import { writeFileSync, mkdirSync } from 'fs'

const routes: Record<string, string> = {
  // REPORTS — the critical one
  'src/app/api/reports/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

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
  const dateWhere = { createdAt: { gte: from, lte: to } }

  let summary: Array<{ label: string; value: string }> = []
  let rows: Array<Record<string, unknown>> = []

  if (type === 'sales-summary') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'paid', deletedAt: null }, select: { total: true, subtotal: true, tax: true, discount: true, tip: true, orderType: true, createdAt: true } })
    const totalSales = orders.reduce((s, o) => s + o.total, 0)
    const totalTax = orders.reduce((s, o) => s + o.tax, 0)
    const totalDiscount = orders.reduce((s, o) => s + o.discount, 0)
    const totalTips = orders.reduce((s, o) => s + o.tip, 0)
    const avgOrder = orders.length > 0 ? Math.round(totalSales / orders.length) : 0
    const dineIn = orders.filter(o => o.orderType === 'dine_in').length
    const takeaway = orders.filter(o => o.orderType === 'takeaway').length
    summary = [
      { label: 'Total Sales', value: formatCurrency(totalSales) },
      { label: 'Orders', value: String(orders.length) },
      { label: 'Avg Order', value: formatCurrency(avgOrder) },
      { label: 'Tax Collected', value: formatCurrency(totalTax) },
      { label: 'Discounts Given', value: formatCurrency(totalDiscount) },
      { label: 'Tips', value: formatCurrency(totalTips) },
      { label: 'Dine-In', value: String(dineIn) },
      { label: 'Takeaway', value: String(takeaway) },
    ]
    rows = [{ period: \`\${from.toISOString().slice(0,10)} to \${to.toISOString().slice(0,10)}\`, totalSales: formatCurrency(totalSales), orders: orders.length, avgOrder: formatCurrency(avgOrder), tax: formatCurrency(totalTax), tips: formatCurrency(totalTips) }]
  }

  else if (type === 'sales-by-item') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'paid', deletedAt: null }, include: { items: true } })
    const itemMap: Record<string, { name: string; qty: number; revenue: number }> = {}
    for (const o of orders) for (const it of o.items) { if (!itemMap[it.itemId]) itemMap[it.itemId] = { name: it.itemName, qty: 0, revenue: 0 }; itemMap[it.itemId].qty += it.quantity; itemMap[it.itemId].revenue += it.itemPrice * it.quantity }
    rows = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue).map((r, i) => ({ rank: i + 1, item: r.name, quantity: r.qty, revenue: formatCurrency(r.revenue) }))
    summary = [{ label: 'Items Sold', value: String(rows.reduce((s, r) => s + Number(r.quantity), 0)) }, { label: 'Total Revenue', value: formatCurrency(rows.reduce((s, r) => s + (r.revenue ? 0 : 0), 0)) }, { label: 'Unique Items', value: String(rows.length) }]
  }

  else if (type === 'sales-by-category') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'paid', deletedAt: null }, include: { items: { include: { menuItem: { include: { category: true } } } } } })
    const catMap: Record<string, number> = {}
    for (const o of orders) for (const it of o.items) { const cat = it.menuItem?.category?.name ?? 'Unknown'; catMap[cat] = (catMap[cat] ?? 0) + it.itemPrice * it.quantity }
    rows = Object.entries(catMap).sort(([, a], [, b]) => b - a).map(([name, rev]) => ({ category: name, revenue: formatCurrency(rev) }))
    summary = [{ label: 'Categories', value: String(rows.length) }, { label: 'Total', value: formatCurrency(Object.values(catMap).reduce((s, v) => s + v, 0)) }]
  }

  else if (type === 'sales-by-hour' || type === 'peak-hours') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'paid', deletedAt: null }, select: { total: true, createdAt: true } })
    const hourMap: Record<number, { count: number; revenue: number }> = {}
    for (let h = 0; h < 24; h++) hourMap[h] = { count: 0, revenue: 0 }
    for (const o of orders) { const h = new Date(o.createdAt).getHours(); hourMap[h].count++; hourMap[h].revenue += o.total }
    rows = Object.entries(hourMap).map(([h, d]) => ({ hour: \`\${h}:00\`, orders: d.count, revenue: formatCurrency(d.revenue) }))
    const peak = Object.entries(hourMap).sort(([, a], [, b]) => b.count - a.count)[0]
    summary = [{ label: 'Peak Hour', value: peak ? \`\${peak[0]}:00\` : 'N/A' }, { label: 'Total Orders', value: String(orders.length) }]
  }

  else if (type === 'cancelled-orders') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'cancelled', deletedAt: null }, include: { items: true }, orderBy: { createdAt: 'desc' } })
    rows = orders.map(o => ({ number: o.number, date: new Date(o.createdAt).toLocaleString(), reason: o.voidReason ?? 'N/A', total: formatCurrency(o.total), items: o.items.length }))
    summary = [{ label: 'Cancelled', value: String(orders.length) }, { label: 'Lost Revenue', value: formatCurrency(orders.reduce((s, o) => s + o.total, 0)) }]
  }

  else if (type === 'stock-levels' || type === 'inventory-valuation') {
    const items = await db.inventoryItem.findMany({ where: { deletedAt: null } })
    const totalValue = items.reduce((s, i) => s + i.quantity * i.costPerUnit, 0)
    rows = items.map(i => ({ name: i.name, quantity: \`\${i.quantity} ${i.unit}\`, costPerUnit: formatCurrency(i.costPerUnit), totalValue: formatCurrency(i.quantity * i.costPerUnit), minQty: \`\${i.minQuantity} ${i.unit}\`, status: i.quantity <= i.minQuantity ? 'LOW' : 'OK' }))
    summary = [{ label: 'Total Items', value: String(items.length) }, { label: 'Total Value', value: formatCurrency(totalValue) }, { label: 'Low Stock', value: String(items.filter(i => i.quantity <= i.minQuantity).length) }]
  }

  else if (type === 'stock-movement') {
    const movements = await db.stockMovement.findMany({ where: { createdAt: dateWhere }, include: { item: { select: { name: true, unit: true } } }, orderBy: { createdAt: 'desc' }, take: 500 })
    rows = movements.map(m => ({ date: new Date(m.createdAt).toLocaleString(), item: m.item.name, type: m.type, quantity: \`\${m.quantity} ${m.item.unit}\`, reason: m.reason ?? '' }))
    summary = [{ label: 'Movements', value: String(movements.length) }]
  }

  else if (type === 'waste-report') {
    const waste = await db.wasteEntry.findMany({ where: { createdAt: dateWhere }, include: { item: { select: { name: true, unit: true } } }, orderBy: { createdAt: 'desc' } })
    rows = waste.map(w => ({ date: new Date(w.createdAt).toLocaleString(), item: w.item.name, quantity: \`\${w.quantity} ${w.item.unit}\`, reason: w.reasonCode, costLoss: formatCurrency(w.costLoss) }))
    const totalLoss = waste.reduce((s, w) => s + w.costLoss, 0)
    summary = [{ label: 'Waste Entries', value: String(waste.length) }, { label: 'Total Loss', value: formatCurrency(totalLoss) }]
  }

  else if (type === 'profit-loss') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'paid', deletedAt: null }, select: { subtotal: true, tax: true, discount: true, total: true } })
    const expenses = await db.expense.findMany({ where: { date: dateWhere }, select: { amount: true, type: true, category: true } })
    const revenue = orders.reduce((s, o) => s + o.subtotal, 0)
    const totalExpenses = expenses.filter(e => e.amount > 0).reduce((s, e) => s + e.amount, 0)
    const refunds = expenses.filter(e => e.type === 'refund').reduce((s, e) => s + Math.abs(e.amount), 0)
    const profit = revenue - totalExpenses
    rows = [{ revenue: formatCurrency(revenue), expenses: formatCurrency(totalExpenses), refunds: formatCurrency(refunds), netProfit: formatCurrency(profit), margin: \`\${revenue > 0 ? Math.round((profit / revenue) * 100) : 0}%\` }]
    summary = [{ label: 'Revenue', value: formatCurrency(revenue) }, { label: 'Expenses', value: formatCurrency(totalExpenses) }, { label: 'Net Profit', value: formatCurrency(profit) }]
  }

  else if (type === 'expenses') {
    const expenses = await db.expense.findMany({ where: { date: dateWhere }, orderBy: { date: 'desc' }, take: 500 })
    rows = expenses.map(e => ({ date: new Date(e.date).toLocaleString(), category: e.category, type: e.type, amount: formatCurrency(e.amount), note: e.note ?? '', method: e.paymentMethod }))
    summary = [{ label: 'Total', value: formatCurrency(expenses.reduce((s, e) => s + e.amount, 0)) }, { label: 'Count', value: String(expenses.length) }]
  }

  else if (type === 'vendor-payables') {
    const bills = await db.vendorBill.findMany({ where: { status: { in: ['unpaid', 'partial'] } }, include: { vendor: { select: { name: true } } }, orderBy: { dueDate: 'asc' } })
    rows = bills.map(b => ({ vendor: b.vendor.name, billNo: b.number, amount: formatCurrency(b.amount), paid: formatCurrency(b.paid), balance: formatCurrency(b.amount - b.paid), dueDate: b.dueDate ? new Date(b.dueDate).toLocaleDateString() : 'N/A', status: b.status }))
    summary = [{ label: 'Outstanding Bills', value: String(bills.length) }, { label: 'Total Payable', value: formatCurrency(bills.reduce((s, b) => s + (b.amount - b.paid), 0)) }]
  }

  else if (type === 'tax-summary') {
    const orders = await db.order.findMany({ where: { ...dateWhere, status: 'paid', deletedAt: null }, select: { tax: true, subtotal: true } })
    const expenses = await db.expense.findMany({ where: { date: dateWhere, type: 'business' }, select: { amount: true } })
    const outputTax = orders.reduce((s, o) => s + o.tax, 0)
    const inputTax = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 0.05)
    rows = [{ outputTax: formatCurrency(outputTax), inputTax: formatCurrency(inputTax), netPayable: formatCurrency(outputTax - inputTax) }]
    summary = [{ label: 'Output Tax (Sales)', value: formatCurrency(outputTax) }, { label: 'Input Tax (Purchases)', value: formatCurrency(inputTax) }, { label: 'Net Payable', value: formatCurrency(outputTax - inputTax) }]
  }

  else if (type === 'petty-cash') {
    const entries = await db.pettyCash.findMany({ where: { date: dateWhere }, orderBy: { date: 'desc' } })
    rows = entries.map(e => ({ date: new Date(e.date).toLocaleString(), type: e.type, amount: formatCurrency(e.amount), description: e.description ?? '', voucherNo: e.voucherNo ?? '' }))
    summary = [{ label: 'Balance', value: formatCurrency(entries.reduce((s, e) => s + (e.type === 'voucher' ? -e.amount : e.amount), 0)) }]
  }

  else if (type === 'daily-cash') {
    const cashRecords = await db.dailyCash.findMany({ where: { date: dateWhere }, orderBy: { date: 'desc' } })
    rows = cashRecords.map(c => ({ date: new Date(c.date).toLocaleDateString(), opening: formatCurrency(c.openingCash), sales: formatCurrency(c.cashSales), expenses: formatCurrency(c.cashExpenses), expected: formatCurrency(c.expectedCash), counted: c.countedCash ? formatCurrency(c.countedCash) : 'N/A', difference: c.difference !== null ? formatCurrency(c.difference) : 'N/A', status: c.closedAt ? 'Closed' : 'Open' }))
    summary = [{ label: 'Records', value: String(cashRecords.length) }]
  }

  else if (type === 'attendance-summary') {
    const attendance = await db.attendance.findMany({ where: { date: dateWhere }, include: { employee: { select: { name: true, role: true } } }, orderBy: { date: 'desc' } })
    rows = attendance.map(a => ({ date: new Date(a.date).toLocaleDateString(), employee: a.employee.name, role: a.employee.role, status: a.status, checkIn: a.checkIn ? new Date(a.checkIn).toLocaleTimeString() : 'N/A', checkOut: a.checkOut ? new Date(a.checkOut).toLocaleTimeString() : 'N/A' }))
    summary = [{ label: 'Records', value: String(attendance.length) }, { label: 'Present', value: String(attendance.filter(a => a.status === 'present').length) }, { label: 'Absent', value: String(attendance.filter(a => a.status === 'absent').length) }]
  }

  else if (type === 'payroll') {
    const salaries = await db.salaryRecord.findMany({ include: { employee: { select: { name: true, role: true } } }, orderBy: { month: 'desc' } })
    rows = salaries.map(s => ({ month: s.month, employee: s.employee.name, role: s.employee.role, basic: formatCurrency(s.basic), bonus: formatCurrency(s.bonus), overtime: formatCurrency(s.overtime), deductions: formatCurrency(s.deductions), net: formatCurrency(s.net), status: s.status }))
    summary = [{ label: 'Total Paid', value: formatCurrency(salaries.filter(s => s.status === 'paid').reduce((s, r) => s + r.net, 0)) }]
  }

  else if (type === 'staff-cost' || type === 'tip-distribution') {
    const wages = await db.staffWage.findMany({ where: { date: dateWhere }, include: { employee: { select: { name: true } } } })
    const salaries = await db.salaryRecord.findMany({ where: { status: 'paid' }, include: { employee: { select: { name: true } } } })
    const tips = await db.tipDistribution.findMany({ where: { paidOut: true }, include: { employee: { select: { name: true } } } })
    const empMap: Record<string, { name: string; wages: number; salary: number; tips: number }> = {}
    for (const w of wages) { if (!empMap[w.employeeId]) empMap[w.employeeId] = { name: w.employee.name, wages: 0, salary: 0, tips: 0 }; empMap[w.employeeId].wages += w.amount }
    for (const s of salaries) { if (!empMap[s.employeeId]) empMap[s.employeeId] = { name: s.employee.name, wages: 0, salary: 0, tips: 0 }; empMap[s.employeeId].salary += s.net }
    for (const t of tips) { if (!empMap[t.employeeId]) empMap[t.employeeId] = { name: t.employee.name, wages: 0, salary: 0, tips: 0 }; empMap[t.employeeId].tips += t.amount }
    rows = Object.values(empMap).map(e => ({ employee: e.name, wages: formatCurrency(e.wages), salary: formatCurrency(e.salary), tips: formatCurrency(e.tips), total: formatCurrency(e.wages + e.salary + e.tips) }))
    summary = [{ label: 'Total Staff Cost', value: formatCurrency(rows.reduce((s, r) => s + 0, 0)) }]
  }

  else if (type === 'customer-stats') {
    const customers = await db.customer.findMany({ where: { deletedAt: null }, include: { orders: { where: { status: 'paid' }, select: { total: true } } } })
    rows = customers.map(c => ({ name: c.name, phone: c.phone ?? '', tier: c.loyaltyTier, points: c.loyaltyPoints, orders: c.orders.length, totalSpent: formatCurrency(c.orders.reduce((s, o) => s + o.total, 0)) })).sort((a, b) => Number(b.totalSpent.replace(/[^0-9]/g, '')) - Number(a.totalSpent.replace(/[^0-9]/g, '')))
    summary = [{ label: 'Customers', value: String(customers.length) }, { label: 'Total Revenue', value: formatCurrency(customers.reduce((s, c) => s + c.orders.reduce((ss, o) => ss + o.total, 0), 0)) }]
  }

  else if (type === 'loyalty-summary') {
    const customers = await db.customer.findMany({ where: { deletedAt: null }, select: { name: true, loyaltyPoints: true, loyaltyTier: true } })
    const tierMap: Record<string, { count: number; points: number }> = {}
    for (const c of customers) { if (!tierMap[c.loyaltyTier]) tierMap[c.loyaltyTier] = { count: 0, points: 0 }; tierMap[c.loyaltyTier].count++; tierMap[c.loyaltyTier].points += c.loyaltyPoints }
    rows = Object.entries(tierMap).map(([tier, d]) => ({ tier, customers: d.count, totalPoints: d.points }))
    summary = [{ label: 'Total Points', value: String(customers.reduce((s, c) => s + c.loyaltyPoints, 0)) }]
  }

  else if (type === 'feedback-report') {
    const feedback = await db.customerFeedback.findMany({ include: { customer: { select: { name: true } } }, orderBy: { createdAt: 'desc' } })
    rows = feedback.map(f => ({ date: new Date(f.createdAt).toLocaleString(), customer: f.customer.name, rating: \`\${f.rating}/5\`, category: f.category, comments: f.comments ?? '', resolved: f.resolvedAt ? 'Yes' : 'No' }))
    const avgRating = feedback.length > 0 ? (feedback.reduce((s, f) => s + f.rating, 0) / feedback.length).toFixed(1) : 'N/A'
    summary = [{ label: 'Feedback Count', value: String(feedback.length) }, { label: 'Avg Rating', value: \`\${avgRating}/5\` }]
  }

  else if (type === 'manager-daily' || type === 'table-turn-time' || type === 'kitchen-performance') {
    const orders = await db.order.findMany({ where: { ...dateWhere, deletedAt: null }, include: { items: true } })
    const paidOrders = orders.filter(o => o.status === 'paid')
    const totalSales = paidOrders.reduce((s, o) => s + o.total, 0)
    const covers = paidOrders.reduce((s, o) => s + o.items.reduce((ss, i) => ss + i.quantity, 0), 0)
    const expenses = await db.expense.findMany({ where: { date: dateWhere }, select: { amount: true } })
    const laborCost = expenses.filter(e => e.amount > 0).reduce((s, e) => s + e.amount, 0)
    const laborPct = totalSales > 0 ? Math.round((laborCost / totalSales) * 100) : 0
    rows = [{ date: new Date().toLocaleDateString(), sales: formatCurrency(totalSales), covers, avgOrder: formatCurrency(paidOrders.length > 0 ? totalSales / paidOrders.length : 0), laborCost: formatCurrency(laborCost), laborPct: \`\${laborPct}%\`, orders: paidOrders.length }]
    summary = [{ label: 'Sales', value: formatCurrency(totalSales) }, { label: 'Covers', value: String(covers) }, { label: 'Labor %', value: \`\${laborPct}%\` }]
  }

  else {
    rows = []
    summary = [{ label: 'Error', value: 'Unknown report type' }]
  }

  return NextResponse.json({ type, summary, rows })
}

function formatCurrency(paisa: number): string {
  return '₨ ' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(paisa / 100))
}`,

  // Finance [id] routes
  'src/app/api/finance/vendors/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.email !== undefined) data.email = body.email || null
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.notes !== undefined) data.notes = body.notes || null
  if (body?.taxId !== undefined) data.taxId = body.taxId || null
  if (body?.balance !== undefined) data.balance = Math.round(Number(body.balance))
  const vendor = await db.vendor.update({ where: { id }, data })
  await auditLog(session, 'update', 'Vendor', id)
  return NextResponse.json({ vendor })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.vendor.update({ where: { id }, data: { deletedAt: new Date() } })
  await auditLog(session, 'delete', 'Vendor', id)
  return NextResponse.json({ ok: true })
}`,

  'src/app/api/finance/vendor-bills/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.number !== undefined) data.number = String(body.number)
  if (body?.amount !== undefined) data.amount = Math.round(Number(body.amount))
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const bill = await db.vendorBill.update({ where: { id }, data })
  await auditLog(session, 'update', 'VendorBill', id)
  return NextResponse.json({ bill })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const bill = await db.vendorBill.findUnique({ where: { id } })
  if (!bill) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  await db.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: bill.vendorId }, data: { balance: { decrement: bill.amount - bill.paid } } })
    await tx.vendorBill.delete({ where: { id } })
  })
  await auditLog(session, 'delete', 'VendorBill', id)
  return NextResponse.json({ ok: true })
}`,

  'src/app/api/finance/vendor-payments/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const payment = await db.vendorPayment.findUnique({ where: { id } })
  if (!payment) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  await db.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: payment.vendorId }, data: { balance: { increment: payment.amount } } })
    if (payment.billId) { const bill = await tx.vendorBill.findUnique({ where: { id: payment.billId } }); if (bill) { const newPaid = Math.max(0, bill.paid - payment.amount); const status = newPaid <= 0 ? 'unpaid' : newPaid < bill.amount ? 'partial' : 'unpaid'; await tx.vendorBill.update({ where: { id: payment.billId }, data: { paid: newPaid, status } }) } }
    await tx.vendorPayment.delete({ where: { id } })
  })
  await auditLog(session, 'delete', 'VendorPayment', id)
  return NextResponse.json({ ok: true })
}`,

  'src/app/api/finance/assets/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.value !== undefined) data.value = Math.round(Number(body.value))
  if (body?.currentValue !== undefined) data.currentValue = Math.round(Number(body.currentValue))
  if (body?.depreciationRate !== undefined) data.depreciationRate = Number(body.depreciationRate)
  if (body?.notes !== undefined) data.notes = body.notes || null
  if (body?.purchaseDate !== undefined) data.purchaseDate = body.purchaseDate ? new Date(body.purchaseDate) : null
  const asset = await db.asset.update({ where: { id }, data })
  return NextResponse.json({ asset })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.asset.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  'src/app/api/finance/liabilities/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.amount !== undefined) data.amount = Math.round(Number(body.amount))
  if (body?.paid !== undefined) data.paid = Math.round(Number(body.paid))
  if (body?.notes !== undefined) data.notes = body.notes || null
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null
  const liability = await db.liability.update({ where: { id }, data })
  return NextResponse.json({ liability })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.liability.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Inventory [id] routes
  'src/app/api/inventory/items/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const recipeCount = await db.recipeIngredient.count({ where: { inventoryItemId: id } })
  if (recipeCount > 0) return NextResponse.json({ error: \`Used in ${recipeCount} recipe(s).\` }, { status: 400 })
  await db.inventoryItem.update({ where: { id }, data: { deletedAt: new Date() } })
  return NextResponse.json({ ok: true })
}`,

  'src/app/api/inventory/stock-count/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const counts: Array<{ itemId: string; countedQty: number }> = Array.isArray(body?.counts) ? body.counts : []
  const complete = Boolean(body?.complete)
  await db.$transaction(async (tx) => {
    for (const c of counts) { await tx.stockCountItem.updateMany({ where: { countId: id, itemId: c.itemId }, data: { countedQty: c.countedQty } }) }
    const items = await tx.stockCountItem.findMany({ where: { countId: id } })
    for (const item of items) { if (item.countedQty !== null) { await tx.stockCountItem.update({ where: { id: item.id }, data: { variance: item.countedQty - item.systemQty } }) } }
    if (complete) { for (const item of items) { if (item.countedQty !== null) { const inv = await tx.inventoryItem.findUnique({ where: { id: item.itemId } }); if (inv) { const diff = item.countedQty - inv.quantity; if (diff !== 0) { await tx.inventoryItem.update({ where: { id: item.itemId }, data: { quantity: item.countedQty } }); await tx.stockMovement.create({ data: { itemId: item.itemId, type: 'adjustment', quantity: diff, reason: \`Stock count adjustment\`, refType: 'StockCount', refId: id, createdBy: session.userId } }) } } } } await tx.stockCount.update({ where: { id }, data: { status: 'completed', completedAt: new Date() } }) }
  })
  const updated = await db.stockCount.findUnique({ where: { id }, include: { items: { include: { item: true } } } })
  return NextResponse.json({ count: updated })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.stockCount.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // HR credentials & password routes
  'src/app/api/hr/employees/[id]/credentials/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner, validatePassword } from '@/lib/auth'
import bcrypt from 'bcryptjs'
import { auditLog } from '@/lib/audit'

const ALLOWED_ROLES = ['owner', 'manager', 'cashier', 'cook', 'waiter', 'cleaner', 'delivery_boy']

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const username = String(body?.username ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  const role = String(body?.role ?? 'staff')
  if (!username) return NextResponse.json({ error: 'Enter username.' }, { status: 400 })
  if (!ALLOWED_ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })
  if (role === 'owner' && !isOwner(session)) return NextResponse.json({ error: 'Only owner can create owner accounts.' }, { status: 403 })
  const employee = await db.employee.findUnique({ where: { id } })
  if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 })
  const existing = await db.user.findUnique({ where: { username } })
  if (existing && existing.id !== employee.userId) return NextResponse.json({ error: 'Username taken.' }, { status: 400 })
  if (!employee.userId || password) { const v = validatePassword(password); if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 }) }
  const passwordHash = password ? bcrypt.hashSync(password, 10) : undefined
  if (employee.userId) { await db.user.update({ where: { id: employee.userId }, data: { username, ...(passwordHash ? { passwordHash, mustChangePassword: false } : {}), name: employee.name, role } }) }
  else { if (!passwordHash) return NextResponse.json({ error: 'Enter password for new login.' }, { status: 400 }); const newUser = await db.user.create({ data: { username, passwordHash, name: employee.name, role, mustChangePassword: true } }); await db.employee.update({ where: { id }, data: { userId: newUser.id } }) }
  await auditLog(session, 'update_credentials', 'Employee', id, undefined, { username, role })
  return NextResponse.json({ ok: true, username })
}`,

  'src/app/api/hr/employees/[id]/password/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, validatePassword } from '@/lib/auth'
import bcrypt from 'bcryptjs'
import { auditLog } from '@/lib/audit'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const newPassword = String(body?.newPassword ?? '')
  const currentPassword = body?.currentPassword ? String(body.currentPassword) : null
  const employee = await db.employee.findUnique({ where: { id } })
  if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 })
  if (!employee.userId) return NextResponse.json({ error: 'No login account.' }, { status: 400 })
  const user = await db.user.findUnique({ where: { id: employee.userId } })
  if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 })
  const isSelf = session.userId === employee.userId
  const isManager = canManage(session)
  if (user.role === 'owner' && !isSelf) return NextResponse.json({ error: 'Only owner can reset own password.' }, { status: 403 })
  if (isSelf && !isManager) { if (!currentPassword) return NextResponse.json({ error: 'Enter current password.' }, { status: 400 }); if (!bcrypt.compareSync(currentPassword, user.passwordHash)) return NextResponse.json({ error: 'Current password incorrect.' }, { status: 400 }) }
  if (!isSelf && !isManager) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const v = validatePassword(newPassword)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const passwordHash = bcrypt.hashSync(newPassword, 10)
  await db.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } })
  await auditLog(session, 'change_password', 'User', user.id)
  return NextResponse.json({ ok: true })
}`,

  // HR trainings [id]
  'src/app/api/hr/trainings/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.description !== undefined) data.description = body.description || null
  if (body?.category !== undefined) data.category = body.category || null
  if (body?.duration !== undefined) data.duration = Number(body.duration) || null
  if (body?.mandatory !== undefined) data.mandatory = Boolean(body.mandatory)
  if (body?.content !== undefined) data.content = body.content || null
  if (body?.videoUrl !== undefined) data.videoUrl = body.videoUrl || null
  const training = await db.trainingModule.update({ where: { id }, data })
  await auditLog(session, 'update', 'TrainingModule', id)
  return NextResponse.json({ training })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.trainingModule.delete({ where: { id } })
  await auditLog(session, 'delete', 'TrainingModule', id)
  return NextResponse.json({ ok: true })
}`,

  // SOPs
  'src/app/api/sops/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const sops = await db.sOP.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ sops })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const sop = await db.sOP.create({ data: { title: String(body.title), category: String(body.category ?? 'General'), content: String(body.content), steps: body.steps ? JSON.stringify(body.steps) : null, priority: String(body.priority ?? 'normal'), assignedRoles: body.assignedRoles ? JSON.stringify(body.assignedRoles) : null, createdBy: session.userId } })
  await auditLog(session, 'create', 'SOP', sop.id)
  return NextResponse.json({ sop }, { status: 201 })
}`,

  'src/app/api/sops/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.category !== undefined) data.category = String(body.category)
  if (body?.content !== undefined) data.content = String(body.content)
  if (body?.steps !== undefined) data.steps = body.steps ? JSON.stringify(body.steps) : null
  if (body?.priority !== undefined) data.priority = String(body.priority)
  if (body?.assignedRoles !== undefined) data.assignedRoles = body.assignedRoles ? JSON.stringify(body.assignedRoles) : null
  const sop = await db.sOP.update({ where: { id }, data })
  await auditLog(session, 'update', 'SOP', id)
  return NextResponse.json({ sop })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.sOP.delete({ where: { id } })
  await auditLog(session, 'delete', 'SOP', id)
  return NextResponse.json({ ok: true })
}`,

  // Settings clear-data
  'src/app/api/settings/clear-data/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import bcrypt from 'bcryptjs'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const password = String(body?.password ?? '')
  if (!password) return NextResponse.json({ error: 'Password required.' }, { status: 400 })
  const user = await db.user.findFirst({ where: { id: session.userId, role: 'owner' } })
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return NextResponse.json({ error: 'Wrong password.' }, { status: 403 })
  await db.$transaction([
    db.checklistItem.deleteMany(), db.taskAssignment.deleteMany(), db.task.deleteMany(),
    db.chatMessage.deleteMany(), db.chatChannel.deleteMany(), db.sOP.deleteMany(),
    db.stockCountItem.deleteMany(), db.stockCount.deleteMany(), db.wasteEntry.deleteMany(),
    db.stockMovement.deleteMany(), db.stockBatch.deleteMany(),
    db.purchaseOrderItem.deleteMany(), db.purchaseOrder.deleteMany(),
    db.vendorPayment.deleteMany(), db.vendorBill.deleteMany(), db.vendor.deleteMany(),
    db.supplierPerformance.deleteMany(), db.supplier.deleteMany(),
    db.staffWage.deleteMany(), db.salaryRecord.deleteMany(),
    db.performanceReview.deleteMany(), db.employeeTraining.deleteMany(), db.trainingModule.deleteMany(),
    db.attendance.deleteMany(), db.shift.deleteMany(),
    db.recipeIngredient.deleteMany(), db.recipe.deleteMany(),
    db.orderItemModifier.deleteMany(), db.orderItem.deleteMany(), db.payment.deleteMany(),
    db.tipDistribution.deleteMany(), db.tip.deleteMany(), db.order.deleteMany(),
    db.customerTab.deleteMany(), db.customerFeedback.deleteMany(), db.giftCard.deleteMany(), db.customer.deleteMany(),
    db.dailyCash.deleteMany(), db.expense.deleteMany(), db.pettyCash.deleteMany(),
    db.liability.deleteMany(), db.asset.deleteMany(), db.inventoryItem.deleteMany(),
    db.menuItem.deleteMany(), db.menuCategory.deleteMany(),
    db.reservation.deleteMany(), db.complianceLog.deleteMany(), db.cateringOrder.deleteMany(), db.deliveryOrder.deleteMany(),
    db.notification.deleteMany(), db.energyReading.deleteMany(),
    db.employee.updateMany({ data: { featureAccess: null, responsibilities: null, userId: null } }),
  ])
  return NextResponse.json({ ok: true })
}`,

  // Restore (alias for backup POST)
  'src/app/api/restore/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const b = body?.backup ?? body
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Invalid backup.' }, { status: 400 })
  try {
    await db.$transaction(async (tx) => {
      const asStr = (v: unknown) => v ? String(v) : null
      const asNum = (v: unknown) => v ? Number(v) : 0
      const asDate = (v: unknown) => v ? new Date(v as string) : null
      const asBool = (v: unknown) => v === true || v === 'true'
      const asF = (v: unknown) => v ? Number(v) : 0
      for (const t of (b.systemSettings ?? []) as Array<Record<string, unknown>>) await tx.systemSetting.upsert({ where: { key: String(t.key) }, update: { value: String(t.value) }, create: { key: String(t.key), value: String(t.value) } })
      for (const t of (b.featureFlags ?? []) as Array<Record<string, unknown>>) await tx.featureFlag.upsert({ where: { key: String(t.key) }, update: { label: String(t.label), emoji: asStr(t.emoji), enabled: asBool(t.enabled), roles: String(t.roles), sortOrder: asNum(t.sortOrder) }, create: { key: String(t.key), label: String(t.label), emoji: asStr(t.emoji), enabled: asBool(t.enabled), roles: String(t.roles), sortOrder: asNum(t.sortOrder) } })
      for (const t of (b.branches ?? []) as Array<Record<string, unknown>>) await tx.branch.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), address: asStr(t.address), phone: asStr(t.phone), currency: String(t.currency ?? 'PKR'), taxRate: asF(t.taxRate), taxInclusive: asBool(t.taxInclusive), isActive: asBool(t.isActive) } })
      for (const t of (b.menuCategories ?? []) as Array<Record<string, unknown>>) await tx.menuCategory.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), emoji: asStr(t.emoji), sortOrder: asNum(t.sortOrder) } })
      for (const t of (b.menuItems ?? []) as Array<Record<string, unknown>>) await tx.menuItem.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), description: asStr(t.description), price: asNum(t.price), cost: asNum(t.cost), emoji: asStr(t.emoji), categoryId: String(t.categoryId), station: String(t.station ?? 'General'), isAvailable: asBool(t.isAvailable), sortOrder: asNum(t.sortOrder), isVegetarian: asBool(t.isVegetarian), isVegan: asBool(t.isVegan), spiceLevel: asNum(t.spiceLevel), allergens: asStr(t.allergens) } })
      for (const t of (b.diningTables ?? []) as Array<Record<string, unknown>>) await tx.diningTable.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), seats: asNum(t.seats), status: String(t.status ?? 'open'), x: asNum(t.x), y: asNum(t.y), width: asNum(t.width), height: asNum(t.height), shape: String(t.shape ?? 'rect') } })
      for (const t of (b.customers ?? []) as Array<Record<string, unknown>>) await tx.customer.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), phone: asStr(t.phone), email: asStr(t.email), address: asStr(t.address), type: String(t.type ?? 'dine_in'), loyaltyPoints: asNum(t.loyaltyPoints), loyaltyTier: String(t.loyaltyTier ?? 'bronze'), birthday: asDate(t.birthday), anniversary: asDate(t.anniversary), notes: asStr(t.notes) } })
      for (const t of (b.inventoryItems ?? []) as Array<Record<string, unknown>>) await tx.inventoryItem.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), unit: String(t.unit), quantity: asF(t.quantity), minQuantity: asF(t.minQuantity), maxQuantity: asF(t.maxQuantity), reorderQty: asF(t.reorderQty), costPerUnit: asNum(t.costPerUnit), category: asStr(t.category) } })
      for (const t of (b.suppliers ?? []) as Array<Record<string, unknown>>) await tx.supplier.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), phone: asStr(t.phone), email: asStr(t.email), address: asStr(t.address), notes: asStr(t.notes) } })
      for (const t of (b.vendors ?? []) as Array<Record<string, unknown>>) await tx.vendor.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), phone: asStr(t.phone), email: asStr(t.email), address: asStr(t.address), taxId: asStr(t.taxId), notes: asStr(t.notes), balance: asNum(t.balance) } })
      for (const t of (b.assets ?? []) as Array<Record<string, unknown>>) await tx.asset.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), type: String(t.type), value: asNum(t.value), currentValue: asNum(t.currentValue), depreciationRate: asF(t.depreciationRate), notes: asStr(t.notes), purchaseDate: asDate(t.purchaseDate) } })
      for (const t of (b.liabilities ?? []) as Array<Record<string, unknown>>) await tx.liability.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), type: String(t.type), amount: asNum(t.amount), paid: asNum(t.paid), notes: asStr(t.notes), dueDate: asDate(t.dueDate) } })
      for (const t of (b.loyaltyTiers ?? []) as Array<Record<string, unknown>>) await tx.loyaltyTier.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), minPoints: asNum(t.minPoints), pointEarnRate: asF(t.pointEarnRate), redeemRate: asF(t.redeemRate), perkDescription: asStr(t.perkDescription), color: String(t.color ?? '#92400e') } })
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Restore failed:', err)
    return NextResponse.json({ error: 'Restore failed.' }, { status: 500 })
  }
}`,

  // Suppliers [id]
  'src/app/api/suppliers/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.email !== undefined) data.email = body.email || null
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const supplier = await db.supplier.update({ where: { id }, data })
  return NextResponse.json({ supplier })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const poCount = await db.purchaseOrder.count({ where: { supplierId: id } })
  if (poCount > 0) return NextResponse.json({ error: \`Has ${poCount} PO(s).\` }, { status: 400 })
  await db.supplier.update({ where: { id }, data: { deletedAt: new Date() } })
  return NextResponse.json({ ok: true })
}`,

  // Chat messages [id]/read
  'src/app/api/chat/messages/[id]/read/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const msg = await db.chatMessage.findUnique({ where: { id } })
  if (!msg) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  let readBy: string[] = []
  try { readBy = msg.readBy ? JSON.parse(msg.readBy) : [] } catch {}
  if (!readBy.includes(session.userId)) { readBy.push(session.userId); await db.chatMessage.update({ where: { id }, data: { readBy: JSON.stringify(readBy) } }) }
  return NextResponse.json({ ok: true })
}`,
}

for (const [path, content] of Object.entries(routes)) {
  mkdirSync(path.split('/').slice(0, -1).join('/'), { recursive: true })
  writeFileSync(path, content)
  console.log('✓', path)
}
console.log('Done!')
