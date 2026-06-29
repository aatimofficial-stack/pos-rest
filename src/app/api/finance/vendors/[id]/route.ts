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
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.email !== undefined) data.email = body.email || null
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.taxId !== undefined) data.taxId = body.taxId || null
  if (body?.balance !== undefined) data.balance = Math.round(Number(body.balance))
  const vendor = await db.vendor.update({ where: { id }, data })
  await auditLog(session, 'update', 'Vendor', id)
  return NextResponse.json({ vendor })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.vendor.update({ where: { id }, data: { deletedAt: new Date() } })
  await auditLog(session, 'delete', 'Vendor', id)
  return NextResponse.json({ ok: true })
}