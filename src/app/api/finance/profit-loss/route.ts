import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? 'monthly' // monthly | yearly
  const year = Number(searchParams.get('year') ?? new Date().getFullYear())

  const yearStart = new Date(year, 0, 1)
  const yearEnd = new Date(year, 11, 31, 23, 59, 59)

  const [orders, expenses] = await Promise.all([
    db.order.findMany({
      where: {
        status: 'paid',
        createdAt: { gte: yearStart, lte: yearEnd },
      },
      select: { total: true, subtotal: true, createdAt: true },
    }),
    db.expense.findMany({
      where: { date: { gte: yearStart, lte: yearEnd } },
      select: { amount: true, category: true, type: true, date: true },
    }),
  ])

  if (period === 'yearly') {
    // Group by year (last 5 years)
    const years: Array<{ year: number; revenue: number; expenses: number; profit: number }> = []
    const currentYear = new Date().getFullYear()
    for (let y = currentYear - 4; y <= currentYear; y++) {
      const yStart = new Date(y, 0, 1)
      const yEnd = new Date(y, 11, 31, 23, 59, 59)
      const yOrders = orders.filter((o) => o.createdAt >= yStart && o.createdAt <= yEnd)
      const yExpenses = expenses.filter((e) => e.date >= yStart && e.date <= yEnd)
      const revenue = yOrders.reduce((s, o) => s + o.total, 0)
      const exp = yExpenses.reduce((s, e) => s + e.amount, 0)
      years.push({ year: y, revenue, expenses: exp, profit: revenue - exp })
    }
    return NextResponse.json({
      period: 'yearly',
      data: years.map((y) => ({ ...y, revenueF: formatCurrency(y.revenue), expensesF: formatCurrency(y.expenses), profitF: formatCurrency(y.profit) })),
    })
  }

  // Monthly breakdown for selected year
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const data = months.map((m, i) => {
    const mStart = new Date(year, i, 1)
    const mEnd = new Date(year, i + 1, 0, 23, 59, 59)
    const mOrders = orders.filter((o) => o.createdAt >= mStart && o.createdAt <= mEnd)
    const mExpenses = expenses.filter((e) => e.date >= mStart && e.date <= mEnd)
    const revenue = mOrders.reduce((s, o) => s + o.total, 0)
    const exp = mExpenses.reduce((s, e) => s + e.amount, 0)
    return {
      month: m,
      revenue,
      expenses: exp,
      profit: revenue - exp,
      revenueF: formatCurrency(revenue),
      expensesF: formatCurrency(exp),
      profitF: formatCurrency(revenue - exp),
    }
  })

  const totalRevenue = data.reduce((s, d) => s + d.revenue, 0)
  const totalExpenses = data.reduce((s, d) => s + d.expenses, 0)

  return NextResponse.json({
    period: 'monthly',
    year,
    data,
    totals: {
      revenue: totalRevenue,
      expenses: totalExpenses,
      profit: totalRevenue - totalExpenses,
      revenueF: formatCurrency(totalRevenue),
      expensesF: formatCurrency(totalExpenses),
      profitF: formatCurrency(totalRevenue - totalExpenses),
    },
  })
}
