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
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.amount !== undefined) data.amount = Math.round(Number(body.amount))
  if (body?.paid !== undefined) data.paid = Math.round(Number(body.paid))
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null
  const liability = await db.liability.update({ where: { id }, data })
  return NextResponse.json({ liability })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.liability.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}