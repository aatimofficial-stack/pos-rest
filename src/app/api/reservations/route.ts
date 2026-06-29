import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status
  if (from || to) { const r: Record<string, Date> = {}; if (from) r.gte = new Date(from); if (to) r.lte = new Date(to); where.reservedAt = r }
  const reservations = await db.reservation.findMany({ where, orderBy: { reservedAt: 'asc' }, include: { table: true }, take: 200 })
  return NextResponse.json({ reservations })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  const customerName = String(body?.customerName ?? '').trim()
  const customerPhone = body?.customerPhone ? String(body.customerPhone) : null
  const customerId = body?.customerId ? String(body.customerId) : null
  const partySize = Number(body?.partySize ?? 2)
  const tableId = body?.tableId ? String(body.tableId) : null
  const reservedAt = body?.reservedAt ? new Date(body.reservedAt) : new Date()
  const durationMins = Number(body?.durationMins ?? 90)
  const deposit = Math.round(Number(body?.deposit ?? 0))
  const notes = body?.notes ? String(body.notes) : null
  if (!customerName) return NextResponse.json({ error: 'Enter customer name.' }, { status: 400 })
  // Check table overlap
  if (tableId) {
    const start = new Date(reservedAt.getTime() - durationMins * 60000)
    const end = new Date(reservedAt.getTime() + durationMins * 60000)
    const overlap = await db.reservation.findFirst({ where: { tableId, status: { in: ['confirmed', 'seated'] }, reservedAt: { gte: start, lte: end } } })
    if (overlap) return NextResponse.json({ error: 'Table already reserved for this time slot.' }, { status: 400 })
  }
  const reservation = await db.reservation.create({ data: { customerName, customerPhone, customerId, partySize, tableId, reservedAt, durationMins, deposit, notes, createdBy: session.userId } })
  await auditLog(session, 'create', 'Reservation', reservation.id)
  return NextResponse.json({ reservation }, { status: 201 })
}