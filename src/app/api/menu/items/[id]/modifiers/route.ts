import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const groups = await db.modifierGroup.findMany({ where: { menuItemId: id }, include: { options: true }, orderBy: { sortOrder: 'asc' } })
  return NextResponse.json({ groups })
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  if (body?.groupId && body?.optionName) {
    // Add option to existing group
    const opt = await db.modifierOption.create({ data: { groupId: String(body.groupId), name: String(body.optionName), priceDelta: Math.round(Number(body.priceDelta ?? 0)), isDefault: Boolean(body.isDefault ?? false) } })
    return NextResponse.json({ option: opt }, { status: 201 })
  }
  // Create new group
  const group = await db.modifierGroup.create({ data: { menuItemId: id, name: String(body.name), required: Boolean(body.required ?? false), multiple: Boolean(body.multiple ?? false), sortOrder: Number(body.sortOrder ?? 0) } })
  await auditLog(session, 'create', 'ModifierGroup', group.id)
  return NextResponse.json({ group }, { status: 201 })
}