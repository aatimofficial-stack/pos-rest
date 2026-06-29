import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const entries = await db.pettyCash.findMany({ orderBy: { date: 'desc' }, take: 200 })
  const balance = entries.reduce((s, e) => s + (e.type === 'voucher' ? -e.amount : e.amount), 0)
  return NextResponse.json({ entries, balance })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const entry = await db.pettyCash.create({ data: { type: String(body.type), amount: Math.round(Number(body.amount)), description: body.description || null, voucherNo: body.voucherNo || null, receivedBy: body.receivedBy || null, createdBy: session.userId } })
  await auditLog(session, 'create', 'PettyCash', entry.id)
  return NextResponse.json({ entry }, { status: 201 })
}