import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner, validatePassword } from '@/lib/auth'
import bcrypt from 'bcryptjs'
import { auditLog } from '@/lib/audit'

const ALLOWED_ROLES = ['owner', 'manager', 'cashier', 'cook', 'waiter', 'cleaner', 'delivery_boy']

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const username = String(body?.username ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  const role = String(body?.role ?? 'staff')
  if (!username) return NextResponse.json({ error: 'Enter username.' }, { status: 400 })
  if (!ALLOWED_ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })
  if (role === 'owner' && !isOwner(session)) return NextResponse.json({ error: 'Only owner can create owner accounts.' }, { status: 403 })
  const employee = await db.employee.findUnique({ where: { id } })
  if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 })
  const existing = await db.user.findUnique({ where: { username } })
  if (existing && existing.id !== employee.userId) return NextResponse.json({ error: 'Username taken.' }, { status: 400 })
  if (!employee.userId || password) { const v = validatePassword(password); if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 }) }
  const passwordHash = password ? bcrypt.hashSync(password, 10) : undefined
  if (employee.userId) { await db.user.update({ where: { id: employee.userId }, data: { username, ...(passwordHash ? { passwordHash, mustChangePassword: false } : {}), name: employee.name, role } }) }
  else { if (!passwordHash) return NextResponse.json({ error: 'Enter password for new login.' }, { status: 400 }); const newUser = await db.user.create({ data: { username, passwordHash, name: employee.name, role, mustChangePassword: true } }); await db.employee.update({ where: { id }, data: { userId: newUser.id } }) }
  await auditLog(session, 'update_credentials', 'Employee', id, undefined, { username, role })
  return NextResponse.json({ ok: true, username })
}