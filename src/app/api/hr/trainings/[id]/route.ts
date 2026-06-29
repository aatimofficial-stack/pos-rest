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
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.description !== undefined) data.description = body.description || null
  if (body?.category !== undefined) data.category = body.category || null
  if (body?.duration !== undefined) data.duration = Number(body.duration) || null
  if (body?.mandatory !== undefined) data.mandatory = Boolean(body.mandatory)
  if (body?.content !== undefined) data.content = body.content || null
  if (body?.videoUrl !== undefined) data.videoUrl = body.videoUrl || null
  const training = await db.trainingModule.update({ where: { id }, data })
  await auditLog(session, 'update', 'TrainingModule', id)
  return NextResponse.json({ training })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.trainingModule.delete({ where: { id } })
  await auditLog(session, 'delete', 'TrainingModule', id)
  return NextResponse.json({ ok: true })
}