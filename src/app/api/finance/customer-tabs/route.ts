import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const tabs = await db.customerTab.findMany({
    where: { status: 'open' },
    include: { customer: true },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json({
    tabs: tabs.map((t) => ({
      id: t.id,
      customerId: t.customerId,
      customer: t.customer.name,
      phone: t.customer.phone,
      amount: t.amount,
      paid: t.paid,
      balance: t.amount - t.paid,
      notes: t.notes,
      version: t.version,
      createdAt: t.createdAt.toISOString(),
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const customerId = String(body?.customerId ?? '')
  const amount = Number(body?.amount ?? 0)
  const notes = body?.notes ? String(body.notes) : null

  if (!customerId || amount <= 0) {
    return NextResponse.json({ error: 'Please pick a customer and enter an amount.' }, { status: 400 })
  }

  const tab = await db.customerTab.create({ data: { customerId, amount, notes } })
  return NextResponse.json({ tab }, { status: 201 })
}

// Pay off a tab — supports optimistic locking via `version`
export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const id = String(body?.id ?? '')
  const payAmount = Number(body?.amount ?? 0)
  const version = body?.version !== undefined ? Number(body.version) : null

  if (!id || payAmount <= 0) {
    return NextResponse.json({ error: 'Missing tab id or amount.' }, { status: 400 })
  }

  const tab = await db.customerTab.findUnique({ where: { id } })
  if (!tab) {
    return NextResponse.json({ error: 'Tab not found.' }, { status: 404 })
  }

  // Optimistic locking — reject stale writes
  if (version !== null && tab.version !== version) {
    return NextResponse.json(
      { error: 'This tab was just updated by someone else. Please refresh and try again.', stale: true },
      { status: 409 },
    )
  }

  const newPaid = tab.paid + payAmount
  const status = newPaid >= tab.amount ? 'paid' : 'open'

  try {
    const updated = await db.customerTab.update({
      where: { id, version: tab.version },
      data: { paid: newPaid, status, version: { increment: 1 } },
    })
    return NextResponse.json({ tab: updated })
  } catch {
    return NextResponse.json(
      { error: 'This tab was just updated by someone else. Please refresh and try again.', stale: true },
      { status: 409 },
    )
  }
}
