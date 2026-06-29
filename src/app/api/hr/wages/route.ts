import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const employeeId = searchParams.get('employeeId')
  const period = searchParams.get('period') // daily | weekly | monthly | yearly

  const where: Record<string, unknown> = {}
  if (employeeId) where.employeeId = employeeId
  if (period) where.period = period

  const wages = await db.staffWage.findMany({
    where,
    orderBy: { date: 'desc' },
    include: { employee: true },
    take: 200,
  })

  return NextResponse.json({
    wages: wages.map((w) => ({
      id: w.id,
      employeeId: w.employeeId,
      employeeName: w.employee.name,
      amount: w.amount,
      date: w.date.toISOString(),
      note: w.note,
      period: w.period,
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can pay wages.' }, { status: 403 })
  }

  const body = await req.json()
  const employeeId = String(body?.employeeId ?? '')
  const amount = Number(body?.amount ?? 0)
  const period = String(body?.period ?? 'daily')
  const note = body?.note ? String(body.note) : null
  const date = body?.date ? new Date(body.date) : new Date()

  if (!employeeId || amount <= 0) {
    return NextResponse.json({ error: 'Please pick staff and enter an amount > 0.' }, { status: 400 })
  }

  const wage = await db.staffWage.create({
    data: { employeeId, amount, period, note, date, createdBy: session.userId },
  })

  return NextResponse.json({ wage }, { status: 201 })
}
