import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const items = await db.inventoryItem.findMany({
    where: { deletedAt: null },
    orderBy: { name: 'asc' },
  })

  return NextResponse.json({ items })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const unit = String(body?.unit ?? 'piece').trim()
  const quantity = Number(body?.quantity ?? 0)
  const minQuantity = Number(body?.minQuantity ?? 0)
  const costPerUnit = Number(body?.costPerUnit ?? 0)
  const category = body?.category ? String(body.category).trim() : null

  if (!name) {
    return NextResponse.json({ error: 'Please enter an item name.' }, { status: 400 })
  }

  const item = await db.inventoryItem.create({
    data: { name, unit, quantity, minQuantity, costPerUnit, category },
  })

  if (quantity > 0) {
    await db.stockMovement.create({
      data: {
        itemId: item.id,
        type: 'in',
        quantity,
        reason: 'Initial stock',
        createdBy: session.userId,
      },
    })
  }

  return NextResponse.json({ item }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const body = await req.json()
  const id = String(body?.id ?? '')
  const name = String(body?.name ?? '').trim()
  const unit = String(body?.unit ?? 'piece').trim()
  const minQuantity = Number(body?.minQuantity ?? 0)
  const costPerUnit = Number(body?.costPerUnit ?? 0)
  const category = body?.category ? String(body.category).trim() : null

  if (!id || !name) {
    return NextResponse.json({ error: 'Missing id or name.' }, { status: 400 })
  }

  const item = await db.inventoryItem.update({
    where: { id },
    data: { name, unit, minQuantity, costPerUnit, category },
  })

  return NextResponse.json({ item })
}
