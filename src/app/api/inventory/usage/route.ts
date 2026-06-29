import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

// GET /api/inventory/usage?itemId=xxx&period=daily|weekly|monthly|yearly
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const itemId = searchParams.get('itemId')
  const period = searchParams.get('period') ?? 'daily'

  const now = new Date()
  let start: Date
  if (period === 'daily') {
    start = new Date(now)
    start.setHours(0, 0, 0, 0)
  } else if (period === 'weekly') {
    start = new Date(now)
    start.setDate(start.getDate() - 7)
  } else if (period === 'monthly') {
    start = new Date(now)
    start.setMonth(start.getMonth() - 1)
  } else {
    start = new Date(now)
    start.setFullYear(start.getFullYear() - 1)
  }

  const where: Record<string, unknown> = {
    createdAt: { gte: start },
  }
  if (itemId) where.itemId = itemId

  const movements = await db.stockMovement.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { item: true },
    take: 1000,
  })

  if (!itemId) {
    const summary: Record<string, { name: string; unit: string; costPerUnit: number; in: number; out: number; waste: number }> = {}
    for (const m of movements) {
      const key = m.itemId
      if (!summary[key]) {
        summary[key] = { name: m.item.name, unit: m.item.unit, costPerUnit: m.item.costPerUnit, in: 0, out: 0, waste: 0 }
      }
      if (m.type === 'in') summary[key].in += m.quantity
      else if (m.type === 'out') {
        summary[key].out += m.quantity
        if (m.reason?.toLowerCase().includes('waste')) summary[key].waste += m.quantity
      }
    }
    const result = Object.entries(summary).map(([id, s]) => ({
      id,
      ...s,
      inValue: s.costPerUnit * s.in,
      outValue: s.costPerUnit * s.out,
    }))
    return NextResponse.json({ period, items: result })
  }

  return NextResponse.json({
    period,
    itemId,
    movements: movements.map((m) => ({
      id: m.id,
      type: m.type,
      quantity: m.quantity,
      reason: m.reason,
      date: m.createdAt.toISOString(),
    })),
    summary: {
      in: movements.filter((m) => m.type === 'in').reduce((s, m) => s + m.quantity, 0),
      out: movements.filter((m) => m.type === 'out').reduce((s, m) => s + m.quantity, 0),
    },
  })
}
