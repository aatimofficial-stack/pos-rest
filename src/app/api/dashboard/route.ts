import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date()
  todayEnd.setHours(23, 59, 59, 999)

  const [todayOrders, totalTables, occupiedTables, lowStockItems] = await Promise.all([
    db.order.findMany({
      where: {
        createdAt: { gte: todayStart, lte: todayEnd },
        status: { not: 'cancelled' },
      },
      include: { items: true, table: true },
    }),
    db.diningTable.count(),
    db.diningTable.count({ where: { status: 'occupied' } }),
    db.inventoryItem.findMany({
      where: { quantity: { lte: 5 } },
      take: 5,
      orderBy: { quantity: 'asc' },
    }),
  ])

  const todaySales = todayOrders.reduce((sum, o) => sum + o.total, 0)
  const paidOrders = todayOrders.filter((o) => o.status === 'paid').length
  const activeOrders = todayOrders.filter((o) =>
    ['new', 'sent', 'cooking', 'ready', 'served'].includes(o.status)
  ).length

  return NextResponse.json({
    todaySales,
    todaySalesFormatted: formatCurrency(todaySales),
    ordersToday: todayOrders.length,
    paidOrders,
    activeOrders,
    totalTables,
    occupiedTables,
    lowStockItems,
    recentOrders: todayOrders
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 8)
      .map((o) => ({
        id: o.id,
        number: o.number,
        table: o.table?.name ?? 'Takeaway',
        status: o.status,
        total: o.total,
        totalFormatted: formatCurrency(o.total),
        items: o.items.length,
        createdAt: o.createdAt.toISOString(),
      })),
  })
}
