import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.status) data.status = String(body.status)
  if (body?.advancePaid !== undefined) data.advancePaid = Math.round(Number(body.advancePaid))
  if (body?.notes !== undefined) data.notes = body.notes || null
  const order = await db.cateringOrder.update({ where: { id }, data })
  return NextResponse.json({ order })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.cateringOrder.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}