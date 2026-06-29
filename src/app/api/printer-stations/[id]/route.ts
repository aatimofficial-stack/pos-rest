import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.ipAddress !== undefined) data.ipAddress = body.ipAddress || null
  if (body?.port !== undefined) data.port = Number(body.port)
  if (body?.paperSize !== undefined) data.paperSize = String(body.paperSize)
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.stations !== undefined) data.stations = body.stations ? JSON.stringify(body.stations) : null
  if (body?.isActive !== undefined) data.isActive = Boolean(body.isActive)
  const station = await db.printerStation.update({ where: { id }, data })
  return NextResponse.json({ station })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.printerStation.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}