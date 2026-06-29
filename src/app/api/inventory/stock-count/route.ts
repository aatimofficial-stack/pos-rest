import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const counts = await db.stockCount.findMany({
    orderBy: { createdAt: 'desc' },
    include: { items: { include: { item: true } } },
    take: 50,
  })

  return NextResponse.json({ counts })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can create stock counts.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? `Stock Count ${new Date().toLocaleDateString()}`)
  const notes = body?.notes ? String(body.notes) : null

  const items = await db.inventoryItem.findMany()
  const count = await db.stockCount.create({
    data: {
      name,
      notes,
      createdBy: session.userId,
      items: {
        create: items.map((it) => ({
          itemId: it.id,
          systemQty: it.quantity,
        })),
      },
    },
    include: { items: { include: { item: true } } },
  })

  return NextResponse.json({ count }, { status: 201 })
}
