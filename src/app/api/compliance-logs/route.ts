import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const type = searchParams.get('type')
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const where: Record<string, unknown> = {}
  if (type && type !== 'all') where.type = type
  if (from || to) { const r: Record<string, Date> = {}; if (from) r.gte = new Date(from); if (to) r.lte = new Date(to); where.scheduledAt = r }
  const logs = await db.complianceLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 })
  return NextResponse.json({ logs })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const log = await db.complianceLog.create({ data: { type: String(body.type), title: String(body.title), description: body.description || null, scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null, notes: body.notes || null } })
  await auditLog(session, 'create', 'ComplianceLog', log.id)
  return NextResponse.json({ log }, { status: 201 })
}