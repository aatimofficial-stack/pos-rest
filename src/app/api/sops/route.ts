import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const sops = await db.sOP.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ sops })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const sop = await db.sOP.create({ data: { title: String(body.title), category: String(body.category ?? 'General'), content: String(body.content), steps: body.steps ? JSON.stringify(body.steps) : null, priority: String(body.priority ?? 'normal'), assignedRoles: body.assignedRoles ? JSON.stringify(body.assignedRoles) : null, createdBy: session.userId } })
  await auditLog(session, 'create', 'SOP', sop.id)
  return NextResponse.json({ sop }, { status: 201 })
}