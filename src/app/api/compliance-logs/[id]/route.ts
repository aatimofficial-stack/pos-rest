import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.status) { data.status = String(body.status); if (body.status === 'completed') { data.completedAt = new Date(); data.completedBy = session.userId } }
  if (body?.notes !== undefined) data.notes = body.notes || null
  const log = await db.complianceLog.update({ where: { id }, data })
  return NextResponse.json({ log })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.complianceLog.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}