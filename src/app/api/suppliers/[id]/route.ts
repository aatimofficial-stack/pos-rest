import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.email !== undefined) data.email = body.email || null
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const supplier = await db.supplier.update({ where: { id }, data })
  return NextResponse.json({ supplier })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const poCount = await db.purchaseOrder.count({ where: { supplierId: id } })
  if (poCount > 0) return NextResponse.json({ error: 'Has ' + poCount + ' PO(s).' }, { status: 400 })
  await db.supplier.update({ where: { id }, data: { deletedAt: new Date() } })
  return NextResponse.json({ ok: true })
}