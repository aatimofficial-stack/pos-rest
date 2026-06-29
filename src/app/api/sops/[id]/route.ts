import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.category !== undefined) data.category = String(body.category)
  if (body?.content !== undefined) data.content = String(body.content)
  if (body?.steps !== undefined) data.steps = body.steps ? JSON.stringify(body.steps) : null
  if (body?.priority !== undefined) data.priority = String(body.priority)
  if (body?.assignedRoles !== undefined) data.assignedRoles = body.assignedRoles ? JSON.stringify(body.assignedRoles) : null
  const sop = await db.sOP.update({ where: { id }, data })
  await auditLog(session, 'update', 'SOP', id)
  return NextResponse.json({ sop })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.sOP.delete({ where: { id } })
  await auditLog(session, 'delete', 'SOP', id)
  return NextResponse.json({ ok: true })
}