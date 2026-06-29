import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const sections = await db.tableSection.findMany({ include: { tables: true, waiter: { select: { name: true } } }, orderBy: { name: 'asc' } })
  return NextResponse.json({ sections })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const section = await db.tableSection.create({ data: { name: String(body.name), color: body.color || '#3b82f6', waiterId: body.waiterId || null } })
  await auditLog(session, 'create', 'TableSection', section.id)
  return NextResponse.json({ section }, { status: 201 })
}