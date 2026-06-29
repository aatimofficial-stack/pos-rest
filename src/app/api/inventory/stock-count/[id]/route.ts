import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const counts: Array<{ itemId: string; countedQty: number }> = Array.isArray(body?.counts) ? body.counts : []
  const complete = Boolean(body?.complete)
  await db.$transaction(async (tx) => {
    for (const c of counts) { await tx.stockCountItem.updateMany({ where: { countId: id, itemId: c.itemId }, data: { countedQty: c.countedQty } }) }
    const items = await tx.stockCountItem.findMany({ where: { countId: id } })
    for (const item of items) { if (item.countedQty !== null) { await tx.stockCountItem.update({ where: { id: item.id }, data: { variance: item.countedQty - item.systemQty } }) } }
    if (complete) {
      for (const item of items) {
        if (item.countedQty !== null) {
          const inv = await tx.inventoryItem.findUnique({ where: { id: item.itemId } })
          if (inv) {
            const diff = item.countedQty - inv.quantity
            if (diff !== 0) {
              await tx.inventoryItem.update({ where: { id: item.itemId }, data: { quantity: item.countedQty } })
              await tx.stockMovement.create({ data: { itemId: item.itemId, type: 'adjustment', quantity: diff, reason: 'Stock count adjustment', refType: 'StockCount', refId: id, createdBy: session.userId } })
            }
          }
        }
      }
      await tx.stockCount.update({ where: { id }, data: { status: 'completed', completedAt: new Date() } })
    }
  })
  const updated = await db.stockCount.findUnique({ where: { id }, include: { items: { include: { item: true } } } })
  return NextResponse.json({ count: updated })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.stockCount.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}