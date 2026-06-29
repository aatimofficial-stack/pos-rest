import { NextResponse } from 'next/server'
import { getSession, clearSession } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function POST() {
  const session = await getSession()
  if (session) {
    await auditLog(session, 'logout', 'User', session.userId)
  }
  await clearSession()
  return NextResponse.json({ ok: true })
}
