import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, validatePassword } from '@/lib/auth'
import bcrypt from 'bcryptjs'
import { auditLog } from '@/lib/audit'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const newPassword = String(body?.newPassword ?? '')
  const currentPassword = body?.currentPassword ? String(body.currentPassword) : null
  const employee = await db.employee.findUnique({ where: { id } })
  if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 })
  if (!employee.userId) return NextResponse.json({ error: 'No login account.' }, { status: 400 })
  const user = await db.user.findUnique({ where: { id: employee.userId } })
  if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 })
  const isSelf = session.userId === employee.userId
  const isManager = canManage(session)
  if (user.role === 'owner' && !isSelf) return NextResponse.json({ error: 'Only owner can reset own password.' }, { status: 403 })
  if (isSelf && !isManager) { if (!currentPassword) return NextResponse.json({ error: 'Enter current password.' }, { status: 400 }); if (!bcrypt.compareSync(currentPassword, user.passwordHash)) return NextResponse.json({ error: 'Current password incorrect.' }, { status: 400 }) }
  if (!isSelf && !isManager) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const v = validatePassword(newPassword)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const passwordHash = bcrypt.hashSync(newPassword, 10)
  await db.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } })
  await auditLog(session, 'change_password', 'User', user.id)
  return NextResponse.json({ ok: true })
}