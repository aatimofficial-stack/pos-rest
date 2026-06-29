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
  if (body?.value !== undefined) data.value = Math.round(Number(body.value))
  if (body?.currentValue !== undefined) data.currentValue = Math.round(Number(body.currentValue))
  if (body?.depreciationRate !== undefined) data.depreciationRate = Number(body.depreciationRate)
  const asset = await db.asset.update({ where: { id }, data })
  return NextResponse.json({ asset })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.asset.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}