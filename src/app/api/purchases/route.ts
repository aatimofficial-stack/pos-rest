import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')

  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status

  const purchases = await db.purchaseOrder.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { supplier: true, items: true },
    take: 200,
  })

  return NextResponse.json({ purchases })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can create purchases.' }, { status: 403 })
  }

  const body = await req.json()
  const supplierId = String(body?.supplierId ?? '')
  const notes = body?.notes ? String(body.notes) : null
  const items: Array<{ itemId: string; itemName: string; quantity: number; unitPrice: number }> = body?.items ?? []
  const autoReceive = Boolean(body?.autoReceive)

  if (!supplierId || items.length === 0) {
    return NextResponse.json({ error: 'Please pick a supplier and add at least one item.' }, { status: 400 })
  }

  const lastPO = await db.purchaseOrder.findFirst({ orderBy: { number: 'desc' } })
  const poNumber = (lastPO?.number ?? 1000) + 1
  const total = items.reduce((s, it) => s + it.quantity * it.unitPrice, 0)

  const po = await db.$transaction(async (tx) => {
    const newPO = await tx.purchaseOrder.create({
      data: {
        number: poNumber,
        supplierId,
        status: autoReceive ? 'received' : 'draft',
        total,
        notes,
        createdBy: session.userId,
        items: {
          create: items.map((it) => ({
            itemId: it.itemId,
            itemName: it.itemName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            total: it.quantity * it.unitPrice,
            received: autoReceive,
          })),
        },
      },
      include: { items: true, supplier: true },
    })

    if (autoReceive) {
      for (const it of items) {
        await tx.inventoryItem.update({
          where: { id: it.itemId },
          data: { quantity: { increment: it.quantity } },
        })
        await tx.stockMovement.create({
          data: {
            itemId: it.itemId,
            type: 'in',
            quantity: it.quantity,
            reason: `PO #${poNumber}`,
            createdBy: session.userId,
          },
        })
      }
    }

    return newPO
  })

  return NextResponse.json({ purchase: po }, { status: 201 })
}
