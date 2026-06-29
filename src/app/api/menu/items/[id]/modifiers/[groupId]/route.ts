import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; groupId: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { groupId } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.required !== undefined) data.required = Boolean(body.required)
  if (body?.multiple !== undefined) data.multiple = Boolean(body.multiple)
  if (body?.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder)
  const group = await db.modifierGroup.update({ where: { id: groupId }, data })
  return NextResponse.json({ group })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; groupId: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { groupId } = await params
  const { searchParams } = new URL(req.url)
  const optionId = searchParams.get('optionId')

  // If optionId is provided, delete a single ModifierOption
  if (optionId) {
    await db.modifierOption.deleteMany({ where: { id: optionId, groupId } })
    return NextResponse.json({ ok: true })
  }

  // Otherwise delete the whole group (cascades to options)
  await db.modifierGroup.delete({ where: { id: groupId } })
  return NextResponse.json({ ok: true })
}
