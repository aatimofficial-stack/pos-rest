import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const dateParam = searchParams.get('date')
  const date = dateParam ? new Date(dateParam) : new Date()
  const dayStart = new Date(date)
  dayStart.setHours(0, 0, 0, 0)
  const dayEnd = new Date(date)
  dayEnd.setHours(23, 59, 59, 999)

  const record = await db.dailyCash.findUnique({ where: { date: dayStart } })

  // If no record exists yet, return a sentinel — UI shows "Open Drawer" button
  if (!record) {
    return NextResponse.json({ exists: false, closed: false, openingCash: 0, cashSales: 0, cashExpenses: 0, expectedCash: 0 })
  }

  // Calculate today's cash sales and cash expenses
  const todayOrders = await db.order.findMany({
    where: {
      status: 'paid',
      paymentMethod: 'cash',
      createdAt: { gte: dayStart, lte: dayEnd },
    },
    select: { total: true },
  })
  const cashSales = todayOrders.reduce((s, o) => s + o.total, 0)

  const todayExpenses = await db.expense.findMany({
    where: { date: { gte: dayStart, lte: dayEnd }, paymentMethod: 'cash' },
    select: { amount: true },
  })
  const cashExpenses = todayExpenses.reduce((s, e) => s + e.amount, 0)

  // Update the record with computed values (only if not yet closed)
  const expectedCash = record.openingCash + cashSales - cashExpenses
  if (!record.closedAt) {
    await db.dailyCash.update({
      where: { id: record.id },
      data: { cashSales, cashExpenses, expectedCash },
    })
  }

  const updated = await db.dailyCash.findUnique({ where: { id: record.id } })

  return NextResponse.json({
    exists: true,
    record: updated,
    openingCash: updated?.openingCash ?? 0,
    cashSales,
    cashExpenses,
    expectedCash,
    countedCash: updated?.countedCash,
    difference: updated?.difference,
    closed: !!updated?.closedAt,
  })
}

// POST — explicitly open the drawer for today with a given opening cash amount
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager', 'cashier'].includes(session.role)) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  }

  const body = await req.json()
  const openingCash = Math.max(0, Math.round(Number(body?.openingCash ?? 0)))
  const dayStart = new Date()
  dayStart.setHours(0, 0, 0, 0)

  const existing = await db.dailyCash.findUnique({ where: { date: dayStart } })
  if (existing) {
    return NextResponse.json({ error: 'Today\'s drawer is already open.', record: existing }, { status: 400 })
  }

  const record = await db.dailyCash.create({
    data: {
      date: dayStart,
      openingCash,
      openedBy: session.userId,
    },
  })

  return NextResponse.json({ record }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager', 'cashier'].includes(session.role)) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  }

  const body = await req.json()
  const dateParam = body?.date ? String(body.date) : new Date().toISOString()
  const date = new Date(dateParam)
  const dayStart = new Date(date)
  dayStart.setHours(0, 0, 0, 0)
  const countedCash = Number(body?.countedCash ?? 0)
  const notes = body?.notes ? String(body.notes) : null

  const existing = await db.dailyCash.findUnique({ where: { date: dayStart } })
  if (!existing) {
    return NextResponse.json({ error: 'Open the cash drawer first to get today\'s opening balance.' }, { status: 404 })
  }

  const difference = countedCash - existing.expectedCash

  const updated = await db.dailyCash.update({
    where: { id: existing.id },
    data: {
      countedCash,
      difference,
      notes,
      closedBy: session.userId,
      closedAt: new Date(),
    },
  })

  return NextResponse.json({ record: updated })
}
