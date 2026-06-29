import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

// Receive a purchase order — adds stock to inventory
// Body: { lines: [{ poItemId, receivedQty, damagedQty?, batchNumber?, expiryDate? }], qualityRating?: 1-5 }
// If body is empty (legacy), receives all lines fully.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can receive purchases.' }, { status: 403 })
  }

  const { id } = await params
  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: { items: true, supplier: true },
  })

  if (!po) {
    return NextResponse.json({ error: 'Purchase order not found.' }, { status: 404 })
  }

  if (po.status === 'received') {
    return NextResponse.json({ error: 'This purchase was already received.' }, { status: 400 })
  }

  let body: Record<string, unknown> = {}
  try { body = await req.json() } catch { /* legacy empty body */ }
  const lines: Array<{
    poItemId: string
    receivedQty: number
    damagedQty?: number
    batchNumber?: string | null
    expiryDate?: string | null
  }> = Array.isArray(body?.lines) ? body.lines : []
  const qualityRating = body?.qualityRating !== undefined ? Number(body.qualityRating) : null

  await db.$transaction(async (tx) => {
    const supplierId = po.supplierId
    for (const it of po.items) {
      if (it.received) continue
      // Match a per-line entry if provided
      const line = lines.find((l) => l.poItemId === it.id)
      const receivedQty = line ? Math.max(0, Number(line.receivedQty ?? 0)) : it.quantity
      const damagedQty = line ? Math.max(0, Number(line.damagedQty ?? 0)) : 0
      if (receivedQty <= 0) continue

      await tx.inventoryItem.update({
        where: { id: it.itemId },
        data: { quantity: { increment: receivedQty } },
      })
      await tx.stockMovement.create({
        data: {
          itemId: it.itemId,
          type: 'in',
          quantity: receivedQty,
          reason: `PO #${po.number} received`,
          createdBy: session.userId,
        },
      })

      // Create StockBatch if batch info provided OR always for traceability
      if (line?.batchNumber || line?.expiryDate) {
        await tx.stockBatch.create({
          data: {
            inventoryItemId: it.itemId,
            batchNumber: line?.batchNumber ?? null,
            quantity: receivedQty,
            costPerUnit: it.unitPrice,
            expiresAt: line?.expiryDate ? new Date(line.expiryDate) : null,
            supplierId,
          },
        })
      }

      await tx.purchaseOrderItem.update({
        where: { id: it.id },
        data: {
          received: true,
          receivedQty,
          damagedQty,
          batchNumber: line?.batchNumber ?? null,
          expiryDate: line?.expiryDate ? new Date(line.expiryDate) : null,
        },
      })
    }
    await tx.purchaseOrder.update({ where: { id }, data: { status: 'received' } })

    // Record supplier performance
    if (qualityRating && qualityRating >= 1 && qualityRating <= 5) {
      await tx.supplierPerformance.create({
        data: {
          supplierId,
          poNumber: po.number,
          orderedAt: po.createdAt,
          receivedAt: new Date(),
          leadTimeDays: Math.max(0, Math.round((Date.now() - po.createdAt.getTime()) / (24 * 60 * 60 * 1000))),
          qualityRating,
        },
      })
    }
  })

  return NextResponse.json({ ok: true })
}
