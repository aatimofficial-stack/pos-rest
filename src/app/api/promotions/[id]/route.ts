import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.status !== undefined) data.status = String(body.status)
  if (body?.discountType !== undefined) data.discountType = String(body.discountType)
  if (body?.discountValue !== undefined) data.discountValue = Number(body.discountValue)
  if (body?.startTime !== undefined) data.startTime = body.startTime || null
  if (body?.endTime !== undefined) data.endTime = body.endTime || null
  if (body?.dayOfWeek !== undefined) data.dayOfWeek = body.dayOfWeek
  const promo = await db.promotion.update({ where: { id }, data })
  return NextResponse.json({ promo })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.promotion.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}