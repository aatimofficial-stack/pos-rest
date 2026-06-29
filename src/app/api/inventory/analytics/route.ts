import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const items = await db.inventoryItem.findMany({ orderBy: { name: 'asc' } })
  const movements = await db.stockMovement.findMany({
    take: 500,
    orderBy: { createdAt: 'desc' },
    include: { item: true },
  })
  const waste = await db.wasteEntry.findMany({
    take: 100,
    orderBy: { createdAt: 'desc' },
    include: { item: true },
  })

  const totalValue = items.reduce((s, i) => s + i.quantity * i.costPerUnit, 0)
  const lowStock = items.filter((i) => i.quantity <= i.minQuantity)
  const overStock = items.filter((i) => i.maxQuantity > 0 && i.quantity > i.maxQuantity)

  // Last 7 days movement summary
  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
  const recentMovements = movements.filter((m) => m.createdAt >= sevenDaysAgo)
  const stockIn7d = recentMovements.filter((m) => m.type === 'in').reduce((s, m) => s + m.quantity * m.item.costPerUnit, 0)
  const stockOut7d = recentMovements.filter((m) => m.type === 'out').reduce((s, m) => s + m.quantity * m.item.costPerUnit, 0)
  const wasteValue7d = waste
    .filter((w) => w.createdAt >= sevenDaysAgo)
    .reduce((s, w) => s + w.quantity * (w.item.costPerUnit || 0), 0)

  return NextResponse.json({
    totalValue,
    totalValueFormatted: formatCurrency(totalValue),
    totalItems: items.length,
    lowStockCount: lowStock.length,
    overStockCount: overStock.length,
    stockIn7d,
    stockIn7dFormatted: formatCurrency(stockIn7d),
    stockOut7d,
    stockOut7dFormatted: formatCurrency(stockOut7d),
    wasteValue7d,
    wasteValue7dFormatted: formatCurrency(wasteValue7d),
    lowStockItems: lowStock.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      minQuantity: i.minQuantity,
      unit: i.unit,
    })),
    movementTrend: recentMovements.slice(0, 30).map((m) => ({
      id: m.id,
      item: m.item.name,
      type: m.type,
      quantity: m.quantity,
      reason: m.reason,
      date: m.createdAt.toISOString(),
    })),
  })
}
