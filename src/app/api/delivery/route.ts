import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const driverId = searchParams.get('driverId')
  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status
  if (driverId) where.driverId = driverId
  const deliveries = await db.deliveryOrder.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 })
  return NextResponse.json({ deliveries })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  const order = await db.deliveryOrder.create({ data: { orderId: body.orderId || null, customerName: String(body.customerName), customerPhone: String(body.customerPhone), address: String(body.address), codAmount: Math.round(Number(body.codAmount ?? 0)), deliveryFee: Math.round(Number(body.deliveryFee ?? 0)), notes: body.notes || null } })
  await auditLog(session, 'create', 'DeliveryOrder', order.id)
  return NextResponse.json({ order }, { status: 201 })
}