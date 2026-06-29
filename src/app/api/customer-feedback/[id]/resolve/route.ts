import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  await db.customerFeedback.update({ where: { id }, data: { resolvedAt: new Date(), resolvedBy: session.userId } })
  return NextResponse.json({ ok: true })
}