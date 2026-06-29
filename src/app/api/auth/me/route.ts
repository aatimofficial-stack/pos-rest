import { NextResponse } from 'next/server'
import { getSession, canManage } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ user: null }, { status: 200 })

  const employee = await db.employee.findUnique({
    where: { userId: session.userId },
    select: { id: true, featureAccess: true, responsibilities: true },
  })
  const userRow = await db.user.findUnique({ where: { id: session.userId }, select: { mustChangePassword: true } })

  return NextResponse.json({
    user: {
      userId: session.userId,
      role: session.role,
      name: session.name,
      employeeId: employee?.id ?? null,
      featureAccess: employee?.featureAccess ?? null,
      responsibilities: employee?.responsibilities ?? null,
      canManage: canManage(session),
      mustChangePassword: userRow?.mustChangePassword ?? false,
    },
  })
}
