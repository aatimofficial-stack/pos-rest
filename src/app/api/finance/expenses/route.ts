import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const type = searchParams.get('type') // business | staff
  const from = searchParams.get('from')
  const to = searchParams.get('to')

  const where: Record<string, unknown> = {}
  if (type) where.type = type
  if (from || to) {
    const dateFilter: Record<string, Date> = {}
    if (from) dateFilter.gte = new Date(from)
    if (to) dateFilter.lte = new Date(to)
    where.date = dateFilter
  }

  const expenses = await db.expense.findMany({
    where,
    orderBy: { date: 'desc' },
    include: { staff: true },
    take: 200,
  })

  return NextResponse.json({
    expenses: expenses.map((e) => ({
      id: e.id,
      category: e.category,
      amount: e.amount,
      note: e.note,
      type: e.type,
      staffId: e.staffId,
      staffName: e.staff?.name,
      date: e.date.toISOString(),
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const category = String(body?.category ?? '').trim()
  const amount = Number(body?.amount ?? 0)
  const note = body?.note ? String(body.note).trim() : null
  const type = String(body?.type ?? 'business') // business | staff
  const staffId = body?.staffId ? String(body.staffId) : null
  const date = body?.date ? new Date(body.date) : new Date()
  const paymentMethod = body?.paymentMethod ? String(body.paymentMethod) : 'cash'
  const splitBetweenStaff = body?.splitBetweenStaff !== undefined && body?.splitBetweenStaff !== null ? Number(body.splitBetweenStaff) : null

  if (!category || amount <= 0) {
    return NextResponse.json({ error: 'Please enter category and amount.' }, { status: 400 })
  }

  const expense = await db.expense.create({
    data: { category, amount, note, type, staffId, date, paymentMethod, splitBetweenStaff, createdBy: session.userId },
  })

  // If staff expense, optionally add to vendor balance or just record
  return NextResponse.json({ expense }, { status: 201 })
}
