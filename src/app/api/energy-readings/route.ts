import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const where: Record<string, unknown> = {}
  if (from || to) { const r: Record<string, Date> = {}; if (from) r.gte = new Date(from); if (to) r.lte = new Date(to); where.readingDate = r }
  const readings = await db.energyReading.findMany({ where, orderBy: { readingDate: 'desc' }, take: 200 })
  return NextResponse.json({ readings })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const reading = await db.energyReading.create({ data: { readingDate: body.readingDate ? new Date(body.readingDate) : new Date(), kwh: Number(body.kwh), cost: Math.round(Number(body.cost)), meterReading: body.meterReading ? Number(body.meterReading) : null, notes: body.notes || null, createdBy: session.userId } })
  return NextResponse.json({ reading }, { status: 201 })
}