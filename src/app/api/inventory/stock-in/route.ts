import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const itemId = String(body?.itemId ?? '')
  const quantity = Number(body?.quantity ?? 0)
  const reason = body?.reason ? String(body.reason).trim() : 'Stock received'
  // Optional batch fields
  const batchNumber = body?.batchNumber ? String(body.batchNumber).trim() : null
  const expiryDate = body?.expiryDate ? new Date(body.expiryDate) : null
  const supplierId = body?.supplierId ? String(body.supplierId) : null
  const costPerUnit = body?.costPerUnit !== undefined && body?.costPerUnit !== '' ? Number(body.costPerUnit) : null

  if (!itemId || quantity <= 0) {
    return NextResponse.json({ error: 'Please pick an item and enter a quantity greater than 0.' }, { status: 400 })
  }

  const item = await db.inventoryItem.findUnique({ where: { id: itemId } })
  if (!item) {
    return NextResponse.json({ error: 'Item not found.' }, { status: 404 })
  }

  // If a new cost was supplied, update the item's standard cost
  const itemUpdate = costPerUnit !== null && costPerUnit >= 0 && costPerUnit !== item.costPerUnit
    ? { quantity: { increment: quantity }, costPerUnit }
    : { quantity: { increment: quantity } }

  const effectiveCostPerUnit = costPerUnit !== null && costPerUnit >= 0 ? costPerUnit : item.costPerUnit

  const [updatedItem] = await db.$transaction([
    db.inventoryItem.update({ where: { id: itemId }, data: itemUpdate }),
    db.stockMovement.create({
      data: { itemId, type: 'in', quantity, reason, createdBy: session.userId },
    }),
    // Create a StockBatch if any batch info was supplied
    ...(batchNumber || expiryDate || supplierId
      ? [db.stockBatch.create({
          data: {
            inventoryItemId: itemId,
            batchNumber,
            quantity,
            costPerUnit: effectiveCostPerUnit,
            expiresAt: expiryDate,
            supplierId,
          },
        })]
      : []),
  ])

  return NextResponse.json({ item: updatedItem })
}
