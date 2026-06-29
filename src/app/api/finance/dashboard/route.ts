import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const yearStart = new Date(now.getFullYear(), 0, 1)
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  // Sales
  const paidOrders = await db.order.findMany({
    where: { status: 'paid' },
    select: { total: true, subtotal: true, createdAt: true, paymentMethod: true },
  })
  const todaySales = paidOrders.filter((o) => o.createdAt >= todayStart).reduce((s, o) => s + o.total, 0)
  const monthSales = paidOrders.filter((o) => o.createdAt >= monthStart).reduce((s, o) => s + o.total, 0)
  const yearSales = paidOrders.filter((o) => o.createdAt >= yearStart).reduce((s, o) => s + o.total, 0)

  // Expenses
  const expenses = await db.expense.findMany()
  const todayExpenses = expenses.filter((e) => e.date >= todayStart).reduce((s, e) => s + e.amount, 0)
  const monthExpenses = expenses.filter((e) => e.date >= monthStart).reduce((s, e) => s + e.amount, 0)
  const yearExpenses = expenses.filter((e) => e.date >= yearStart).reduce((s, e) => s + e.amount, 0)

  // Vendor balances (AP)
  const vendors = await db.vendor.findMany()
  const totalPayables = vendors.reduce((s, v) => s + v.balance, 0)

  // Customer open tabs (AR)
  const openTabs = await db.customerTab.findMany({
    where: { status: 'open' },
    include: { customer: true },
  })
  const totalReceivables = openTabs.reduce((s, t) => s + (t.amount - t.paid), 0)

  // Assets & Liabilities — calculate current value with depreciation
  const assets = await db.asset.findMany()
  const liabilities = await db.liability.findMany()

  // Compute current value: original value − accumulated depreciation
  // (now is already declared above for date filtering)
  const assetsWithDepreciation = assets.map((a) => {
    let currentValue = a.value
    if (a.type === 'fixed' && a.depreciationRate > 0 && a.purchaseDate) {
      const yearsOwned = (now.getTime() - a.purchaseDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
      const accumulatedDep = a.value * a.depreciationRate * yearsOwned
      currentValue = Math.max(0, a.value - accumulatedDep)
    }
    return { ...a, currentValue: Math.round(currentValue) }
  })

  const totalAssets = assetsWithDepreciation.reduce((s, a) => s + a.currentValue, 0)
  const totalLiabilities = liabilities.reduce((s, l) => s + (l.amount - l.paid), 0)
  const netWorth = totalAssets - totalLiabilities

  // Today's profit
  const todayProfit = todaySales - todayExpenses
  const monthProfit = monthSales - monthExpenses

  // Recent expenses
  const recentExpenses = await db.expense.findMany({
    orderBy: { date: 'desc' },
    take: 10,
    include: { staff: true },
  })

  // Recent vendor payments
  const recentPayments = await db.vendorPayment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: { vendor: true, bill: true },
  })

  return NextResponse.json({
    todaySales,
    todaySalesFormatted: formatCurrency(todaySales),
    monthSales,
    monthSalesFormatted: formatCurrency(monthSales),
    yearSales,
    yearSalesFormatted: formatCurrency(yearSales),
    todayExpenses,
    todayExpensesFormatted: formatCurrency(todayExpenses),
    monthExpenses,
    monthExpensesFormatted: formatCurrency(monthExpenses),
    yearExpenses,
    yearExpensesFormatted: formatCurrency(yearExpenses),
    todayProfit,
    todayProfitFormatted: formatCurrency(todayProfit),
    monthProfit,
    monthProfitFormatted: formatCurrency(monthProfit),
    totalPayables,
    totalPayablesFormatted: formatCurrency(totalPayables),
    totalReceivables,
    totalReceivablesFormatted: formatCurrency(totalReceivables),
    totalAssets,
    totalAssetsFormatted: formatCurrency(totalAssets),
    totalLiabilities,
    totalLiabilitiesFormatted: formatCurrency(totalLiabilities),
    netWorth,
    netWorthFormatted: formatCurrency(netWorth),
    recentExpenses: recentExpenses.map((e) => ({
      id: e.id,
      category: e.category,
      amount: e.amount,
      amountFormatted: formatCurrency(e.amount),
      note: e.note,
      type: e.type,
      staffName: e.staff?.name,
      date: e.date.toISOString(),
    })),
    recentPayments: recentPayments.map((p) => ({
      id: p.id,
      vendor: p.vendor.name,
      amount: p.amount,
      amountFormatted: formatCurrency(p.amount),
      method: p.method,
      billNumber: p.bill?.number,
      date: p.createdAt.toISOString(),
    })),
    openTabs: openTabs.map((t) => ({
      id: t.id,
      customer: t.customer.name,
      amount: t.amount,
      paid: t.paid,
      balance: t.amount - t.paid,
      balanceFormatted: formatCurrency(t.amount - t.paid),
      createdAt: t.createdAt.toISOString(),
    })),
  })
}
