import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.status) data.status = String(body.status)
  if (body?.partySize) data.partySize = Number(body.partySize)
  if (body?.tableId !== undefined) data.tableId = body.tableId || null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const reservation = await db.reservation.update({ where: { id }, data })
  await auditLog(session, 'update', 'Reservation', id)
  return NextResponse.json({ reservation })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const { id } = await params
  await db.reservation.delete({ where: { id } })
  await auditLog(session, 'delete', 'Reservation', id)
  return NextResponse.json({ ok: true })
}