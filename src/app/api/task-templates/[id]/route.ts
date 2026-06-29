import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.description !== undefined) data.description = body.description || null
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.priority !== undefined) data.priority = String(body.priority)
  if (body?.planType !== undefined) data.planType = String(body.planType)
  if (body?.checklistItems !== undefined) data.checklistItems = body.checklistItems ? JSON.stringify(body.checklistItems) : null
  const template = await db.taskTemplate.update({ where: { id }, data })
  return NextResponse.json({ template })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.taskTemplate.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}