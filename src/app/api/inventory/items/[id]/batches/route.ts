import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }
  const { id } = await params
  const batches = await db.stockBatch.findMany({
    where: { inventoryItemId: id, quantity: { gt: 0 } },
    orderBy: { receivedAt: 'desc' },
    take: 100,
  })
  return NextResponse.json({ batches })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  }
  const { id } = await params
  const { searchParams } = new URL(req.url)
  const batchId = String(searchParams.get('batchId') ?? '')
  if (!batchId) return NextResponse.json({ error: 'Missing batchId.' }, { status: 400 })
  await db.stockBatch.delete({ where: { id: batchId } })
  return NextResponse.json({ ok: true })
}
