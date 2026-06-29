import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.number !== undefined) data.number = String(body.number)
  if (body?.amount !== undefined) data.amount = Math.round(Number(body.amount))
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const bill = await db.vendorBill.update({ where: { id }, data })
  await auditLog(session, 'update', 'VendorBill', id)
  return NextResponse.json({ bill })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const bill = await db.vendorBill.findUnique({ where: { id } })
  if (!bill) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  await db.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: bill.vendorId }, data: { balance: { decrement: bill.amount - bill.paid } } })
    await tx.vendorBill.delete({ where: { id } })
  })
  await auditLog(session, 'delete', 'VendorBill', id)
  return NextResponse.json({ ok: true })
}