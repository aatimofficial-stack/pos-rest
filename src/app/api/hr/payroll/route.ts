import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const month = searchParams.get('month') // YYYY-MM

  const where: Record<string, unknown> = {}
  if (month) where.month = month

  const salaries = await db.salaryRecord.findMany({
    where,
    include: { employee: true },
    orderBy: { month: 'desc' },
  })

  return NextResponse.json({
    salaries: salaries.map((s) => ({
      id: s.id,
      employee: s.employee.name,
      employeeId: s.employeeId,
      role: s.employee.role,
      month: s.month,
      basic: s.basic,
      bonus: s.bonus,
      deductions: s.deductions,
      overtime: s.overtime,
      taxWithheld: s.taxWithheld,
      tipsAllocated: s.tipsAllocated,
      net: s.net,
      status: s.status,
      paidAt: s.paidAt?.toISOString(),
      notes: s.notes,
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can manage payroll.' }, { status: 403 })
  }

  const body = await req.json()
  const employeeId = String(body?.employeeId ?? '')
  const month = String(body?.month ?? '')
  const basic = Number(body?.basic ?? 0)
  const bonus = Number(body?.bonus ?? 0)
  const deductions = Number(body?.deductions ?? 0)
  const overtime = Number(body?.overtime ?? 0)
  const taxWithheld = Number(body?.taxWithheld ?? 0)
  const tipsAllocated = Number(body?.tipsAllocated ?? 0)
  const notes = body?.notes ? String(body.notes) : null

  if (!employeeId || !month) {
    return NextResponse.json({ error: 'Please pick staff and month.' }, { status: 400 })
  }

  const net = basic + bonus + overtime + tipsAllocated - deductions - taxWithheld
  const salary = await db.salaryRecord.create({
    data: { employeeId, month, basic, bonus, deductions, overtime, taxWithheld, tipsAllocated, net, notes },
  })

  return NextResponse.json({ salary }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can pay salaries.' }, { status: 403 })
  }

  const body = await req.json()
  const id = String(body?.id ?? '')

  const salary = await db.salaryRecord.update({
    where: { id },
    data: { status: 'paid', paidAt: new Date() },
  })

  return NextResponse.json({ salary })
}
