import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(_req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  await db.notification.updateMany({ where: { OR: [{ userId: session.userId }, { userId: null }], read: false }, data: { read: true } })
  return NextResponse.json({ ok: true })
}