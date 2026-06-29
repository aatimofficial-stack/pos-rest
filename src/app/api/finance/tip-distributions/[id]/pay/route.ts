import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const result = await db.tipDistribution.updateMany({ where: { id, paidOut: false }, data: { paidOut: true, paidAt: new Date() } })
  if (result.count === 0) return NextResponse.json({ error: 'Already paid out.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}