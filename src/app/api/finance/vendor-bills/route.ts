import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const bills = await db.vendorBill.findMany({
    orderBy: { createdAt: 'desc' },
    include: { vendor: true, payments: true },
    take: 200,
  })

  return NextResponse.json({ bills })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add bills.' }, { status: 403 })
  }

  const body = await req.json()
  const vendorId = String(body?.vendorId ?? '')
  const number = String(body?.number ?? `BILL-${Date.now()}`)
  const amount = Number(body?.amount ?? 0)
  const dueDate = body?.dueDate ? new Date(body.dueDate) : null
  const notes = body?.notes ? String(body.notes) : null

  if (!vendorId || amount <= 0) {
    return NextResponse.json({ error: 'Please pick a vendor and enter an amount.' }, { status: 400 })
  }

  const bill = await db.$transaction([
    db.vendorBill.create({ data: { number, vendorId, amount, dueDate, notes } }),
    db.vendor.update({ where: { id: vendorId }, data: { balance: { increment: amount } } }),
  ])

  return NextResponse.json({ bill: bill[0] }, { status: 201 })
}
