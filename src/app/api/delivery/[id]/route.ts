import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.driverId !== undefined) { data.driverId = body.driverId || null; if (body.driverId) data.assignedAt = new Date() }
  if (body?.status) { data.status = String(body.status); if (body.status === 'picked_up') data.pickedUpAt = new Date(); if (body.status === 'delivered') data.deliveredAt = new Date() }
  if (body?.codCollected !== undefined) data.codCollected = Boolean(body.codCollected)
  if (body?.notes !== undefined) data.notes = body.notes || null
  const order = await db.deliveryOrder.update({ where: { id }, data })
  return NextResponse.json({ order })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.deliveryOrder.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}