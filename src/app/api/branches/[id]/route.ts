import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.currency !== undefined) data.currency = String(body.currency)
  if (body?.taxRate !== undefined) data.taxRate = Number(body.taxRate)
  if (body?.taxInclusive !== undefined) data.taxInclusive = Boolean(body.taxInclusive)
  if (body?.isActive !== undefined) data.isActive = Boolean(body.isActive)
  const branch = await db.branch.update({ where: { id }, data })
  return NextResponse.json({ branch })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const count = await db.branch.count()
  if (count <= 1) return NextResponse.json({ error: 'Cannot delete the last branch.' }, { status: 400 })
  await db.branch.update({ where: { id }, data: { isActive: false } })
  return NextResponse.json({ ok: true })
}