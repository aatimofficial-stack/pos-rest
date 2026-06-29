import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const templates = await db.taskTemplate.findMany({ orderBy: { title: 'asc' } })
  return NextResponse.json({ templates })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const template = await db.taskTemplate.create({ data: { title: String(body.title), description: body.description || null, type: String(body.type ?? 'task'), priority: String(body.priority ?? 'normal'), planType: String(body.planType ?? 'today'), checklistItems: body.checklistItems ? JSON.stringify(body.checklistItems) : null } })
  await auditLog(session, 'create', 'TaskTemplate', template.id)
  return NextResponse.json({ template }, { status: 201 })
}