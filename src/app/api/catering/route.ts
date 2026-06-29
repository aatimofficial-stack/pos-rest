import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status
  const catering = await db.cateringOrder.findMany({ where, orderBy: { eventDate: 'desc' }, take: 200 })
  return NextResponse.json({ catering })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const order = await db.cateringOrder.create({ data: { customerName: String(body.customerName), customerPhone: body.customerPhone || null, customerId: body.customerId || null, eventDate: new Date(body.eventDate), eventLocation: body.eventLocation || null, guestCount: Number(body.guestCount), menuSummary: String(body.menuSummary), totalAmount: Math.round(Number(body.totalAmount)), advancePaid: Math.round(Number(body.advancePaid ?? 0)), notes: body.notes || null, createdBy: session.userId } })
  await auditLog(session, 'create', 'CateringOrder', order.id)
  return NextResponse.json({ order }, { status: 201 })
}