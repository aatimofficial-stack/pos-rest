import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const waste = await db.wasteEntry.findMany({
    orderBy: { createdAt: 'desc' },
    include: { item: true },
    take: 100,
  })

  return NextResponse.json({ waste })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const itemId = String(body?.itemId ?? '')
  const quantity = Number(body?.quantity ?? 0)
  const reason = String(body?.reason ?? 'Spoiled')
  const notes = body?.notes ? String(body.notes) : null

  if (!itemId || quantity <= 0) {
    return NextResponse.json({ error: 'Please pick an item and enter a quantity greater than 0.' }, { status: 400 })
  }

  const item = await db.inventoryItem.findUnique({ where: { id: itemId } })
  if (!item) {
    return NextResponse.json({ error: 'Item not found.' }, { status: 404 })
  }

  if (item.quantity < quantity) {
    return NextResponse.json({ error: `Not enough stock. You have ${item.quantity} ${item.unit}.` }, { status: 400 })
  }

  await db.$transaction([
    db.inventoryItem.update({
      where: { id: itemId },
      data: { quantity: { decrement: quantity } },
    }),
    db.stockMovement.create({
      data: { itemId, type: 'out', quantity, reason: `Waste: ${reason}`, createdBy: session.userId },
    }),
    db.wasteEntry.create({
      data: { itemId, quantity, reason, notes, createdBy: session.userId },
    }),
  ])

  return NextResponse.json({ ok: true })
}
