import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const take = Math.min(Number(searchParams.get('take') ?? '50'), 200)
  const notifications = await db.notification.findMany({
    where: { OR: [{ userId: session.userId }, { userId: null }] },
    orderBy: { createdAt: 'desc' }, take,
  })
  const unreadCount = notifications.filter((n) => !n.read).length
  return NextResponse.json({ notifications, unreadCount })
}