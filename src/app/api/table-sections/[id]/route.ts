import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.color !== undefined) data.color = String(body.color)
  if (body?.waiterId !== undefined) data.waiterId = body.waiterId || null
  const section = await db.tableSection.update({ where: { id }, data })
  await auditLog(session, 'update', 'TableSection', id)
  return NextResponse.json({ section })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const tableCount = await db.diningTable.count({ where: { sectionId: id, deletedAt: null } })
  if (tableCount > 0) return NextResponse.json({ error: `Section has ${tableCount} table(s). Move them first.` }, { status: 400 })
  await db.tableSection.delete({ where: { id } })
  await auditLog(session, 'delete', 'TableSection', id)
  return NextResponse.json({ ok: true })
}